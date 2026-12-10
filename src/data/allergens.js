/**
 * Allergen taxonomy.
 *
 * Every allergen carries the words that can betray it on a menu in five languages.
 * The engine never asks "is this dish safe?" — it asks "which of these words, and
 * which of these kitchen habits, put one of the guest's allergens into the dish?"
 * Keeping the aliases here (rather than in the dishes) means a dish only has to
 * list its ingredients the way a menu writes them, and optical-character text
 * lifted from a photograph can be matched with the same table.
 */

export const ALLERGENS = {
  peanut: {
    label: { en: 'Peanut', ja: 'ピーナッツ', es: 'Cacahuete', th: 'ถั่วลิสง', ko: '땅콩' },
    emoji: '🥜',
    aliases: [
      'peanut', 'peanuts', 'groundnut', 'ground nut', 'arachis', 'monkey nut', 'satay sauce', 'peanut oil',
      'ピーナッツ', 'ピーナツ', '落花生', 'なんきんまめ', '南京豆', 'ピーナッツオイル', 'サテソース',
      'cacahuete', 'cacahuetes', 'maní', 'mani tostado', 'aceite de cacahuete', 'salsa satay',
      'ถั่วลิสง', 'ถั่วตัด', 'น้ำมันถั่ว', 'ซอสสะเต๊ะ',
      '땅콩', '낙화생', '땅콩기름', '땅콩버터', '피넛'
    ]
  },
  tree_nut: {
    label: { en: 'Tree nut', ja: 'ナッツ類', es: 'Frutos secos', th: 'ถั่วเปลือกแข็ง', ko: '견과류' },
    emoji: '🌰',
    aliases: [
      'almond', 'almonds', 'cashew', 'cashews', 'walnut', 'walnuts', 'pistachio', 'hazelnut', 'pecan',
      'macadamia', 'pine nut', 'chestnut', 'praline', 'marzipan', 'nutella', 'nut butter',
      'アーモンド', 'カシューナッツ', 'くるみ', 'クルミ', 'ピスタチオ', 'ヘーゼルナッツ', 'マカダミア', '松の実', '栗',
      'almendra', 'anacardo', 'nuez', 'nueces', 'pistacho', 'avellana', 'castaña', 'praliné',
      'อัลมอนด์', 'เม็ดมะม่วงหิมพานต์', 'วอลนัต', 'เกาลัด', 'พิสตาชิโอ',
      '아몬드', '캐슈넛', '호두', '피스타치오', '헤이즐넛', '잣', '밤', '견과'
    ]
  },
  shellfish: {
    label: { en: 'Crustacean shellfish', ja: '甲殻類（エビ・カニ）', es: 'Marisco (crustáceo)', th: 'กุ้ง ปู', ko: '갑각류(새우·게)' },
    emoji: '🦐',
    aliases: [
      'shrimp', 'prawn', 'prawns', 'crab', 'lobster', 'crayfish', 'crawfish', 'krill', 'shrimp paste',
      'dried shrimp', 'kapi', 'belacan', 'shrimp powder', 'prawn cracker',
      'エビ', 'えび', '海老', '甘エビ', '桜エビ', 'カニ', '蟹', 'ロブスター', 'ザリガニ', 'エビペースト', 'えびせん',
      'gamba', 'gambas', 'langostino', 'langostinos', 'cigala', 'cangrejo', 'bogavante', 'marisco', 'mariscos',
      'กุ้ง', 'กุ้งแห้ง', 'ปู', 'กุ้งมังกร', 'กะปิ', 'กุ้งเผา',
      '새우', '대하', '꽃새우', '게', '꽃게', '랍스터', '새우젓', '새우페이스트'
    ]
  },
  mollusk: {
    label: { en: 'Mollusk', ja: '貝類・イカ・タコ', es: 'Molusco', th: 'หอย ปลาหมึก', ko: '연체류(조개·오징어·낙지)' },
    emoji: '🦑',
    aliases: [
      'squid', 'calamari', 'octopus', 'mussel', 'mussels', 'clam', 'clams', 'oyster', 'oysters', 'scallop',
      'scallops', 'cuttlefish', 'snail', 'abalone', 'oyster sauce',
      'イカ', '烏賊', 'タコ', '蛸', 'ムール貝', 'アサリ', '牡蠣', 'カキ', 'ホタテ', '貝', 'オイスターソース',
      'calamar', 'calamares', 'pulpo', 'mejillón', 'mejillones', 'almeja', 'almejas', 'ostra', 'ostras', 'vieira', 'sepia',
      'ปลาหมึก', 'หอย', 'หอยแมลงภู่', 'หอยนางรม', 'หอยเชลล์', 'ปลาหมึกยักษ์',
      '오징어', '낙지', '주꾸미', '홍합', '조개', '굴', '전복', '가리비', '문어', '오징어젓'
    ]
  },
  fish: {
    label: { en: 'Fish', ja: '魚', es: 'Pescado', th: 'ปลา', ko: '생선' },
    emoji: '🐟',
    aliases: [
      'fish', 'fish sauce', 'dashi', 'bonito', 'tuna', 'salmon', 'cod', 'anchovy', 'anchovies', 'sardine',
      'mackerel', 'pollock', 'roe', 'fish cake', 'worcestershire', 'nam pla',
      '魚', 'さかな', 'かつお', '鰹', 'だし', '出汁', 'マグロ', '鮪', 'サーモン', 'タラ', 'アンチョビ', 'イワシ', '明太子', 'たらこ', 'ナンプラー', '魚醤', 'かまぼこ',
      'pescado', 'salsa de pescado', 'atún', 'salmón', 'bacalao', 'anchoa', 'sardina', 'boquerón', 'surimi',
      'ปลา', 'น้ำปลา', 'ทูน่า', 'แซลมอน', 'ปลาทู', 'ปลาเค็ม', 'ปูอัด',
      '생선', '멸치', '다시마 다시', '참치', '연어', '대구', '명란', '어묵', '액젓', '피시소스'
    ]
  },
  egg: {
    label: { en: 'Egg', ja: '卵', es: 'Huevo', th: 'ไข่', ko: '달걀' },
    emoji: '🥚',
    aliases: [
      'egg', 'eggs', 'egg yolk', 'mayonnaise', 'mayo', 'aioli', 'allioli', 'meringue', 'tempura batter',
      '卵', 'たまご', '玉子', 'マヨネーズ', 'マヨ', 'アイオリ', '天ぷら粉', '溶き卵',
      'huevo', 'huevos', 'yema', 'mayonesa', 'alioli', 'allioli', 'merengue',
      'ไข่', 'ไข่ไก่', 'ไข่แดง', 'มายองเนส', 'น้ำสลัดมายองเนส',
      '달걀', '계란', '난황', '마요네즈', '마요', '아이올리'
    ]
  },
  milk: {
    label: { en: 'Milk', ja: '乳製品', es: 'Lácteo', th: 'นม', ko: '우유·유제품' },
    emoji: '🥛',
    aliases: [
      'milk', 'butter', 'cream', 'cheese', 'yoghurt', 'yogurt', 'whey', 'casein', 'ghee', 'condensed milk',
      'lactose', 'dairy', 'bechamel', 'béchamel',
      '牛乳', 'ミルク', 'バター', '生クリーム', 'チーズ', 'ヨーグルト', '練乳', '乳製品', 'ホワイトソース',
      'leche', 'mantequilla', 'nata', 'queso', 'yogur', 'cuajada', 'bechamel',
      'นม', 'เนย', 'ครีม', 'ชีส', 'โยเกิร์ต', 'นมข้น',
      '우유', '버터', '크림', '치즈', '요거트', '연유', '분유', '유청'
    ]
  },
  wheat: {
    label: { en: 'Wheat / gluten', ja: '小麦・グルテン', es: 'Trigo / gluten', th: 'แป้งสาลี กลูเตน', ko: '밀·글루텐' },
    emoji: '🌾',
    aliases: [
      'wheat', 'flour', 'bread', 'breadcrumbs', 'panko', 'noodle', 'noodles', 'udon', 'soba', 'ramen',
      'pasta', 'couscous', 'seitan', 'gluten', 'soy sauce', 'shoyu', 'ponzu', 'gyoza', 'dumpling wrapper',
      'teriyaki', 'okonomiyaki', 'batter', 'tempura flour', 'beer',
      '小麦', 'こむぎ', '薄力粉', '強力粉', 'パン粉', '麺', 'うどん', 'そば', 'ラーメン', '餃子', '醤油', 'しょうゆ', 'ぽん酢', '衣', '天ぷら粉', 'お好み焼き',
      'trigo', 'harina', 'pan', 'pan rallado', 'pasta', 'fideos', 'cerveza', 'empanado', 'rebozado',
      'แป้งสาลี', 'แป้ง', 'ขนมปัง', 'บะหมี่', 'เส้น', 'เกี๊ยว', 'ปอเปี๊ยะ', 'ซอสถั่วเหลือง',
      '밀', '밀가루', '빵', '빵가루', '국수', '라면', '우동', '만두', '튀김옷', '간장', '밀전병'
    ]
  },
  soy: {
    label: { en: 'Soy', ja: '大豆', es: 'Soja', th: 'ถั่วเหลือง', ko: '대두' },
    emoji: '🫘',
    aliases: [
      'soy', 'soya', 'soybean', 'soybeans', 'tofu', 'edamame', 'miso', 'soy sauce', 'tamari', 'natto',
      'soy milk', 'okara', 'yuba', 'teriyaki', 'gochujang', 'doenjang',
      '大豆', 'だいず', '豆腐', '枝豆', '味噌', 'みそ', '醤油', 'しょうゆ', '納豆', '豆乳', '湯葉', 'おから', '照り焼き',
      'soja', 'soya', 'tofu', 'edamame', 'miso', 'salsa de soja', 'tempeh',
      'ถั่วเหลือง', 'เต้าหู้', 'ถั่วแระ', 'มิโซะ', 'ซีอิ๊ว', 'นมถั่วเหลือง',
      '대두', '콩', '두부', '풋콩', '된장', '고추장', '간장', '낫토', '두유', '콩나물'
    ]
  },
  sesame: {
    label: { en: 'Sesame', ja: 'ごま', es: 'Sésamo', th: 'งา', ko: '참깨' },
    emoji: '🫘',
    aliases: [
      'sesame', 'sesame oil', 'sesame seed', 'sesame seeds', 'tahini', 'halva', 'gomashio', 'hummus',
      'ごま', 'ゴマ', '胡麻', 'ごま油', 'すりごま', '練りごま', 'タヒニ',
      'sésamo', 'ajonjolí', 'tahini', 'hummus',
      'น้ำมันงา', 'งาคั่ว', 'งาดำ', 'ทาฮินี',
      '참깨', '참기름', '깨', '들깨', '타히니'
    ]
  },
  buckwheat: {
    label: { en: 'Buckwheat', ja: 'そば（蕎麦）', es: 'Trigo sarraceno', th: 'บัควีต', ko: '메밀' },
    emoji: '🌾',
    aliases: [
      'buckwheat', 'soba', 'soba noodle', 'memil', 'kasha',
      'そば', '蕎麦', '蕎麦粉', 'ざるそば',
      'trigo sarraceno', 'alforfón',
      'บัควีต', 'โซบะ',
      '메밀', '메밀국수', '막국수'
    ]
  },
  sulfite: {
    label: { en: 'Sulfites', ja: '亜硫酸塩', es: 'Sulfitos', th: 'ซัลไฟต์', ko: '아황산염' },
    emoji: '🍷',
    aliases: [
      'sulfite', 'sulfites', 'sulphite', 'sulphites', 'wine', 'sangria', 'sangría', 'beer', 'vinegar',
      'dried fruit', 'cured meat', 'prosciutto', 'jamón', 'jerky',
      'ワイン', '亜硫酸', '酢', 'ビネガー', 'ドライフルーツ', '生ハム',
      'vino', 'sangría', 'vinagre', 'jamón', 'sulfitos', 'fruta seca',
      'ไวน์', 'น้ำส้มสายชู', 'ผลไม้แห้ง', 'แฮม',
      '와인', '식초', '건과일', '육포', '아황산'
    ]
  },
  mustard: {
    label: { en: 'Mustard', ja: 'マスタード', es: 'Mostaza', th: 'มัสตาร์ด', ko: '겨자' },
    emoji: '🌭',
    aliases: [
      'mustard', 'mustard seed', 'dijon', 'mustard oil',
      'マスタード', 'からし', '辛子', '洋がらし',
      'mostaza', 'semilla de mostaza',
      'มัสตาร์ด', 'เมล็ดมัสตาร์ด',
      '겨자', '머스터드', '겨자씨'
    ]
  }
};

