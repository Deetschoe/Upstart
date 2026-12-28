/**
 * Everything with feathers at the Palace of Fine Arts, in one mesh: swans and ducks on the
 * lagoon, who come for bread, and pigeons on the ledge under the dome, who leave when it echoes.
 */

import { BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder, type Point } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import { bird } from '../gulls.js';
import type { Step } from '../scene.js';
import { ball, meshOf, type Origin, strut } from '../shapes.js';

const SWANS = 5;
const DUCKS = 7;
const PIGEONS = 9;
/** Bread is seen from this far. */
const SEES_M = 55;
const FED_S = 9;
const FLIGHT_S = 11;

const WHITE = Object.freeze({ hex: 0xf8f7f2 });
const CREAM = Object.freeze({ hex: 0xe4e0d6 });
const BEAK = Object.freeze({ hex: 0xe8812c });
const BLACK = Object.freeze({ hex: 0x26241f });

/** A swan on the water at nought, looking along +z. */
function swan(b: PlaceBuilder): void {
  ball(b, 0, 0.12, -0.06, [0.27, 0.23, 0.56], WHITE, 8, 6);
  for (const side of [-1, 1]) ball(b, side * 0.15, 0.27, -0.2, [0.13, 0.16, 0.44], CREAM, 6, 4);
  b.triangle([-0.14, 0.24, -0.58], [0, 0.38, -0.82], [0.14, 0.24, -0.58], WHITE);
  b.triangle([0.14, 0.24, -0.58], [0, 0.38, -0.82], [-0.14, 0.24, -0.58], CREAM);
  const neck: readonly Point[] = [
    [0, 0.16, 0.4],
    [0, 0.36, 0.55],
    [0, 0.58, 0.5],
    [0, 0.78, 0.44],
    [0, 0.93, 0.5],
  ];
  neck.slice(1).forEach((to, i) => {
    strut(b, neck[i] ?? to, to, 0.13 - i * 0.012, WHITE);
  });
  ball(b, 0, 0.94, 0.56, [0.075, 0.075, 0.115], WHITE, 6, 4);
  strut(b, [0, 0.93, 0.64], [0, 0.88, 0.8], 0.055, BEAK);
  ball(b, 0, 0.96, 0.66, [0.045, 0.04, 0.04], BLACK, 4, 3);
}

function duck(b: PlaceBuilder, isDrake: boolean): void {
  const [body, head] = isDrake ? [0xb9b4a8, 0x1f6b45] : [0x9a7a54, 0x86683f];
  ball(b, 0, 0.06, 0, [0.13, 0.11, 0.26], { hex: body }, 6, 4);
  ball(b, 0, 0.08, 0.16, [0.1, 0.1, 0.1], { hex: isDrake ? 0x6b3f28 : 0x86683f }, 5, 3);
  b.triangle([-0.08, 0.1, -0.22], [0, 0.17, -0.36], [0.08, 0.1, -0.22], WHITE);
  b.triangle([0.08, 0.1, -0.22], [0, 0.17, -0.36], [-0.08, 0.1, -0.22], CREAM);
  strut(b, [0, 0.12, 0.2], [0, 0.24, 0.24], 0.07, isDrake ? WHITE : { hex: head });
  ball(b, 0, 0.28, 0.26, [0.065, 0.07, 0.08], { hex: head }, 6, 4);
  strut(b, [0, 0.27, 0.32], [0, 0.25, 0.42], 0.045, { hex: 0xe5b53a });
}

interface Swimmer {
  readonly first: number;
  readonly count: number;
  readonly isSwan: boolean;
  x: number;
  z: number;
  turn: number;
  toX: number;
  toZ: number;
  restS: number;
  /** How far its head is under, from 0 to 1. */
  dip: number;
}

interface Pigeon {
  readonly first: number;
  readonly turn: number;
}

export interface PalaceBirds {
  readonly mesh: Mesh;
  /** How close the nearest swan is to a point. */
  nearest(x: number, z: number): number;
  /** Bread has come down there. */
  call(x: number, z: number): void;
  /** Off the ledge and once round the dome. */
  startle(): void;
  step(now: Readonly<Step>): void;
}

