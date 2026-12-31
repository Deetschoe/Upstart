/**
 * The shops of Valencia Street between 18th and 24th that are really there, and how their fronts
 * are drawn here.
 *
 * Which shop stands where is open data: OpenStreetMap, checked against San Francisco's register of
 * businesses. Everything else is ours. The colours, the awnings, the lettering and the pictures
 * over the pavement suit what a shop sells and copy no sign of anybody's, and the hours are the
 * usual ones of the trade.
 */

export type Goods =
  | 'bags' | 'bar' | 'bikes' | 'biryani' | 'books' | 'bread' | 'burritos' | 'cards' | 'cats'
  | 'chocolate' | 'clothes' | 'coffee' | 'curios' | 'curry' | 'dosa' | 'dumplings' | 'eyewear'
  | 'film' | 'hardware' | 'homeware' | 'icecream' | 'knives' | 'market' | 'music' | 'pirate' | 'pizza' | 'plants'
  | 'records' | 'sandwiches' | 'scent' | 'scoops' | 'shoes' | 'stage' | 'tacos' | 'tea' | 'zines'; // prettier-ignore

/** The hands the signs are lettered in: `lettering.ts`. */
export type Hand =
  'block' | 'brush' | 'condensed' | 'gilt' | 'grotesk' | 'inline' | 'round' | 'slab' | 'thin';

export interface Awning {
  readonly cut: 'slope' | 'scallop' | 'dome' | 'flat';
  readonly cloth: number;
  /** Every other strip of it. */
  readonly stripe?: number;
}

export interface Shop {
  readonly name: string;
  /** Its number in the street: the even ones are on the west side, and they grow to the south. */
  readonly at: number;
  readonly body: number;
  readonly trim: number;
  /** Under the windows. */
  readonly base: number;
  readonly awning: Awning | null;
  readonly sign: { readonly ink: number; readonly ground: number; readonly hand: Hand };
  /** Whether a little picture of what it sells hangs over the pavement. */
  readonly hangs: boolean;
  readonly goods: Goods;
  readonly door: 'left' | 'middle' | 'right';
  /** Minutes past midnight. Past 1440 is the small hours. */
  readonly open: number;
  readonly close: number;
  /** Opens a second time, for dinner, after shutting for the afternoon. */
  readonly again?: { readonly open: number; readonly close: number };
  /** A room of the game stands behind this front: its id among the cafés. */
  readonly room?:
    | 'arizmendi'
    | 'dumpling-story'
    | 'garden-creamery'
    | 'udupi-palace'
    | 'aditi'
    | 'ntr-biryani'
    | 'cafe-ethiopia';
  /** Two half-timbered gables on the wall over it. */
  readonly gables?: true;
}

const h = (hours: number): number => hours * 60;
type Rest = Partial<Pick<Shop, 'hangs' | 'room' | 'base' | 'gables'>> & {
  readonly again?: readonly [number, number];
};
const shop = (
  at: number,
  name: string,
  goods: Goods,
  [body, trim]: readonly [number, number],
  sign: readonly [ink: number, ground: number, hand: Hand],
  awning: Awning | null,
  door: Shop['door'],
  [open, close]: readonly [number, number],
  rest: Rest = {},
): Shop =>
  Object.freeze({
    name,
    at,
    goods,
    body,
    trim,
    base: rest.base ?? body,
    sign: Object.freeze({ ink: sign[0], ground: sign[1], hand: sign[2] }),
    awning,
    door,
    open: h(open),
    close: h(close),
    hangs: rest.hangs ?? true,
    ...(rest.again === undefined
      ? {}
      : { again: Object.freeze({ open: h(rest.again[0]), close: h(rest.again[1]) }) }),
    ...(rest.room === undefined ? {} : { room: rest.room }),
    ...(rest.gables === undefined ? {} : { gables: rest.gables }),
  });
