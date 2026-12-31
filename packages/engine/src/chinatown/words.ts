/**
 * What is written over the shops of Chinatown. The shops are ours, with the kind of name such
 * shops have; the characters are the traditional ones, as they are on the real signs.
 */

/** What a shop shows in its window. The order is that of the pictures on the page. */
export const TRADES = Object.freeze([
  'tea',
  'herbs',
  'bakery',
  'roast',
  'grocer',
  'fish',
  'gifts',
  'gold',
  'china',
  'lanterns',
  'hair',
  'books',
  'noodles',
  'dining',
  'temple',
  'woks',
] as const);
export type Trade = (typeof TRADES)[number];

export interface Name {
  readonly zh: string;
  readonly en: string;
  readonly trade: Trade;
  readonly ground: number;
  readonly ink: number;
}

const RED = 0xb3261d;
const GOLD = 0xf6c945;
const GREEN = 0x14603f;
const CREAM = 0xf5ecd3;
const BLACK = 0x201a18;
const YELLOW = 0xf0b92b;
const BLUE = 0x1d3f7a;

const name = (zh: string, en: string, trade: Trade, ground: number, ink: number): Name =>
  Object.freeze({ zh, en, trade, ground, ink });

export const NAMES: readonly Name[] = Object.freeze([
  name('永盛茶莊', 'Wing Sing Tea Co.', 'tea', GREEN, GOLD),
  name('雲霧茶行', 'Cloud & Mist Teas', 'tea', BLACK, GOLD),
  name('百草堂', 'Hundred Herbs', 'herbs', RED, GOLD),
  name('參茸海味', 'Ginseng & Dried Seafood', 'herbs', YELLOW, RED),
  name('同安中藥行', 'Tung On Herb Co.', 'herbs', CREAM, GREEN),
  name('金輪餅家', 'Golden Wheel Bakery', 'bakery', YELLOW, RED),
  name('月圓餅店', 'Full Moon Bakery', 'bakery', CREAM, RED),
  name('明爐燒臘', 'Roast Duck & Pork', 'roast', RED, CREAM),
  name('順記燒臘', 'Shun Kee BBQ', 'roast', CREAM, RED),
  name('新昌超級市場', 'Sun Cheong Market', 'grocer', GREEN, CREAM),
  name('鮮果蔬菜', 'Fresh Fruit & Vegetables', 'grocer', YELLOW, GREEN),
  name('大豐市場', 'Big Harvest Market', 'grocer', RED, CREAM),
  name('萬利菜市', 'Man Lee Produce', 'grocer', CREAM, GREEN),
  name('生猛海鮮', 'Live Seafood', 'fish', BLUE, CREAM),
  name('海龍魚市', 'Sea Dragon Fish Market', 'fish', CREAM, BLUE),
  name('東方禮品', 'Far Away Gifts', 'gifts', RED, GOLD),
  name('龍鳳古玩', 'Dragon & Phoenix Curios', 'gifts', BLACK, GOLD),
  name('大減價', 'Everything Must Go Since 1987', 'gifts', YELLOW, RED),
  name('絲綢之家', 'House of Silk', 'gifts', RED, CREAM),
  name('福記珠寶金行', 'Fook Kee Jewelry', 'gold', RED, GOLD),
  name('玉器', 'Jade & Pearls', 'gold', GREEN, GOLD),
  name('青花瓷器', 'Blue & White Porcelain', 'china', CREAM, BLUE),
  name('景德瓷莊', 'Plates by the Pound', 'china', BLUE, CREAM),
  name('燈籠風箏', 'Lanterns & Kites', 'lanterns', RED, GOLD),
  name('美美髮型屋', 'Mei Mei Hair $12', 'hair', CREAM, RED),
  name('東風書局', 'East Wind Books', 'books', GREEN, CREAM),
  name('粥粉麵飯', 'Congee & Noodles', 'noodles', YELLOW, RED),
  name('雲吞麵家', 'Wonton Noodle House', 'noodles', RED, CREAM),
  name('翠園酒家', 'Jade Garden Restaurant', 'dining', GREEN, GOLD),
  name('金龍大酒樓', 'Golden Dragon Banquets', 'dining', RED, GOLD),
  name('點心茶樓', 'Dim Sum All Day', 'dining', CREAM, RED),
  name('同鄉會', 'Benevolent Association', 'temple', RED, GOLD),
  name('醒獅國術館', 'Lion Dance & Kung Fu', 'temple', YELLOW, RED),
  name('廚具五金', 'Woks & Cleavers', 'woks', BLUE, CREAM),
  name('針灸跌打', 'Acupuncture & Bone Setting', 'herbs', CREAM, RED),
]);

