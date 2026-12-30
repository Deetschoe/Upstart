/**
 * "There once were the Sutro Baths." The hall of 1896 comes back over its ruin for a few minutes:
 * for whoever looks through the brass viewer at the head of the path, and by itself on evenings
 * when the fog comes in. It grows out of the ground in the order it was built, one can go in, down
 * the slides, off the board and on the trapeze, and then it goes the way it came.
 */

import { type BufferAttribute, Mesh, type PerspectiveCamera } from 'three';

import { wispsAt } from '../bridge/wisps.js';
import { Steel, type Point } from '../bridge/steel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { onlyInMirror } from '../sights/mirror.js';
import type { Building, Spot } from '../sights/scene.js';
import { playSound } from '../sights/sounds.js';
import { createTelescope } from '../sights/telescope.js';
import type { Blocker } from '../world/blockers.js';
import { BARS, chime, createBathsSounds, waltzBar } from './baths-sounds.js';
import { BOARD, SLIDES, TRAPEZE, hallFloor, isTank, onSlide } from './baths-plan.js';
import { bathersOf1896 } from './bathers.js';
import { BATHS, VIEWER, isIn } from './coast-plan.js';
import { litHall, hallGlass } from './hall-1896.js';
import { mix, smooth, type CoastNow } from './part.js';
import { facesOf } from './slices.js';
import { createTroupe } from './troupe.js';

const { deckY, bottomY, waterY, hall } = BATHS;
const COMES_S = 6;
const GOES_S = 5;
const STAYS_S = 260;
const LEFT_BEHIND_M = 190;
/** The fog brings it once while it lasts. */
const FOG = Object.freeze({ from: 1090, to: 1240, enough: 0.35, nearM: 220 });
const EYES_M = 1.2;
const MIRRORED_Y = 13;

/** A way through the air that takes the player along. False when he is in the water. */
type Ride = (deltaS: number, camera: PerspectiveCamera) => boolean;

export interface OldBaths {
  readonly meshes: readonly Mesh[];
  /** True from the moment its deck is there to stand on. */
  readonly isUp: boolean;
  /** Somebody is inside, with walls round him. */
  readonly isIn: boolean;
  readonly inSeat: boolean;
  readonly solids: readonly Blocker[];
  floorAt(x: number, z: number): number | null;
  step(now: Readonly<CoastNow>, isInTunnel: boolean): void;
  offer(now: Readonly<CoastNow>): Spot | null;
  setShown(isShown: boolean): void;
  leave(): void;
}

