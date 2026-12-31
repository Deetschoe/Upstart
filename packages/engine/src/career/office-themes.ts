/**
 * What an office looks like because of what the company does. The template says how the floor is
 * laid out; this says which colours it has, what stands along the back wall, what hangs next to
 * the windows, what is on the screens and the desks, and who sits there.
 *
 * Only numbers and names: what each thing looks like is in `office-props.ts`, `office-art.ts` and
 * `office-desk.ts`.
 */

import type { CompanyRecord, CompanyTrade } from '@upstart/shared';
import { tradeOf } from '@upstart/shared';

import type { Gesture } from '../people/pose.js';
import type { PersonId } from '../people/cast-ids.js';
import type { ArtName } from './office-art.js';
import { BRANDS } from './office-brands.js';
import type { DeskItem } from './office-desk.js';
import { palette, type Palette } from './office-palette.js';
import type { PropName } from './office-props.js';
import type { OfficeLook } from './office-templates.js';

/** What is under the ceiling. */
export type Overhead = 'none' | 'strips' | 'flags' | 'planes' | 'clouds' | 'baskets' | 'bulbs';

export interface Theme {
  readonly palettes: readonly Palette[];
  /** The middle of the back wall, straight ahead of whoever comes in. One of them. */
  readonly heroes: readonly PropName[];
  /** Either side of it, and further out in a wide room. */
  readonly sides: readonly PropName[];
  /** Behind the sofas, facing the elevator. */
  readonly lounge: readonly PropName[];
  readonly art: readonly ArtName[];
  readonly screens: readonly ArtName[];
  readonly desk: readonly DeskItem[];
  readonly overhead: Overhead;
  /** Before anybody from the general staff. */
  readonly staff: readonly PersonId[];
  /** What somebody standing by the hero does with their hands. */
  readonly post: Gesture;
}

/** A company with a room of its own, on top of its trade's. */
export interface Brand extends Partial<Omit<Theme, 'palettes'>> {
  readonly palette: Palette;
  readonly look?: Partial<OfficeLook>;
}

/** Everything about one office that is not a number of its layout. */
export interface Style extends Omit<Theme, 'palettes' | 'heroes'> {
  readonly trade: CompanyTrade;
  readonly palette: Palette;
  readonly hero: PropName;
  readonly look: Partial<OfficeLook>;
  readonly isBrand: boolean;
}

