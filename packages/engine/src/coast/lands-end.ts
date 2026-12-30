/**
 * Lands End: the trail along the cliffs under cypresses, with the Golden Gate between them, a
 * telescope at the best place, and the labyrinth on its point.
 */

import { Mesh, type Scene } from 'three';

import { Steel, type Point } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { playSound, sound } from '../sights/sounds.js';
import { createTelescope } from '../sights/telescope.js';
import type { Blocker } from '../world/blockers.js';
import { LANDS_END_VIEWS, LANDS_END_WAYS, isInView } from './coast-plan.js';
import { cypress, deadTree } from './cypress.js';
import { MIDDLE, labyrinthStones } from './labyrinth.js';
import { bench, eyepiece } from './lookout.js';
import { boulder } from './masonry.js';
import { blend, chance, mix, shade, smooth, type CoastPart } from './part.js';
import { slicesOf } from './slices.js';
import { pathDown, type Way } from './trail.js';

export const LANDS_END: Point = Object.freeze([-7850, 0, -650]);
const TRAIL: readonly Way[] = LANDS_END_WAYS.map((way) => way.map(([x, z]): Point => [x, 0, z]));

const VIEWS = LANDS_END_VIEWS;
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
  yield* pathDown(steel, groundAt, TRAIL, false);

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
      if (isInView(x, z)) continue;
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
    const r = 0.45 + chance(n + 5) * 0.75;
    steel.of(coastCode(COAST_SURFACE.scrub, chance(n + 17)), () => {
      boulder(steel, [x, groundAt(x, z) - 0.3, z], r, r * 0.6 + 0.3, blend(0x4f6231, 0x8c7f4c, chance(n + 8)), n * 7); // prettier-ignore
    });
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
    eyepiece(steel, x, groundAt(x, z), z, headingRad);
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
  // Under five hundred metres of cypresses nobody sees both ends.
  const pieces = slicesOf(mesh, 'x', [-8170, -7990, -7800, -7350], 85);
  let isUp = false;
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
    meshes: pieces.meshes,
    solids,
    get inSeat() {
      return glass.isOn;
    },
    step(now): void {
      pieces.near(now.x, isUp);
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
      isUp = isShown;
      if (isShown) return;
      pieces.near(0, false);
      glass.stop();
    },
    leave: glass.stop,
  };
}