export function* oldBaths(
  host: WorldHost,
  origin: Point,
  viewerY: number,
  ring: (x: number, z: number) => void,
): Building<OldBaths> {
  const steel = new Steel(origin);
  const solids = yield* litHall(steel);
  yield;
  const work = steel.build();
  yield;
  const iron = new Mesh(work.geometry, host.materials.get('landmarks'));
  iron.name = 'coast-baths-1896';
  const glass = new Mesh(hallGlass(origin), host.materials.get('tyre-smoke'));
  glass.name = 'coast-baths-glass';
  glass.renderOrder = 4;
  for (const mesh of [iron, glass]) {
    mesh.position.set(...origin);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
  }
  iron.receiveShadow = true;
  // What stands over the tanks is all one sees in them.
  const above = onlyInMirror(
    facesOf(work.geometry, (_x, y) => y > MIRRORED_Y),
    iron,
  );
  above.name = 'coast-baths-above';
  yield;
  const troupe = createTroupe(host, 'coast-bathers', bathersOf1896(), 96);
  for (let n = 0; n < BARS; n += 1) {
    yield;
    waltzBar(n);
  }
  const corners = iron.geometry.index!.count;
  const panes = glass.geometry.getAttribute('position').count;
  const sounds = createBathsSounds(host.mixer);
  const viewer = createTelescope(host);
  const panesInk = glass.geometry.getAttribute('color') as BufferAttribute;
  const milk = Float32Array.from(panesInk.array);
  /** At night the panes have the lamps behind them, and it is one great lantern. */
  const warm = (k: number): void => {
    const share = smooth(0.2, 1.2, k) * 0.75;
    for (let n = 0; n < panesInk.count; n += 1) {
      const [r, g, b] = [milk[n * 4]!, milk[n * 4 + 1]!, milk[n * 4 + 2]!];
      panesInk.setXYZ(n, mix(r, 0.62 * k, share), mix(g, 0.36 * k, share), mix(b, 0.13 * k, share));
    }
    panesInk.needsUpdate = true;
  };

  let isWanted = false;
  let isShown = false;
  let there = 0;
  let isInside = false;
  let leftS = 0;
  let hasFogCome = false;
  let glow = 0;
  let ride: Ride | null = null;
  let isSwinging = false;
  let hasLetGo = false;

  const call = (): void => {
    if (isWanted) return;
    isWanted = true;
    leftS = STAYS_S;
    playSound(host.mixer, chime(true), 0.55);
  };
  const send = (): void => {
    if (!isWanted) return;
    isWanted = false;
    playSound(host.mixer, chime(false), 0.45);
  };

  const look = (camera: PerspectiveCamera, [x, y, z]: Point, dx: number, dy: number, dz: number): void => {
    camera.position.set(x, y, z);
    camera.lookAt(x + dx, y + dy, z + dz);
  }; // prettier-ignore
  const splash = (x: number, z: number, headingRad: number): boolean => {
    ride = null;
    isSwinging = false;
    ring(x, z);
    host.mixer.cue('splash', { strength: 1 });
    host.haptics?.play('jump');
    host.movePlayer({ x, z, headingRad }, isTank(x, z) ? bottomY : deckY);
    return false;
  };

  const goDown = (n: number): Ride => {
    const one = SLIDES[n]!;
    const heading = Math.atan2(one.dx, one.dz);
    const upS = one.high / 2.6;
    const downS = 0.9 + one.long / 7;
    let s = 0;
    let isDown = false;
    return (deltaS, camera) => {
      s += deltaS;
      if (s < upS) {
        const t = s / upS;
        look(camera, [one.x + one.dx * (t * 0.7 - 0.5), deckY + t * one.high + EYES_M + Math.abs(Math.sin(t * one.high * 3.5)) * 0.06, one.z + one.dz * (t * 0.7 - 0.5)], one.dx, 0.5 - t * 0.7, one.dz); // prettier-ignore
        return true;
      }
      if (!isDown) {
        isDown = true;
        host.mixer.cue('flyWind', { strength: 0.35, rate: 1.4 });
      }
      const t = Math.min(1, ((s - upS) / downS) ** 1.7);
      const [x, y, z] = onSlide(one, t);
      const [ax, ay, az] = onSlide(one, Math.min(1.12, t + 0.12));
      look(camera, [x, y + 0.75, z], ax - x, ay - y - 0.12, az - z);
      return t < 1 || splash(x + one.dx, z + one.dz, heading);
    };
  };

  const jumpIn = (): Ride => {
    const top = deckY + BOARD.high;
    let s = 0;
    return (deltaS, camera) => {
      s += deltaS;
      if (s < 1.1) {
        look(camera, [BOARD.x, mix(deckY, top, s / 1.1) + 1.5, BOARD.z - 2.6], 0, -0.1, 1);
        return true;
      }
      if (s < 2.6) {
        const t = (s - 1.1) / 1.5;
        look(camera, [BOARD.x, top + 1.55 - Math.max(0, t - 0.8) * 1.6, BOARD.z - 2 + t * (BOARD.out + 1.8)], 0, -0.15 - t * 0.2, 1); // prettier-ignore
        return true;
      }
      const t = s - 2.6;
      const y = top + 1.25 + 4.6 * t - 4.9 * t * t;
      const z = BOARD.z + BOARD.out - 0.2 + t * 2.7;
      // Head first, or once right over on the way for those whom it does not make ill.
      const turn = host.lessMotion?.() === true ? smooth(0, 1.2, t) * 1.2 : smooth(0.1, 1.3, t) * (Math.PI * 2 + 1.2); // prettier-ignore
      camera.position.set(BOARD.x, y, z);
      camera.rotation.set(-turn, Math.PI, 0, 'YXZ');
      return y > waterY || splash(BOARD.x, z, 0);
    };
  };

  const swing = (): Ride => {
    const { x, z, topY, long } = TRAPEZE;
    const from = -0.82;
    let s = 0;
    let fly: { x: number; y: number; vx: number; vy: number } | null = null;
    isSwinging = true;
    hasLetGo = false;
    return (deltaS, camera) => {
      s += deltaS;
      if (fly !== null) {
        fly.vy -= 9.8 * deltaS;
        fly.x += fly.vx * deltaS;
        fly.y += fly.vy * deltaS;
        look(camera, [fly.x, fly.y, z], 1, fly.vy * 0.09, 0);
        const at = Math.min(-8333, Math.max(-8347, fly.x));
        return fly.y > waterY + 0.1 || splash(at, z, Math.PI / 2);
      }
      const speed = Math.sqrt(9.8 / long);
      // It loses a little every time, so nobody hangs there for ever.
      const reach = from * Math.exp(-Math.max(0, s - 0.7) * 0.035);
      const a = s < 0.7 ? from : reach * Math.cos((s - 0.7) * speed);
      const turning = -reach * speed * Math.sin((s - 0.7) * speed);
      const r = long - 0.1;
      const [px, py] = [x + Math.sin(a) * r, topY - Math.cos(a) * r - 0.45];
      look(camera, [px, py, z], 1, a * 0.55 - 0.12, 0);
      if (hasLetGo || s > 24) {
        isSwinging = false;
        fly = { x: px, y: py, vx: s < 0.7 ? 0 : Math.cos(a) * turning * r, vy: s < 0.7 ? 0 : Math.sin(a) * turning * r }; // prettier-ignore
      }
      return true;
    };
  };

  const start = (next: Ride): void => {
    ride = next;
    host.haptics?.play('pickup');
    host.mixer.cue('stepWood', { strength: 0.8 });
  };
  const slides: readonly Spot[] = SLIDES.map((_, n) => ({
    prompt: 'to slide down',
    run: () => {
      start(goDown(n));
    },
  }));
  const board: Spot = { prompt: 'to dive in', run: () => { start(jumpIn()); } }; // prettier-ignore
  const trapeze: Spot = { prompt: 'to swing out', run: () => { start(swing()); } }; // prettier-ignore
  const letGo: Spot = { prompt: 'to let go', run: () => { hasLetGo = true; } }; // prettier-ignore
  const peer: Spot = {
    prompt: 'to see it as it was',
    run: () => {
      viewer.start(VIEWER.x, viewerY + 1.55, VIEWER.z, VIEWER.headingRad, 9, 44);
      call();
    },
  };
  const enough: Spot = {
    prompt: 'to step back',
    run: () => {
      viewer.stop();
      host.mixer.cue('stepWood', { strength: 0.5 });
    },
  };
  const isAt = (now: Readonly<CoastNow>, x: number, z: number, m = 1.7): boolean =>
    Math.hypot(now.x - x, now.z - z) < m;

  return {
    meshes: [iron, above, glass, troupe.mesh],
    solids,
    get isUp() {
      return there > 0.12;
    },
    get isIn() {
      return isInside;
    },
    get inSeat() {
      return ride !== null || viewer.isOn;
    },
    floorAt: (x, z) => (there > 0.12 ? hallFloor(x, z) : null),
    step(now, isInTunnel): void {
      const { x, z, deltaS, minute } = now;
      const away = Math.hypot(Math.max(0, hall.x0 - x, x - hall.x1), Math.max(0, hall.z0 - z, z - hall.z1)); // prettier-ignore
      const isFog = minute > FOG.from && minute < FOG.to && wispsAt(minute) > FOG.enough;
      if (!isFog) hasFogCome = false;
      else if (!hasFogCome && away < FOG.nearM && !isInTunnel && now.onFoot) {
        hasFogCome = true;
        call();
      }
      leftS -= deltaS;
      if (isWanted && ride === null && (leftS < 0 || away > LEFT_BEHIND_M)) send();
      there = Math.min(1, Math.max(0, there + deltaS / (isWanted ? COMES_S : -GOES_S)));
      isInside = there > 0.5 && isIn(hall, x, z);
      iron.visible = isShown && there > 0;
      glass.visible = isShown && there > 0.78;
      above.visible = isShown && there === 1;
      troupe.mesh.visible = isShown && there > 0.9;
      if (troupe.mesh.visible) troupe.step(now);
      else troupe.rest();
      if (!iron.visible) {
        sounds.stop();
      } else {
        const eased = smooth(0, 1, there);
        iron.geometry.setDrawRange(0, Math.floor((eased * corners) / 3) * 3);
        glass.geometry.setDrawRange(0, Math.floor((smooth(0.78, 1, there) * panes) / 3) * 3);
        if (there > 0.9 && !now.held) sounds.step(deltaS, x, z, isInside);
        const lit = now.night ? now.boost : isFog ? 0.7 : 0.12;
        if (Math.abs(lit - glow) > 0.08) {
          glow = lit;
          work.light(glow);
          warm(glow);
        }
      }
      viewer.step(now);
      if (ride !== null) ride(deltaS, now.camera);
    },
    offer(now): Spot | null {
      if (viewer.isOn) return enough;
      if (ride !== null) return isSwinging ? letGo : null;
      if (!now.onFoot) return null;
      if (isAt(now, VIEWER.x, VIEWER.z, 2)) return peer;
      if (there < 1 || !isIn(hall, now.x, now.z) || now.y < deckY - 0.4) return null;
      for (const [n, one] of SLIDES.entries()) if (isAt(now, one.x, one.z)) return slides[n]!;
      if (isAt(now, BOARD.x, BOARD.z - 2.6, 2)) return board;
      return isAt(now, TRAPEZE.from, TRAPEZE.z, 2) ? trapeze : null;
    },
    setShown(want): void {
      isShown = want;
      if (want) return;
      for (const mesh of [iron, above, glass, troupe.mesh]) mesh.visible = false;
      troupe.rest();
      isInside = false;
    },
    leave(): void {
      ride = null;
      isSwinging = false;
      isWanted = false;
      there = 0;
      viewer.stop();
      sounds.stop();
    },
  };
}