const THEMES: Readonly<Record<CompanyTrade, Theme>> = Object.freeze({
  games: {
    palettes: [
      palette(0x7a5cf0, 0x35d0c0, 0x3a3558, 0x2a2546, 0x4a4660),
      palette(0xf0584e, 0xf0b83c, 0x4a3a46, 0x35283a, 0x5a4c50),
      palette(0x3fbf7a, 0xb45cf0, 0x2f4548, 0x22363c, 0x48565a),
    ],
    heroes: ['screen', 'arcade'],
    sides: ['arcade', 'trophies', 'beanbags', 'sofa'],
    lounge: ['trophies', 'beanbags'],
    art: ['game', 'podium', 'aim'],
    screens: ['game', 'aim', 'code'],
    desk: ['pad', 'can'],
    overhead: 'strips',
    staff: ['gamer1', 'gamer2', 'gamer3', 'gamer4'],
    post: 'look-up',
  },
  creative: {
    palettes: [
      palette(0xe8604c, 0x3f8f8a, 0xf6e9dc, 0xf2b8a0, 0xc99e74),
      palette(0x6a5ad0, 0xf0b83c, 0xf0ecf6, 0xc9bfe8, 0xb49a80),
      palette(0x2f8f6a, 0xe88fa8, 0xeef2e6, 0xb8d8c0, 0xcaa780),
    ],
    heroes: ['easels', 'backdrop', 'mosaic'],
    sides: ['easels', 'whiteboard', 'books', 'sofa'],
    lounge: ['easels', 'beanbags'],
    art: ['picture', 'pins', 'gears'],
    screens: ['picture', 'cards', 'page'],
    desk: ['swatches', 'mug'],
    overhead: 'bulbs',
    staff: ['maker1', 'maker2', 'maker3'],
    post: 'paint',
  },
  code: {
    palettes: [
      palette(0x3f7fd0, 0xf09a3c, 0xe6ebf2, 0x35425c, 0x868f9b),
      palette(0x2fa07a, 0xe8c04a, 0xe8efe9, 0x2c4a44, 0x7f8a86),
      palette(0x9a5fd0, 0x3fc0b0, 0xeeeaf2, 0x43385e, 0x8b8794),
      palette(0xd8623c, 0x4a8fa8, 0xf2ebe2, 0x4c3a38, 0x94897c),
    ],
    heroes: ['whiteboard', 'screen', 'racks'],
    sides: ['beanbags', 'whiteboard', 'booth', 'books', 'lockers'],
    lounge: ['books', 'beanbags', 'whiteboard'],
    art: ['branches', 'code', 'terminal'],
    screens: ['code', 'terminal', 'branches'],
    desk: ['duck', 'mug'],
    overhead: 'none',
    staff: ['coder1', 'coder2'],
    post: 'explain',
  },
  cloud: {
    palettes: [
      palette(0x2f8fe0, 0x5fe0c0, 0xdfe9f2, 0x24405f, 0x6f7f8f),
      palette(0xf08a3c, 0x4fa8e0, 0xf2ece4, 0x4a3c34, 0x857d74),
      palette(0x5f6fe0, 0xe0e4f0, 0xe4e6f2, 0x2e3260, 0x73788f),
    ],
    heroes: ['racks', 'lamps', 'screen'],
    sides: ['racks', 'booth', 'lockers'],
    lounge: ['books', 'beanbags'],
    art: ['nodes', 'terminal', 'chart'],
    screens: ['terminal', 'nodes', 'chart'],
    desk: ['cables', 'mug'],
    overhead: 'clouds',
    staff: ['coder1', 'coder2'],
    post: 'arms-crossed',
  },
  ai: {
    palettes: [
      palette(0x2f9f8f, 0xe0d8c4, 0xeef0ea, 0x24504c, 0x9aa09a),
      palette(0xc9764c, 0xf0dcc0, 0xf6efe4, 0x8a4a34, 0xb09a84),
      palette(0x6a6fd8, 0xe07ab0, 0xecebf4, 0x363a72, 0x8f8f9c),
      palette(0x4a90c8, 0xf0c04a, 0xe8eff4, 0x274a68, 0x8b959c),
    ],
    heroes: ['core', 'whiteboard', 'racks'],
    sides: ['whiteboard', 'greens', 'beanbags', 'books'],
    lounge: ['core', 'books', 'beanbags'],
    art: ['nodes', 'chart', 'stars'],
    screens: ['nodes', 'code', 'chart'],
    desk: ['cube', 'mug'],
    overhead: 'strips',
    staff: ['coder1', 'coder2'],
    post: 'explain',
  },
  data: {
    palettes: [
      palette(0xe05a3c, 0x3a4a6a, 0xf2ede6, 0x3a4a6a, 0x8f8a84),
      palette(0x2f9fb0, 0xf0b83c, 0xe6f0f0, 0x1f5a68, 0x84928f),
      palette(0x7f5fc8, 0x4fc08a, 0xeeebf4, 0x47387a, 0x8d8a96),
      palette(0x4f9a4a, 0xe8d04a, 0xeef2e6, 0x355a36, 0x8f9484),
    ],
    heroes: ['screen', 'watch', 'whiteboard'],
    sides: ['files', 'whiteboard', 'beanbags', 'booth'],
    lounge: ['files', 'beanbags'],
    art: ['chart', 'pie', 'nodes'],
    screens: ['chart', 'pie', 'terminal'],
    desk: ['papers', 'mug'],
    overhead: 'none',
    staff: ['coder1', 'broker2'],
    post: 'look-up',
  },
  security: {
    palettes: [
      palette(0x2f7fa8, 0xe0584e, 0xdde4ea, 0x27384c, 0x5f6a74),
      palette(0x4fa06a, 0xe8c04a, 0xe2e9e2, 0x2a4238, 0x66706a),
      palette(0x8a5ac0, 0x4fc0d0, 0xe6e2ec, 0x352a52, 0x6c6876),
    ],
    heroes: ['watch', 'vault'],
    sides: ['lockers', 'racks', 'booth', 'files'],
    lounge: ['lockers', 'aquarium'],
    art: ['shield', 'terminal', 'faces'],
    screens: ['shield', 'terminal', 'map'],
    desk: ['lock', 'mug'],
    overhead: 'none',
    staff: ['coder2', 'broker1'],
    post: 'arms-crossed',
  },
  money: {
    palettes: [
      palette(0x2f7a5a, 0xd9b25c, 0xeeece0, 0x1f4a3a, 0x6f6458),
      palette(0x35508a, 0xd8a24a, 0xe9ecf1, 0x24365e, 0x676d78),
      palette(0x8a3f4a, 0xe0c08a, 0xf2ebe4, 0x5a2a34, 0x7a6a60),
      palette(0x2f8f9f, 0xf08a5c, 0xe8f0f0, 0x1f5560, 0x7c8482),
    ],
    heroes: ['vault', 'screen', 'gong'],
    sides: ['files', 'gong', 'trophies', 'aquarium', 'booth'],
    lounge: ['aquarium', 'files', 'trophies'],
    art: ['ticker', 'chart', 'pie'],
    screens: ['ticker', 'chart', 'pie'],
    desk: ['calculator', 'papers'],
    overhead: 'none',
    staff: ['broker1', 'broker2'],
    post: 'phone',
  },
  health: {
    palettes: [
      palette(0x3fa89a, 0xf0a08a, 0xecf5f2, 0xa8dcd0, 0xc3c8bc),
      palette(0x5a8fd8, 0xf0c04a, 0xecf2f9, 0xb0cdf0, 0xb9bfc4),
      palette(0xe0708a, 0x5fb0a0, 0xf9eef0, 0xf2bcc6, 0xc9bdb4),
    ],
    heroes: ['aquarium', 'greens', 'treadmill'],
    sides: ['weights', 'treadmill', 'aquarium', 'lockers'],
    lounge: ['aquarium', 'weights'],
    art: ['pulse', 'cells', 'home'],
    screens: ['pulse', 'chart', 'chat'],
    desk: ['bottle', 'plant'],
    overhead: 'none',
    staff: ['athlete1', 'athlete2'],
    post: 'phone',
  },
  lab: {
    palettes: [
      palette(0x2f9f8a, 0xe8a04a, 0xeaf4f1, 0x9fd8cc, 0xc3cfcb),
      palette(0x5a78d0, 0xf07f6a, 0xebeff8, 0xb3c2ee, 0xbcc4cf),
      palette(0xc85a86, 0x5fb0c8, 0xf6edf1, 0xe6b4c8, 0xcfc4c6),
      palette(0x7f9f3a, 0x7a5fb8, 0xf1f4e6, 0xcadb9c, 0xc8cbb8),
      palette(0xe08a3c, 0x3f8fa0, 0xf7f0e6, 0xf2cf9f, 0xcfc6b6),
      palette(0x8a62c0, 0x5fbf8a, 0xf0ecf6, 0xcdb8ea, 0xc4c0cb),
      palette(0x3f9fd0, 0xd8c84a, 0xe9f3f8, 0xa8d6ee, 0xbccbd0),
    ],
    heroes: ['shelves', 'core', 'robot'],
    sides: ['shelves', 'whiteboard', 'lockers'],
    lounge: ['shelves', 'aquarium', 'books', 'lockers', 'greens'],
    art: ['cells', 'pulse', 'nodes', 'chart'],
    screens: ['cells', 'chart', 'pulse'],
    desk: ['bottle', 'papers'],
    overhead: 'none',
    staff: [],
    post: 'none',
  },
  robots: {
    palettes: [
      palette(0xf0a03c, 0x4a5a68, 0xe8e9e4, 0x5a646c, 0xa3a5a0),
      palette(0x2f9fb0, 0xf0683c, 0xe3ebec, 0x2f5560, 0x9aa3a4),
      palette(0xd84f3c, 0xe8d8b0, 0xeee8e0, 0x6a3a34, 0xa89f94),
    ],
    heroes: ['workbench', 'robot', 'container'],
    sides: ['robot', 'shelves', 'lockers'],
    lounge: ['robot', 'shelves'],
    art: ['gears', 'plan', 'code'],
    screens: ['gears', 'plan', 'code'],
    desk: ['parts', 'cables'],
    overhead: 'none',
    staff: ['builder2', 'coder1'],
    post: 'hands-on-hips',
  },
  sky: {
    palettes: [
      palette(0xe0683c, 0x4a7fc0, 0xe4e9f0, 0x1f2a4c, 0x8a919a),
      palette(0x3fa0d8, 0xf0c84a, 0xe6eef4, 0x1f4468, 0x89959c),
      palette(0x8a7ae0, 0xe8e4f4, 0xe6e4f0, 0x2a2452, 0x86849a),
    ],
    heroes: ['rocket', 'screen'],
    sides: ['whiteboard', 'shelves', 'solar'],
    lounge: ['rocket', 'books'],
    art: ['stars', 'flights', 'plan'],
    screens: ['stars', 'flights', 'chart'],
    desk: ['plane', 'mug'],
    overhead: 'planes',
    staff: ['builder2', 'coder2'],
    post: 'look-up',
  },
  building: {
    palettes: [
      palette(0xe8a02f, 0x3f6f9a, 0xf0ebe0, 0xd8b98a, 0xa39a8c),
      palette(0xb8563c, 0x4f7a5a, 0xf2e9e0, 0xc98f74, 0xa8917c),
      palette(0x3f7f8a, 0xe0b04a, 0xe9eeeb, 0x9fc0bc, 0x9c9c92),
    ],
    heroes: ['cityModel', 'timber'],
    sides: ['timber', 'files', 'lockers'],
    lounge: ['cityModel', 'files'],
    art: ['plan', 'home'],
    screens: ['plan', 'home', 'chart'],
    desk: ['hardhat', 'rolls'],
    overhead: 'none',
    staff: ['builder1', 'builder2'],
    post: 'hands-on-hips',
  },
  delivery: {
    palettes: [
      palette(0xe0603c, 0x2f5f8a, 0xeee9e2, 0x2f4a66, 0x938d84),
      palette(0x2f9a7a, 0xf0b03c, 0xe8efe9, 0x24584a, 0x8c918a),
      palette(0x4f6fd0, 0xf07f4a, 0xe9ebf3, 0x32406e, 0x8a8d98),
    ],
    heroes: ['container', 'parcels', 'screen'],
    sides: ['parcels', 'cargo', 'lockers'],
    lounge: ['cargo', 'parcels'],
    art: ['map', 'chart'],
    screens: ['map', 'cards', 'chart'],
    desk: ['parcel', 'papers'],
    overhead: 'none',
    staff: ['packer1', 'packer2'],
    post: 'carry',
  },
  travel: {
    palettes: [
      palette(0x2f8fa8, 0xf0a04a, 0xf0f1ea, 0x9fd0d4, 0xc0a07c),
      palette(0xe07050, 0x3f6f7a, 0xf7ede2, 0xf0b89a, 0xb99470),
      palette(0x5f8f4f, 0xe8c45a, 0xf0f2e6, 0xb6cfa0, 0xb39a76),
    ],
    heroes: ['departures', 'suitcases'],
    sides: ['suitcases', 'sofa', 'books'],
    lounge: ['suitcases', 'books'],
    art: ['flights', 'home', 'picture'],
    screens: ['flights', 'map', 'picture'],
    desk: ['globe', 'mug'],
    overhead: 'planes',
    staff: ['maker3', 'agent2'],
    post: 'lead',
  },
  food: {
    palettes: [
      palette(0x5f9a4a, 0xf08a3c, 0xf5f1e2, 0xbfd8a4, 0xc2a47e),
      palette(0xd8503c, 0xf0c85a, 0xf8eee0, 0xf0b49a, 0xb99878),
      palette(0x3f8f8a, 0xf0d08a, 0xf0f3ea, 0xa8d4cc, 0xbca688),
    ],
    heroes: ['kitchen', 'crates'],
    sides: ['crates', 'fridge', 'greens'],
    lounge: ['crates', 'fridge'],
    art: ['dish', 'chart'],
    screens: ['dish', 'chart', 'map'],
    desk: ['lunch', 'bottle'],
    overhead: 'baskets',
    staff: ['cook1', 'cook2'],
    post: 'hands-on-hips',
  },
  style: {
    palettes: [
      palette(0xc85a6a, 0x3a3f58, 0xf6ece8, 0xeec4c0, 0xc4a68a),
      palette(0x4a6a8a, 0xd8b088, 0xf0ede8, 0xb8c6d2, 0xb89c82),
      palette(0x8a7a3f, 0xc88a9a, 0xf3f0e4, 0xd6cb9c, 0xb7a384),
    ],
    heroes: ['mannequins', 'rail'],
    sides: ['rail', 'sewing'],
    lounge: ['rail', 'sewing'],
    art: ['shirt', 'pins'],
    screens: ['shirt', 'chart', 'picture'],
    desk: ['swatches', 'spool'],
    overhead: 'bulbs',
    staff: ['tailor1', 'tailor2'],
    post: 'phone',
  },
  energy: {
    palettes: [
      palette(0x4fb05a, 0xf0c83c, 0xecf3e8, 0x2f6a44, 0xa3a898),
      palette(0xf0a82f, 0x2f7fb0, 0xf6f0e0, 0x2f5a78, 0xa59f92),
      palette(0x2fa8b8, 0xf0e07a, 0xe8f3f3, 0x1f5f70, 0x9aa5a4),
    ],
    heroes: ['batteries', 'solar'],
    sides: ['greens', 'shelves', 'solar'],
    lounge: ['solar', 'greens'],
    art: ['bolt', 'chart', 'home'],
    screens: ['bolt', 'chart', 'map'],
    desk: ['bulb', 'plant'],
    overhead: 'bulbs',
    staff: ['builder1', 'coder2'],
    post: 'hands-on-hips',
  },
  learning: {
    palettes: [
      palette(0x5fb04a, 0xf0c03c, 0xf6f3e2, 0xc4e0a4, 0xc7a378),
      palette(0x3f8fd8, 0xf07a5a, 0xeef3f8, 0xb0d2f0, 0xbda184),
      palette(0xf0903c, 0x5a6fc0, 0xfaf0e2, 0xf6cd9c, 0xbf9c78),
      palette(0x9a5fc0, 0x5fc0a0, 0xf4eef8, 0xd8bfe8, 0xb8a08c),
    ],
    heroes: ['blackboard', 'books'],
    sides: ['books', 'beanbags', 'lockers', 'whiteboard'],
    lounge: ['books', 'beanbags'],
    art: ['lesson', 'faces', 'stars'],
    screens: ['lesson', 'cards', 'chat'],
    desk: ['books', 'apple'],
    overhead: 'flags',
    staff: ['teacher1', 'teacher2'],
    post: 'explain',
  },
  desk: {
    palettes: [
      palette(0x4a6fa8, 0xe8b04a, 0xeeefec, 0x9fb4d0, 0x948f86),
      palette(0xc0563f, 0x5f8f7a, 0xf4eee6, 0xe0a890, 0x9f8f7e),
      palette(0x3f8a6a, 0xf0c8a0, 0xeff2ea, 0x9fcab0, 0x969484),
      palette(0x7a5a9a, 0xe0a04a, 0xf1eef3, 0xc0aed2, 0x918c94),
    ],
    heroes: ['whiteboard', 'files', 'booth'],
    sides: ['files', 'booth', 'books', 'beanbags', 'lockers'],
    lounge: ['files', 'books', 'aquarium'],
    art: ['cards', 'page', 'pie'],
    screens: ['page', 'cards', 'chat'],
    desk: ['papers', 'mug'],
    overhead: 'none',
    staff: ['broker2', 'maker3'],
    post: 'explain',
  },
  sales: {
    palettes: [
      palette(0xf06a4a, 0x2f4a6a, 0xf7ece4, 0xf2ae94, 0x9c9288),
      palette(0x2f8fd0, 0xf0c03c, 0xeaf1f6, 0x9fcdec, 0x8e9499),
      palette(0xb84a8a, 0x4fb8a8, 0xf6ebf2, 0xe2a8cc, 0x9a8e94),
    ],
    heroes: ['gong', 'screen'],
    sides: ['trophies', 'booth', 'whiteboard'],
    lounge: ['trophies', 'gong'],
    art: ['podium', 'chart', 'faces'],
    screens: ['podium', 'chart', 'chat'],
    desk: ['headset', 'papers'],
    overhead: 'flags',
    staff: ['agent1', 'broker1'],
    post: 'phone',
  },
  support: {
    palettes: [
      palette(0x2f8f7a, 0xf0d08a, 0xeef4ee, 0x9fd4c0, 0xa39a8a),
      palette(0x5a6fd0, 0xf08a7a, 0xeeeff8, 0xb0b8ec, 0x9496a0),
    ],
    heroes: ['queue', 'aquarium'],
    sides: ['booth', 'beanbags', 'books'],
    lounge: ['aquarium', 'books'],
    art: ['chat', 'faces'],
    screens: ['chat', 'cards', 'faces'],
    desk: ['headset', 'plant'],
    overhead: 'none',
    staff: ['agent1', 'agent2'],
    post: 'phone',
  },
  hiring: {
    palettes: [
      palette(0x4f8fc0, 0xf0a04a, 0xeff3f4, 0xa8cce0, 0xa79c8e),
      palette(0xd86a5a, 0x4a7a6a, 0xf7eee8, 0xf0b8a8, 0xa99684),
      palette(0x6a9a4a, 0x7a5fa8, 0xf1f4e8, 0xc2d8a4, 0x9f9c88),
    ],
    heroes: ['chairs', 'whiteboard'],
    sides: ['booth', 'files', 'books'],
    lounge: ['files', 'books'],
    art: ['faces', 'cards'],
    screens: ['faces', 'page', 'chat'],
    desk: ['papers', 'plant'],
    overhead: 'none',
    staff: ['agent2', 'broker2'],
    post: 'explain',
  },
});