export interface Ledge {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

/**
 * @param isWater Whether a bird may be there.
 * @param homes Somewhere in the water for each to begin, used round and round.
 */
export function createPalaceBirds(
  host: WorldHost,
  at: Origin,
  waterY: number,
  homes: readonly (readonly [x: number, z: number])[],
  isWater: (x: number, z: number) => boolean,
  ledge: Ledge,
): PalaceBirds {
  const b = new PlaceBuilder();
  const roll = dice(2024);
  const swimmers: Swimmer[] = [];
  const pigeons: Pigeon[] = [];
  const corners = (): number => b.triangles * 3;
  for (let i = 0; i < SWANS + DUCKS; i += 1) {
    const first = corners();
    const isSwan = i < SWANS;
    if (isSwan) swan(b);
    else duck(b, i % 2 === 0);
    const [x, z] = homes[Math.floor(roll() * homes.length)] ?? [at.x, at.z];
    swimmers.push({
      first,
      count: corners() - first,
      isSwan,
      x,
      z,
      turn: roll() * 6,
      toX: x,
      toZ: z,
      restS: roll() * 6,
      dip: 0,
    });
  }
  for (let i = 0; i < PIGEONS; i += 1) {
    const first = corners();
    bird(b, [{ hex: 0x8d929b }, { hex: 0x6b717c }, { hex: 0x3b3f48 }]);
    pigeons.push({ first, turn: (i / PIGEONS) * Math.PI * 2 + roll() * 0.5 });
  }
  const pigeonCorners = (corners() - (pigeons[0]?.first ?? 0)) / PIGEONS;
  const geometry = b.build();
  const position = geometry.getAttribute('position');
  if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = meshOf(host, 'sight-palace-birds', geometry, at);
  mesh.frustumCulled = false;
  let flightS = Infinity;
  let bread: { readonly x: number; readonly z: number } | null = null;
  let breadS = 0;

  const swim = (one: Swimmer, now: Readonly<Step>, index: number): void => {
    const [dx, dz] = [one.toX - one.x, one.toZ - one.z];
    const left = Math.hypot(dx, dz);
    const isHungry = bread !== null;
    const near = isHungry ? 0.9 + (index % 4) * 0.35 : 0.5;
    if (left > near) {
      const want = Math.atan2(dx, dz);
      const off = Math.atan2(Math.sin(want - one.turn), Math.cos(want - one.turn));
      one.turn += Math.max(-1.6, Math.min(1.6, off * 2)) * now.deltaS;
      const mps = (one.isSwan ? 0.5 : 0.62) * (isHungry ? 3 : 1) * Math.max(0.15, Math.cos(off));
      const [x, z] = [
        one.x + Math.sin(one.turn) * mps * now.deltaS,
        one.z + Math.cos(one.turn) * mps * now.deltaS,
      ];
      if (isWater(x, z)) [one.x, one.z] = [x, z];
      else [one.toX, one.toZ] = [one.x, one.z];
    } else if (!isHungry) {
      one.restS -= now.deltaS;
      if (one.restS < 0) {
        one.restS = 3 + roll() * 9;
        const [x, z] = homes[Math.floor(roll() * homes.length)] ?? [one.x, one.z];
        // Not right across: a swan is in no hurry.
        const share = Math.min(1, 14 / (Math.hypot(x - one.x, z - one.z) || 1));
        one.toX = one.x + (x - one.x) * share;
        one.toZ = one.z + (z - one.z) * share;
      }
    }
    const beat = Math.sin(now.elapsedS * (isHungry ? 2.6 : 0.5) + index * 1.9);
    const dips = isHungry ? (left <= near + 0.5 ? beat > 0 : false) : beat > 0.93;
    one.dip += ((dips ? 1 : 0) - one.dip) * Math.min(1, now.deltaS * 5);
  };

  const place = (one: Swimmer, now: Readonly<Step>, index: number): void => {
    const out = position.array;
    const [s, c] = [Math.sin(one.turn), Math.cos(one.turn)];
    const bob = waterY + Math.sin(now.elapsedS * 1.3 + index) * 0.012;
    const [hingeY, hingeZ] = one.isSwan ? [0.24, 0.42] : [0.1, 0.16];
    const angle = one.dip * (one.isSwan ? 1.95 : 1.7);
    const [ds, dc] = [Math.sin(angle), Math.cos(angle)];
    for (let k = one.first; k < one.first + one.count; k += 1) {
      const x = flat[k * 3] ?? 0;
      let y = flat[k * 3 + 1] ?? 0;
      let z = flat[k * 3 + 2] ?? 0;
      if (y > hingeY && z > hingeZ - 0.02) {
        const [up, on] = [y - hingeY, z - hingeZ];
        y = hingeY + up * dc - on * ds;
        z = hingeZ + on * dc + up * ds;
      }
      out[k * 3] = one.x - at.x + x * c + z * s;
      out[k * 3 + 1] = bob - at.y + y;
      out[k * 3 + 2] = one.z - at.z - x * s + z * c;
    }
  };

  const fly = ({ first, turn }: Pigeon, now: Readonly<Step>, index: number): void => {
    const out = position.array;
    const t = (flightS - index * 0.09) / (FLIGHT_S - 1);
    const isUp = t > 0 && t < 1;
    // Twice round and back to the same place, lower in the middle of it than at either end.
    const eased = isUp ? t * t * (3 - 2 * t) : 0;
    const angle = turn + eased * Math.PI * 4;
    const swoop = isUp ? Math.sin(t * Math.PI) : 0;
    const r = ledge.r * (1 - swoop * (0.25 + (index % 3) * 0.13));
    const y0 = ledge.y - swoop * (5 + (index % 4) * 1.6) + 0.1;
    const heading = isUp ? angle + Math.PI / 2 : angle + Math.PI + Math.sin(index * 3) * 0.7;
    const flap = Math.sin(now.elapsedS * 24 + index) * 0.9 + 0.2;
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    const [x0, z0] = [ledge.x + Math.sin(angle) * r - at.x, ledge.z + Math.cos(angle) * r - at.z];
    for (let k = first; k < first + pigeonCorners; k += 1) {
      let x = (flat[k * 3] ?? 0) * 0.8;
      let y = (flat[k * 3 + 1] ?? 0) * 0.8;
      let z = (flat[k * 3 + 2] ?? 0) * 0.8;
      const past = Math.abs(x) - 0.06;
      if (past > 0 && Math.abs(z) < 0.16) {
        if (isUp) y += past * flap;
        else {
          y += 0.03 - past * 0.12;
          x = Math.sign(x) * (0.07 + past * 0.06);
          z -= past * 0.5;
        }
      }
      out[k * 3] = x0 + x * c + z * s;
      out[k * 3 + 1] = y0 - at.y + y;
      out[k * 3 + 2] = z0 - x * s + z * c;
    }
  };

  return {
    mesh,
    nearest: (x, z) => Math.min(...swimmers.map((one) => Math.hypot(one.x - x, one.z - z))),
    call(x, z): void {
      bread = { x, z };
      breadS = FED_S;
      swimmers.forEach((one, i) => {
        if (Math.hypot(one.x - x, one.z - z) > SEES_M) return;
        const turn = i * 2.4;
        [one.toX, one.toZ] = [x + Math.sin(turn) * 0.8, z + Math.cos(turn) * 0.8];
      });
    },
    startle(): void {
      if (flightS > FLIGHT_S) flightS = 0;
    },
    step(now): void {
      flightS += now.deltaS;
      breadS -= now.deltaS;
      if (breadS < 0) bread = null;
      swimmers.forEach((one, i) => {
        swim(one, now, i);
        place(one, now, i);
      });
      pigeons.forEach((one, i) => {
        fly(one, now, i);
      });
      position.needsUpdate = true;
    },
  };
}
