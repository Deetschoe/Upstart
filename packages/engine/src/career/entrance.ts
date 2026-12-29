/**
 * The way into a building from the street, made to be known for one from the far end of the block.
 *
 * The city is full of doors that are only painted on. What none of them has is depth and light:
 * a round roof out over the pavement, a sign across it, a lit room behind the glass and a mat
 * that runs out to whoever is coming. Those four are the same at every company, and only the
 * colour and the shape on the sign are its own. The player's home has them too, under a pointed
 * roof.
 */

import { DOOR_H, DOOR_W } from '../places/door-leaf.js';
import { beside, DOORSTEP_M, type WallFoot } from '../places/doors.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { ENAMEL_HEX } from './entrance-marks.js';
import { shapeOf, type SignName, type SignSpot } from './office-signs.js';

/** Metres, from the foot of the wall in the middle of the door. */
export const ENTRANCE = Object.freeze({
  width: 3.2,
  /** Nothing hangs lower than this. The tallest head in the game is at 2.1. */
  headroom: 2.6,
  /** The kerb is 2.4 out at the narrowest, and a bus has mirrors. */
  roofOut: 1.7,
  roofRise: 0.62,
  /** The edge of the roof, with the name on it. */
  edge: 0.42,
  sign: Object.freeze({ w: 1.5, from: 0.28, low: 3.8, thick: 0.16 }),
  /** Every wall with a door on it goes up at least this far. */
  top: 6.5,
  pot: Object.freeze({ along: 1.36, out: 0.66, radius: 0.21, tall: 0.42 }),
  /** How deep the doorstep is. The mat begins past it: under it, a mat on a slope lost its edge. */
  step: 0.54,
  mat: Object.freeze({ half: 0.95, from: 0.55, to: 2.14, thick: 0.025 }),
});
const NAME_M = 2.9;
const FRAME: Paint = Object.freeze({ hex: 0x2b3038 });
/** Under the door and down into the pavement, which is not level. */
const STONE = 0x9a978f;
const LEAVES = Object.freeze([0x3f7a4c, 0x4f8f52]);

/** Past the doorstep, where the city's own ground can be asked. */
export const PAST_STEP_M = DOORSTEP_M + 0.02;

/** The ground in front of one door, in world heights. */
export interface Pavement {
  /** Where the door stands: the highest bit under it, so that nothing of it is buried. */
  readonly doorY: number;
  /** What feet are on: the doorstep, the mat, or the pavement beside it. */
  landAt(alongM: number, outM: number): number;
  /** The pavement itself. */
  groundAt(alongM: number, outM: number): number;
  /** The top of the mat at a corner of it, by column across and row out. */
  matAt(column: number, row: number): number;
}

const MAT_COLUMNS = 4;
const MAT_ROWS = 6;
/** Looked at this many times closer than the mat is cut. */
const FINER = 2;

/**
 * The pavement as it is drawn, right up to the wall. The grid that is walked on has a roof in its
 * last square, so where nobody knows better it is the height just past the doorstep.
 *
 * Pavements have steps of up to ten centimetres in them, anywhere. So each corner of the mat is
 * as high as the highest thing around it: it bridges a step where a flat one would be cut by it.
 */
