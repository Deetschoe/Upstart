/**
 * The open gallery at the head of the tower. Its stone is the tower's own, which stands in the
 * city, and the city is all round it: only the things on its floor are put up here.
 */

import type { PerspectiveCamera } from 'three';

import { PlaceBuilder, type Paint } from '../../places/place-builder.js';
import type { WorldPose } from '../../runtime/world-layer.js';
import { COIT } from '../../world/landmarks/coit-plan.js';
import type { Building, Hall, SightHost, Spot, Step } from '../scene.js';
import { armThrough, layOut, meshesOf, outlined, ringWall } from '../shapes.js';
import { createMurmur, playSound, sound } from '../sounds.js';
import { COIT_ART } from './coit-art.js';
import { liftFront } from './coit-lobby.js';

const FLOOR = COIT.foot + COIT.floor;
/** The walk between the lift and the parapet. */
const [WALK_IN, WALK_OUT] = [COIT.core + 0.32, COIT.inner - 0.28];
const CEILING = COIT.ceiling - COIT.floor;
const STEPS = 24;
const IRON: Paint = Object.freeze({ hex: 0x3f5c56 });
const BRASS: Paint = Object.freeze({ hex: 0xc99a3f });
/**
 * Which of the arches have a telescope in them, as turns from the way out of the lift, and what
 * it is left pointing at: the way there, and how many metres lower that is a hundred metres on.
 */
const GLASSES = Object.freeze([
  // The clock on the waterfront with the bridge behind it.
  { turn: 5.236, aim: 5.43, down: 6 },
  // The towers downtown.
  { turn: 4.189, aim: 4.2, down: -1.5 },
  // Russian Hill.
  { turn: 2.618, aim: 2.9, down: 4.5 },
]);
const NARROW = 13;
const WALKS_OFF_MPS = 0.7;

const coin = (): Float32Array =>
  sound('coit-coin', 0.5, () => (t) => {
    const ring = (from: number, pitch: number, dies: number): number =>
      t < from ? 0 : Math.sin((t - from) * 2 * Math.PI * pitch) * Math.exp(-(t - from) * dies);
    return ring(0, 3100, 40) * 0.35 + ring(0.09, 2300, 45) * 0.3 + ring(0.24, 240, 34) * 0.55;
  });

interface Telescope {
  readonly isOn: boolean;
  start(x: number, y: number, z: number, headingRad: number, downM: number): void;
  step(now: Readonly<Step>): void;
  stop(): void;
}

/** Holds the camera at the eyepiece. He turns it as he turns his head, only a third as fast. */
function telescope({ host }: SightHost): Telescope {
  let ring: HTMLElement | null = null;
  let camera: PerspectiveCamera | null = null;
  let fovBefore = 0;
  let from = { x: 0, y: 0, z: 0, headingRad: 0, downM: 0 };
  let turned = 0;
  let last: number | null = null;
  let atS = 0;
  const stop = (): void => {
    ring?.remove();
    ring = null;
    if (camera !== null) {
      camera.fov = fovBefore;
      camera.updateProjectionMatrix();
    }
    camera = null;
  };
  return {
    get isOn() {
      return ring !== null;
    },
    start(x, y, z, headingRad, downM): void {
      if (ring !== null) return;
      from = { x, y, z, headingRad, downM };
      turned = 0;
      last = null;
      atS = 0;
      playSound(host.mixer, coin(), 0.5);
      ring = document.createElement('div');
      ring.style.cssText =
        'position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;transition:opacity .25s;' +
        'background:radial-gradient(circle at 50% 50%,transparent 0 43vmin,rgba(8,10,12,.55) 44.5vmin,#07090b 46.5vmin)';
      host.container.append(ring);
      const shown = ring;
      requestAnimationFrame(() => {
        shown.style.opacity = '1';
      });
    },
    step(now): void {
      if (ring === null) return;
      if (camera === null) {
        camera = now.camera;
        fovBefore = camera.fov;
      }
      atS += now.deltaS;
      // The runtime has just turned the camera behind the player: what it turned by is taken over.
      const { x: qx, y: qy, z: qz, w: qw } = camera.quaternion;
      const aimX = -2 * (qx * qz + qw * qy);
      const aimZ = -(1 - 2 * (qx * qx + qy * qy));
      const aim = Math.atan2(aimX, aimZ);
      if (last !== null) {
        const by = Math.atan2(Math.sin(aim - last), Math.cos(aim - last));
        turned = Math.min(0.95, Math.max(-0.95, turned + by * 0.34));
      }
      last = aim;
      const heading = from.headingRad + turned;
      const sway = Math.sin(atS * 0.9) * 0.0009;
      camera.position.set(from.x, from.y, from.z);
      camera.lookAt(
        from.x + Math.sin(heading) * 100,
        from.y - from.downM + sway * 100,
        from.z + Math.cos(heading) * 100,
      );
      const eased = 1 - Math.max(0, 1 - atS / 0.7) ** 3;
      camera.fov = fovBefore + (NARROW - fovBefore) * eased;
      camera.updateProjectionMatrix();
    },
    stop,
  };
}

