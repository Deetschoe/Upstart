/**
 * The paragliders over the ocean coast, in one draw. All of them are there as a few folds of
 * cloth, and whichever is nearest is drawn once more with everything on it: the cells of the
 * canopy, the lines, somebody in a harness who sees the player and waves.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3 } from 'three';

import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { ball, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { mix, type CoastNow } from './part.js';
import { RIDGES, eight, fly, wingOf, type Wing } from './soaring.js';

/** The colours of a wing: its middle, its ends, the band across it, and whoever hangs under it. */
type Cloth = readonly [middle: number, ends: number, band: number, suit: number, helmet: number];
const CLOTHS: readonly Cloth[] = Object.freeze([
  [0xf26a2e, 0xfbf3e4, 0x2b3a55, 0x2f6f8f, 0xf4f1ea],
  [0x1f9fb5, 0xf7d045, 0xfaf6ec, 0xc8502f, 0xf4f1ea],
  [0xe2476f, 0xf9e9d6, 0xf7a83c, 0x3c7f86, 0xf5d24a],
  [0xf7c531, 0xe4502f, 0xfdf6e6, 0x2d7a9c, 0xf8f6f0],
  [0x5b58c9, 0x7fd3d6, 0xf6f2ff, 0xb8415a, 0x35b0a8],
  [0x3fae66, 0xf4f0dc, 0xe8582f, 0x6a5aa8, 0xf28a36],
] as const);

/** From here on it is only the cloth, and from there on a little larger than it is. */
const CLOSE_M = 135;
const LARGER_M = 380;
/** Near enough to be greeted. */
const HAIL_M = 88;
const HAIL_S = 4.6;
const AGAIN_S = 34;
/** Where the lines run together, which everything swings about. */
const HANG_Y = 1.1;
/** The sun, when they are all packed up whether somebody looks or not. */
const DARK = -0.09;
const DUSK = -0.01;

const ELBOW: Point = [-0.42, 1.66, 0.04];

/** One place of the canopy: across it from end to end, back from its front edge, and up. */
function cloth(s: number, back: number, up: number): Point {
  const bend = s * 1.05;
  const chord = 2.55 * Math.sqrt(1 - 0.7 * s * s);
  const thick = 0.17 * chord * up;
  const [sin, cos] = [Math.sin(bend), Math.cos(bend)];
  return [
    (4.3 * sin) / Math.sin(1.05) + sin * thick,
    7.7 - (2.1 * (1 - cos)) / (1 - Math.cos(1.05)) + cos * thick,
    0.36 * chord - 0.3 * s * s - back * chord,
  ];
}

function canopy(b: PlaceBuilder, [middle, ends, band]: Cloth, isClose: boolean): void {
  const stations = isClose ? 26 : 8;
  /** Each cell stands up between its ribs. */
  const puff = (i: number, up: number): number => (isClose && i % 2 === 1 ? up + 0.2 : up);
  const over = isClose
    ? [[0, 0.42], [0.2, 1], [0.58, 0.66], [1, 0]] as const
    : [[0, 0.2], [0.28, 1], [1, 0]] as const; // prettier-ignore
  const at = (i: number, back: number, up: number): Point =>
    cloth((i / stations) * 2 - 1, back, up);
  for (let i = 0; i < stations; i += 1) {
    const s = Math.abs(((i + 0.5) / stations) * 2 - 1);
    const hue = (n: number): number => (s > 0.6 ? ends : n === 1 && s > 0.12 ? band : middle);
    for (let n = 1; n < over.length; n += 1) {
      const [[z0, y0], [z1, y1]] = [over[n - 1]!, over[n]!];
      const [p, q] = [n === 1 ? y0 : puff(i, y0), n === 1 ? y0 : puff(i + 1, y0)];
      const isEdge = n === over.length - 1;
      const [r, t] = [isEdge ? y1 : puff(i + 1, y1), isEdge ? y1 : puff(i, y1)];
      b.quad(at(i, z0, p), at(i + 1, z0, q), at(i + 1, z1, r), at(i, z1, t), { hex: hue(n - 1) });
    }
    // Thin cloth: from below one sees the sun that falls on it from above.
    b.quad(at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, 0.03, 0), at(i, 0.03, 0), { hex: s > 0.6 ? ends : middle, glow: 2.1 }); // prettier-ignore
    // The mouths of the cells, where the wind goes in and keeps it stiff.
    if (isClose) b.quad(at(i, 0.03, 0), at(i + 1, 0.03, 0), at(i + 1, 0, 0.42), at(i, 0, 0.42), { hex: 0x2a2c33 }); // prettier-ignore
  }
}

