/**
 * Chalk on the ground for the next few dozen metres of the way: small arrow heads, each laid once
 * and left where it is, so that somebody walks over them and they never slide along.
 *
 * One mesh and one draw call of a hundred triangles. It is the beacon's kind of material, down to
 * the last flag, so the graphics card has no new program to link for it.
 */

import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three';

import type { SceneBudget } from '../render/scene-budget.js';
import { pointOn, type Way } from './route.js';

const MARKS = 16;
/** Metres from one to the next: at a car's speed they would only be a flicker any closer. */
const STEP_M = { onFoot: 4, driving: 8 } as const;
/** The first is out from under the feet, or the bonnet. */
const FIRST_M = { onFoot: 2.5, driving: 6 } as const;
const FADE_IN_M = 3;
const OPACITY = 0.82;
/** Over the ground by a hand's breadth, because the ground between two known heights is a guess. */
const OVER_M = 0.09;
/** Off the middle of the street by no more than a pavement is. */
const ASIDE_M = 9;
/** Somebody who has crossed the street wants them on that side. */
const CROSSED_M = 3.5;
/** Heights are asked of the street itself, which is not free: so many a frame. */
const LAID_A_FRAME = 2;

/** Teal, as the beam at the end of it. */
const COLOUR = [0.15, 0.85, 0.78] as const;

/** Half an arrow head, seen from above and pointing up the page: `right, ahead`. */
const HEAD: readonly (readonly [number, number])[] = [
  [0, 0.42],
  [0, 0.02],
  [0.52, -0.42],
  [0.52, -0.02],
];
const CORNERS = HEAD.length * 2;

export interface TrailFrame {
  /** `null` takes it away. */
  readonly way: Way | null;
  readonly atM: number;
  readonly x: number;
  readonly z: number;
  readonly byCar: boolean;
  /** How far there is to go. Where the beam stands, there is nothing more to say. */
  readonly leftM: number;
  readonly groundAt: (x: number, z: number) => number;
}

export interface WayTrail {
  update(frame: TrailFrame): void;
  dispose(): void;
}

interface Mark {
  /** Which one along the way, `-1` for one that is not laid. */
  slot: number;
  x: number;
  z: number;
}

/** How far to the right of the way somebody is, in metres. */
export function asideOf(way: Way, atM: number, x: number, z: number): number {
  const at = pointOn(way, atM);
  return at === null ? 0 : (x - at.x) * -at.dz + (z - at.z) * at.dx;
}

export function createWayTrail(budget: SceneBudget): WayTrail {
  const count = MARKS * CORNERS;
  const position = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const colours = new Float32Array(count * 4);
  for (let at = 0; at < count; at += 1) colours.set(COLOUR, at * 4);
  const colour = new Float32BufferAttribute(colours, 4);
  position.setUsage(DynamicDrawUsage);
  colour.setUsage(DynamicDrawUsage);
  const index: number[] = [];
  for (let mark = 0; mark < MARKS; mark += 1) {
    for (const half of [0, HEAD.length]) {
      const at = mark * CORNERS + half;
      index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setIndex(index);
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new Mesh(geometry, material);
  // It is always just in front of the player, and measuring it again every step costs more.
  mesh.frustumCulled = false;
  mesh.visible = false;
  budget.addMergedStatic('way-trail', mesh, 'arrow heads on the ground along the way, one mesh');

  const marks: Mark[] = Array.from({ length: MARKS }, () => ({ slot: -1, x: 0, z: 0 }));
  let of: Way | null = null;
  let wasByCar = false;
  let asideM = 0;

  function lift(): void {
    for (const mark of marks) mark.slot = -1;
  }

  function lay(at: number, slot: number, way: Way, m: number, frame: TrailFrame): boolean {
    const spot = pointOn(way, m);
    const [back, on] = [pointOn(way, m - 2.5), pointOn(way, m + 2.5)];
    if (spot === null || back === null || on === null) return false;
    // From a little before to a little after, so that they turn a corner one by one.
    const long = Math.hypot(on.x - back.x, on.z - back.z) || 1;
    const [dx, dz] = [(on.x - back.x) / long, (on.z - back.z) / long];
    const aside = frame.byCar ? spot.sideM : asideM;
    const x = spot.x - dz * aside;
    const z = spot.z + dx * aside;
    const y = frame.groundAt(x, z);
    const slope = Math.max(-0.4, Math.min(0.4, frame.groundAt(x + dx, z + dz) - y));
    const size = frame.byCar ? 1.7 : 1;
    HEAD.forEach(([right, ahead], corner) => {
      for (const [half, side] of [
        [0, 1],
        [HEAD.length, -1],
      ] as const) {
        const [r, a] = [right * side * size, ahead * size];
        position.setXYZ(
          at * CORNERS + half + corner,
          x - dz * r + dx * a,
          y + OVER_M + slope * a,
          z + dx * r + dz * a,
        );
      }
    });
    position.needsUpdate = true;
    Object.assign(marks[at]!, { slot, x, z });
    return true;
  }

  return {
    update(frame): void {
      const { way, atM, byCar } = frame;
      mesh.visible = way !== null;
      if (way === null) {
        of = null;
        return;
      }
      const legs = byCar ? 'driving' : 'onFoot';
      const step = STEP_M[legs];
      const aside = byCar ? 0 : asideOf(way, atM, frame.x, frame.z);
      const wanted = Math.max(-ASIDE_M, Math.min(ASIDE_M, aside));
      if (way !== of || byCar !== wasByCar || Math.abs(wanted - asideM) > CROSSED_M) {
        of = way;
        wasByCar = byCar;
        asideM = wanted;
        lift();
      }
      const first = Math.ceil((atM + FIRST_M[legs]) / step);
      let laid = 0;
      marks.forEach((mark, at) => {
        // Each place in the buffer has every sixteenth of them, so none has to be moved up.
        const slot = first + ((((at - first) % MARKS) + MARKS) % MARKS);
        const m = slot * step;
        const isWanted = m < way.lengthM - 3 && m - atM < frame.leftM;
        if (mark.slot !== slot) {
          mark.slot = -1;
          if (isWanted && laid < LAID_A_FRAME && lay(at, slot, way, m, frame)) laid += 1;
        }
        const aheadM = m - atM - FIRST_M[legs];
        const far = 1 - aheadM / (step * MARKS);
        const alpha =
          mark.slot === slot && isWanted
            ? OPACITY * Math.min(1, aheadM / FADE_IN_M) * Math.min(1, far * 1.6)
            : 0;
        for (let corner = 0; corner < CORNERS; corner += 1) {
          colour.setW(at * CORNERS + corner, Math.max(0, alpha));
        }
      });
      colour.needsUpdate = true;
    },
    dispose(): void {
      budget.remove('way-trail');
      geometry.dispose();
      material.dispose();
    },
  };
}
