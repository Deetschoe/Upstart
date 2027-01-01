/**
 * The modelled buildings of the main street, redrawn with the city's own wall shader.
 *
 * Each arrives as a box with its whole front baked into a cell of a shared 1K atlas: 35 m of
 * shopfront in 512 pixels, seven centimetres to the texel, with no way to tell a window from the
 * wall round it once it is dark. They stand where the player starts, so the blurriest and only
 * unlit buildings in the city were the first ones anybody saw. This keeps the size and place of
 * each and hands its walls to `render/city-shader.ts`, which draws edges at the resolution of the
 * screen and lights the windows at night.
 *
 * The one thing a shader cannot draw is lettering, so the texture is now spent on nothing else:
 * one sheet holds every sign on the street at about a hundred pixels to the metre.
 */

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  SRGBColorSpace,
  type Box3,
  type Texture,
} from 'three';
import { forgetPainting } from '../render/let-go.js';
import { SURFACE } from './city-surface.js';

/** Who trades behind each front, left to right. The number is the building's OSM way. */
const TENANTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  '260359393': ['Pancho Villa', "Panchita's Pupuseria", "Manny's"],
  '260359361': ['Cyclops Tattoo'],
  '260359371': ['Taqueria La Cumbre'],
  '260359376': ['Muddy Waters'],
  '260359387': ['Curry Hyuga'],
  '260359363': ['Casanova Lounge'],
  '260359373': ['Sextant Coffee', 'Yummy Pizza'],
  '260359395': ['After Life Collective'],
  '260359391': ['Therapy Stores'],
  '260359369': ['Barberio', 'Stonemill Matcha'],
  '260359378': ['Self Edge', 'De Angelis'],
  '260359377': ['Thanh Tam II', 'Little Chihuahua', "Jake's Steaks"],
  '260361488': ['Dalva', 'Foodhall', 'Delirium'],
  '260361507': ['Limón'],
  '260361512': ['Raw Sugar Factory'],
  '260361497': ['Kiku Sushi'],
  '260361501': ['Blondies Bar'],
  '260361491': ['Puerto Allegre'],
  '260361502': ['Apna Chulha'],
  '260361504': ['West of Pecos'],
  '260361496': ['El Toro', 'Bao'],
});

/** What a shop's window shows. The numbers are the ones `cityRoom` in the shader tells apart. */
export const TRADE = Object.freeze({ shelves: 0, barber: 1, counter: 2, tables: 3 });

/** Anyone not listed here sells things off shelves. */
const TRADES: Readonly<Record<string, number>> = Object.freeze({
  Barberio: TRADE.barber,
  'Stonemill Matcha': TRADE.counter,
  'Sextant Coffee': TRADE.counter,
  'Muddy Waters': TRADE.counter,
  'Casanova Lounge': TRADE.counter,
  Dalva: TRADE.counter,
  Delirium: TRADE.counter,
  'Blondies Bar': TRADE.counter,
  'Pancho Villa': TRADE.tables,
  "Panchita's Pupuseria": TRADE.tables,
  'Taqueria La Cumbre': TRADE.tables,
  'Curry Hyuga': TRADE.tables,
  'Yummy Pizza': TRADE.tables,
  'De Angelis': TRADE.tables,
  'Thanh Tam II': TRADE.tables,
  'Little Chihuahua': TRADE.tables,
  "Jake's Steaks": TRADE.tables,
  Foodhall: TRADE.tables,
  Limón: TRADE.tables,
  'Kiku Sushi': TRADE.tables,
  'Puerto Allegre': TRADE.tables,
  'Apna Chulha': TRADE.tables,
  'West of Pecos': TRADE.tables,
  'El Toro': TRADE.tables,
  Bao: TRADE.tables,
});

/** The painted colours these buildings were authored in, in the order the seed picks them. */
const WALL_COLOURS: readonly number[] = Object.freeze([
  0xc9d3b8, 0xefe3c4, 0xb8c9d8, 0xe8d391, 0xd9b3a5, 0xcfd2ce, 0xb7d3c6, 0xe4c1a0,
]);
const ROOF_COLOUR = 0x85817a;
const BOARD_EDGE_COLOUR = 0x2a2622;

interface SignStyle {
  readonly board: string;
  readonly letters: string;
  readonly font: string;
}