/** Floor of the gallery under its middle, and the plan turned the way the tower is. */
const LAID = layOut(
  { x: COIT.x, y: FLOOR, z: COIT.z },
  // Local +z is out of the lift, over the street door.
  Math.PI / 2 + (COIT.turnDeg * Math.PI) / 180,
);

const onWalk = (turn: number, radius: number): readonly [x: number, z: number] =>
  LAID.out(Math.sin(turn) * radius, Math.cos(turn) * radius);

/** Out of the lift, with the bay ahead. */
export function topLanding(): WorldPose {
  const [x, z] = onWalk(0, 3.3);
  return { x, z, headingRad: LAID.yawRad, lookRad: LAID.yawRad };
}
export const TOP_Y = FLOOR;

export function* coitTop(sight: SightHost, night: boolean, descend: () => void): Building<Hall> {
  const { host } = sight;
  const b = new PlaceBuilder();
  const { core } = COIT;
  // Red tiles from wall to wall, laid in rings.
  for (let i = 0; i < 36; i += 1) {
    const [t0, t1] = [(i / 36) * Math.PI * 2, ((i + 1) / 36) * Math.PI * 2];
    for (const [r0, r1] of [
      [core, 3.1],
      [3.1, 4.2],
      [4.2, COIT.inner],
    ] as const) {
      b.quad(
        [Math.sin(t0) * r1, 0.015, Math.cos(t0) * r1],
        [Math.sin(t1) * r1, 0.015, Math.cos(t1) * r1],
        [Math.sin(t1) * r0, 0.015, Math.cos(t1) * r0],
        [Math.sin(t0) * r0, 0.015, Math.cos(t0) * r0],
        { uv: COIT_ART.floor },
        [0, 0, 0.5, 0.5],
      );
    }
  }
  yield;
  b.at(0, 0, core + 0.08, 0, () => {
    liftFront(b, 1.32, 3.1, { hex: 0xe9ddc2 });
    b.box(0, 3.1, -0.1, 2.9, 0.16, 0.6, { hex: 0xe9ddc2 });
  });
  // A lamp over every other arch, and a rail inside the parapet.
  const lit = night ? 2.4 : 1.1;
  for (let i = 0; i < COIT.arches; i += 1) {
    const turn = ((i + 0.5) / COIT.arches) * Math.PI * 2;
    b.at(
      Math.sin(turn) * (COIT.inner - 0.03),
      0,
      Math.cos(turn) * (COIT.inner - 0.03),
      turn,
      () => {
        if (i % 2 === 0) {
          b.box(0, CEILING - 0.63, -0.34, 0.03, 0.63, 0.03, IRON);
          b.box(0, CEILING - 0.65, -0.34, 0.3, 0.05, 0.3, IRON);
          b.shining(() => {
            b.box(0, CEILING - 0.95, -0.34, 0.24, 0.32, 0.24, { hex: 0xffe2ab, glow: lit });
          });
        }
      },
    );
  }
  for (const { turn } of GLASSES) {
    const at = 4.05;
    b.at(Math.sin(turn) * at, 0, Math.cos(turn) * at, turn, () => {
      b.tin(0, 0, 0, 0.24, 0.2, 0.08, IRON, { sides: 10 });
      b.tin(0, 0.08, 0, 0.07, 0.055, 1.1, IRON, { sides: 8, top: null });
      b.box(0, 1.14, 0, 0.12, 0.12, 0.16, IRON);
      // The head: two round glasses in one housing, with a slot for the coin.
      b.box(0, 1.24, 0, 0.34, 0.26, 0.4, IRON, { hex: 0x4d7068 });
      for (const side of [-0.08, 0.08]) {
        b.box(side, 1.31, 0.24, 0.11, 0.11, 0.1, BRASS, { hex: 0x9fc6d4, glow: 1 });
        b.box(side, 1.32, -0.23, 0.07, 0.07, 0.07, { hex: 0x1d2422 });
      }
      b.box(0.19, 1.28, 0, 0.04, 0.12, 0.09, BRASS);
    });
  }
  yield;
  const built = b.finish();
  const meshes = meshesOf(host, 'sight-coit-top', built, LAID.at);
  for (const mesh of meshes) mesh.rotation.y = LAID.yawRad;
  const glass = telescope(sight);
  const wind = createMurmur(host.mixer, [['ambWind', 0.55]]);
  const ring = (radius: number, inward: boolean): (readonly [number, number])[] => {
    const points = Array.from({ length: STEPS }, (_, i) =>
      onWalk((i / STEPS) * Math.PI * 2, radius),
    );
    return inward ? points.reverse() : points;
  };
  let boosted = 0;
  const lift: Spot = { prompt: 'to ride down', run: descend };
  const back: Spot = {
    prompt: 'to step back',
    run: () => {
      glass.stop();
    },
  };
  const looks = GLASSES.map(({ turn, aim, down }) => {
    const [x, z] = onWalk(turn, 3.6);
    const [ex, ez] = onWalk(turn, COIT.outer + 0.25);
    return {
      x,
      z,
      spot: {
        prompt: 'to look through it',
        run(): void {
          // The glass itself is through the arch, or its edges would be all there is to see.
          glass.start(ex, FLOOR + 1.62, ez, LAID.yawRad + aim, down);
        },
      },
    };
  });
  const [doorX, doorZ] = onWalk(0, core + 1.1);
  const visitor = (turn: number): WorldPose => {
    const [x, z] = onWalk(turn, 4.1);
    return { x, z, headingRad: LAID.yawRad + turn };
  };
  return {
    meshes,
    people: [
      {
        id: 'optimist',
        at: visitor(1.05),
        y: FLOOR,
        says: ['I can see my rent from here.'],
      },
      {
        id: 'dogWalker',
        at: visitor(3.4),
        y: FLOOR,
        says: ['On a clear day you can see the fog coming.'],
      },
    ],
    light: null,
    farM: 0,
    room: {
      id: 'coit-top',
      floorAt: () => FLOOR,
      blockers: [
        // Nobody gets past the parapet, however fast he runs at it.
        ringWall(ring(WALK_OUT + 0.35, false), ring(COIT.outer + 6, false), FLOOR + 9),
        outlined(ring(WALK_IN - 0.32, true), FLOOR + 9),
        ...GLASSES.map(({ turn }) => {
          const [x, z] = onWalk(turn, 4.05);
          return { minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, maxY: FLOOR + 1.5 };
        }),
      ],
      armClear: (from, to) =>
        armThrough(from, to, (x, y, z) => {
          const away = Math.hypot(x - COIT.x, z - COIT.z);
          const up = y - FLOOR;
          return (
            up > 0.2 &&
            up < COIT.ceiling - COIT.floor - 0.3 &&
            away > core + 0.25 &&
            away < COIT.inner - 0.12
          );
        }),
    },
    exits: [],
    get inSeat() {
      return glass.isOn;
    },
    step(now): void {
      wind.start();
      // Walking off is a way to put it down as well.
      if (glass.isOn && now.speedMps > WALKS_OFF_MPS) glass.stop();
      glass.step(now);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        built.light(now.boost);
      }
    },
    offer(now): Spot | null {
      if (glass.isOn) return back;
      if (Math.hypot(doorX - now.x, doorZ - now.z) < 1.5) return lift;
      return looks.find(({ x, z }) => Math.hypot(x - now.x, z - now.z) < 1.25)?.spot ?? null;
    },
    leave(): void {
      wind.stop();
      glass.stop();
    },
  };
}
