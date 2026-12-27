/**
 * Karl Air's whole fleet: three waiting at the gate, and one that comes and goes on the near
 * runway whenever somebody is around to see it. It is empty. That is how it got clearance.
 */

import { InstancedMesh, Object3D, type Mesh } from 'three';

import type { Mixer, Sound } from '../audio/mixer.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';

import { AIRPORT_Y } from './land.js';
import { Shape, SKIN } from './shape.js';
import { writeOn } from './signs.js';
import { RUNWAYS } from './site.js';
import { STANDS } from './yard-mesh.js';

const NOSE_X = 2668;
const LENGTH = 34;
/** Seconds between two departures, and how long one takes to vanish into the fog. */
const EVERY_S = 50;
const ROLL_MPS2 = 4;
const LIFT_MPS = 72;
const CLIMB = 0.13;
const FLIGHT_S = 46;
const HEAR_M = 1500;

/** Nose towards +z, wheels on the ground at the origin. About 700 triangles. */
export function drawPlane(shape: Shape): void {
  const white = 0xf3f4f5;
  const teal = 0x2f7f86;
  const rings: readonly (readonly [number, number, number])[] = [
    [17, 0.15, 3], [16, 1, 3.1], [14.2, 1.7, 3.3], [11.5, 2, 3.5], [-8, 2, 3.5], [-13, 1.3, 4], [-17, 0.35, 4.6],
  ]; // prettier-ignore
  const sides = 12;
  const at = (
    ring: readonly [number, number, number],
    n: number,
  ): readonly [number, number, number] => {
    const angle = (n / sides) * Math.PI * 2;
    return [Math.sin(angle) * ring[1], ring[2] + Math.cos(angle) * ring[1], ring[0]];
  };
  for (let n = 0; n + 1 < rings.length; n += 1) {
    const front = rings[n];
    const back = rings[n + 1];
    if (front === undefined || back === undefined) continue;
    for (let k = 0; k < sides; k += 1) {
      const belly = k >= 4 && k < 8;
      shape.quad(
        at(front, k),
        at(front, k + 1),
        at(back, k + 1),
        at(back, k),
        belly ? 0xb9c4c8 : white,
      );
    }
  }
  // Windscreen and the row of windows nobody is behind.
  for (const side of [-1, 1]) {
    shape.box(side * 0.62, 4.02, 14.6, 1, 0.5, 0.9, 0x23343c);
    for (let z = -10; z < 11; z += 1.5)
      shape.box(side * 1.97, 3.7, z, 0.1, 0.42, 0.5, 0x86c3cc, SKIN.sign);
    const wing: readonly (readonly [number, number, number])[] = [[1.6, 2.6, 4.4], [15.5, 3.9, -5.6], [15.5, 3.9, -7.4], [1.6, 2.6, -2.6]]; // prettier-ignore
    const tail: readonly (readonly [number, number, number])[] = [[0.4, 4.6, -12.6], [6, 5, -16], [6, 5, -17.2], [0.4, 4.6, -16]]; // prettier-ignore
    for (const [plate, thick] of [
      [wing, 0.35],
      [tail, 0.2],
    ] as const) {
      const [p, q, r, s] = plate.map(([x, y, z]) => [x * side, y, z] as const);
      if (p === undefined || q === undefined || r === undefined || s === undefined) continue;
      const down = (v: readonly [number, number, number]): readonly [number, number, number] => [
        v[0],
        v[1] - thick,
        v[2],
      ];
      const lid = (a: typeof p, b: typeof p, c: typeof p, d: typeof p, hex: number): void => {
        if (side > 0) shape.quad(a, b, c, d, hex);
        else shape.quad(d, c, b, a, hex);
      };
      lid(p, q, r, s, 0xd8dee0);
      lid(down(s), down(r), down(q), down(p), 0x9aa6ab);
      lid(down(p), down(q), q, p, 0xe9edee);
      lid(down(r), down(s), s, r, 0xb9c4c8);
      lid(down(q), down(r), r, q, teal);
    }
    // Engines, hung ahead of the wing.
    for (let k = 0; k < 8; k += 1) {
      const from = (k / 8) * Math.PI * 2;
      const to = ((k + 1) / 8) * Math.PI * 2;
      const x = side * 5.6;
      const ring = (angle: number, z: number, r: number): readonly [number, number, number] => [
        x + Math.sin(angle) * r,
        1.9 + Math.cos(angle) * r,
        z,
      ];
      shape.quad(
        ring(from, 3.6, 0.95),
        ring(to, 3.6, 0.95),
        ring(to, 0.2, 0.7),
        ring(from, 0.2, 0.7),
        teal,
      );
      shape.tri([x, 1.9, 3.3], ring(to, 3.6, 0.95), ring(from, 3.6, 0.95), 0x23282e);
      shape.tri([x, 1.9, 0], ring(from, 0.2, 0.7), ring(to, 0.2, 0.7), 0x23282e);
    }
    shape.box(side * 2.6, 0, -1.4, 0.5, 1.1, 1.1, 0x23282e);
    shape.box(side * 2.6, 1, -1.4, 0.25, 1.6, 0.25, 0x9aa3a8);
    writeOn(
      shape,
      'KARL AIR',
      side * 2.04,
      4.15,
      6,
      0.95,
      side * (Math.PI / 2),
      0x1f4f63,
      SKIN.sign,
    );
  }
  shape.box(0, 0, 12.6, 0.4, 0.9, 0.9, 0x23282e);
  shape.box(0, 0.8, 12.6, 0.2, 1.4, 0.2, 0x9aa3a8);
  // The fin, and the cloud on it.
  const fin = (x: number): readonly (readonly [number, number, number])[] => [[x, 5, -11.4], [x, 10.6, -16], [x, 10.6, -18], [x, 4.8, -16.8]]; // prettier-ignore
  const [a, b, c, d] = fin(0.16);
  const [e, f, g, h] = fin(-0.16);
  if (a && b && c && d && e && f && g && h) {
    shape.quad(a, d, c, b, teal);
    shape.quad(e, f, g, h, teal);
    shape.quad(a, b, f, e, white);
    shape.quad(c, d, h, g, white);
    shape.quad(b, c, g, f, white);
  }
  for (const side of [-1, 1]) {
    for (const [y, z, r] of [
      [7.4, -15, 0.7],
      [7.9, -15.7, 0.85],
      [7.4, -16.5, 0.65],
    ] as const) {
      shape.box(side * 0.2, y - r / 2, z, 0.08, r, r * 1.3, white, SKIN.sign, 0, true);
    }
  }
}