function lines(b: PlaceBuilder, isClose: boolean): void {
  const paint: Paint = { hex: isClose ? 0x6c7078 : 0x8d949c };
  const across = isClose ? [0.1, 0.33, 0.57, 0.82] : [0.4, 0.8];
  const along = isClose ? [0.1, 0.4, 0.72] : [0.4];
  const wide = isClose ? 0.013 : 0.03;
  for (const side of [-1, 1]) {
    for (const s of across) {
      for (const back of along) {
        const [x, y, z] = cloth(side * s, back, 0);
        const foot: Point = [side * 0.23, 1.46, 0.02];
        b.triangle([x - wide, y, z], foot, [x + wide, y, z], paint);
        b.triangle([x + wide, y, z], foot, [x - wide, y, z], paint);
      }
    }
  }
}

/** Seated in the harness or on two feet. The number of corners is the same, whatever is asked. */
function pilot(
  b: PlaceBuilder,
  [, , , suit, helmet]: Cloth,
  isAfoot: boolean,
  isWaving: boolean,
): { from: number; to: number } {
  // prettier-ignore
  const [cloth_, skin, dark] = [{ hex: suit }, { hex: 0xc98f62 }, { hex: 0x23262c }];
  ball(b, 0, 0.84, isAfoot ? -0.24 : -0.16, [0.25, isAfoot ? 0.3 : 0.2, isAfoot ? 0.17 : 0.36], dark, 7, 4); // prettier-ignore
  strut(b, [0, 0.82, 0], [0, 1.4, -0.05], 0.32, cloth_);
  ball(b, 0, 1.64, 0, [0.12, 0.15, 0.13], skin, 6, 4);
  ball(b, 0, 1.7, -0.02, [0.145, 0.13, 0.155], { hex: helmet }, 8, 4);
  for (const s of [1, -1]) {
    const hip: Point = [s * 0.1, 0.84, 0.02];
    const knee: Point = isAfoot ? [s * 0.12, 0.46, 0.06] : [s * 0.12, 0.84, 0.46];
    const foot: Point = isAfoot ? [s * 0.13, 0.06, 0] : [s * 0.11, 0.42, 0.6];
    strut(b, hip, knee, 0.15, cloth_);
    strut(b, knee, foot, 0.12, cloth_);
    strut(b, foot, [foot[0], foot[1] - 0.05, foot[2] + 0.17], 0.1, dark);
    // The strap up to the lines on this side.
    strut(b, [s * 0.17, 1, 0], [s * 0.23, 1.46, 0.02], 0.035, dark, 3);
  }
  // Both hands at the brakes. The one that waves comes last, so that it can be swung by itself.
  strut(b, [0.19, 1.34, -0.03], [0.34, 1.14, 0.16], 0.1, cloth_);
  strut(b, [0.34, 1.14, 0.16], [0.3, 1.44, 0.18], 0.085, cloth_);
  ball(b, 0.3, 1.48, 0.18, [0.05, 0.06, 0.05], skin, 5, 3);
  const elbow: Point = isWaving ? ELBOW : [-0.34, 1.14, 0.16];
  const hand: Point = isWaving ? [-0.47, 1.96, 0.08] : [-0.3, 1.46, 0.18];
  strut(b, [-0.19, 1.34, -0.03], elbow, 0.1, cloth_);
  const from = b.triangles * 3;
  strut(b, elbow, hand, 0.085, cloth_);
  ball(b, hand[0], hand[1] + 0.05, hand[2], [0.055, 0.075, 0.05], skin, 5, 3);
  return { from, to: b.triangles * 3 };
}

interface Shape {
  readonly at: Float32Array;
  readonly colours: Float32Array;
  readonly uvs: Float32Array;
  readonly count: number;
  /** The corners of the arm that waves. */
  readonly arm: { readonly from: number; readonly to: number };
}

