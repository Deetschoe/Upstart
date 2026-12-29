/**
 * Inside the camera obscura: a dark room, and in the middle of it a white dish on which lies the
 * ocean as it is outside at this moment. The hood on the roof turns, and the picture goes with it.
 *
 * The dish is the still water of the pools (`render/mirror-shader.ts`), which is out of sight from
 * in here, with a picture of its own laid flat on it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  Mesh,
  PerspectiveCamera,
  WebGLRenderTarget,
} from 'three';

import { Steel, type Point } from '../bridge/steel.js';
import { MIRROR_UNIFORMS } from '../render/mirror-shader.js';
import type { Room, WorldHost } from '../runtime/world-layer.js';
import { createMurmur } from '../sights/sounds.js';
import { armThrough } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { CAMERA, CAMERA_BOX } from './cliff-house.js';
import { CLIFF_HOUSE, isIn } from './coast-plan.js';
import type { CoastNow } from './part.js';

const { terraceY, obscura } = CLIFF_HOUSE;
const DISH_R = 1.55;
const DISH_Y = terraceY + 0.98;
const EYE_Y = terraceY + CAMERA.high + 2.35;
/** Once round. The real one takes six minutes, which is longer than anybody here stands still. */
const ROUND_S = 84;
const WIDE_DEG = 38;
const SEEN_M = 46;
const SIZE_PX = 512;

export interface Obscura {
  readonly meshes: readonly [room: Mesh, dish: Mesh];
  readonly room: Room;
  readonly isIn: boolean;
  step(now: Readonly<CoastNow>): void;
  leave(): void;
  dispose(): void;
}

const inside = CAMERA.half - CAMERA.thick;

function walls(): BufferGeometry {
  const { x, z } = obscura;
  const steel = new Steel([x, terraceY, z]);
  const [y0, y1] = [terraceY + 0.02, terraceY + CAMERA.high - 0.1];
  const [l, r, n, s] = [x - inside, x + inside, z - inside, z + inside];
  const [dark, floor, ceiling] = [0x14161b, 0x1c1a1a, 0x0d0e11];
  const d = CAMERA.doorHalf;
  const top = terraceY + 2.4;
  steel.quad([l, y0, n], [r, y0, n], [r, y1, n], [l, y1, n], dark);
  steel.quad([r, y0, s], [l, y0, s], [l, y1, s], [r, y1, s], dark);
  steel.quad([l, y0, s], [l, y0, n], [l, y1, n], [l, y1, s], dark);
  steel.quad([r, y0, n], [r, y0, z - d], [r, y1, z - d], [r, y1, n], dark);
  steel.quad([r, y0, z + d], [r, y0, s], [r, y1, s], [r, y1, z + d], dark);
  steel.quad([r, top, z - d], [r, top, z + d], [r, y1, z + d], [r, y1, z - d], dark);
  steel.quad([l, y0, s], [r, y0, s], [r, y0, n], [l, y0, n], floor);
  steel.quad([l, y1, n], [r, y1, n], [r, y1, s], [l, y1, s], ceiling);
  const ring = (radius: number, y: number): Point[] =>
    Array.from({ length: 20 }, (_, k) => {
      const turn = (-k / 20) * Math.PI * 2;
      return [x + Math.cos(turn) * radius, y, z + Math.sin(turn) * radius];
    });
  steel.walls(ring(0.7, terraceY), ring(DISH_R + 0.02, DISH_Y - 0.3), 0x24262b);
  steel.walls(ring(DISH_R + 0.1, DISH_Y - 0.3), ring(DISH_R + 0.1, DISH_Y + 0.05), 0x54402a);
  steel.walls(ring(DISH_R + 0.1, DISH_Y + 0.05), ring(DISH_R, DISH_Y + 0.05), 0x6d5436);
  // The shaft the light comes down.
  steel.walls(ring(0.42, y1 - 0.75), ring(0.42, y1), 0x2c2f35);
  return steel.build().geometry;
}

