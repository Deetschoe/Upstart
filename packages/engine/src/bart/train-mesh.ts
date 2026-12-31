/**
 * The train: silver outside with a band of blue and one of green, blue seats inside, and light
 * all night. The windows are holes, so the tunnel goes by in them without any glass to draw.
 */

import { PlaceBuilder, type Built, type Paint } from '../places/place-builder.js';
import { CAR_HIGH_M, CAR_M, CAR_Z, DOOR_HIGH_M, DOOR_M, DOORS_Z, SEATS, SIDE_M } from './train-plan.js'; // prettier-ignore

const flat = (hex: number): Paint => ({ hex });
const glow = (hex: number, by: number): Paint => ({ hex, glow: by });

const SILVER = 0xc3c8cb;
const BAND = 0x1f6fb5;
const GREEN = 0x4aa657;
const BLACK = 0x191b1e;
const LINING = 0xe3e4e0;
const [SILL, HEAD, FOOT, ROOF] = [0.92, 1.86, -0.5, 2.62];
/** How thick a side is. */
const T = 0.09;

/** One flat piece of a side, on the outside and on the inside. */
function piece(
  b: PlaceBuilder,
  side: -1 | 1,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  out: Paint | null,
  inside: Paint | null,
): void {
  // prettier-ignore
  const [xo, xi] = [side * (SIDE_M + 0.0), side * (SIDE_M - T)];
  const [p, q] = side > 0 ? [z1, z0] : [z0, z1];
  if (out !== null) b.quad([xo, y0, p], [xo, y0, q], [xo, y1, q], [xo, y1, p], out);
  if (inside !== null) b.quad([xi, y0, q], [xi, y0, p], [xi, y1, p], [xi, y1, q], inside);
}

function sideOf(b: PlaceBuilder, side: -1 | 1, car: number): void {
  const end = CAR_M / 2 - 0.28;
  const jambs = DOORS_Z.flatMap((z) => [z - DOOR_M / 2, z + DOOR_M / 2]);
  const edges = [-end, ...jambs, end];
  for (let n = 0; n < edges.length; n += 2) {
    const [z0, z1] = [car + (edges[n] ?? 0), car + (edges[n + 1] ?? 0)];
    piece(b, side, z0, z1, FOOT, 0, flat(0x8d9296), null);
    piece(b, side, z0, z1, 0, 0.24, flat(BAND), flat(0xb9bbb8));
    piece(b, side, z0, z1, 0.24, 0.32, flat(GREEN), flat(LINING));
    piece(b, side, z0, z1, 0.32, SILL, flat(SILVER), flat(LINING));
    piece(b, side, z0, z1, HEAD, CAR_HIGH_M, flat(SILVER), flat(LINING));
    // Windows, with a black frame that makes one long one of them.
    const count = Math.max(1, Math.round((z1 - z0) / 1.75));
    const post = 0.1;
    for (let k = 0; k <= count; k += 1) {
      const at = z0 + ((z1 - z0) * k) / count;
      const [p, q] = [Math.max(z0, at - post), Math.min(z1, at + post)];
      piece(b, side, p, q, SILL, HEAD, flat(BLACK), flat(0xcfd0cc));
    }
    for (const [y0, y1] of [[SILL, SILL + 0.05], [HEAD - 0.05, HEAD]] as const) piece(b, side, z0, z1, y0, y1, flat(BLACK), null); // prettier-ignore
  }
  for (const door of DOORS_Z) {
    const [z0, z1] = [car + door - DOOR_M / 2, car + door + DOOR_M / 2];
    piece(b, side, z0, z1, DOOR_HIGH_M, CAR_HIGH_M, flat(SILVER), flat(LINING));
    piece(b, side, z0, z1, FOOT, 0, flat(0x8d9296), null);
    // Over each door it says where one is, on a screen nobody believes.
    const x = side * (SIDE_M - T - 0.012);
    const [p, q] = side > 0 ? [z0, z1] : [z1, z0];
    const m = (p + q) / 2;
    const w = (q - p) * 0.36;
    b.quad([x, 2.08, m - w], [x, 2.08, m + w], [x, 2.27, m + w], [x, 2.27, m - w], glow(0x17324c, 1)); // prettier-ignore
    b.quad([x - side * 0.004, 2.16, m - w * 0.9], [x - side * 0.004, 2.16, m + w * 0.9], [x - side * 0.004, 2.18, m + w * 0.9], [x - side * 0.004, 2.18, m - w * 0.9], glow(0xffc24a, 1.6)); // prettier-ignore
    if (side > 0) continue;
    // The side away from the platform never opens.
    for (const [y0, y1] of [[0, SILL], [HEAD, DOOR_HIGH_M]] as const) piece(b, side, z0, z1, y0, y1, flat(0xb3b8bc), flat(0xd3d5d2)); // prettier-ignore
    for (const [p0, p1] of [[z0, z0 + 0.12], [car + door - 0.1, car + door + 0.1], [z1 - 0.12, z1]] as const) piece(b, side, p0, p1, SILL, HEAD, flat(0xb3b8bc), flat(0xd3d5d2)); // prettier-ignore
  }
}