export function pavementOf(
  host: Pick<WorldHost, 'streetAt' | 'pavementAt'>,
  foot: WallFoot,
): Pavement {
  const { half, from, to, thick } = ENTRANCE.mat;
  const groundAt = (alongM: number, outM: number): number => {
    const past = beside(foot, alongM, PAST_STEP_M);
    const streetY = host.streetAt(past.x, past.z);
    const { x, z } = beside(foot, alongM, outM);
    return host.pavementAt?.(x, z, streetY) ?? streetY;
  };
  const wide = MAT_COLUMNS * FINER;
  const long = MAT_ROWS * FINER;
  const found = Array.from({ length: wide + 1 }, (_, i) =>
    Array.from({ length: long + 1 }, (_row, j) =>
      groundAt(-half + (i / wide) * 2 * half, from + (j / long) * (to - from)),
    ),
  );
  const tops = Array.from({ length: MAT_COLUMNS + 1 }, (_, column) =>
    Array.from({ length: MAT_ROWS + 1 }, (_row, row) => {
      const around = found
        .slice(Math.max(0, (column - 1) * FINER), (column + 1) * FINER + 1)
        .flatMap((line) => line.slice(Math.max(0, (row - 1) * FINER), (row + 1) * FINER + 1));
      return Math.max(...around) + thick;
    }),
  );
  const matAt = (column: number, row: number): number => tops[column]?.[row] ?? 0;
  const doorY = Math.max(...[-0.7, 0, 0.7].map((along) => groundAt(along, 0.5)));
  return {
    doorY,
    groundAt,
    matAt,
    landAt(alongM, outM): number {
      if (outM < from) return doorY;
      if (outM > to || Math.abs(alongM) > half) return groundAt(alongM, outM);
      const across = ((alongM + half) / (2 * half)) * MAT_COLUMNS;
      const down = ((outM - from) / (to - from)) * MAT_ROWS;
      const column = Math.min(MAT_COLUMNS - 1, Math.floor(across));
      const row = Math.min(MAT_ROWS - 1, Math.floor(down));
      const [u, v] = [across - column, down - row];
      const near = matAt(column, row) * (1 - u) + matAt(column + 1, row) * u;
      const far = matAt(column, row + 1) * (1 - u) + matAt(column + 1, row + 1) * u;
      return near * (1 - v) + far * v;
    },
  };
}

/** What is lit: nothing by day, the whole door by night, and only a moon while it is closed. */
export type DoorLight = 'day' | 'night' | 'closed';

const MOON_SIDES = 18;

/** A lit moon on the front of the roof: everybody has gone home, and it needs no words. */
function addMoon(b: PlaceBuilder): void {
  const { headroom, edge, roofOut, roofRise } = ENTRANCE;
  const middle = headroom + edge + roofRise * 0.47;
  const radius = roofRise * 0.34;
  const z = roofOut - 0.03;
  const around = (r: number, at: number, dx = 0, out = z): Point => {
    const angle = (at / MOON_SIDES) * Math.PI * 2;
    return [dx + Math.cos(angle) * r, middle + Math.sin(angle) * r, out];
  };
  // The shadow of the moon is the night around it, a little to the side and in front.
  const cut = { r: radius * 0.86, dx: radius * 0.42 };
  for (let i = 0; i < MOON_SIDES; i += 1) {
    b.triangle([0, middle, z], around(radius * 1.5, i), around(radius * 1.5, i + 1), {
      hex: 0x1d2a4d,
      glow: 1.2,
    });
    const on = z + 0.012;
    b.triangle([0, middle, on], around(radius, i, 0, on), around(radius, i + 1, 0, on), {
      hex: 0xffe9a8,
      glow: 2.8,
    });
    const over = z + 0.024;
    b.triangle(
      [cut.dx, middle, over],
      around(cut.r, i, cut.dx, over),
      around(cut.r, i + 1, cut.dx, over),
      { hex: 0x1d2a4d, glow: 1.2 },
    );
  }
}

