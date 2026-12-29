/**
 * Lands End: the trail along the cliffs under cypresses, with the Golden Gate between them, a
 * telescope at the best place, and the labyrinth on its point.
 */

import { Mesh, type Scene } from 'three';

import { Steel, type Point } from '../bridge/steel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { playSound, sound } from '../sights/sounds.js';
import { createTelescope } from '../sights/telescope.js';
import type { Blocker } from '../world/blockers.js';
import { cypress, deadTree } from './cypress.js';
import { MIDDLE, labyrinthStones } from './labyrinth.js';
import { boulder } from './masonry.js';
import { blend, chance, mix, shade, smooth, type CoastPart } from './part.js';
import { pathDown, type Way } from './trail.js';

export const LANDS_END: Point = Object.freeze([-7850, 0, -650]);
const way = (...at: (readonly [number, number])[]): Way => at.map(([x, z]): Point => [x, 0, z]);
const TRAIL: readonly Way[] = Object.freeze([
  way([-8009, -198], [-8063, -281], [-8130, -382], [-8145, -432], [-8127, -483], [-8106, -499], [-8046, -513], [-7992, -525], [-7940, -570], [-7931, -574], [-7822, -622], [-7785, -643], [-7720, -623], [-7633, -639], [-7598, -672], [-7560, -706], [-7556, -791], [-7566, -837], [-7510, -881], [-7365, -918]),
  way([-7626, -905], [-7620, -932], [-7613, -958], [-7614, -986]),
]); // prettier-ignore

/** Where one looks down at the strait, and the bridge stands in the middle of the picture. */
const VIEWS = Object.freeze([
  Object.freeze({ x: -8146, z: -446, headingRad: 2.2 }),
  Object.freeze({ x: -7718, z: -634, headingRad: 1.9 }),
]);
const BRASS = 0x9a9d9a;

/** On two legs, with two eyes. */
function telescope(steel: Steel, x: number, y: number, z: number, headingRad: number): void {
  const [ux, uz] = [Math.sin(headingRad), Math.cos(headingRad)];
  steel.bar([x, y - 0.3, z], [x, y + 1.15, z], 0.16, BRASS, 6);
  steel.bar([x, y + 0.02, z], [x, y + 0.1, z], 0.6, shade(BRASS, 0.8), 7);
  steel.bar([x - ux * 0.3, y + 1.42, z - uz * 0.3], [x + ux * 0.3, y + 1.4, z + uz * 0.3], 0.46, 0x3d6a86, 7); // prettier-ignore
  for (const s of [-1, 1]) {
    const [ox, oz] = [uz * 0.1 * s, -ux * 0.1 * s];
    steel.bar([x + ox + ux * 0.28, y + 1.42, z + oz + uz * 0.28], [x + ox + ux * 0.42, y + 1.41, z + oz + uz * 0.42], 0.14, 0x20262c, 6); // prettier-ignore
    steel.bar([x + ox - ux * 0.42, y + 1.43, z + oz - uz * 0.42], [x + ox - ux * 0.28, y + 1.43, z + oz - uz * 0.28], 0.08, 0x20262c, 5); // prettier-ignore
  }
}

function bench(steel: Steel, x: number, y: number, z: number, headingRad: number): Blocker {
  const [ux, uz] = [Math.sin(headingRad), Math.cos(headingRad)];
  const at = (along: number, off: number, up: number): Point => [x + uz * along + ux * off, y + up, z - ux * along + uz * off]; // prettier-ignore
  for (const s of [-1, 1]) {
    steel.bar(at(s * 0.75, 0.15, -0.2), at(s * 0.75, 0.15, 0.44), 0.12, 0x6b5a46, 4);
    steel.bar(at(s * 0.75, -0.2, -0.2), at(s * 0.75, -0.32, 0.95), 0.1, 0x6b5a46, 4);
  }
  for (const off of [-0.1, 0.06, 0.22]) steel.bar(at(-1, off, 0.45), at(1, off, 0.45), 0.13, 0xa88c66, 4, 0.05); // prettier-ignore
  for (const up of [0.66, 0.85]) steel.bar(at(-1, -0.27, up), at(1, -0.29, up), 0.05, 0xa88c66, 4, 0.14); // prettier-ignore
  return { minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.7, maxZ: z + 0.7, maxY: y + 0.8 };
}

const knock = (): Float32Array =>
  sound('coast-stone', 0.2, () => (t) => {
    const ring = (pitch: number, dies: number): number =>
      Math.sin(t * 2 * Math.PI * pitch) * Math.exp(-t * dies);
    return ring(1900, 70) * 0.5 + ring(820, 55) * 0.5 + ring(240, 40) * 0.3;
  });