function disc(): BufferGeometry {
  const RIM = 28;
  const at = new Float32Array((RIM + 1) * 3);
  const ink = new Float32Array((RIM + 1) * 3).fill(2.5);
  const up = new Float32Array((RIM + 1) * 3);
  const index: number[] = [];
  for (let n = 0; n <= RIM; n += 1) up[n * 3 + 1] = 1;
  for (let n = 0; n < RIM; n += 1) {
    const turn = (n / RIM) * Math.PI * 2;
    at[(n + 1) * 3] = Math.cos(turn) * DISH_R;
    at[(n + 1) * 3 + 2] = Math.sin(turn) * DISH_R;
    index.push(0, 1 + ((n + 1) % RIM), 1 + n);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('color', new BufferAttribute(ink, 3));
  geometry.setIndex(index);
  return geometry;
}

export function createObscura(host: WorldHost): Obscura {
  const { x, z } = obscura;
  const room = new Mesh(walls(), host.materials.get('landmarks'));
  room.name = 'coast-camera';
  const dish = new Mesh(disc(), host.materials.get('mirror'));
  dish.name = 'coast-dish';
  room.position.set(x, terraceY, z);
  dish.position.set(x, DISH_Y, z);
  for (const mesh of [room, dish]) {
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = false;
  }
  const target = new WebGLRenderTarget(SIZE_PX, SIZE_PX, { type: HalfFloatType, samples: 0 });
  const eye = new PerspectiveCamera(WIDE_DEG, 1, 1, 9000);
  eye.position.set(x, EYE_Y, z);
  const hum = createMurmur(host.mixer, [['ambWind', 0.16]]);
  let isInside = false;
  let turnRad = -Math.PI / 2;
  let frame = 0;

  dish.onBeforeRender = (renderer, scene, camera): void => {
    if (!isInside || camera === eye) return;
    // The whole dish is one square picture, up on it being away from the door.
    MIRROR_UNIFORMS.mirrorFrom.value.set(
      0, 0, -1 / (2 * DISH_R), 0.5 + z / (2 * DISH_R),
      -1 / (2 * DISH_R), 0, 0, 0.5 + x / (2 * DISH_R),
      0, 0, 0, 0,
      0, 0, 0, 1,
    ); // prettier-ignore
    MIRROR_UNIFORMS.mirrorLevel.value = DISH_Y;
    MIRROR_UNIFORMS.mirrorDeep.value.setRGB(0, 0, 0);
    MIRROR_UNIFORMS.mirrorMap.value = target.texture;
    frame += 1;
    // Every other frame is enough for something that turns this slowly.
    if (frame % 2 === 0) return;
    const into = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const moves = scene.matrixWorldAutoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    dish.visible = false;
    room.visible = false;
    MIRROR_UNIFORMS.mirrorMap.value = null;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(into);
    MIRROR_UNIFORMS.mirrorMap.value = target.texture;
    dish.visible = true;
    room.visible = true;
    scene.matrixWorldAutoUpdate = moves;
    renderer.shadowMap.autoUpdate = shadows;
  };

  const box = (minX: number, minZ: number, maxX: number, maxZ: number, high = 9): Blocker => ({
    minX, maxX, minZ, maxZ, maxY: terraceY + high,
  }); // prettier-ignore
  const half = CAMERA.half;
  const d = CAMERA.doorHalf;
  const q = DISH_R * 0.86;
  const blockers = [
    box(x - half - 1, z - half - 1, x + half, z - inside),
    box(x - half - 1, z + inside, x + half, z + half + 1),
    box(x - half - 1, z - half, x - inside, z + half),
    box(x + inside, z - half, x + half, z - d),
    box(x + inside, z + d, x + half, z + half),
    box(x - q, z - q, x + q, z + q, 1),
  ];
  const isOpen = (px: number, py: number, pz: number): boolean =>
    Math.abs(px - x) < inside - 0.15 &&
    Math.abs(pz - z) < inside - 0.15 &&
    py < terraceY + CAMERA.high - 0.5;

  return {
    meshes: [room, dish],
    get isIn() {
      return isInside;
    },
    room: {
      id: 'coast-camera',
      floorAt: (px, pz) => (isIn(CAMERA_BOX, px, pz, 0.6) ? terraceY : null),
      blockers,
      armClear: (from, to) => armThrough(from, to, isOpen),
    },
    step(now): void {
      const was = isInside;
      isInside =
        now.onFoot && isIn(CAMERA_BOX, now.x, now.z, -CAMERA.thick * 0.5) && Math.abs(now.y - terraceY) < 1.5; // prettier-ignore
      const away = Math.hypot(now.x - x, now.z - z);
      room.visible = away < SEEN_M;
      dish.visible = isInside;
      if (isInside !== was) {
        if (isInside) hum.start();
        else hum.stop();
      }
      if (!isInside) return;
      turnRad += (now.deltaS / ROUND_S) * Math.PI * 2;
      eye.lookAt(x + Math.sin(turnRad) * 100, EYE_Y - 7, z + Math.cos(turnRad) * 100);
      eye.updateMatrixWorld();
    },
    leave(): void {
      isInside = false;
      hum.stop();
      room.visible = false;
      dish.visible = false;
    },
    dispose(): void {
      hum.stop();
      target.dispose();
    },
  };
}