function carOf(b: PlaceBuilder, car: number): void {
  const end = CAR_M / 2 - 0.28;
  const [z0, z1] = [car - end, car + end];
  sideOf(b, -1, car);
  sideOf(b, 1, car);
  const w = SIDE_M;
  // Floor, ceiling and roof.
  for (let z = z0; z < z1 - 0.01; z += (z1 - z0) / 6) {
    const to = z + (z1 - z0) / 6;
    b.quad([-w, 0, to], [w, 0, to], [w, 0, z], [-w, 0, z], { region: 'tile', hex: 0x6f7479 });
  }
  b.quad([-w, CAR_HIGH_M, z0], [w, CAR_HIGH_M, z0], [w, CAR_HIGH_M, z1], [-w, CAR_HIGH_M, z1], flat(0xf0efea)); // prettier-ignore
  for (const x of [-0.95, 0.95]) {
    b.quad([x - 0.13, 2.285, z0 + 0.3], [x + 0.13, 2.285, z0 + 0.3], [x + 0.13, 2.285, z1 - 0.3], [x - 0.13, 2.285, z1 - 0.3], glow(0xffffff, 1.35)); // prettier-ignore
  }
  const slope = 0.95;
  b.quad([-slope, ROOF, z1], [slope, ROOF, z1], [slope, ROOF, z0], [-slope, ROOF, z0], flat(0x9a9fa3)); // prettier-ignore
  b.quad([w, CAR_HIGH_M, z1], [w, CAR_HIGH_M, z0], [slope, ROOF, z0], [slope, ROOF, z1], flat(0xaeb3b7)); // prettier-ignore
  b.quad([-w, CAR_HIGH_M, z0], [-w, CAR_HIGH_M, z1], [-slope, ROOF, z1], [-slope, ROOF, z0], flat(0xaeb3b7)); // prettier-ignore
  for (const z of [-6.5, 0, 6.5]) b.box(0, ROOF, car + z, 1.5, 0.12, 3, flat(0x7d8286));
  // Wheels, as much as one sees between the train and the platform.
  for (const z of [-7.4, 7.4]) {
    b.box(0, FOOT - 0.45, car + z, 2.3, 0.45, 2.6, flat(0x2c2e30));
  }
  // The ends, with a way through to the next car.
  for (const way of [-1, 1] as const) {
    b.at(0, 0, car + way * end, way > 0 ? Math.PI : 0, () => {
      for (const side of [-1, 1]) {
        b.panel(side * 1.025, 0, 0, 1.05, CAR_HIGH_M, flat(0xd8d9d5));
        b.panel(side * 1.025, 0.95, 0.01, 0.6, 0.8, flat(0x3b4046));
      }
      b.panel(0, 2.02, 0, 1, CAR_HIGH_M - 2.02, flat(0xd8d9d5));
    });
    b.at(0, 0, car + way * end, way > 0 ? 0 : Math.PI, () => {
      b.panel(0, FOOT, 0, w * 2, CAR_HIGH_M - FOOT, flat(0x3a3d40));
    });
  }
  // Tripods by the doors, for hands at every height.
  for (const door of DOORS_Z) {
    for (const side of [-1, 1]) {
      const z = car + door + side * 1.12;
      for (const x of [-0.5, 0.5]) b.box(x, 0, z, 0.045, 2.29, 0.045, flat(0xe2b93b));
    }
    b.box(0, 1.1, car + door, 0.045, 1.19, 0.045, flat(0xe2b93b));
    for (const [dx, dz] of [[-0.2, 0], [0.2, 0], [0, 0.22]] as const) b.box(dx, 0, car + door + dz, 0.04, 1.14, 0.04, flat(0xe2b93b)); // prettier-ignore
    b.box(0, 1.08, car + door, 0.46, 0.05, 0.3, flat(0xe2b93b));
  }
  for (const x of [-0.42, 0.42]) b.box(x, 2.02, car, 0.035, 0.035, CAR_M - 1.4, flat(0xb9bdc0));
}

function seats(b: PlaceBuilder): void {
  SEATS.forEach(({ x, z, way }, n) => {
    // Green for whoever needs it more, next to the doors.
    const row = Math.floor(n / 4) % 8;
    const hex = row === 2 || row === 3 ? 0x5aa648 : 0x2f6fb8;
    b.at(x, 0, z, way > 0 ? 0 : Math.PI, () => {
      b.box(0, 0.36, 0.02, 0.47, 0.1, 0.46, flat(hex));
      b.box(0, 0.44, -0.23, 0.47, 0.56, 0.08, flat(hex));
      b.box(0, 1, -0.23, 0.3, 0.14, 0.07, flat(0x24568f));
    });
    if (n % 2 === 0) b.box(x + 0.25, 0, z, 0.8, 0.36, 0.12, flat(0x55595d));
  });
}