export const SEVERITIES = {
  anaphylaxis: { label: { en: 'Anaphylaxis (carries an auto-injector)', ko: '아나필락시스(자동주사기 소지)' }, weight: 1.0 },
  severe: { label: { en: 'Severe — medical attention needed', ko: '중증(치료 필요)' }, weight: 0.85 },
  moderate: { label: { en: 'Moderate — hives, swelling', ko: '중등도(두드러기·부종)' }, weight: 0.55 },
  intolerance: { label: { en: 'Intolerance — discomfort only', ko: '불내증(불편감)' }, weight: 0.3 }
};

export const ALLERGEN_KEYS = Object.keys(ALLERGENS);

export function allergenLabel(key, lang = 'en') {
  const a = ALLERGENS[key];
  if (!a) return key;
  return a.label[lang] || a.label.en;
}

/** All alias strings flattened, longest first so "soy sauce" wins over "soy". */
const ALIAS_INDEX = (() => {
  const rows = [];
  for (const [key, meta] of Object.entries(ALLERGENS)) {
    for (const alias of meta.aliases) {
      rows.push({ key, alias: alias.toLowerCase() });
    }
  }
  rows.sort((a, b) => b.alias.length - a.alias.length);
  return rows;
})();

/**
 * Find every allergen named by a piece of menu text.
 * Handles Latin word boundaries and CJK substrings (no spaces in Japanese/Thai/Korean).
 */
export function detectAllergens(text) {
  if (!text) return [];
  const hay = String(text).toLowerCase();
  const hits = new Set();
  for (const { key, alias } of ALIAS_INDEX) {
    // A single character is not evidence: Thai “งา” sits inside พนักงาน, Korean “게”
    // inside 세계. Short aliases only count when they stand alone in Latin text.
    if ([...alias].length < 2 && /[^a-z]/.test(alias)) continue;
    if (!hay.includes(alias)) continue;
    if (/^[a-z]/.test(alias)) {
      // latin alias: require a word boundary-ish edge so "soy" does not fire in "soya bean oil"? (soya is its own alias)
      const re = new RegExp(`(^|[^a-z])${escapeRe(alias)}([^a-z]|$)`, 'i');
      if (!re.test(hay)) continue;
    }
    hits.add(key);
  }
  return [...hits];
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Human-readable list of what a fragment of ingredient text names. */
export function explainText(text) {
  return detectAllergens(text).map((k) => allergenLabel(k));
}