export interface Planes {
  readonly mesh: Mesh;
  /** `near` is how far the listener is from the runway; the plane only flies when it matters. */
  update(deltaS: number, x: number, z: number, mayFly: boolean): void;
  dispose(): void;
}

export function createPlanes(
  budget: SceneBudget,
  materials: MaterialRegistry,
  mixer: Mixer,
): Planes {
  const shape = new Shape(0, 0, 0);
  drawPlane(shape);
  const geometry = shape.geometry();
  const mesh = new InstancedMesh(geometry, materials.get('buildings'), STANDS.length + 1);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  // One draw for all of them, and the moving one leaves any fixed bounds.
  mesh.frustumCulled = false;
  const pose = new Object3D();
  STANDS.forEach((z, n) => {
    pose.position.set(NOSE_X + LENGTH / 2, AIRPORT_Y + 0.05, z);
    pose.rotation.set(0, -Math.PI / 2, 0);
    pose.updateMatrix();
    mesh.setMatrixAt(n, pose.matrix);
  });
  const flying = STANDS.length;
  mesh.count = STANDS.length;
  budget.addInstanced('airport-planes', mesh, 'Karl Air, parked, and the one that leaves');

  const runway = RUNWAYS[0] ?? { x: 0, minZ: 0, maxZ: 0 };
  let clock = EVERY_S - 12;
  let sound: Sound | null = null;

  function hush(): void {
    sound?.stop();
    sound = null;
  }

  return {
    mesh,
    update(deltaS, x, z, mayFly) {
      if (!mayFly) {
        hush();
        mesh.count = STANDS.length;
        return;
      }
      clock += deltaS;
      if (clock < EVERY_S) return;
      const t = clock - EVERY_S;
      if (t > FLIGHT_S) {
        clock = 0;
        mesh.count = STANDS.length;
        hush();
        return;
      }
      const roll = LIFT_MPS / ROLL_MPS2;
      const ground = (ROLL_MPS2 * Math.min(t, roll) ** 2) / 2;
      const air = Math.max(0, t - roll);
      const along = ground + air * LIFT_MPS;
      const climb = Math.min(1, air / 4);
      const up = air * LIFT_MPS * CLIMB * (0.5 + climb / 2);
      const planeZ = runway.maxZ - 420 - along;
      pose.position.set(runway.x, AIRPORT_Y + 0.12 + up, planeZ);
      // Nose north, and lifted once it is flying.
      pose.rotation.set(0, Math.PI, 0);
      pose.rotateX(-CLIMB * 1.3 * climb);
      pose.updateMatrix();
      mesh.setMatrixAt(flying, pose.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = STANDS.length + 1;
      const away = Math.hypot(runway.x - x, planeZ - z, up);
      const loud = Math.max(0, 1 - away / HEAR_M) ** 2 * 0.5;
      if (loud > 0.004) {
        sound ??= mixer.cueLoop('planeRumble', { strength: 0 });
        sound?.setGain(Math.min(1, loud * 2));
        sound?.setRate(0.55 + Math.min(1, t / 8) * 0.35);
      } else hush();
    },
    dispose() {
      hush();
      budget.remove('airport-planes');
      mesh.dispose();
      geometry.dispose();
    },
  };
}
