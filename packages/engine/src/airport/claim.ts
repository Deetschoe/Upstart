/** Everybody who has just landed, and their bags going round: `arrivals.ts` on the screen. */

import { Color, InstancedMesh, Object3D, type Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';

import {
  arrivalsAt, bagsOn, BELT_LONG, beltM, CREW, crewAt, crewOut, OFF_PLANE, onBelt, passengerAt, type Walker,
} from './arrivals.js'; // prettier-ignore
import { createFigures, type FigureLooks } from './figures.js';
import { BELTS } from './hall-plan.js';
import { drawCase } from './rigs.js';
import { Shape, SKIN } from './shape.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';
import { localA, localB, turnOf, worldX, worldZ, type Terminal } from './terminals.js';

const SEEN_M = 85;
/** Nobody sees a bag from the pier. */
const BELT_SEEN_M = 45;
const SLATS = 46;
const BELT_Y = 0.42;

const CASES = [0xb8452f, 0x2b3a4a, 0x2f7a78, 0xd9a13a, 0x59606a, 0x6a4a7a, 0xe0d8c8, 0x33565e];
const UNIFORM = 0x1f2a44;

const PASSENGERS: readonly FigureLooks[] = Array.from({ length: OFF_PLANE * 2 }, (_, n) => ({
  trolley: CASES[(n * 5 + 1) % CASES.length] ?? 0,
}));
const CREWS: readonly FigureLooks[] = Array.from({ length: CREW * 3 }, (_, n) => {
  const [skin, hair] = ([[0xe3b48f, 0x3a2a20], [0x8c5a3c, 0x1d1a18], [0xc68a5e, 0x24201d], [0xf0c8a6, 0x8a5a34]] as const)[n % 4] ?? [0xe3b48f, 0x3a2a20];
  return { wears: { skin, hair, top: UNIFORM, legs: UNIFORM, pack: 0x2f3a55 }, trolley: 0x22272d };
}); // prettier-ignore

export interface ClaimHall {
  readonly meshes: readonly Mesh[];
  update(t: Terminal, minute: number, x: number, z: number, elapsedS: number): void;
  hide(): void;
  dispose(): void;
}

export function createClaimHall(host: WorldHost): ClaimHall {
  const { budget, materials } = host;
  const people = createFigures(host, 'airport-landed', { x: FRONT_X, y: FLOOR_Y, z: DOOR_Z }, [...PASSENGERS, ...CREWS], 907);
  people.mesh.castShadow = false;
  budget.addMergedStatic(people.mesh.name, people.mesh, 'passengers and crews off the planes');

  const many = (id: string, draw: (shape: Shape) => void, count: number, note: string): InstancedMesh => {
    const shape = new Shape(0, 0, 0);
    draw(shape);
    const mesh = new InstancedMesh(shape.geometry(), materials.get('buildings'), count);
    mesh.name = id;
    mesh.count = 0;
    mesh.frustumCulled = false;
    return budget.addInstanced(id, mesh, note);
  };
  const slats = many('airport-belt-slats', (slat) => {
    slat.slab(-0.44, 0.44, -0.04, 0.04, 0, 0x4a5157, SKIN.sign);
  }, SLATS * 2, 'the belts turning');
  const bags = many('airport-belt-bags', drawCase, 32, 'bags on the belts');
  const hues = CASES.map((hex) => new Color(hex));
  for (let n = 0; n < 32; n += 1) bags.setColorAt(n, hues[n % hues.length] ?? new Color());
  const meshes: readonly Mesh[] = Object.freeze([people.mesh, slats, bags]);
  const pose = new Object3D();

  function lay(mesh: InstancedMesh, t: Terminal, at: { a: number; b: number; facing: number }, up: number): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    pose.position.set(worldX(t, at.a, at.b), FLOOR_Y + up, worldZ(t, at.a, at.b));
    pose.rotation.set(0, at.facing + turnOf(t), 0);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.count += 1;
  }

  function hide(): void {
    for (const mesh of meshes) mesh.visible = false;
  }

  return {
    meshes,
    hide,
    update(t, minute, x, z, elapsedS) {
      const now = arrivalsAt(t, minute);
      people.clear();
      const put = (n: number, who: Walker | null): void => {
        if (who === null) return;
        const [wx, wz] = [worldX(t, who.a, who.b), worldZ(t, who.a, who.b)];
        if (Math.hypot(wx - x, wz - z) > SEEN_M) return;
        const bearing = who.isLifting ? 'lift' : who.hasCase ? 'pull' : 'free';
        people.put(n, { x: wx, y: FLOOR_Y, z: wz, yaw: who.facing + turnOf(t), walkedM: who.walkedM, bearing, hasCase: who.hasCase, mps: 1.3 }, elapsedS);
      };
      for (const one of now) {
        for (let n = 0; n < OFF_PLANE; n += 1) put(one.belt * OFF_PLANE + n, passengerAt(t, one, n));
        for (let n = 0; n < CREW; n += 1) put(2 * OFF_PLANE + one.belt * CREW + n, crewAt(t, one, n));
      }
      for (let n = 0; n < CREW; n += 1) put(2 * (OFF_PLANE + CREW) + n, crewOut(t, minute, n));
      people.show();

      const [a, b] = [localA(t, x, z), localB(t, x, z)];
      slats.count = 0;
      bags.count = 0;
      if (t.hasClaim && Math.hypot(a - BELTS[0].a, b - 54) < BELT_SEEN_M) {
        for (const belt of [0, 1] as const) {
          const one = now.find((each) => each.belt === belt);
          const m = beltM(one);
          for (let n = 0; n < SLATS; n += 1) {
            const at = onBelt(belt, m + (n / SLATS) * BELT_LONG);
            lay(slats, t, { ...at, facing: at.facing }, BELT_Y + 0.012);
          }
          for (const bag of bagsOn(belt, one)) {
            const hue = hues[bag.hue % hues.length];
            if (hue !== undefined && bags.count < bags.instanceMatrix.count) bags.setColorAt(bags.count, hue);
            lay(bags, t, { ...bag, facing: bag.facing + 0.3 * ((bag.hue % 5) - 2) }, BELT_Y + 0.02 + bag.up);
          }
        }
      }
      for (const mesh of [slats, bags]) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (bags.instanceColor !== null) bags.instanceColor.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      slats.dispose();
      bags.dispose();
    },
  };
} // prettier-ignore
