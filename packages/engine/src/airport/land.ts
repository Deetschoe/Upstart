/**
 * The shape of the ground from the city's edge to the airport.
 *
 * One grid of heights, 40 m apart, with every cell cut into two triangles the same way. What is
 * drawn and what is stood on both read those triangles, so they cannot disagree. Heights are
 * worked out when they are first asked for: most of the grid is hills nobody has driven to.
 *
 * Two finer grids sit at the top. The seam takes the model's own heights every 10 m along its
 * edge, and the joins lie on the model itself, under the first metres of our roads.
 */

import { reliefAt, reliefShare } from '../district/relief.js';
import { FOOT_Z } from '../outer/ground.js';

import { FOOTHILLS } from './foothills.js';
import { SEAM_HEIGHTS, SEAM_STEP, SEAM_X0 } from './edge.js';
import { hash2 } from './hash.js';

export { hash2 };

/** Where the model stops being solid and this begins. The model's own ground runs on to 1875. */
export const SEAM_Z = 1872;
export const CELL_M = 40;
export const GRID_X0 = -4000;
export const GRID_Z0 = SEAM_Z + CELL_M;
export const GRID_COLS = 240;
export const GRID_ROWS = 465;
export const LAND_MAX_X = GRID_X0 + GRID_COLS * CELL_M;
export const LAND_MAX_Z = GRID_Z0 + GRID_ROWS * CELL_M;

/** Shallow enough to stand in: the way out of the Bay is to walk back. */
export const SEA_FLOOR_Y = -1;
export const WATER_Y = -0.35;
/** Lower than this is the beach or the Bay, whatever the drawn shore says: nothing stands there. */
export const DRY_Y = 0.8;
export const AIRPORT_Y = 4;

type Line = readonly (readonly [number, number])[];

/** x of the shore against z, north to south. */
export const EAST_COAST: Line = Object.freeze([
  [3500, 1872], [3450, 2600], [3000, 3500], [3600, 4200], [3829, 5112], [3900, 5180], [4050, 5230], [4070, 5330], [4240, 5365], [4255, 5470],
  [4450, 5505], [4500, 5600], [4200, 6300],
  [3300, 6900], [3150, 7700], [2700, 8200], [2750, 9000], [2700, 9900], [2900, 10900],
  [3000, 11700], [3500, 12500], [3300, 13300], [2650, 13900], [2650, 14800], [3300, 15400],
  [3850, 16300], [4300, 16500], [4480, 17300], [4480, 18550], [3950, 19150], [3850, 19700],
  [2900, 20100], [2600, 20600],
] as const); // prettier-ignore
export const WEST_COAST: Line = Object.freeze([
  [-3140, 1872], [-3250, 3400], [-3400, 6000], [-3200, 9000], [-3450, 11500], [-3000, 14000],
  [-3200, 17000], [-2900, 20600],
] as const); // prettier-ignore
export const SOUTH_COAST_Z = 20400;

/** Centre, height, and how far it reaches along x and z, or along its own axis when turned. */
interface Hill {
  readonly x: number;
  readonly z: number;
  readonly h: number;
  readonly rx: number;
  readonly rz: number;
  readonly turn?: number;
}

/** Which way up Sign Hill the letters run: the way a southbound driver is looking at it. */
export const SIGN_HILL = Object.freeze({ x: 650, z: 13550, upX: -0.863, upZ: 0.506 });

const HILLS: readonly Hill[] = Object.freeze([
  { x: 330, z: 4030, h: 105, rx: 300, rz: 260 }, // Bernal
  { x: -2100, z: 3300, h: 170, rx: 800, rz: 1300 }, // The ridge the city's own hills run into
  { x: -500, z: 5500, h: 70, rx: 500, rz: 420 },
  { x: 100, z: 7100, h: 120, rx: 620, rz: 520 }, // McLaren
  { x: -440, z: 6290, h: 62, rx: 230, rz: 210 }, // The knoll in it that the water tower stands on
  { x: 2680, z: 7000, h: 110, rx: 260, rz: 320 }, // Bayview
  { x: -1500, z: 10300, h: 330, rx: 1500, rz: 620 }, // San Bruno Mountain, and its two shoulders
  { x: 200, z: 9900, h: 190, rx: 620, rz: 430 },
  { x: -2900, z: 7600, h: 120, rx: 380, rz: 900 },
  { x: SIGN_HILL.x, z: SIGN_HILL.z, h: 165, rx: 270, rz: 560, turn: Math.atan2(0.506, -0.863) },
  { x: -2000, z: 14600, h: 190, rx: 500, rz: 2600 }, // The long ridge above the airport
  { x: -900, z: 17600, h: 90, rx: 500, rz: 900 },
]);