const turn = <T>(list: readonly T[], at: number): T => {
  const one = list[((at % list.length) + list.length) % list.length];
  if (one === undefined) throw new Error('a theme with nothing in it');
  return one;
};
const from = <T>(list: readonly T[], at: number): readonly T[] =>
  list.map((_, i) => turn(list, at + i));

/**
 * The style of one company. `neighbour` is its place among the companies of its building: the
 * next one of the same trade gets the next palette and the next thing on the back wall, so that
 * no elevator stops twice at the same room.
 */
export function styleOf(
  company: Pick<CompanyRecord, 'id' | 'industry' | 'template'>,
  neighbour: number,
): Style {
  const trade = tradeOf(company);
  const { palettes, heroes, ...theme } = THEMES[trade];
  const brand = BRANDS[company.id];
  const dealt = {
    ...theme,
    sides: from(theme.sides, neighbour),
    lounge: from(theme.lounge, neighbour),
    art: from(theme.art, neighbour),
  };
  if (brand === undefined) {
    return {
      ...dealt,
      trade,
      palette: turn(palettes, neighbour),
      // Off by one more every time the colours have been round.
      hero: turn(heroes, neighbour + Math.floor(neighbour / palettes.length)),
      look: {},
      isBrand: false,
    };
  }
  const { palette: own, look = {}, heroes: ownHeroes = heroes, ...rest } = brand;
  return {
    ...dealt,
    ...rest,
    trade,
    palette: own,
    hero: turn(ownHeroes, 0),
    look,
    isBrand: true,
  };
}

/** The colour a company has on its sign, in its lobby and over its street door. */
export const accentOf = (company: CompanyRecord, neighbour: number): string =>
  `#${styleOf(company, neighbour).palette.accent.toString(16).padStart(6, '0')}`;