const cloth = (cut: Awning['cut'], colour: number, stripe?: number): Awning =>
  Object.freeze({ cut, cloth: colour, ...(stripe === undefined ? {} : { stripe }) });

export const SHOPS: readonly Shop[] = Object.freeze([
  // West side, 18th to 24th.
  shop(694, 'Dumpling Story', 'dumplings', [0x2b2724, 0xb8332a], [0xffe9c2, 0xa92c25, 'brush'],
    null, 'middle', [11, 22], { room: 'dumpling-story' }),
  shop(696, 'Botanic Panic', 'plants', [0x24513d, 0xd9e4c8], [0xf4f1de, 0x24513d, 'round'],
    cloth('slope', 0xf0ead6, 0x5d8f63), 'left', [10, 19]),
  shop(714, 'Valencia Street Vintage', 'clothes', [0xd9622b, 0xf6e3c0], [0xf6e3c0, 0x5a2a4a, 'inline'],
    null, 'middle', [11, 20]),
  shop(740, 'Dandelion Chocolate', 'chocolate', [0xefe9dc, 0x5b3a26], [0x5b3a26, 0xefe9dc, 'thin'],
    cloth('flat', 0x5b3a26), 'middle', [10, 22]),
  shop(746, 'Craftsman and Wolves', 'bread', [0x2c2f33, 0xcf9a5b], [0xf3ede0, 0x2c2f33, 'condensed'],
    null, 'right', [8, 17]),
  shop(766, 'Bernal Cutlery', 'knives', [0x1f3f52, 0xd8c39a], [0xf5ecd6, 0x1f3f52, 'slab'],
    cloth('slope', 0xd8c39a), 'right', [10, 18]),
  shop(798, 'Veo Optics', 'eyewear', [0xf2f0ea, 0xe2553d], [0xe2553d, 0xf8f6f0, 'grotesk'],
    null, 'left', [11, 19]),
  shop(820, 'Fellow', 'coffee', [0x23262a, 0xe8e2d4], [0xf6f1e6, 0x23262a, 'grotesk'],
    null, 'middle', [9, 18]),
  shop(824, 'Paxton Gate', 'curios', [0x20352c, 0xc4a25a], [0xe7cf8d, 0x20352c, 'gilt'],
    null, 'middle', [11, 19]),
  shop(826, '826 Valencia', 'pirate', [0x4a2f22, 0xc7993f], [0xf0c968, 0x231c1a, 'gilt'],
    cloth('slope', 0x7b1f2b), 'middle', [12, 18]),
  shop(878, 'Cafe Ethiopia', 'coffee', [0x2f7a4b, 0xf0c445], [0xfbeec1, 0xb23a2c, 'round'],
    cloth('scallop', 0xf0c445, 0x2f7a4b), 'middle', [8, 20], { room: 'cafe-ethiopia' }),
  shop(888, 'Baggu', 'bags', [0xf4f3ef, 0x2a2a2a], [0x222222, 0xf4f3ef, 'grotesk'],
    null, 'right', [11, 19]),
  shop(890, 'Aldea Home', 'homeware', [0xe6b9a4, 0xfaf4ea], [0x7c3a2e, 0xfaf1e4, 'thin'],
    cloth('slope', 0xfaf1e4, 0xd98a6e), 'middle', [11, 19]),
  shop(900, 'Dog Eared Books', 'books', [0x2d5b7c, 0xf2c14b], [0xf7d36b, 0x24435c, 'slab'],
    cloth('slope', 0xf2c14b, 0x2d5b7c), 'right', [10, 21]),
  shop(904, 'Smitten Ice Cream', 'icecream', [0xbfe3e0, 0xffffff], [0xe0526e, 0xfffaf0, 'brush'],
    cloth('scallop', 0xfffaf0, 0xf08aa0), 'left', [12, 22]),
  shop(962, 'Ministry of Scent', 'scent', [0x3a2b4d, 0xcaa65c], [0xe9cd86, 0x3a2b4d, 'gilt'],
    null, 'middle', [12, 18]),
  shop(968, 'Big Time Vintage', 'clothes', [0xe4b23a, 0x7a2f2a], [0xfff2cf, 0xa3362c, 'block'],
    cloth('slope', 0xa3362c), 'left', [11, 20]),
  shop(974, 'Loló', 'tacos', [0x1f7f86, 0xf3e3c2], [0xffe7b0, 0x15565c, 'brush'],
    null, 'middle', [16, 23], { gables: true }),
  shop(992, "Artists' Television Access", 'film', [0x17181b, 0x4a4d55], [0xf4f4f0, 0x17181b, 'condensed'],
    null, 'right', [19, 24]),
  shop(1026, 'Ritual Coffee Roasters', 'coffee', [0xc6352e, 0xf6efe2], [0xffffff, 0xc6352e, 'grotesk'],
    null, 'left', [7, 19]),
  shop(1062, 'The Marsh', 'stage', [0x5a1d2c, 0xd6a24a], [0xffdf8f, 0x3b121d, 'inline'],
    cloth('flat', 0x3b121d), 'middle', [18, 23]),
  shop(1142, 'NTR Biryani', 'biryani', [0x24201e, 0xf4c430], [0x24201e, 0xf4c430, 'block'],
    cloth('flat', 0xb8281f), 'middle', [11.5, 14.5], { base: 0xb8281f, again: [17, 22], room: 'ntr-biryani' }),
  shop(1146, 'U-Save Plumbing and Hardware', 'hardware', [0xf0d14a, 0x1d3f86], [0xffffff, 0x1d3f86, 'block'],
    null, 'middle', [8, 18]),
  shop(1186, 'Ceré Tea', 'tea', [0xdce6cf, 0x51684b], [0x3e5539, 0xf4f3e6, 'thin'],
    cloth('dome', 0x51684b), 'left', [11, 20]),
  shop(1210, 'Buffalo Exchange', 'clothes', [0x2a8f8b, 0xf5e6c8], [0x26211e, 0xf3c64f, 'slab'],
    cloth('slope', 0xe06a3a), 'middle', [11, 19]),
  shop(1266, 'KitTea Cat Lounge', 'cats', [0xf6d9dc, 0x6b4a52], [0x6b3a48, 0xfdf3ee, 'round'],
    cloth('scallop', 0xfdf3ee, 0xe9a3ae), 'right', [11, 20]),
  shop(1268, 'Arizmendi Bakery', 'bread', [0x2f6b4a, 0xb93a2b], [0xfff4d8, 0x2f6b4a, 'round'],
    null, 'middle', [7, 19], { room: 'arizmendi' }),
  // East side.
  shop(699, 'Taqueria El Buen Sabor', 'burritos', [0xf2b632, 0x2f7f4f], [0xfff3c4, 0xc23b2c, 'brush'],
    cloth('slope', 0x2f7f4f, 0xf5efdc), 'right', [10, 22]),
  shop(741, 'Tacolicious', 'tacos', [0xf1ede2, 0xd1432f], [0xffffff, 0xd1432f, 'block'],
    cloth('flat', 0x2b2a28), 'left', [12, 23]),
  shop(777, 'The Chapel', 'music', [0x5c2230, 0xe5d2a2], [0xf4dfae, 0x2b1218, 'gilt'],
    null, 'middle', [17, 25]),
  shop(803, 'Serendipity', 'cards', [0x7a6cc0, 0xfaf0d8], [0xfff4dc, 0x55489a, 'round'],
    cloth('scallop', 0xfaf0d8, 0x7a6cc0), 'right', [11, 19]),
  shop(877, 'Nice Kicks', 'shoes', [0xe9e9e6, 0x1b1c1f], [0xf8f8f5, 0x1b1c1f, 'block'],
    null, 'left', [11, 19]),
  shop(951, 'Hila', 'icecream', [0xf7e8c9, 0xef7f52], [0xef6a3c, 0xfff6e2, 'round'],
    cloth('scallop', 0xef7f52, 0xfff6e2), 'middle', [12, 22]),
  shop(983, 'Mission Picnic', 'sandwiches', [0xf5f1e4, 0xc53b35], [0xc53b35, 0xf8f2de, 'brush'],
    cloth('slope', 0xc53b35, 0xfaf5e8), 'right', [11, 21]),
  shop(999, 'Valencia Whole Foods', 'market', [0x3f7d44, 0xf6ecc9], [0xfdf5d6, 0x3f7d44, 'slab'],
    cloth('slope', 0x3f7d44), 'left', [8, 21]),
  // Three Indian kitchens, and no two alike: dosas, curries, and biryani by the pot.
  shop(1007, 'Udupi Palace', 'dosa', [0xec9a2a, 0x7a2531], [0xffefc2, 0x2c6b3b, 'round'],
    null, 'middle', [9, 21], { base: 0x7a2531, room: 'udupi-palace' }),
  shop(1031, 'The New Wheel', 'bikes', [0x20425f, 0xf2efe6], [0x20425f, 0xf4f1e8, 'grotesk'],
    null, 'right', [11, 18]),
  shop(1055, 'Stranded Records', 'records', [0x1c1d22, 0xf0a32c], [0xf0a32c, 0x1c1d22, 'inline'],
    null, 'left', [11, 20]),
  shop(1077, 'Valencia Cyclery', 'bikes', [0xb83a2a, 0xf4ecd9], [0xf9f0da, 0x1f4e8a, 'block'],
    cloth('slope', 0x1f4e8a, 0xf4ecd9), 'middle', [10, 18]),
  shop(1101, 'Aditi Indian Cuisine', 'curry', [0x6a1f4e, 0xe0ae52], [0xffdc90, 0x4a1238, 'gilt'],
    cloth('dome', 0x1f7a80, 0xe0ae52), 'middle', [11.5, 14.5], { again: [17, 22], room: 'aditi' }),
  shop(1109, 'Radio Habana', 'bar', [0xc2453a, 0xf0c35a], [0xffe3a1, 0x1d5b6b, 'brush'],
    null, 'left', [17, 26]),
  shop(1173, 'Needles and Pens', 'zines', [0xf0ece0, 0x26262b], [0x26262b, 0xf3e06a, 'condensed'],
    null, 'right', [12, 19]),
  shop(1199, 'Beretta', 'pizza', [0x2a2522, 0xc9a36a], [0xf5e7ca, 0x2a2522, 'thin'],
    cloth('flat', 0x3a2f29), 'middle', [16, 25]),
  shop(1299, 'Valencia Farmers Market', 'market', [0xe7742f, 0xfaf0d0], [0xffffff, 0x2f7d3f, 'block'],
    cloth('slope', 0xfaf0d0, 0x2f7d3f), 'left', [8, 22]),
]); // prettier-ignore

/**
 * One short block east of Valencia, on the corner of 20th and Lexington, and the reason most
 * people turn that corner. Its number is of 20th Street, so it is no part of the row, and it never
 * shuts: there has yet to be an hour without a line.
 */
export const CREAMERY: Shop = shop(
  3566, 'Garden Creamery', 'scoops', [0xe04b60, 0xfff1de], [0xd8344e, 0xfff4e4, 'brush'],
  null, 'middle', [0, 24], { room: 'garden-creamery', base: 0xc93a51 },
); // prettier-ignore

/** After two even the bars are shut. */
export function isOpen({ open, close, again }: Shop, minutes: number): boolean {
  if (again !== undefined && minutes >= again.open && minutes < again.close) return true;
  return (minutes >= open && minutes < close) || minutes + 1440 < close;
}