export function lineAt(line: Line, z: number): number {
  let previous = line[0];
  if (previous === undefined) return 0;
  for (const point of line) {
    if (z <= point[1]) {
      const span = point[1] - previous[1];
      const t = span <= 0 ? 0 : Math.max(0, (z - previous[1]) / span);
      return previous[0] + (point[0] - previous[0]) * t;
    }
    previous = point;
  }
  return previous[0];
}

export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(0, 1, x - ix);
  const fz = smoothstep(0, 1, z - iz);
  const top = hash2(ix, iz) * (1 - fx) + hash2(ix + 1, iz) * fx;
  const low = hash2(ix, iz + 1) * (1 - fx) + hash2(ix + 1, iz + 1) * fx;
  return top * (1 - fz) + low * fz;
}

/** Metres inland of the nearest shore, negative in the water. */
export function inlandAt(x: number, z: number): number {
  return Math.min(lineAt(EAST_COAST, z) - x, x - lineAt(WEST_COAST, z), SOUTH_COAST_Z - z);
}

export function seamHeightAt(x: number): number {
  const at = Math.min(SEAM_HEIGHTS.length - 1, Math.max(0, (x - SEAM_X0) / SEAM_STEP));
  const i = Math.floor(at);
  const a = SEAM_HEIGHTS[i] ?? 0;
  return a + ((SEAM_HEIGHTS[i + 1] ?? a) - a) * (at - i);
}

/** 1 on the ground the airport levelled, 0 off it. */
function levelled(x: number, z: number): number {
  return (
    smoothstep(1950, 2150, x) * smoothstep(16100, 16350, z) * (1 - smoothstep(19750, 19950, z))
  );
}

/** The hills as they were before anybody built a road through them. */
export function wildHeight(x: number, z: number): number {
  let h = 5 + 9 * noise(x / 420, z / 420) + 3 * noise(x / 130 + 40, z / 130);
  let hill = 0;
  for (const { x: hx, z: hz, h: top, rx, rz, turn } of HILLS) {
    let dx = x - hx;
    let dz = z - hz;
    if (turn !== undefined) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      [dx, dz] = [dx * c + dz * s, dz * c - dx * s];
    }
    const far = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
    if (far < 9) hill += top * Math.exp(-far);
  }
  h += hill * (0.86 + 0.28 * noise(x / 190 + 7, z / 190 + 3));
  // The model's hills carry on south and die away over a kilometre.
  h += (seamHeightAt(x) - h) * (1 - smoothstep(SEAM_Z, SEAM_Z + 1150, z));
  // The south Mission has a hill of its own, which the model's streets run down to within a block.
  const share = reliefShare(x, z);
  if (share > 0) h += (reliefAt(x, z) - h) * share * smoothstep(SEAM_Z, SEAM_Z + 90, z);
  h += (AIRPORT_Y - h) * levelled(x, z);
  const inland = inlandAt(x, z);
  if (inland < 90) h = SEA_FLOOR_Y + (Math.max(h, 1.4) - SEA_FLOOR_Y) * smoothstep(-25, 90, inland);
  // The survey of them ends in the Bay. Drawn out past its last column it was a ridge in the water.
  const real =
    smoothstep(FOOT_Z - 212, FOOT_Z - 12, z) *
    (1 - smoothstep(FOOT_Z + 248, FOOT_Z + 548, z)) *
    (1 - smoothstep(3880, 4000, x));
  return real > 0 ? h + (foothillAt(x, z) - h) * real : h;
}