function shapeOf(paints: Cloth, isClose: boolean, isAfoot = false, isWaving = false): Shape {
  const b = new PlaceBuilder();
  canopy(b, paints, isClose);
  lines(b, isClose);
  let arm = { from: 0, to: 0 };
  if (isClose) arm = pilot(b, paints, isAfoot, isWaving);
  else {
    strut(b, [0, 0.7, -0.1], [0, 1.45, 0], 0.34, { hex: paints[3] }, 3);
    strut(b, [0, 0.8, 0], [0, 0.55, 0.62], 0.24, { hex: paints[3] }, 3);
    ball(b, 0, 1.66, 0, [0.15, 0.16, 0.15], { hex: paints[4] }, 4, 3);
  }
  const built = b.build();
  const of = (name: string): Float32Array => Float32Array.from(built.getAttribute(name).array);
  const count = built.getAttribute('position').count;
  const shape = { at: of('position'), colours: of('color'), uvs: of('uv'), count, arm }; // prettier-ignore
  built.dispose();
  return shape;
}

export interface Wings {
  readonly mesh: Mesh;
  /** Triangles of all of it, however many are out. */
  readonly triangles: number;
  step(now: Readonly<CoastNow>): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function createWings(host: Pick<WorldHost, 'groundAt' | 'materials'>): Wings {
  const groundAt = (x: number, z: number): number => host.groundAt(x, z);
  const simple = CLOTHS.map((paints) => shapeOf(paints, false));
  const colours = CLOTHS.map((paints) => shapeOf(paints, true).colours);
  const poses = [false, true].map((isAfoot) =>
    [false, true].map((isWaving) => shapeOf(CLOTHS[0]!, true, isAfoot, isWaving)),
  );
  const fine = poses[0]![0]!;
  const each = simple[0]!.count;
  /** The fine one is the last, so that it can be left off while nobody is near. */
  const plain = each * RIDGES.length;
  const total = plain + fine.count;

  const at = new Float32Array(total * 3);
  const inks = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  uvs.set(fine.uvs, plain * 2);
  simple.forEach((shape, n) => {
    inks.set(shape.colours, n * each * 3);
    uvs.set(shape.uvs, n * each * 2);
  });
  const attribute = (name: string, from: Float32Array, size: number): BufferAttribute => {
    const made = new BufferAttribute(from, size);
    geometry.setAttribute(name, made);
    return made;
  };
  // Without normals: the material is flat and finds them by itself.
  const geometry = new BufferGeometry();
  const position = attribute('position', at, 3).setUsage(DynamicDrawUsage);
  const colour = attribute('color', inks, 3);
  attribute('uv', uvs, 2);
  const mesh = new Mesh(geometry, host.materials.get('interiors'));
  mesh.name = 'coast-wings';
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.visible = false;

  const wings: readonly Wing[] = RIDGES.map((ridge) => wingOf(ridge, 60 + ridge.over));
  const isOut = wings.map(() => false);
  const isDrawn = wings.map(() => true);
  const look = new Vector3();
  let isFirst = true;
  let worn = -1;
  let hailS = 0;
  let restS = 0;
  let sampled = 0;

  /** As high as the ground under the eight asks for. The land comes a piece at a time, so it is asked again. */
  function survey(wing: Wing, isAtOnce: boolean): void {
    let top = 0;
    for (let k = 0; k < 24; k += 1) {
      const [x, , z] = eight(wing.ridge, (k / 24) * Math.PI * 2, 0);
      top = Math.max(top, groundAt(x, z));
    }
    const want = top + wing.ridge.over;
    wing.high = isAtOnce ? want : mix(wing.high, want, 0.04);
  }

  function put(
    start: number,
    shape: Shape,
    wing: Wing,
    size: number,
    rock: number,
    swing: number,
  ): void {
    // prettier-ignore
    const [sy, cy] = [Math.sin(wing.headingRad), Math.cos(wing.headingRad)];
    const bank = wing.bankRad + rock;
    const [sb, cb] = [Math.sin(bank), Math.cos(bank)];
    const [ss, cs] = [Math.sin(swing), Math.cos(swing)];
    for (let n = 0; n < shape.count; n += 1) {
      const [from, to] = [n * 3, (start + n) * 3];
      let x = shape.at[from]!;
      let y = shape.at[from + 1]!;
      const z = shape.at[from + 2]! * size;
      if (n >= shape.arm.from && n < shape.arm.to && swing !== 0) {
        const [dx, dy] = [x - ELBOW[0], y - ELBOW[1]];
        x = ELBOW[0] + dx * cs + dy * ss;
        y = ELBOW[1] - dx * ss + dy * cs;
      }
      x *= size;
      y = (y - HANG_Y) * size;
      const [px, py] = [x * cb + y * sb, y * cb - x * sb];
      at[to] = wing.x + px * cy + z * sy;
      at[to + 1] = wing.y + HANG_Y + py;
      at[to + 2] = wing.z - px * sy + z * cy;
    }
  }

  function clear(n: number): void {
    if (!isDrawn[n]) return;
    isDrawn[n] = false;
    at.fill(0, n * each * 3, (n + 1) * each * 3);
  }

  return {
    mesh,
    triangles: total / 3,
    step(now): void {
      const isDay = now.sunUp > DUSK;
      now.camera.getWorldDirection(look);
      const { x: cx, y: cy, z: cz } = now.camera.position;
      let [nearest, least, seen] = [-1, CLOSE_M, false];
      if (isFirst) for (const wing of wings) survey(wing, true);
      else if (now.elapsedS > sampled) {
        sampled = now.elapsedS + 0.5;
        for (const wing of wings) survey(wing, false);
      }
      wings.forEach((wing, n) => {
        fly(wing, now.deltaS, now, groundAt);
        const [dx, dy, dz] = [wing.x - cx, wing.y + 5 - cy, wing.z - cz];
        const away = Math.hypot(dx, dy, dz);
        const isInView = dx * look.x + dy * look.y + dz * look.z > away * 0.2 - 12;
        // They come and go behind his back, and only the night takes one out of the sky.
        if (isFirst || !isInView || away > 1500 || now.sunUp < DARK) isOut[n] = isDay;
        if (!isOut[n]) return;
        seen ||= isInView;
        if (away < least) [nearest, least] = [n, away];
      });
      isFirst = false;
      mesh.visible = seen;

      restS -= now.deltaS;
      hailS = Math.max(0, hailS - now.deltaS);
      const met = wings[nearest];
      if (met !== undefined && restS <= 0) {
        const away = Math.hypot(met.x - now.x, met.y - now.y, met.z - now.z);
        if (away < (met.isAfoot ? HAIL_M / 3 : HAIL_M)) [hailS, restS] = [HAIL_S, AGAIN_S];
      }
      if (!seen) return;

      wings.forEach((wing, n) => {
        if (!isOut[n] || n === nearest) {
          clear(n);
          return;
        }
        const away = Math.hypot(wing.x - cx, wing.z - cz);
        isDrawn[n] = true;
        put(
          n * each,
          simple[n]!,
          wing,
          1 + Math.min(0.9, Math.max(0, away - LARGER_M) / 1000),
          0,
          0,
        );
      });
      geometry.setDrawRange(0, met === undefined ? plain : total);
      if (met !== undefined) {
        if (worn !== nearest) {
          worn = nearest;
          inks.set(colours[nearest]!, plain * 3);
          colour.needsUpdate = true;
        }
        const greets = Math.min(1, hailS * 2, (HAIL_S - hailS) * 2);
        // A dip to one side and the other is seen from much farther off than a hand is.
        const rock = met.isAfoot ? 0 : 0.2 * greets * Math.sin((HAIL_S - hailS) * 4.2);
        const swing = hailS > 0 ? 0.5 * Math.sin(now.elapsedS * 9.5) : 0;
        put(plain, poses[met.isAfoot ? 1 : 0]![hailS > 0 ? 1 : 0]!, met, 1, rock, swing);
      }
      position.needsUpdate = true;
    },
    collectMovers(x, z, radiusM, out): void {
      wings.forEach((wing, n) => {
        if (!isOut[n] || !wing.isAfoot || Math.hypot(wing.x - x, wing.z - z) > radiusM + 1) return;
        out.push({ minX: wing.x - 0.35, maxX: wing.x + 0.35, minZ: wing.z - 0.35, maxZ: wing.z + 0.35, maxY: wing.y + 1.8 }); // prettier-ignore
      });
    },
    dispose(): void {
      geometry.dispose();
    },
  };
}
