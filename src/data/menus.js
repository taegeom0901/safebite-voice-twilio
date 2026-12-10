/**
 * Restaurant presets.
 *
 * Each venue is a real-shaped menu: dishes written the way the menu writes them,
 * the ingredients that are *not* written but are in the recipe, the equipment the
 * dish touches, and the kitchen's shared-equipment facts. Nothing here is a verdict —
 * the verdict is the engine's job, so a judge can change one ingredient and watch
 * every colour on the page move.
 */

export const VENUES = [
  {
    id: 'tokyo-izakaya',
    city: 'Tokyo',
    country: 'Japan',
    language: 'ja-JP',
    currency: 'JPY',
    name: { en: 'Izakaya Take — Shinjuku', local: '居酒屋 たけ', ko: '이자카야 타케 — 신주쿠' },
    sample: { image: 'assets/samples/tokyo-izakaya-menu.png', label: 'Izakaya menu, photographed in Shinjuku' },
    kitchen: {
      fryer: {
        shared: true,
        carries: ['wheat', 'shellfish', 'peanut', 'soy', 'egg'],
        note: {
          en: 'One fryer at the counter fries karaage, tempura and spring rolls — all battered, and the oil is not changed between them.',
          ko: '카운터 튀김기는 가라아게·덴푸라·춘권을 한 기름으로 튀기며, 사이에 기름을 교체하지 않습니다.'
        }
      },
      board: {
        shared: true,
        carries: ['fish', 'shellfish', 'mollusk'],
        note: {
          en: 'One cutting board for sashimi, squid and shrimp — wiped, not washed, between orders.',
          ko: '회·오징어·새우에 같은 도마를 쓰며, 주문 사이에 닦기만 합니다.'
        }
      },
      grill: {
        shared: true,
        carries: ['soy', 'wheat', 'sesame'],
        note: {
          en: 'The charcoal grill is brushed, not cleaned, and everything on it gets the same tare.',
          ko: '숯불 그릴은 털어내기만 하고, 모든 꼬치에 같은 타레를 바릅니다.'
        }
      },
      griddle: {
        shared: true,
        carries: ['wheat', 'egg', 'milk'],
        note: {
          en: 'Takoyaki and okonomiyaki share one teppan.',
          ko: '타코야키와 오코노미야키가 같은 철판을 씁니다.'
        }
      }
    },
    dishes: [
      {
        id: 'tori-karaage',
        names: { en: 'Tori karaage (fried chicken)', local: '鶏の唐揚げ', ko: '닭 튀김(가라아게)' },
        aliases: ['唐揚げ', 'からあげ', 'karaage'],
        price: 680, priceText: '¥680',
        ingredients: ['chicken', 'soy sauce', 'ginger', 'garlic', 'potato starch', 'frying oil'],
        hidden: [
          { text: 'wheat flour in the batter', confidence: 0.65, why: { en: 'Most izakaya batters are potato starch cut with wheat flour so it clings.', ko: '대부분의 이자카야 튀김옷은 감자전분에 밀가루를 섞습니다.' } },
          { text: 'soy sauce in the marinade', confidence: 0.95, why: { en: 'The marinade is soy-based; it is never listed on the menu.', ko: '마리네이드는 간장 베이스이며 메뉴에는 표기되지 않습니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'ebi-mayo',
        names: { en: 'Ebi mayo (shrimp in mayo)', local: 'エビマヨ', ko: '새우 마요' },
        price: 780, priceText: '¥780',
        ingredients: ['shrimp', 'mayonnaise', 'ketchup', 'frying oil'],
        hidden: [
          { text: 'egg in the mayonnaise', confidence: 0.95, why: { en: 'Japanese mayonnaise is egg yolk and oil.', ko: '일본 마요네즈는 난황과 기름으로 만듭니다.' } },
          { text: 'wheat in the coating', confidence: 0.7, why: { en: 'The shrimp are dusted with flour before frying.', ko: '새우에 밀가루를 묻혀 튀깁니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'yakitori',
        names: { en: 'Yakitori (grilled chicken skewers)', local: '焼き鳥', ko: '야키토리' },
        price: 480, priceText: '¥480',
        ingredients: ['chicken', 'soy sauce', 'mirin', 'sugar'],
        hidden: [
          { text: 'wheat in the tare', confidence: 0.7, why: { en: 'Tare is built on soy sauce, which is brewed with wheat.', ko: '타레는 밀을 넣어 빚은 간장으로 만듭니다.' } }
        ],
        equipment: ['grill']
      },
      {
        id: 'hiyayakko',
        names: { en: 'Hiyayakko (chilled tofu)', local: '冷奴', ko: '냉두부' },
        price: 380, priceText: '¥380',
        ingredients: ['tofu', 'scallion', 'bonito dashi', 'soy sauce'],
        hidden: [
          { text: 'fish in the dashi', confidence: 0.85, why: { en: 'The cold tofu is dressed with a bonito-flake dashi.', ko: '가쓰오부시 다시로 간을 합니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'tempura',
        names: { en: 'Tempura moriawase (mixed tempura)', local: '天ぷら盛り合わせ', ko: '덴푸라 모둠' },
        aliases: ['天ぷら', 'てんぷら', 'tempura'],
        price: 980, priceText: '¥980',
        ingredients: ['shrimp', 'squid', 'eggplant', 'wheat flour', 'egg', 'frying oil'],
        hidden: [
          { text: 'egg in the batter', confidence: 0.95, why: { en: 'Tempura batter is flour, egg and ice water.', ko: '덴푸라 반죽은 밀가루·달걀·얼음물입니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'takoyaki',
        names: { en: 'Takoyaki (octopus balls)', local: 'たこ焼き', ko: '타코야키' },
        aliases: ['たこ焼', 'takoyaki'],
        price: 580, priceText: '¥580',
        ingredients: ['octopus', 'wheat flour', 'egg', 'dashi', 'takoyaki sauce', 'mayonnaise', 'bonito flakes'],
        hidden: [
          { text: 'milk powder in some batters', confidence: 0.35, why: { en: 'Some shops add milk powder for browning; ask before assuming it is dairy-free.', ko: '일부 가게는 갈색을 위해 분유를 넣습니다.' } }
        ],
        equipment: ['griddle']
      },
      {
        id: 'mentaiko',
        names: { en: 'Mentaiko (spicy pollock roe)', local: '明太子', ko: '명란' },
        price: 520, priceText: '¥520',
        ingredients: ['pollock roe', 'chili', 'sake', 'soy sauce'],
        hidden: [
          { text: 'fish in the roe itself', confidence: 0.95, why: { en: 'Mentaiko is cured fish roe.', ko: '명란은 절인 생선 알입니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'edamame',
        names: { en: 'Edamame', local: '枝豆', ko: '에다마메' },
        price: 380, priceText: '¥380',
        ingredients: ['edamame', 'salt'],
        hidden: [],
        equipment: []
      },
      {
        id: 'sashimi',
        names: { en: 'Sashimi moriawase', local: '刺身盛り合わせ', ko: '사시미 모둠' },
        price: 1280, priceText: '¥1,280',
        ingredients: ['tuna', 'salmon', 'squid', 'scallion', 'wasabi', 'soy sauce'],
        hidden: [
          { text: 'shrimp handled on the same board', confidence: 0.5, why: { en: 'The sashimi board is the same one the shrimp for tempura is broken down on.', ko: '사시미 도마는 덴푸라용 새우를 손질한 도마와 같습니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'gyoza',
        names: { en: 'Gyoza (pan-fried dumplings)', local: '餃子', ko: '군만두' },
        price: 480, priceText: '¥480',
        ingredients: ['pork', 'wheat flour', 'cabbage', 'garlic', 'sesame oil'],
        hidden: [
          { text: 'soy sauce in the filling', confidence: 0.8, why: { en: 'The pork filling is seasoned with soy sauce and sake.', ko: '돼지고기 소에 간장과 사케를 넣습니다.' } }
        ],
        equipment: ['griddle']
      },
      {
        id: 'shoyu-ramen',
        names: { en: 'Shoyu ramen', local: '醤油ラーメン', ko: '쇼유 라멘' },
        price: 880, priceText: '¥880',
        ingredients: ['wheat noodles', 'pork broth', 'soy sauce', 'egg', 'fish dashi', 'scallion'],
        hidden: [
          { text: 'egg (soft-boiled topping is standard)', confidence: 0.9, why: { en: 'A shoyu ramen arrives with a seasoned egg unless you ask otherwise.', ko: '쇼유 라멘에는 기본으로 반숙 계란이 올라갑니다.' } }
        ],
        equipment: []
      },
      {
        id: 'okonomiyaki',
        names: { en: 'Okonomiyaki', local: 'お好み焼き', ko: '오코노미야키' },
        price: 780, priceText: '¥780',
        ingredients: ['wheat flour', 'egg', 'cabbage', 'pork', 'okonomi sauce', 'mayonnaise', 'bonito flakes'],
        hidden: [
          { text: 'fish in the bonito flakes and dashi', confidence: 0.9, why: { en: 'Katsuobushi is shaved skipjack tuna.', ko: '가쓰오부시는 가다랑어를 얇게 썬 것입니다.' } }
        ],
        equipment: ['griddle']
      }
    ]
  },

  {
    id: 'barcelona-tapas',
    city: 'Barcelona',
    country: 'Spain',
    language: 'es-ES',
    currency: 'EUR',
    name: { en: 'Bar Callejón — Gràcia', local: 'Bar Callejón', ko: '바 까예혼 — 그라시아' },
    sample: { image: 'assets/samples/barcelona-tapas-menu.png', label: 'Tapas menu, chalkboard in Gràcia' },
    kitchen: {
      fryer: {
        shared: true,
        carries: ['wheat', 'milk', 'egg', 'mollusk', 'fish'],
        note: {
          en: 'The fryer does calamares, croquetas, boquerones and churros in the same sunflower oil all evening.',
          ko: '튀김기는 칼라마레스·크로케타·보케론·추로스를 같은 해바라기유로 저녁 내내 튀깁니다.'
        }
      },
      board: {
        shared: true,
        carries: ['fish', 'mollusk', 'wheat'],
        note: {
          en: 'One board for jamón, pan con tomate and the fried fish.',
          ko: '하몬·빵·튀김 생선에 같은 도마를 씁니다.'
        }
      },
      grill: {
        shared: true,
        carries: ['fish', 'sulfite'],
        note: { en: 'The plancha is used for fish and for the padrón peppers.', ko: '철판은 생선과 파드론 고추에 함께 씁니다.' }
      }
    },
    dishes: [
      {
        id: 'patatas-bravas',
        names: { en: 'Patatas bravas', local: 'Patatas bravas', ko: '파타타스 브라바스' },
        price: 6.5, priceText: '€6.50',
        ingredients: ['potato', 'tomato', 'olive oil', 'garlic', 'aioli'],
        hidden: [
          { text: 'egg in the aioli', confidence: 0.8, why: { en: 'House aioli in Barcelona is usually mayonnaise with garlic, so it carries egg.', ko: '바르셀로나의 아이올리는 보통 마요네즈에 마늘을 넣어 달걀이 들어갑니다.' } },
          { text: 'vinegar in the brava sauce', confidence: 0.3, why: { en: 'Some brava sauces use wine vinegar — a sulfite source for sensitive guests.', ko: '일부 브라바 소스는 와인 식초를 씁니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'gambas-ajillo',
        names: { en: 'Gambas al ajillo', local: 'Gambas al ajillo', ko: '감바스 알 아히요' },
        aliases: ['gambas', 'ajillo'],
        price: 9.0, priceText: '€9.00',
        ingredients: ['shrimp', 'garlic', 'olive oil', 'chili', 'parsley'],
        hidden: [],
        equipment: ['grill']
      },
      {
        id: 'pan-con-tomate',
        names: { en: 'Pan con tomate', local: 'Pan con tomate', ko: '빵과 토마토' },
        price: 4.5, priceText: '€4.50',
        ingredients: ['bread', 'tomato', 'olive oil', 'garlic'],
        hidden: [
          { text: 'sesame on some bakery loaves', confidence: 0.2, why: { en: 'Ask which loaf; the seeded one is a different bread.', ko: '어떤 빵인지 확인하세요. 참깨 빵은 다른 제품입니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'jamon',
        names: { en: 'Jamón ibérico', local: 'Jamón ibérico', ko: '하몬 이베리코' },
        aliases: ['jamon', 'iberico'],
        price: 14.0, priceText: '€14.00',
        ingredients: ['pork', 'salt'],
        hidden: [
          { text: 'sulfites in the cure', confidence: 0.3, why: { en: 'Cured hams can carry sulfite residues.', ko: '건조 숙성 햄에는 아황산염 잔류가 있을 수 있습니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'croquetas',
        names: { en: 'Croquetas de jamón', local: 'Croquetas de jamón', ko: '하몬 크로케타' },
        price: 7.0, priceText: '€7.00',
        ingredients: ['milk', 'wheat flour', 'butter', 'ham', 'breadcrumbs', 'egg'],
        hidden: [
          { text: 'egg in the breading', confidence: 0.55, why: { en: 'Croquetas are usually egg-washed before the breadcrumbs.', ko: '크로케타는 보통 달걀물을 입혀 빵가루를 묻힙니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'tortilla',
        names: { en: 'Tortilla española', local: 'Tortilla española', ko: '스페인식 오믈렛' },
        aliases: ['tortilla'],
        price: 5.5, priceText: '€5.50',
        ingredients: ['egg', 'potato', 'onion', 'olive oil'],
        hidden: [],
        equipment: []
      },
      {
        id: 'pulpo',
        names: { en: 'Pulpo a la gallega', local: 'Pulpo a la gallega', ko: '갈리시아 문어' },
        price: 16.0, priceText: '€16.00',
        ingredients: ['octopus', 'potato', 'paprika', 'olive oil', 'sea salt'],
        hidden: [],
        equipment: ['board']
      },
      {
        id: 'calamares',
        names: { en: 'Calamares a la romana', local: 'Calamares a la romana', ko: '칼라마레스' },
        aliases: ['calamares'],
        price: 8.5, priceText: '€8.50',
        ingredients: ['squid', 'wheat flour', 'olive oil', 'lemon'],
        hidden: [
          { text: 'milk solids in the fryer oil', confidence: 0.4, why: { en: 'Croquetas (milk) go into the same oil earlier in the evening.', ko: '같은 기름에 우유가 든 크로케타를 먼저 튀깁니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'albondigas',
        names: { en: 'Albóndigas', local: 'Albóndigas', ko: '알본디가스(미트볼)' },
        price: 6.0, priceText: '€6.00',
        ingredients: ['beef', 'pork', 'bread', 'egg', 'garlic', 'tomato'],
        hidden: [
          { text: 'milk soaked into the bread', confidence: 0.3, why: { en: 'Many kitchens soak the bread in milk to keep the meatball soft.', ko: '미트볼을 부드럽게 하려고 빵을 우유에 적시는 집이 많습니다.' } }
        ],
        equipment: []
      },
      {
        id: 'padron',
        names: { en: 'Pimientos de Padrón', local: 'Pimientos de Padrón', ko: '파드론 고추' },
        price: 4.0, priceText: '€4.00',
        ingredients: ['green pepper', 'olive oil', 'sea salt'],
        hidden: [],
        equipment: ['grill']
      },
      {
        id: 'churros',
        names: { en: 'Churros con chocolate', local: 'Churros con chocolate', ko: '추로스와 초콜릿' },
        price: 5.0, priceText: '€5.00',
        ingredients: ['wheat flour', 'milk', 'sugar', 'chocolate', 'cinnamon'],
        hidden: [
          { text: 'egg in some batters', confidence: 0.45, why: { en: 'The recipe varies by bar; ask whether the dough takes egg.', ko: '가게마다 반죽이 달라 달걀 여부를 확인해야 합니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'crema-catalana',
        names: { en: 'Crema catalana', local: 'Crema catalana', ko: '크레마 카탈라나' },
        aliases: ['crema'],
        price: 5.5, priceText: '€5.50',
        ingredients: ['milk', 'egg yolk', 'sugar', 'cinnamon', 'cornstarch'],
        hidden: [],
        equipment: []
      },
      {
        id: 'sangria',
        names: { en: 'Sangría', local: 'Sangría', ko: '상그리아' },
        price: 5.0, priceText: '€5.00',
        ingredients: ['red wine', 'orange', 'sugar', 'brandy'],
        hidden: [
          { text: 'sulfites in the wine', confidence: 0.9, why: { en: 'Wine carries sulfites; so does the brandy.', ko: '와인과 브랜디에는 아황산염이 들어 있습니다.' } }
        ],
        equipment: []
      }
    ]
  },

  {
    id: 'bangkok-street',
    city: 'Bangkok',
    country: 'Thailand',
    language: 'th-TH',
    currency: 'THB',
    name: { en: 'Raan Jay Fai style street stall — Yaowarat', local: 'ร้านเจ๊ไฝ', ko: '방콕 야오와랏 노점' },
    sample: { image: 'assets/samples/bangkok-street-menu.png', label: 'Street stall menu board, Yaowarat' },
    kitchen: {
      fryer: {
        shared: true,
        carries: ['wheat', 'shellfish', 'peanut', 'fish'],
        note: {
          en: 'One wok and one fryer for the whole stall; the same oil fries spring rolls and shrimp cakes.',
          ko: '노점 하나에 웍과 튀김기가 하나뿐이며, 같은 기름으로 춘권과 새우 케이크를 튑니다.'
        }
      },
      wok: {
        shared: true,
        carries: ['peanut', 'fish', 'shellfish', 'egg'],
        note: {
          en: 'The wok is wiped between orders, not washed — the last pad thai leaves peanut in it.',
          ko: '웍은 주문 사이에 닦기만 하며, 직전 팟타이의 땅콩이 남습니다.'
        }
      },
      board: {
        shared: true,
        carries: ['shellfish', 'peanut', 'fish'],
        note: { en: 'One board for lime, chili, shrimp and the satay skewers.', ko: '라임·고추·새우·사테 꼬치에 같은 도마를 씁니다.' }
      }
    },
    dishes: [
      {
        id: 'pad-thai',
        names: { en: 'Pad Thai', local: 'ผัดไทย', ko: '팟타이' },
        price: 70, priceText: '฿70',
        ingredients: ['rice noodles', 'egg', 'tamarind', 'fish sauce', 'palm sugar', 'peanut', 'dried shrimp', 'bean sprouts', 'lime'],
        hidden: [
          { text: 'shrimp paste in the tamarind base', confidence: 0.6, why: { en: 'Many Bangkok stalls build the tamarind sauce with kapi (shrimp paste) for depth; it is never on the board.', ko: '방콕 노점은 타마린드 소스에 까피(새우 페이스트)를 넣어 감칠맛을 냅니다.' } }
        ],
        equipment: ['wok']
      },
      {
        id: 'som-tam',
        names: { en: 'Som tam (green papaya salad)', local: 'ส้มตำ', ko: '솜땀' },
        price: 50, priceText: '฿50',
        ingredients: ['green papaya', 'chili', 'lime', 'fish sauce', 'palm sugar', 'peanut', 'dried shrimp', 'garlic'],
        hidden: [],
        equipment: ['board']
      },
      {
        id: 'green-curry',
        names: { en: 'Green curry with chicken', local: 'แกงเขียวหวานไก่', ko: '그린 커리' },
        price: 80, priceText: '฿80',
        ingredients: ['coconut milk', 'green chili', 'shrimp paste', 'fish sauce', 'chicken', 'thai basil', 'eggplant'],
        hidden: [],
        equipment: []
      },
      {
        id: 'tom-yum-goong',
        names: { en: 'Tom yum goong', local: 'ต้มยำกุ้ง', ko: '똠얌꿍' },
        price: 90, priceText: '฿90',
        ingredients: ['shrimp', 'lemongrass', 'galangal', 'lime', 'fish sauce', 'chili', 'mushroom'],
        hidden: [],
        equipment: []
      },
      {
        id: 'satay-gai',
        names: { en: 'Satay gai (chicken satay)', local: 'สะเต๊ะไก่', ko: '사테 꼬치' },
        price: 60, priceText: '฿60',
        ingredients: ['chicken', 'turmeric', 'coconut milk', 'peanut sauce', 'cucumber'],
        hidden: [
          { text: 'fish sauce in the marinade', confidence: 0.5, why: { en: 'The marinade usually carries a splash of nam pla.', ko: '마리네이드에 보통 남플라를 조금 넣습니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'khao-pad',
        names: { en: 'Khao pad (fried rice)', local: 'ข้าวผัด', ko: '카오 팟' },
        price: 60, priceText: '฿60',
        ingredients: ['rice', 'egg', 'fish sauce', 'garlic', 'scallion', 'soy sauce'],
        hidden: [],
        equipment: ['wok']
      },
      {
        id: 'moo-ping',
        names: { en: 'Moo ping (grilled pork skewers)', local: 'หมูปิ้ง', ko: '무핑' },
        price: 40, priceText: '฿40',
        ingredients: ['pork', 'fish sauce', 'palm sugar', 'garlic', 'coriander', 'coconut milk'],
        hidden: [],
        equipment: ['grill']
      },
      {
        id: 'larb-gai',
        names: { en: 'Larb gai (minced chicken salad)', local: 'ลาบไก่', ko: '랍가이' },
        price: 60, priceText: '฿60',
        ingredients: ['minced chicken', 'fish sauce', 'lime', 'chili', 'toasted rice powder', 'mint'],
        hidden: [],
        equipment: ['board']
      },
      {
        id: 'por-pia-tod',
        names: { en: 'Por pia tod (spring rolls)', local: 'ปอเปี๊ยะทอด', ko: '춘권' },
        price: 50, priceText: '฿50',
        ingredients: ['spring roll wrapper', 'cabbage', 'glass noodles', 'pork', 'frying oil'],
        hidden: [
          { text: 'shrimp from the shared fryer', confidence: 0.45, why: { en: 'Shrimp cakes go into the same oil minutes before.', ko: '몇 분 전 같은 기름에 새우 케이크를 튀깁니다.' } }
        ],
        equipment: ['fryer']
      },
      {
        id: 'hoy-tod',
        names: { en: 'Hoy tod (mussel omelette)', local: 'หอยทอด', ko: '호이톳' },
        price: 80, priceText: '฿80',
        ingredients: ['mussel', 'egg', 'wheat flour', 'bean sprouts', 'frying oil'],
        hidden: [],
        equipment: ['fryer']
      },
      {
        id: 'khao-niao-mamuang',
        names: { en: 'Mango sticky rice', local: 'ข้าวเหนียวมะม่วง', ko: '망고 찹쌀밥' },
        price: 70, priceText: '฿70',
        ingredients: ['sticky rice', 'coconut milk', 'mango', 'sesame', 'sugar'],
        hidden: [
          { text: 'milk in some coconut sauces', confidence: 0.25, why: { en: 'Some stalls cut the coconut sauce with evaporated milk.', ko: '일부 노점은 코코넛 소스에 연유를 섞습니다.' } }
        ],
        equipment: []
      },
      {
        id: 'cha-yen',
        names: { en: 'Cha yen (Thai iced tea)', local: 'ชาเย็น', ko: '타이 아이스티' },
        price: 35, priceText: '฿35',
        ingredients: ['black tea', 'condensed milk', 'evaporated milk', 'sugar'],
        hidden: [],
        equipment: []
      }
    ]
  },

  {
    id: 'seoul-bunsik',
    city: 'Seoul',
    country: 'Korea',
    language: 'ko-KR',
    currency: 'KRW',
    name: { en: 'Bunsik shop — Gwangjang', local: '광장시장 분식', ko: '광장시장 분식' },
    sample: { image: 'assets/samples/seoul-bunsik-menu.png', label: 'Bunsik menu, Gwangjang market' },
    kitchen: {
      fryer: {
        shared: true,
        carries: ['wheat', 'shellfish', 'mollusk', 'egg'],
        note: {
          en: 'One fryer for twigim and hotteok; the oil is topped up, not changed.',
          ko: '튀김과 호떡을 한 기름으로 튀기며, 기름은 보충만 합니다.'
        }
      },
      board: {
        shared: true,
        carries: ['fish', 'wheat', 'sesame'],
        note: { en: 'One board for gimbap and fish cake.', ko: '김밥과 어묵에 같은 도마를 씁니다.' }
      },
      pot: {
        shared: true,
        carries: ['fish', 'shellfish', 'wheat', 'soy'],
        note: {
          en: 'Tteokbokki and eomuk share one anchovy-kelp broth.',
          ko: '떡볶이와 어묵이 같은 멸치·다시마 육수를 씁니다.'
        }
      }
    },
    dishes: [
      {
        id: 'tteokbokki',
        names: { en: 'Tteokbokki', local: '떡볶이', ko: '떡볶이' },
        price: 5000, priceText: '₩5,000',
        ingredients: ['rice cake', 'gochujang', 'fish cake', 'anchovy broth', 'scallion', 'sugar'],
        hidden: [
          { text: 'wheat and soy in the gochujang', confidence: 0.8, why: { en: 'Gochujang is fermented with wheat and soybeans.', ko: '고추장은 밀과 콩으로 담급니다.' } }
        ],
        equipment: ['pot']
      },
      {
        id: 'eomuk-tang',
        names: { en: 'Eomuk tang (fish cake soup)', local: '어묵탕', ko: '어묵탕' },
        price: 4000, priceText: '₩4,000',
        ingredients: ['fish cake', 'anchovy broth', 'radish', 'soy sauce', 'scallion'],
        hidden: [
          { text: 'wheat in the fish cake', confidence: 0.85, why: { en: 'Korean fish cake is bound with wheat flour.', ko: '어묵은 밀가루로 반죽합니다.' } }
        ],
        equipment: ['pot']
      },
      {
        id: 'twigim',
        names: { en: 'Twigim (assorted fritters)', local: '모둠튀김', ko: '모둠튀김' },
        aliases: ['튀김', '모둠 튀김'],
        price: 6000, priceText: '₩6,000',
        ingredients: ['squid', 'sweet potato', 'wheat flour', 'egg', 'frying oil'],
        hidden: [],
        equipment: ['fryer']
      },
      {
        id: 'gimbap',
        names: { en: 'Gimbap', local: '김밥', ko: '김밥' },
        price: 3500, priceText: '₩3,500',
        ingredients: ['rice', 'seaweed', 'egg', 'ham', 'pickled radish', 'carrot', 'sesame oil'],
        hidden: [
          { text: 'fish cake in the filling', confidence: 0.5, why: { en: 'Most Gwangjang gimbap includes a strip of fish cake.', ko: '광장시장 김밥에는 보통 어묵이 들어갑니다.' } }
        ],
        equipment: ['board']
      },
      {
        id: 'ramyeon',
        names: { en: 'Ramyeon', local: '라면', ko: '라면' },
        price: 4000, priceText: '₩4,000',
        ingredients: ['wheat noodles', 'beef broth', 'egg', 'scallion', 'soy sauce'],
        hidden: [
          { text: 'egg unless you ask for it without', confidence: 0.9, why: { en: 'The stall drops an egg in by default.', ko: '기본으로 계란을 넣습니다.' } }
        ],
        equipment: []
      },
      {
        id: 'jjajangmyeon',
        names: { en: 'Jjajangmyeon', local: '짜장면', ko: '짜장면' },
        price: 6000, priceText: '₩6,000',
        ingredients: ['wheat noodles', 'black bean sauce', 'pork', 'onion', 'potato', 'cucumber'],
        hidden: [
          { text: 'wheat in the noodles and the sauce', confidence: 0.9, why: { en: 'Chunjang is wheat-based and the noodles are wheat.', ko: '춘장과 면 모두 밀입니다.' } }
        ],
        equipment: []
      },
      {
        id: 'naengmyeon',
        names: { en: 'Mul naengmyeon', local: '물냉면', ko: '물냉면' },
        price: 7000, priceText: '₩7,000',
        ingredients: ['buckwheat noodles', 'beef broth', 'pear', 'egg', 'mustard', 'vinegar'],
        hidden: [
          { text: 'wheat blended into the noodles', confidence: 0.6, why: { en: 'Most naengmyeon noodles are a buckwheat–wheat blend.', ko: '대부분의 냉면면은 메밀과 밀을 섞습니다.' } }
        ],
        equipment: []
      },
      {
        id: 'kimchi-bokkeumbap',
        names: { en: 'Kimchi fried rice', local: '김치볶음밥', ko: '김치볶음밥' },
        price: 5000, priceText: '₩5,000',
        ingredients: ['rice', 'kimchi', 'egg', 'pork', 'gochujang', 'sesame oil'],
        hidden: [
          { text: 'shrimp jeotgal in the kimchi', confidence: 0.7, why: { en: 'Market kimchi is usually cured with salted shrimp.', ko: '시장 김치는 보통 새우젓으로 익힙니다.' } }
        ],
        equipment: []
      },
      {
        id: 'hotteok',
        names: { en: 'Hotteok (sweet pancake)', local: '호떡', ko: '호떡' },
        price: 2000, priceText: '₩2,000',
        ingredients: ['wheat flour', 'sugar', 'cinnamon', 'walnut', 'peanut', 'yeast'],
        hidden: [
          { text: 'milk powder in some doughs', confidence: 0.3, why: { en: 'Some vendors add milk powder for colour.', ko: '일부 가게는 색을 위해 분유를 넣습니다.' } }
        ],
        equipment: ['griddle']
      },
      {
        id: 'bungeoppang',
        names: { en: 'Bungeoppang (fish-shaped pastry)', local: '붕어빵', ko: '붕어빵' },
        price: 2000, priceText: '₩2,000',
        ingredients: ['wheat flour', 'red bean paste', 'sugar', 'butter'],
        hidden: [
          { text: 'milk in the batter', confidence: 0.4, why: { en: 'Many batters use milk instead of water.', ko: '많은 반죽이 물 대신 우유를 씁니다.' } }
        ],
        equipment: []
      }
    ]
  }
];

export const DEFAULT_VENUE = 'bangkok-street';

export function getVenue(id) {
  return VENUES.find((v) => v.id === id) || null;
}

export function allDishes() {
  return VENUES.flatMap((v) => v.dishes.map((d) => ({ ...d, venueId: v.id })));
}

/** Flat index of every dish name in every language, used to recognise OCR text. */
export function buildNameIndex() {
  const rows = [];
  for (const venue of VENUES) {
    for (const dish of venue.dishes) {
      const names = [dish.names.en, dish.names.local, dish.names.ko, ...(dish.aliases || [])].filter(Boolean);
      for (const name of names) {
        rows.push({ dish, venue, name: name.toLowerCase(), normalized: normalize(name) });
      }
    }
  }
  return rows;
}

/**
 * Strip spaces, punctuation, case and diacritics so CJK and Latin menu text compare
 * alike — OCR drops the accent on “Jamón” long before a human would.
 */
export function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Thai tone marks and vowel signs: OCR loses them constantly, and “ส้มตำ” and
    // “สัมตํา” are the same dish on a menu.
    .replace(/\u0e33/g, '\u0e4d\u0e32')
    .replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '')
    .toLowerCase()
    .replace(/[\s\u3000.,:;'"`·•\-–—()（）\[\]【】「」『』<>!_/\\|~^*+=€¥₩฿$%&]/g, '')
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
}