/** Gangways between the cars, and a face at both ends. */
function ends(b: PlaceBuilder): void {
  for (const car of CAR_Z.slice(1)) {
    const z = car - CAR_M / 2;
    b.quad([-0.5, 0.005, z + 0.29], [0.5, 0.005, z + 0.29], [0.5, 0.005, z - 0.29], [-0.5, 0.005, z - 0.29], flat(0x3d4043)); // prettier-ignore
    b.quad([-0.5, 2.03, z - 0.29], [0.5, 2.03, z - 0.29], [0.5, 2.03, z + 0.29], [-0.5, 2.03, z + 0.29], flat(0x4a4d50)); // prettier-ignore
    for (const side of [-1, 1]) {
      const [p, q] = side > 0 ? [z - 0.29, z + 0.29] : [z + 0.29, z - 0.29];
      b.quad([side * 0.5, 0, p], [side * 0.5, 0, q], [side * 0.5, 2.03, q], [side * 0.5, 2.03, p], flat(0x55585b)); // prettier-ignore
    }
  }
  const last = (CAR_Z.at(-1) ?? 0) + CAR_M / 2 - 0.27;
  for (const way of [-1, 1] as const) {
    b.at(0, 0, way * last, way > 0 ? 0 : Math.PI, () => {
      const nose = 0.34;
      // A black face that leans back, with a silver chin.
      const w = SIDE_M;
      b.quad([-w, FOOT, 0.12], [w, FOOT, 0.12], [w, 0.7, nose], [-w, 0.7, nose], flat(SILVER));
      b.quad([-w, 0.7, nose], [w, 0.7, nose], [w * 0.94, CAR_HIGH_M + 0.2, 0.02], [-w * 0.94, CAR_HIGH_M + 0.2, 0.02], flat(BLACK)); // prettier-ignore
      for (const side of [-1, 1]) {
        const [p, q] = side > 0 ? [nose, 0] : [0, nose];
        b.quad([side * w, FOOT, p * 0.35], [side * w, FOOT, q * 0.35], [side * w, 0.7, q], [side * w, 0.7, p], flat(BAND)); // prettier-ignore
        b.triangle([side * w, 0.7, side > 0 ? nose : 0], [side * w, 0.7, side > 0 ? 0 : nose], [side * w * 0.94, 2.4, 0.01], flat(BLACK)); // prettier-ignore
        b.panel(side * 1.05, 0.34, nose + 0.01, 0.5, 0.16, glow(way > 0 ? 0xfff6dc : 0xd8261c, 2.4)); // prettier-ignore
        b.panel(side * 1.05, 0.12, nose - 0.04, 0.5, 0.05, flat(GREEN));
      }
      b.quad([-1.2, 1, nose - 0.02], [1.2, 1, nose - 0.02], [1.1, 1.8, 0.16], [-1.1, 1.8, 0.16], flat(0x39444e)); // prettier-ignore
    });
  }
  // The cab, as a door that is locked.
  for (const way of [-1, 1] as const) {
    b.at(0, 0, way * (last - 0.04), way > 0 ? Math.PI : 0, () => {
      b.panel(0, 0, 0, 1.02, 2.03, flat(0x9aa0a5));
      b.panel(0, 1.05, 0.012, 0.6, 0.75, flat(0x23282d));
      b.panel(0.36, 0.95, 0.014, 0.06, 0.18, flat(0xe2b93b));
    });
  }
}

export interface TrainMesh {
  readonly body: Built;
  /** One half of a door, drawn from the middle of its foot. */
  readonly leaf: Built;
}

export function* buildTrain(): Generator<undefined, TrainMesh> {
  const b = new PlaceBuilder();
  for (const car of CAR_Z) {
    b.shining(() => {
      carOf(b, car);
    });
    yield;
  }
  b.shining(() => {
    seats(b);
    ends(b);
  });
  yield;
  const l = new PlaceBuilder();
  l.shining(() => {
    const [half, x] = [DOOR_M / 4, 0.03];
    const sheet = (y0: number, y1: number, z0: number, z1: number, hex: number): void => {
      l.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], flat(hex));
      l.quad([-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0], flat(0xd3d5d2));
    };
    sheet(0, 0.24, -half, half, BAND);
    sheet(0.24, 0.32, -half, half, GREEN);
    sheet(0.32, SILL - 0.1, -half, half, 0xb9bec2);
    sheet(HEAD, DOOR_HIGH_M, -half, half, 0xb9bec2);
    for (const z of [-half, half - 0.1]) sheet(SILL - 0.1, HEAD, z, z + 0.1, BLACK);
    for (const z of [-half, half]) {
      const way = Math.sign(z);
      l.quad([way * x, 0, z], [-way * x, 0, z], [-way * x, DOOR_HIGH_M, z], [way * x, DOOR_HIGH_M, z], flat(BLACK)); // prettier-ignore
    }
  });
  return { body: b.finish(), leaf: l.finish() };
}