/** Signs that hang over the pavement, read from the top down. */
export interface Hanging {
  readonly zh: string;
  readonly en: string;
  readonly ground: number;
  readonly ink: number;
  readonly trades: readonly Trade[];
}
const hanging = (
  zh: string,
  en: string,
  ground: number,
  ink: number,
  ...trades: readonly Trade[]
): Hanging => Object.freeze({ zh, en, ground, ink, trades: Object.freeze(trades) });

export const HANGINGS: readonly Hanging[] = Object.freeze([
  hanging('名茶', 'TEA', GREEN, GOLD, 'tea'),
  hanging('茶莊', 'TEA', RED, GOLD, 'tea'),
  hanging('參茸', 'HERBS', CREAM, RED, 'herbs'),
  hanging('中藥', 'HERBS', RED, GOLD, 'herbs'),
  hanging('針灸', 'NEEDLES', CREAM, GREEN, 'herbs'),
  hanging('餅家', 'BAKERY', YELLOW, RED, 'bakery'),
  hanging('蛋撻', 'EGG TART', CREAM, RED, 'bakery'),
  hanging('燒鴨', 'DUCK', RED, YELLOW, 'roast'),
  hanging('燒臘', 'BBQ', YELLOW, RED, 'roast'),
  hanging('菜市', 'MARKET', GREEN, CREAM, 'grocer'),
  hanging('海鮮', 'FISH', BLUE, CREAM, 'fish'),
  hanging('禮品', 'GIFTS', RED, CREAM, 'gifts', 'lanterns'),
  hanging('古玩', 'CURIOS', BLACK, GOLD, 'gifts', 'china'),
  hanging('絲綢', 'SILK', YELLOW, RED, 'gifts'),
  hanging('珠寶', 'JEWELRY', RED, GOLD, 'gold'),
  hanging('瓷器', 'CHINA', BLUE, CREAM, 'china'),
  hanging('理髮', 'HAIR', CREAM, BLUE, 'hair'),
  hanging('書局', 'BOOKS', GREEN, CREAM, 'books'),
  hanging('麵家', 'NOODLES', YELLOW, RED, 'noodles'),
  hanging('酒家', 'RESTAURANT', RED, GOLD, 'dining'),
  hanging('雜碎', 'CHOP SUEY', GREEN, YELLOW, 'dining', 'noodles'),
  hanging('點心', 'DIM SUM', RED, CREAM, 'dining'),
  hanging('國術館', 'KUNG FU', BLACK, YELLOW, 'temple'),
  hanging('旅館', 'HOTEL', BLUE, YELLOW, 'temple', 'books'),
  hanging('廚具', 'WOKS', CREAM, BLACK, 'woks'),
]);

/** Over the gate, and over two doors that everybody knows. They read from right to left there. */
export const PLAQUES = Object.freeze({
  /** All under heaven is for the good of the people. */
  middle: '天下為公',
  /** Trust and peace. */
  west: '信義和平',
  /** Loyalty, filial piety, kindness and love. */
  east: '忠孝仁愛',
  temple: '天后古廟',
  bank: '廣東銀行',
  cookies: '幸運籤語餅',
});