function addRoof(b: PlaceBuilder, hex: number, light: DoorLight): void {
  const night = light === 'night';
  const { width, headroom, roofOut, roofRise, edge } = ENTRANCE;
  const half = width / 2 + 0.04;
  // Street lamps are far apart, and this is what the player is looking for.
  const cloth: Paint = night ? { hex, glow: 2 } : { hex };
  const trim: Paint = night ? { hex: ENAMEL_HEX, glow: 1.5 } : { hex: ENAMEL_HEX };
  const eaves = headroom + edge;
  b.quad(
    [-half, headroom, roofOut],
    [half, headroom, roofOut],
    [half, eaves, roofOut],
    [-half, eaves, roofOut],
    cloth,
  );
  for (const side of [-1, 1]) {
    const x = side * half;
    const [near, far] = side > 0 ? [roofOut, 0] : [0, roofOut];
    b.quad([x, headroom, near], [x, headroom, far], [x, eaves, far], [x, eaves, near], cloth);
    b.box(x, headroom, roofOut / 2, 0.05, 0.07, roofOut + 0.05, trim);
  }
  // The light over the door is in here. Seen from below only, so it costs nothing from afar.
  b.quad(
    [-half, headroom + 0.03, 0],
    [half, headroom + 0.03, 0],
    [half, headroom + 0.03, roofOut],
    [-half, headroom + 0.03, roofOut],
    light === 'closed' ? { hex: 0x4c4a48 } : { hex: 0xffe2a6, glow: night ? 2.8 : 1.5 },
  );

  const pieces = 10;
  const rim = (index: number, out: number, grow: number): Point => {
    const angle = Math.PI * (1 - index / pieces);
    return [Math.cos(angle) * (half + grow), eaves + Math.sin(angle) * (roofRise + grow), out];
  };
  const front = roofOut - 0.06;
  for (let i = 0; i < pieces; i += 1) {
    b.quad(rim(i, roofOut, 0), rim(i + 1, roofOut, 0), rim(i + 1, 0, 0), rim(i, 0, 0), cloth);
    b.triangle([0, eaves, front], rim(i + 1, front, 0), rim(i, front, 0), cloth);
    // A band along the front edge, which draws the shape against whatever wall is behind it.
    b.quad(
      rim(i, roofOut, -0.09),
      rim(i + 1, roofOut, -0.09),
      rim(i + 1, roofOut, 0.03),
      rim(i, roofOut, 0.03),
      trim,
    );
    b.quad(
      rim(i, roofOut, 0.03),
      rim(i + 1, roofOut, 0.03),
      rim(i + 1, roofOut - 0.1, 0.03),
      rim(i, roofOut - 0.1, 0.03),
      trim,
    );
  }
}

function addMat(b: PlaceBuilder, hex: number, ground: Pavement, night: boolean): void {
  const { half, from, to } = ENTRANCE.mat;
  const cloth: Paint = night ? { hex, glow: 2.2 } : { hex };
  const border: Paint = night ? { hex: ENAMEL_HEX, glow: 1.4 } : { hex: ENAMEL_HEX };
  /** `edge` moves the outermost corners in, onto the seam. */
  const at = (column: number, row: number, up: number, edge = 0): Point => {
    const x = -half + (column / MAT_COLUMNS) * 2 * half;
    const z = from + (row / MAT_ROWS) * (to - from);
    const inward = (step: number, last: number): number =>
      step === 0 ? edge : step === last ? -edge : 0;
    return [
      x + inward(column, MAT_COLUMNS),
      ground.matAt(column, row) - ground.doorY + up,
      z + inward(row, MAT_ROWS),
    ];
  };
  const seam = 0.11;
  for (let i = 0; i < MAT_COLUMNS; i += 1) {
    for (let j = 0; j < MAT_ROWS; j += 1) {
      b.quad(
        at(i, j + 1, 0, seam),
        at(i + 1, j + 1, 0, seam),
        at(i + 1, j, 0, seam),
        at(i, j, 0, seam),
        cloth,
      );
    }
  }
  // Once round it: the seam, and down to whatever the pavement does underneath.
  const round = [
    ...Array.from({ length: MAT_COLUMNS }, (_, i) => [i, MAT_ROWS, i + 1, MAT_ROWS] as const),
    ...Array.from({ length: MAT_ROWS }, (_, i) => {
      const j = MAT_ROWS - i;
      return [MAT_COLUMNS, j, MAT_COLUMNS, j - 1] as const;
    }),
    ...Array.from({ length: MAT_COLUMNS }, (_, i) => {
      const j = MAT_COLUMNS - i;
      return [j, 0, j - 1, 0] as const;
    }),
    ...Array.from({ length: MAT_ROWS }, (_, j) => [0, j, 0, j + 1] as const),
  ];
  for (const [i, j, k, l] of round) {
    b.quad(at(i, j, 0), at(k, l, 0), at(k, l, 0, seam), at(i, j, 0, seam), border);
    b.quad(at(i, j, -0.16), at(k, l, -0.16), at(k, l, 0), at(i, j, 0), border);
  }
}