export function* landsEndPart(host: WorldHost, _scene: Scene): Building<CoastPart> {
  const groundAt = (x: number, z: number): number => host.groundAt(x, z);
  const steel = new Steel(LANDS_END);
  const solids: Blocker[] = [];
  yield* pathDown(steel, groundAt, TRAIL);

  // Trees on both sides, more of them on the side of the hill, and none before a view.
  let tree = 0;
  const main = TRAIL[0]!;
  for (let n = 1; n < main.length; n += 1) {
    const [a, b] = [main[n - 1]!, main[n]!];
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [ux, uz] = [(b[0] - a[0]) / long, (b[2] - a[2]) / long];
    for (let s = 6; s < long; s += 13) {
      tree += 1;
      const side = chance(tree) < 0.68 ? 1 : -1;
      const off = side * (3.6 + chance(tree + 9) * 11);
      const [x, z] = [a[0] + ux * s - uz * off, a[2] + uz * s + ux * off];
      if (VIEWS.some((view) => Math.hypot(view.x - x, view.z - z) < 21)) continue;
      const y = groundAt(x, z);
      if (y < 9) continue;
      cypress(steel, [x, y, z], 6.5 + chance(tree + 3) * 5.5, tree * 17);
      solids.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, maxY: y + 4 });
    }
    yield;
  }
  // Scrub and rock over the drop.
  for (let n = 0; n < 130; n += 1) {
    const k = Math.floor(chance(n + 0.2) * (main.length - 1));
    const [a, b] = [main[k]!, main[k + 1]!];
    const t = chance(n + 40);
    const side = chance(n + 13) < 0.5 ? -1 : 1;
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const off = side * (2.9 + chance(n + 71) * 8);
    const x = mix(a[0], b[0], t) - ((b[2] - a[2]) / long) * off;
    const z = mix(a[2], b[2], t) + ((b[0] - a[0]) / long) * off;
    const r = 0.6 + chance(n + 5) * 1.5;
    boulder(steel, [x, groundAt(x, z) - 0.4, z], r, r * 0.8 + 0.3, blend(0x4f6231, 0x8c7f4c, chance(n + 8)), n * 7); // prettier-ignore
  }
  yield;
  labyrinthStones(0.42).forEach(([x, z], n) => {
    const r = 0.11 + chance(n) * 0.075;
    const y = groundAt(x, z);
    const ink = shade(blend(0x8f897c, 0xb9b0a0, chance(n + 4)), 0.9 + 0.2 * chance(n + 2));
    const turn = chance(n + 6) * 6.283;
    const ring = Array.from({ length: 4 }, (_, k): Point => {
      const a = turn - (k / 4) * Math.PI * 2;
      return [x + Math.cos(a) * r, y - 0.04, z + Math.sin(a) * r * 1.25];
    });
    const head = ring.map(([px, , pz]): Point => [mix(x, px, 0.6), y + r * 1.05, mix(z, pz, 0.6)]);
    steel.walls(ring, head, [ink, shade(ink, 0.84), ink, shade(ink, 0.84)]);
    steel.quad(head[0]!, head[1]!, head[2]!, head[3]!, shade(ink, 1.12));
  });
  deadTree(steel, [-7630, groundAt(-7630, -985), -985]);
  for (const { x, z, headingRad } of VIEWS) {
    telescope(steel, x, groundAt(x, z), z, headingRad);
    const [bx, bz] = [x - Math.sin(headingRad) * 3 + 2.4, z - Math.cos(headingRad) * 3];
    solids.push({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25, maxY: groundAt(x, z) + 1.5 }); // prettier-ignore
    solids.push(bench(steel, bx, groundAt(bx, bz), bz, headingRad));
  }
  yield;

  // The heap in the middle grows by one stone for everybody who has walked all the way.
  const STONES = 7;
  const [mx, mz] = MIDDLE;
  const my = groundAt(mx, mz);
  const firstCorner = steel.corners;
  let top = my;
  const rests: number[] = [];
  for (let n = 0; n < STONES; n += 1) {
    const r = 0.25 - n * 0.026;
    boulder(steel, [mx, top, mz], r, r * 0.75, shade(0xa39a8a, 0.85 + 0.3 * chance(n + 3)), n * 5); // prettier-ignore
    rests.push(top);
    top += r * 0.68;
  }
  const each = (steel.corners - firstCorner) / STONES;
  yield;
  const work = steel.build();
  const mesh = new Mesh(work.geometry, host.materials.get('landmarks'));
  mesh.name = 'coast-lands-end';
  mesh.position.set(...LANDS_END);
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const places = work.geometry.getAttribute('position');
  const lie = (n: number, up: number): void => {
    const first = firstCorner + n * each;
    for (let c = first; c < first + each; c += 1) places.setY(c, stones[c - firstCorner]! + up);
    places.needsUpdate = true;
  };
  const stones = Array.from({ length: each * STONES }, (_, c) => places.getY(firstCorner + c));
  let laid = 3;
  let fallS = -1;
  for (let n = laid; n < STONES; n += 1) lie(n, -60);

  const glass = createTelescope(host);
  let view: (typeof VIEWS)[number] | null = null;
  return {
    meshes: [mesh],
    solids,
    get inSeat() {
      return glass.isOn;
    },
    step(now): void {
      if (glass.isOn && view !== null) {
        if (Math.hypot(view.x - now.x, view.z - now.z) > 4) glass.stop();
        else glass.step(now);
      }
      if (fallS < 0) return;
      fallS += now.deltaS;
      const t = smooth(0, 0.5, fallS) ** 2;
      lie(laid, mix(0.8, 0, t));
      if (fallS < 0.5) return;
      fallS = -1;
      laid += 1;
      playSound(host.mixer, knock(), 0.5);
      host.haptics.play('pickup');
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      if (glass.isOn) {
        return { prompt: 'to step back', run: glass.stop };
      }
      for (const one of VIEWS) {
        if (Math.hypot(one.x - now.x, one.z - now.z) > 1.9) continue;
        return {
          prompt: 'to look through it',
          run(): void {
            view = one;
            glass.start(one.x, groundAt(one.x, one.z) + 1.5, one.z, one.headingRad, 3);
          },
        };
      }
      if (fallS < 0 && Math.hypot(mx - now.x, mz - now.z) < 1.3) {
        return {
          prompt: 'to lay a stone',
          run(): void {
            if (laid >= STONES) {
              // Somebody has to begin again.
              for (let n = 3; n < STONES; n += 1) lie(n, -60);
              laid = 3;
            }
            fallS = 0;
          },
        };
      }
      return null;
    },
    setShown(isShown): void {
      mesh.visible = isShown;
      if (!isShown) glass.stop();
    },
    leave: glass.stop,
  };
}
