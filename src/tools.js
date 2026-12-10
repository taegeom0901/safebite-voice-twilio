/**
 * Tools.
 *
 * The agent is a state machine, not a free-running LLM — a phone call about a
 * life-threatening allergy should not improvise. But its actions are exposed as
 * named tools with JSON schemas, so (a) the same actions can be driven by an LLM
 * orchestrator with function calling when a deployment wants one, (b) the call log
 * says exactly what the agent *did*, not only what it said, and (c) every action is
 * testable in isolation.
 */

import { analyzeDish } from './allergy-engine.js';
import { getVenue } from './data/menus.js';

export const TOOLS = [
  {
    name: 'lookup_dish_risk',
    description: 'Score one dish against the guest allergy profile using the menu knowledge base and the kitchen profile.',
    parameters: {
      type: 'object',
      properties: {
        dishId: { type: 'string', description: 'Dish id from the menu knowledge base' },
        venueId: { type: 'string', description: 'Venue id the dish belongs to' },
        profile: {
          type: 'array',
          description: 'Guest allergens with severity',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              severity: { type: 'string', enum: ['anaphylaxis', 'severe', 'moderate', 'intolerance'] }
            },
            required: ['key']
          }
        }
      },
      required: ['dishId', 'venueId', 'profile']
    }
  },
  {
    name: 'record_answer',
    description: 'Record what the kitchen said about one risk vector (fryer, board, sauce) on the live call.',
    parameters: {
      type: 'object',
      properties: {
        question: { type: 'string', enum: ['q_fryer', 'q_board', 'q_sauce'] },
        value: { type: 'string', enum: ['separate', 'shared', 'contains', 'free', 'hedged', 'unknown'] },
        utterance: { type: 'string', description: 'What the kitchen actually said, verbatim' }
      },
      required: ['question', 'value']
    }
  },
  {
    name: 'request_chef_check',
    description: 'Escalate a hedged or unclear answer to the chef. A dish can never become SAFE after this without a clear confirmation.',
    parameters: {
      type: 'object',
      properties: {
        question: { type: 'string', enum: ['q_fryer', 'q_board', 'q_sauce'] },
        reason: { type: 'string' }
      },
      required: ['question']
    }
  },
  {
    name: 'translate_line',
    description: 'Translate a kitchen answer (question-aware) or a guest line into another language.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        fromLang: { type: 'string' },
        toLang: { type: 'string' },
        question: { type: 'string' }
      },
      required: ['text', 'toLang']
    }
  },
  {
    name: 'build_chef_card',
    description: 'Return the allergy card content — allergens, the three asks, confirmed facts — in the kitchen language.',
    parameters: {
      type: 'object',
      properties: {
        language: { type: 'string' },
        answers: { type: 'object' }
      },
      required: ['language']
    }
  }
];

/** OpenAI / Gemini function-calling shape, for deployments that drive the agent with an LLM. */
export function functionSchemas() {
  return TOOLS.map((tool) => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } }));
}

export class ToolError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ToolError';
  }
}

function requireArgs(args, names) {
  for (const name of names) {
    if (args?.[name] === undefined || args[name] === null || args[name] === '') {
      throw new ToolError(`missing argument: ${name}`);
    }
  }
}

/**
 * @param {string} name
 * @param {object} args
 * @param {object} ctx { call?, profile? }
 */
export async function runTool(name, args = {}, ctx = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ToolError(`unknown tool: ${name}`);

  switch (name) {
    case 'lookup_dish_risk': {
      requireArgs(args, ['dishId', 'venueId', 'profile']);
      const venue = getVenue(args.venueId);
      if (!venue) throw new ToolError(`unknown venue: ${args.venueId}`);
      const dish = venue.dishes.find((d) => d.id === args.dishId);
      if (!dish) throw new ToolError(`unknown dish: ${args.dishId}`);
      const result = analyzeDish(dish, args.profile, venue.kitchen);
      return {
        dishId: result.dishId,
        level: result.level.key,
        order: result.level.order,
        score: result.score,
        matches: result.matches.map((m) => ({ allergen: m.allergen, source: m.source, text: m.text, threat: m.threat }))
      };
    }
    case 'record_answer': {
      requireArgs(args, ['question', 'value']);
      if (!['q_fryer', 'q_board', 'q_sauce'].includes(args.question)) throw new ToolError(`unknown question: ${args.question}`);
      if (!['separate', 'shared', 'contains', 'free', 'hedged', 'unknown'].includes(args.value)) throw new ToolError(`unknown value: ${args.value}`);
      const call = ctx.call;
      if (!call) throw new ToolError('record_answer needs a live call context');
      const key = { q_fryer: 'fryer', q_board: 'board', q_sauce: 'sauce' }[args.question];
      call.answers[key] = args.value;
      if (args.value === 'hedged' && args.utterance) call.hedges[args.question] = args.utterance;
      call.transcript.push({
        role: 'tool',
        text: `record_answer ${args.question}=${args.value}`,
        at: new Date().toISOString()
      });
      return { question: args.question, value: args.value, answers: { ...call.answers } };
    }
    case 'request_chef_check': {
      requireArgs(args, ['question']);
      const call = ctx.call;
      if (!call) throw new ToolError('request_chef_check needs a live call context');
      if (!call.chefChecks.includes(args.question)) call.chefChecks.push(args.question);
      call.chefAsked[args.question] = true;
      call.transcript.push({
        role: 'tool',
        text: `request_chef_check ${args.question}${args.reason ? ` (${args.reason})` : ''}`,
        at: new Date().toISOString()
      });
      return { question: args.question, chefChecks: [...call.chefChecks] };
    }
    case 'translate_line': {
      requireArgs(args, ['text', 'toLang']);
      // Imported here to keep conversation.js → tools.js free of a static cycle.
      const { translateAnswer } = await import('./translate.js');
      return translateAnswer(args.text, { fromLang: args.fromLang || 'en-US', toLang: args.toLang, question: args.question || null });
    }
    case 'build_chef_card': {
      requireArgs(args, ['language']);
      const { chefCardText } = await import('./i18n.js');
      const keys = (ctx.profile || []).map((p) => (typeof p === 'string' ? p : p.key));
      return chefCardText(keys, args.language, {});
    }
    default:
      throw new ToolError(`tool not implemented: ${name}`);
  }
}