function addPot(b: PlaceBuilder, x: number, groundY: number, hex: number): void {
  const { out, radius, tall } = ENTRANCE.pot;
  const sides = { sides: 7 };
  b.tin(
    x,
    groundY - 0.2,
    out,
    radius * 0.78,
    radius,
    tall + 0.2,
    { hex },
    { ...sides, top: { hex: 0x4a3a2c } },
  );
  const [low, high] = LEAVES;
  const leaf = groundY + tall;
  b.tin(x, leaf - 0.02, out, 0.03, 0.03, 0.24, { hex: 0x6b4a30 }, { sides: 4, top: null });
  // A clipped ball, in three bands.
  b.tin(
    x,
    leaf + 0.18,
    out,
    0.12,
    0.27,
    0.16,
    { hex: low ?? 0 },
    { ...sides, top: null, under: { hex: low ?? 0 } },
  );
  b.tin(x, leaf + 0.34, out, 0.27, 0.25, 0.16, { hex: high ?? 0 }, { ...sides, top: null });
  b.tin(x, leaf + 0.5, out, 0.25, 0.09, 0.14, { hex: high ?? 0 }, sides);
}

/** Everything but what is written, painted or hung, round the foot of the wall and facing +z. */
export function addEntrance(
  b: PlaceBuilder,
  how: {
    readonly hex: number;
    readonly light: DoorLight;
    readonly ground: Pavement;
  },
): void {
  const { hex, light, ground } = how;
  const night = light === 'night';
  const { width, headroom, sign, pot, step } = ENTRANCE;
  const half = width / 2;
  const jamb = DOOR_W / 2 + 0.07;
  for (const side of [-1, 1]) {
    const middle = side * ((half + jamb) / 2);
    b.box(
      side * (half - 0.09),
      -0.6,
      0.18,
      0.18,
      headroom + 0.6,
      0.36,
      night ? { hex, glow: 1.8 } : { hex },
    );
    b.box(side * jamb, 0, 0.12, 0.1, DOOR_H + 0.1, 0.24, FRAME);
    b.box(middle, 0, 0.12, half - jamb - 0.18, 0.34, 0.16, FRAME);
    addPot(
      b,
      side * pot.along,
      ground.groundAt(side * pot.along, pot.out) - ground.doorY,
      ENAMEL_HEX,
    );
  }
  b.box(0, DOOR_H - 0.03, 0.12, width - 0.3, headroom - DOOR_H + 0.06, 0.24, FRAME);
  b.box(0, -0.6, step / 2, width, 0.615, step, { hex: STONE });
  addRoof(b, hex, light);
  if (light === 'closed') addMoon(b);
  addMat(b, hex, ground, night);

  // The case of the sign across the pavement, and the two arms that carry it.
  const tall = sign.w / shapeOf('mark0');
  b.box(0, sign.low - 0.07, sign.from + sign.w / 2, sign.thick, tall + 0.14, sign.w + 0.14, FRAME);
  for (const y of [sign.low + 0.15, sign.low + tall - 0.21]) {
    b.box(0, y, sign.from / 2, 0.06, 0.06, sign.from, FRAME);
  }
}

/** Where the painted things go, seen from the foot of the wall: `z` is out from it. */
export function entranceSigns(name: SignName, mark: SignName): readonly SignSpot[] {
  const { headroom, roofOut, edge, sign, width } = ENTRANCE;
  const spot = { x: 0, yaw: 0 };
  const across = { name: mark, y: sign.low, z: sign.from + sign.w / 2, w: sign.w };
  return [
    { ...spot, name: 'inside', y: 0.02, z: 0.1, w: width - 0.2 },
    {
      ...spot,
      name,
      y: headroom + (edge - NAME_M / shapeOf(name)) / 2 + 0.02,
      z: roofOut + 0.012,
      w: NAME_M,
    },
    { ...across, x: sign.thick / 2 + 0.012, yaw: Math.PI / 2 },
    { ...across, x: -sign.thick / 2 - 0.012, yaw: -Math.PI / 2 },
  ];
}

/** The pots. Everything else is over people's heads or flat on the ground. */
export function entranceBlockers(foot: WallFoot, y: number): readonly Blocker[] {
  const { along, out, radius, tall } = ENTRANCE.pot;
  return [-1, 1].map((side) => {
    const { x, z } = beside(foot, side * along, out);
    return {
      minX: x - radius,
      maxX: x + radius,
      minZ: z - radius,
      maxZ: z + radius,
      maxY: y + tall,
    };
  });
}