const SIGN_STYLES: readonly SignStyle[] = Object.freeze([
  Object.freeze({ board: '#16323a', letters: '#f6ecd2', font: 'Georgia, serif' }),
  Object.freeze({ board: '#f2e7cd', letters: '#7a2320', font: 'Helvetica, Arial, sans-serif' }),
  Object.freeze({ board: '#5c1d22', letters: '#ffe3a6', font: 'Georgia, serif' }),
  Object.freeze({ board: '#23211f', letters: '#fbf3df', font: 'Helvetica, Arial, sans-serif' }),
  Object.freeze({ board: '#e7b93f', letters: '#2a211b', font: 'Helvetica, Arial, sans-serif' }),
  Object.freeze({ board: '#1f4d3d', letters: '#f4efdd', font: 'Georgia, serif' }),
]);

export const SIGN_SHEET_PX = 1024;
const SIGN_ROW_PX = 67;
const SIGN_FONT_PX = 46;
const SIGN_PADDING_PX = 22;
/** Clear of its neighbours by enough that the first few mip levels do not mix two boards. */
const SIGN_GAP_PX = 6;
/** A strip of plain white along the bottom, for every face whose colour is its vertices'. */
const WHITE_STRIP_PX = 10;

const SIGN_HEIGHT_M = 0.66;
const SIGN_DEPTH_M = 0.1;
/** Matches `cityWall` in the shader: the sign board sits over the awning it draws there. */
const SHOP_GROUND_M = 4.1;
const SIGN_BELOW_GROUND_FLOOR_M = 0.49;

export interface SignCell {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly style: number;
}

function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Lays every sign out on the sheet, each as wide as its own name.
 *
 * Widest first, each into the first row with room, which is what fits them all: in street order
 * the long names leave gaps nothing later fills.
 */
export function layOutSigns(measure: (text: string, style: number) => number): SignCell[] {
  const names = [...new Set(Object.values(TENANTS).flat())];
  const wanted = names
    .map((text) => {
      const style = hashText(text) % SIGN_STYLES.length;
      const width = Math.ceil(measure(text.toUpperCase(), style)) + SIGN_PADDING_PX * 2;
      return { text, style, width: Math.min(SIGN_SHEET_PX, width) };
    })
    .sort((left, right) => right.width - left.width);
  const rows: number[] = [];
  const available = Math.floor((SIGN_SHEET_PX - WHITE_STRIP_PX) / SIGN_ROW_PX);
  const cells: SignCell[] = [];
  for (const sign of wanted) {
    let row = rows.findIndex((used) => used + sign.width <= SIGN_SHEET_PX);
    if (row === -1) {
      if (rows.length >= available) {
        console.warn(`the sign sheet is full; "${sign.text}" gets no board`);
        continue;
      }
      row = rows.length;
      rows.push(0);
    }
    const x = rows[row] ?? 0;
    cells.push({ ...sign, x, y: row * SIGN_ROW_PX, height: SIGN_ROW_PX - SIGN_GAP_PX });
    rows[row] = x + sign.width + SIGN_GAP_PX;
  }
  return cells;
}

export interface SignSheet {
  readonly texture: Texture;
  readonly cells: ReadonlyMap<string, SignCell>;
}

function paintSignSheet(): SignSheet | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_SHEET_PX;
  canvas.height = SIGN_SHEET_PX;
  const context = canvas.getContext('2d');
  if (context === null) {
    return null;
  }
  const fontOf = (style: number): string =>
    `bold ${String(SIGN_FONT_PX)}px ${SIGN_STYLES[style]?.font ?? 'sans-serif'}`;
  const cells = layOutSigns((text, style) => {
    context.font = fontOf(style);
    return context.measureText(text).width;
  });

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIGN_SHEET_PX, SIGN_SHEET_PX);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const cell of cells) {
    const style = SIGN_STYLES[cell.style];
    if (style === undefined) {
      continue;
    }
    context.fillStyle = style.board;
    // The gap is painted too, so filtering at the edge finds more board and not white.
    context.fillRect(cell.x, cell.y, cell.width + SIGN_GAP_PX, SIGN_ROW_PX);
    context.strokeStyle = style.letters;
    context.lineWidth = 3;
    context.strokeRect(cell.x + 7, cell.y + 7, cell.width - 14, cell.height - 14);
    context.fillStyle = style.letters;
    context.font = fontOf(cell.style);
    context.fillText(
      cell.text.toUpperCase(),
      cell.x + cell.width / 2,
      cell.y + cell.height / 2 + 3,
      cell.width - SIGN_PADDING_PX,
    );
  }

  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  // Signs are read along the pavement, nearly edge on, where trilinear alone picks the mip for
  // the squeezed axis and blurs the other. Three clamps this to what the GPU has.
  texture.anisotropy = 16;
  forgetPainting(texture);
  return { texture, cells: new Map(cells.map((cell) => [cell.text, cell])) };
}

