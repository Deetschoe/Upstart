/**
 * Five balls of polished steel in a ring at the corner of the arena, each taller than two people,
 * cut flat where it looks at the others, with a ring of light round the cut. What they mirror is
 * worked out for every corner of them as he walks round: sky, houses, pavement and one another.
 */

import { BufferAttribute, BufferGeometry, type Mesh } from 'three';

import type { ParkPlace, ParkSite } from '../park/parts.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { layOut, meshOf } from '../sights/shapes.js';
import { reflected, type Ball, type Shade } from './steel.js';

const AT = Object.freeze({ x: 2878, z: 1287 });
const RADIUS = 1.87;
const RING_M = 4.6;
const MANY = 5;
/** Of the radius, from its middle to the flat. */
const CUT = 0.62;
const ROWS = 18;
const SIDES = 30;
const LIGHT_ROWS = 2;
/** Steel is polished afresh this often, if he has moved. */
const POLISH_S = 0.07;
const LED = [1, 0.93, 0.78] as const;

function* spheres(host: WorldHost): Building<ParkPlace> {
  const floor = host.streetAt(AT.x, AT.z);
  const balls: readonly Ball[] = Array.from({ length: MANY }, (_, i) => {
    const turn = (i / MANY) * Math.PI * 2 + 0.35;
    return { x: Math.sin(turn) * RING_M, y: RADIUS * 0.97, z: Math.cos(turn) * RING_M, r: RADIUS };
  });
  const positions: number[] = [];
  const mirrors: number[] = [];
  const order: number[] = [];
  /** Which ball each corner is of, or -1 for the light round the cut. */
  const owner: number[] = [];
  const cutAt = Math.acos(CUT);
  for (const [i, one] of balls.entries()) {
    // Its axis runs to the middle of the ring.
    const long = Math.hypot(one.x, one.z);
    const [ax, az] = [-one.x / long, -one.z / long];
    const corner = (
      along: number,
      out: number,
      turn: number,
      whose: number,
      isFlat: boolean,
    ): void => {
      // prettier-ignore
      const [side, up] = [Math.cos(turn) * out, Math.sin(turn) * out];
      const [x, y, z] = [ax * along - az * side, up, az * along + ax * side];
      positions.push(one.x + x * RADIUS, one.y + y * RADIUS, one.z + z * RADIUS);
      mirrors.push(...(isFlat ? [ax, 0, az] : [x, y, z]));
      owner.push(whose);
    };
    const band = (
      rows: number,
      at: (row: number) => readonly [number, number, number, boolean],
    ): void => {
      // prettier-ignore
      const first = positions.length / 3;
      for (let row = 0; row <= rows; row += 1)
        for (let k = 0; k <= SIDES; k += 1) {
          const [along, out, whose, isFlat] = at(row);
          corner(along, out, (k / SIDES) * Math.PI * 2, whose, isFlat);
        }
      for (let row = 0; row < rows; row += 1)
        for (let k = 0; k < SIDES; k += 1) {
          const a = first + row * (SIDES + 1) + k;
          const c = a + SIDES + 1;
          order.push(a, c, a + 1, a + 1, c, c + 1);
        }
    };
    band(ROWS, (row) => {
      const turn = Math.PI + (cutAt - Math.PI) * (row / ROWS);
      return [Math.cos(turn), Math.sin(turn), i, false];
    });
    const rim = Math.sin(cutAt);
    band(LIGHT_ROWS, (row) => [CUT, rim * (1 - row * 0.045), -1, true]);
    band(5, (row) => [CUT, rim * 0.91 * (1 - row / 5), i, true]);
    yield;
  }
  const many = positions.length / 3;
  const geometry = new BufferGeometry();
  const colour = new BufferAttribute(new Float32Array(many * 3), 3);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  // Steel has no shade of its own, so all of it is lit alike, as the ground is.
  geometry.setAttribute(
    'normal',
    new BufferAttribute(
      new Float32Array(many * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setAttribute('color', colour);
  geometry.setIndex(order);
  geometry.computeBoundingSphere();
  const mesh: Mesh = meshOf(host, 'bay-spheres', geometry, { x: AT.x, y: floor, z: AT.z });
  mesh.castShadow = true;
  const here = layOut({ x: AT.x, y: floor, z: AT.z }, 0);
  const half = RADIUS * 0.8;

  const shade: Shade = [0, 0, 0];
  let waitS = 0;
  let seen = { x: 0, y: 0, z: 0, boost: 0 };
  function polish(now: Readonly<Step>): void {
    waitS -= now.deltaS;
    const { x, y, z } = now.camera.position;
    const moved = Math.abs(x - seen.x) + Math.abs(y - seen.y) + Math.abs(z - seen.z);
    if (waitS > 0 || (moved < 0.05 && Math.abs(now.boost - seen.boost) < 0.05)) return;
    waitS = POLISH_S;
    seen = { x, y, z, boost: now.boost };
    const eye = { x: x - AT.x, y: y - floor, z: z - AT.z };
    // Lamps and lit windows are as bright by night, and the sky is not there to be mirrored.
    const lamp = now.night ? now.boost : 1;
    for (let i = 0; i < many; i += 1) {
      const whose = owner[i]!;
      if (whose < 0) {
        colour.setXYZ(i, LED[0] * now.boost, LED[1] * now.boost, LED[2] * now.boost);
        continue;
      }
      const at = i * 3;
      reflected(
        shade,
        eye,
        [positions[at]!, positions[at + 1]!, positions[at + 2]!],
        [mirrors[at]!, mirrors[at + 1]!, mirrors[at + 2]!],
        balls,
        whose,
        now.night,
        lamp,
      );
      colour.setXYZ(i, shade[0], shade[1], shade[2]);
    }
    colour.needsUpdate = true;
  }

  return {
    meshes: [mesh],
    solids: balls.map(({ x, z }) => here.solid(x - half, z - half, x + half, z + half, 3.4)),
    step: polish,
  };
}

export const SPHERE_SITES: readonly ParkSite[] = Object.freeze([
  { name: 'the steel spheres', ...AT, seenM: 190, build: spheres },
]);