/** The true hills, where the city that was laid from open data ends. See `outer/`. */
function foothillAt(x: number, z: number): number {
  const { stepM, minX, minZ, cols, heights } = FOOTHILLS;
  const rows = heights.length / cols;
  const across = Math.min(cols - 1.001, Math.max(0, (x - minX) / stepM));
  const down = Math.min(rows - 1.001, Math.max(0, (z - minZ) / stepM));
  const at = Math.floor(down) * cols + Math.floor(across);
  const [u, v] = [across % 1, down % 1];
  const top = (heights[at] ?? 0) * (1 - u) + (heights[at + 1] ?? 0) * u;
  const low = (heights[at + cols] ?? 0) * (1 - u) + (heights[at + cols + 1] ?? 0) * u;
  return top * (1 - v) + low * v;
}

/** A road cut through the hills: how much of the ground here is its own, and at what height. */
export type Grading = (
  x: number,
  z: number,
) => { readonly y: number; readonly share: number } | null;

/** A rectangular grid of heights with the shared way of cutting a cell in two. */
export interface HeightGrid {
  readonly x0: number;
  readonly z0: number;
  readonly dx: number;
  readonly dz: number;
  readonly cols: number;
  readonly rows: number;
  /** Nothing is laid on the cells before this row: that ground is somebody else's. */
  readonly firstRow?: number;
  node(i: number, j: number): number;
}

/** Height on the drawn triangle over a point. Cells split from their north-west corner. */
export function gridHeight(grid: HeightGrid, x: number, z: number): number {
  const u = Math.min(grid.cols, Math.max(0, (x - grid.x0) / grid.dx));
  const v = Math.min(grid.rows, Math.max(0, (z - grid.z0) / grid.dz));
  const i = Math.min(grid.cols - 1, Math.floor(u));
  const j = Math.min(grid.rows - 1, Math.floor(v));
  const fu = u - i;
  const fv = v - j;
  const a = grid.node(i, j);
  const d = grid.node(i + 1, j + 1);
  return fu >= fv
    ? a + (grid.node(i + 1, j) - a) * (fu - fv) + (d - a) * fv
    : a + (grid.node(i, j + 1) - a) * (fv - fu) + (d - a) * fu;
}

export interface Land {
  readonly main: HeightGrid;
  readonly seam: HeightGrid;
  /** Bare ground south of the seam, roads left out. */
  groundAt(x: number, z: number): number;
}

export function createLand(grade: Grading): Land {
  const stride = GRID_COLS + 1;
  const heights = new Float32Array(stride * (GRID_ROWS + 1)).fill(NaN);
  const main: HeightGrid = {
    x0: GRID_X0,
    z0: GRID_Z0,
    dx: CELL_M,
    dz: CELL_M,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    firstRow: Math.round((FOOT_Z - GRID_Z0) / CELL_M),
    node(i, j): number {
      const at = j * stride + i;
      const known = heights[at] ?? 0;
      if (known === known) return known;
      const x = GRID_X0 + i * CELL_M;
      const z = GRID_Z0 + j * CELL_M;
      let y = wildHeight(x, z);
      const road = grade(x, z);
      if (road !== null) y += (road.y - y) * road.share;
      heights[at] = y;
      return heights[at] ?? y;
    },
  };
  const perCell = CELL_M / SEAM_STEP;
  const seam: HeightGrid = {
    x0: GRID_X0,
    z0: SEAM_Z,
    dx: SEAM_STEP,
    dz: CELL_M,
    cols: GRID_COLS * perCell,
    rows: 1,
    node(i, j): number {
      const x = GRID_X0 + i * SEAM_STEP;
      // Past the model's own corners there is nothing to meet, so the shore takes over.
      if (j === 0)
        return x < SEAM_X0 || x > 3730
          ? Math.min(seamHeightAt(x), wildHeight(x, SEAM_Z))
          : seamHeightAt(x);
      const at = Math.min(GRID_COLS - 1, Math.floor(i / perCell));
      const t = i / perCell - at;
      return main.node(at, 0) * (1 - t) + main.node(at + 1, 0) * t;
    },
  };
  return {
    main,
    seam,
    groundAt: (x, z) => gridHeight(z < GRID_Z0 ? seam : main, x, z),
  };
}