let sheet: SignSheet | null | undefined;

/** The one sheet, painted on first use. `null` where there is no canvas to paint on. */
export function signSheet(): SignSheet | null {
  sheet ??= paintSignSheet();
  return sheet;
}

type Corner = readonly [x: number, y: number, z: number];

/** Accumulates quads with every attribute the wall shader reads. */
class FacadeBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly uv: number[] = [];
  private readonly surfaceA: number[] = [];
  private readonly surfaceB: number[] = [];

  /** Corners run bottom left, bottom right, top right, top left, seen from outside. */
  quad(
    corners: readonly [Corner, Corner, Corner, Corner],
    normal: Corner,
    colour: Color,
    kind: number,
    seed: number,
    cell: SignCell | null,
    /** How long the wall is and how high its top. */
    metres: readonly [number, number] = [0, 0],
    /** The part of that length this quad covers, when it is not all of it, and who trades there. */
    [from, to, trade]: readonly [number, number, number] = [0, metres[0], 0],
  ): void {
    const [run, top] = metres;
    for (const index of [0, 1, 2, 0, 2, 3] as const) {
      const right = index === 1 || index === 2;
      const up = index > 1;
      this.position.push(...corners[index]);
      this.normal.push(...normal);
      this.colour.push(colour.r, colour.g, colour.b);
      this.surfaceA.push(right ? to : from, up ? top : 0, run, top);
      this.surfaceB.push(kind, seed, trade, 0);
      if (cell === null) {
        this.uv.push(0.5, 1 - WHITE_STRIP_PX / 2 / SIGN_SHEET_PX);
      } else {
        this.uv.push(
          (cell.x + (right ? cell.width : 0)) / SIGN_SHEET_PX,
          (cell.y + (up ? 0 : cell.height)) / SIGN_SHEET_PX,
        );
      }
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('surfaceA', new Float32BufferAttribute(this.surfaceA, 4));
    geometry.setAttribute('surfaceB', new Float32BufferAttribute(this.surfaceB, 4));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** The shader has five awning colours and picks by seed, as it picks which shops are shut. */
const AWNING_COLOURS = 5;
/** One shop in this many has closed for the night. */
const SHUT_EVERY = 6;
/** Which of the six: chosen so that the shops around the spawn are all open. */
const SHUT_TURN = 4;
const SEEDS = 9973;

/**
 * A seed that gives the street a turn of each awning colour, and most of its shops still open.
 *
 * Left to a hash, the two buildings facing the player's first step both came out red. The two
 * tests are the shader's own arithmetic (`r2` and `open` in `cityWall`).
 */
export function facadeSeed(way: string): number {
  const order = Object.keys(TENANTS).indexOf(way);
  const hash = hashText(way);
  // One further each row, or buildings five apart in the table, which includes three that all
  // stand in view of the spawn, would share a colour.
  const colour = (order + Math.floor(order / AWNING_COLOURS)) % AWNING_COLOURS;
  const trades = order % SHUT_EVERY !== SHUT_TURN;
  // 9973 is prime, so this visits every seed there is before it gives up.
  for (let attempt = 0; attempt < SEEDS; attempt += 1) {
    const seed = ((hash + attempt * 6151) % SEEDS) / SEEDS;
    const awning = Math.floor(((seed * 41.77) % 1) * AWNING_COLOURS);
    const open = (seed * 23) % 1 >= 0.25;
    if (order < 0 || (awning === colour && open === trades)) {
      return seed;
    }
  }
  return (hash % SEEDS) / SEEDS;
}

/**
 * How long one bay of a shopfront is: the shader's own arithmetic (`bay` in `cityWall`).
 *
 * Shops part company at a mullion. Anywhere else, half a table would stand beside half a chair.
 */
function bayLength(run: number, seed: number): number {
  const pitch = 2.7 + ((seed * 41.77) % 1) * 0.8;
  return run / Math.max(1, Math.floor(run / pitch + 0.25));
}

/**
 * Builds the building `modelId` names, filling `box`. Its front is the `+z` side.
 *
 * `cells` may be null, and then the building is the same without its sign boards.
 */
export function buildFacade(
  modelId: string,
  box: Box3,
  cells: ReadonlyMap<string, SignCell> | null,
): BufferGeometry {
  const way = modelId.replace(/\D/g, '');
  const hash = hashText(way);
  const seed = facadeSeed(way);
  const wall = new Color(WALL_COLOURS[hash % WALL_COLOURS.length]);
  const tenants = TENANTS[way] ?? [];
  const { min, max } = box;
  const width = max.x - min.x;
  const depth = max.z - min.z;
  const top = max.y - min.y;
  const builder = new FacadeBuilder();

  const wallQuad = (a: Corner, b: Corner, normal: Corner, run: number, kind: number): void => {
    builder.quad([a, b, [b[0], max.y, b[2]], [a[0], max.y, a[2]]], normal, wall, kind, seed, null, [
      run,
      top,
    ]);
  };
  const y = min.y;
  if (tenants.length === 0) {
    wallQuad([min.x, y, max.z], [max.x, y, max.z], [0, 0, 1], width, SURFACE.wallHome);
  }
  const bay = bayLength(width, seed);
  const mullion = (index: number): number =>
    Math.round((width * index) / tenants.length / bay) * bay;
  tenants.forEach((tenant, index) => {
    const from = mullion(index);
    const to = mullion(index + 1);
    const left = min.x + from;
    const right = min.x + to;
    builder.quad(
      [
        [left, y, max.z],
        [right, y, max.z],
        [right, max.y, max.z],
        [left, max.y, max.z],
      ],
      [0, 0, 1],
      wall,
      SURFACE.wallShop,
      seed,
      null,
      [width, top],
      [from, to, TRADES[tenant] ?? TRADE.shelves],
    );
  });
  wallQuad([max.x, y, max.z], [max.x, y, min.z], [1, 0, 0], depth, SURFACE.wallSide);
  wallQuad([max.x, y, min.z], [min.x, y, min.z], [0, 0, -1], width, SURFACE.wallSide);
  wallQuad([min.x, y, min.z], [min.x, y, max.z], [-1, 0, 0], depth, SURFACE.wallSide);
  builder.quad(
    [
      [min.x, max.y, max.z],
      [max.x, max.y, max.z],
      [max.x, max.y, min.z],
      [min.x, max.y, min.z],
    ],
    [0, 1, 0],
    new Color(ROOF_COLOUR),
    SURFACE.roof,
    seed,
    null,
  );

  const white = new Color(0xffffff);
  const edge = new Color(BOARD_EDGE_COLOUR);
  // The shader fits a low building with a lower ground floor, and the boards have to follow it.
  const groundFloor = Math.min(SHOP_GROUND_M, Math.max(2.2, top - Math.min(0.95, top * 0.2)));
  const centreY = y + groundFloor - SIGN_BELOW_GROUND_FLOOR_M;
  const share = width / Math.max(1, tenants.length);
  tenants.forEach((tenant, index) => {
    const cell = cells?.get(tenant);
    if (cell === undefined) {
      return;
    }
    const long = Math.min(share * 0.9, (SIGN_HEIGHT_M * cell.width) / cell.height);
    const tall = (long * cell.height) / cell.width;
    const x = min.x + share * (index + 0.5);
    const left = x - long / 2;
    const right = x + long / 2;
    const low = centreY - tall / 2;
    const high = centreY + tall / 2;
    const back = max.z;
    const face = back + SIGN_DEPTH_M;
    const board = (
      corners: readonly [Corner, Corner, Corner, Corner],
      normal: Corner,
      colour: Color,
      from: SignCell | null,
    ): void => {
      builder.quad(corners, normal, colour, SURFACE.sign, seed, from);
    };
    board(
      [
        [left, low, face],
        [right, low, face],
        [right, high, face],
        [left, high, face],
      ],
      [0, 0, 1],
      white,
      cell,
    );
    board(
      [
        [left, high, face],
        [right, high, face],
        [right, high, back],
        [left, high, back],
      ],
      [0, 1, 0],
      edge,
      null,
    );
    board(
      [
        [left, low, back],
        [right, low, back],
        [right, low, face],
        [left, low, face],
      ],
      [0, -1, 0],
      edge,
      null,
    );
    board(
      [
        [right, low, face],
        [right, low, back],
        [right, high, back],
        [right, high, face],
      ],
      [1, 0, 0],
      edge,
      null,
    );
    board(
      [
        [left, low, back],
        [left, low, face],
        [left, high, face],
        [left, high, back],
      ],
      [-1, 0, 0],
      edge,
      null,
    );
  });
  const geometry = builder.build();
  geometry.name = modelId;
  return geometry;
}
