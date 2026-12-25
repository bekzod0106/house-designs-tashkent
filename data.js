// Variant texts follow docs/BRIEF.md; ids and paths follow docs/TOUR_CONTRACT.md.
export const VARIANTS = [
  { id: 'A', scheme: 'S1', name: 'Парижский известняк', line: 'Тёплый молочный известняк, рустованный первый этаж, кованые французские балконы и балюстрада.' },
  { id: 'B', scheme: 'S3', name: 'Современная неоклассика', line: 'Молочная штукатурка, тонкие плоские пилястры и портал из бежевого камня.' },
  { id: 'C', scheme: 'S1', name: 'Палладианский портик', line: 'Сливочный травертин, двухэтажный портик с фронтоном и коричневатая черепица.' },
  { id: 'D', scheme: 'S1', name: 'Кремовый особняк', line: 'Кремовый камень цвета шампань, пилястры на два этажа, арочный портал и балюстрада по карнизу.' },
  { id: 'E', scheme: 'S1', name: 'Мансарда Османа', line: 'Известняк цвета слоновой кости, сплошной кованый балкон и светло-серая мансарда.' },
  { id: 'F', scheme: 'S2', name: 'Травертиновая арка', line: 'Медовый травертин, двухэтажная арка над входом, кованые балконы и серо-коричневая черепица.' },
  { id: 'G', scheme: 'S2', name: 'Колоннада с балконом', line: 'Кремовый травертин, четыре колонны несут балкон с балюстрадой, арочные окна и тёмный гранитный цоколь.' },
  { id: 'H', scheme: 'S3', name: 'Пилястры и бронза', line: 'Тёплые плиты травертина, пилястры на два этажа, высокие окна с бронзой и подсветка карниза.' },
  { id: 'I', scheme: 'S2', name: 'Восточная неоклассика', line: 'Газганский мрамор и резной ганч, айван с деревянными колоннами и резная дверь.' },
  { id: 'J', scheme: 'S3', name: 'Ар-деко классика', line: 'Ванильный травертин, ступенчатый парапет, бронзовые панели и портал из медового мрамора.' },
];

export const SCHEMES = { S1: 'Светлая', S2: 'Тёплая', S3: 'Графитовая' };

// Finishes of the 3D furniture per scheme, after PALETTES in blender/interior.py
// (the floor tones are matched to the photos, not to the texture tints).
const finishes = (floor, p) => ({
  oak0: floor[0], oak1: floor[1], oak2: floor[2], oak3: floor[3], walnut: p.walnut, trim: p.trim, ivory: p.cabinet,
  greige: p.greige, green: p.accent, wall: p.wall, linen: p.linen, boucle: p.boucle, velvet: p.velvet,
  velvet_green: p.velvetAccent, velvet_taupe: p.velvetTwo, drape: p.drape, rug: p.rug[0], rug_dark: p.rug[1], pot: p.pot,
});
export const INTERIOR_TINTS = {
  S1: finishes(['#c6996a', '#bd8f62', '#cea273', '#c19466'], {
    walnut: '#8a6a4c', trim: '#efeae0', cabinet: '#e9e3d7', greige: '#cfc5b4', accent: '#1f3a30', wall: '#e4ddd0',
    linen: '#ddd4c4', boucle: '#d8cfbf', velvet: '#b6a58c', velvetAccent: '#1e4033', velvetTwo: '#8d7c66',
    drape: '#c9bca6', rug: ['#cfc6b6', '#9c8d76'], pot: '#d9d2c4',
  }),
  S2: finishes(['#a9714a', '#9f6942', '#b27a52', '#a46d46'], {
    walnut: '#8f5a38', trim: '#eee0ca', cabinet: '#e6d4b8', greige: '#c4a988', accent: '#1d5257', wall: '#d9c4a5',
    linen: '#e0ccb0', boucle: '#d9c1a2', velvet: '#a8552f', velvetAccent: '#155a60', velvetTwo: '#9a4526',
    drape: '#a9633f', rug: ['#c4a283', '#8a4a30'], pot: '#a4552f',
  }),
  S3: finishes(['#80695a', '#776052', '#8a7262', '#7b6455'], {
    walnut: '#5a4636', trim: '#d5cfc4', cabinet: '#c3bcb0', greige: '#8f887d', accent: '#2c2f33', wall: '#b9b2a7',
    linen: '#bdb5a8', boucle: '#aaa297', velvet: '#5d5a57', velvetAccent: '#3a3f46', velvetTwo: '#7d6a4c',
    drape: '#6f6a63', rug: ['#8d877e', '#5a5653'], pot: '#4a4b50',
  }),
};

export const SHOTS = [
  { id: 'hero', name: 'Фасад', alt: 'фасад с улицы со снятой передней стеной двора, вечерний свет' },
  { id: 'dusk', name: 'Сумерки', alt: 'фасад с включённым светом после заката' },
  { id: 'aerial', name: 'С высоты', alt: 'вид на участок и дом сверху' },
  { id: 'street', name: 'С улицы', alt: 'вид с дальнего тротуара, двор закрыт глухой стеной' },
];

export const PROPOSAL = 'Предложение, нет в исходном плане';

export const FLOORS = [
  { id: 'basement', tab: 'Подвал', name: 'Подвал' },
  { id: '1', tab: '1 этаж', name: '1 этаж' },
  { id: '2', tab: '2 этаж', name: '2 этаж' },
  { id: 'yard', tab: 'Двор', name: 'Двор' },
];

// [id, floor, name, key in spec/house.json (room, or site zones joined by "+")]
export const ROOMS = [
  ['y_front', 'yard', 'Парадный двор', 'front'],
  ['y_kitchen', 'yard', 'Летняя кухня', 'summer_kitchen'],
  ['y_carport', 'yard', 'Навес для машины', 'carport'],
  ['y_rear', 'yard', 'Задний дворик', 'rear_yard'],
  ['y_service', 'yard', 'Дворовый санузел и кладовая', 'yard_wc+yard_store'],
  ['f1_vestibule', '1', 'Тамбур-гардероб', 'vestibule'],
  ['f1_hall', '1', 'Холл с лестницей', 'hall'],
  ['f1_living', '1', 'Гостиная', 'living'],
  ['f1_dining', '1', 'Столовая', 'dining'],
  ['f1_kitchen', '1', 'Кухня', 'kitchen'],
  ['f1_guest', '1', 'Гостевая спальня', 'guest_bedroom'],
  ['f1_guest_bath', '1', 'Гостевой санузел', 'guest_bath'],
  ['f2_hall', '2', 'Холл второго этажа', 'hall'],
  ['f2_master', '2', 'Главная спальня', 'master'],
  ['f2_bath_left', '2', 'Левый санузел', 'bath_left'],
  ['f2_dressing', '2', 'Гардеробная', 'closet'],
  ['f2_bed2', '2', 'Спальня 2', 'bed2'],
  ['f2_bed3', '2', 'Спальня 3', 'bed3'],
  ['f2_bath_right', '2', 'Правый санузел', 'bath_right'],
  ['f2_laundry', '2', 'Прачечная', 'laundry'],
  ['b_hall', 'basement', 'Холл подвала', 'hall'],
  ['b_cinema', 'basement', 'Кинозал', 'cinema'],
  ['b_billiard', 'basement', 'Бильярдная', 'billiard'],
  ['b_gym', 'basement', 'Спортзал', 'gym'],
  ['b_spa', 'basement', 'Спа-санузел с сауной', 'spa'],
  ['b_cellar', 'basement', 'Погреб с кладовой', 'cellar'],
  ['b_technical', 'basement', 'Техническая', 'technical'],
].map(([id, floor, name, key]) => ({ id, floor, name, key }));

export const WAYPOINTS = {
  f1_stair: { floor: '1', name: 'Лестница, 1 этаж' },
  f2_stair: { floor: '2', name: 'Лестница, 2 этаж' },
  y_gate: { floor: 'yard', name: 'У калитки' },
};
