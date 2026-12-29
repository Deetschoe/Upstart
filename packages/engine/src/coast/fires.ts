/**
 * Driftwood fires on the sand between the two ends of the park, in the rings of stone that are
 * there for them. They are lit when the sun is low. One can sit down at them.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, type Material } from 'three';

import type { Steel } from '../bridge/steel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Spot } from '../sights/scene.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import { shoreAt } from './coast-plan.js';
import { boulder, rod } from './masonry.js';
import { chance, mix, smooth, type CoastNow } from './part.js';

export const FIRES = Object.freeze({
  fromZ: 960,
  everyM: 74,
  count: 9,
  inlandM: 37,
  /** The sun is this low when they are lit. */
  litBelow: 0.2,
  seatM: 1.75,
});

export interface Fire {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
const rings: Fire[] = [];

/** The fire nearest to a place along the beach, or one of its neighbours. */
export function nearFire(z: number, next = 0): Fire | null {
  if (rings.length === 0) return null;
  const middle = Math.round((z - FIRES.fromZ) / FIRES.everyM);
  // The three nearest, and never the same one twice.
  const k = Math.min(FIRES.count - 2, Math.max(1, middle)) + next;
  return rings[k] ?? null;
}

/** The stones, the logs to sit on, and what is in the fire. */
export function buildFireRings(
  steel: Steel,
  groundAt: (x: number, z: number) => number,
): Blocker[] {
  rings.length = 0;
  const solids: Blocker[] = [];
  for (let n = 0; n < FIRES.count; n += 1) {
    const z = FIRES.fromZ + n * FIRES.everyM;
    const x = shoreAt(z) + FIRES.inlandM;
    const y = groundAt(x, z);
    rings.push({ x, y, z });
    for (let k = 0; k < 9; k += 1) {
      const a = (k / 9) * Math.PI * 2;
      boulder(steel, [x + Math.cos(a) * 0.72, y - 0.08, z + Math.sin(a) * 0.72], 0.24, 0.3, 0x8b8478, n * 9 + k); // prettier-ignore
    }
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2 + n;
      steel.bar([x + Math.cos(a) * 0.55, y + 0.05, z + Math.sin(a) * 0.55], [x - Math.cos(a) * 0.08, y + 0.62, z - Math.sin(a) * 0.08], 0.13, k % 2 === 0 ? 0x4a3a2c : 0x2a231e, 4); // prettier-ignore
    }
    for (const a of [0.9, 2.15, 3.4, 4.9]) {
      const at = a + z;
      const [lx, lz] = [x + Math.sin(at) * (FIRES.seatM + 0.08), z + Math.cos(at) * (FIRES.seatM + 0.08)]; // prettier-ignore
      // The free one is the thickest, as high as the player's knees when he sits.
      const [wide, high] = a > 4 ? [0.56, 0.23] : [0.4, 0.18];
      const [ux, uz] = [Math.cos(at) * 0.75, -Math.sin(at) * 0.75];
      rod(
        steel,
        [lx - ux, y + high, lz - uz],
        [lx + ux, y + high, lz + uz],
        wide,
        0x9b8a74,
        6,
        0xc9b592,
      );
    }
    solids.push({ minX: x - 0.75, maxX: x + 0.75, minZ: z - 0.75, maxZ: z + 0.75, maxY: y + 0.7 });
  }
  return solids;
}

const TONGUES = 9;
const SPARKS = 10;
const RIM = 12;
const EACH = TONGUES * 5 + SPARKS * 3 + RIM + 1;
const LIT = 3;
const HOT = Object.freeze([1, 0.62, 0.18] as const);
const RED = Object.freeze([1, 0.24, 0.05] as const);

const crackle = (): Float32Array =>
  sound('coast-fire', 2.6, () => {
    const low = noise(0.93);
    const high = noise(0.2);
    let loud = 0;
    return (t) => {
      if (chance(Math.floor(t * 22050) * 0.37) > 0.9993) loud = 0.5 + chance(t * 91) * 0.5;
      loud *= 0.985;
      const edge = Math.min(1, t * 6, (2.6 - t) * 6);
      return (low() * 0.5 + high() * loud) * edge;
    };
  });

export interface FirePart {
  readonly mesh: Mesh;
  readonly isSitting: boolean;
  step(now: Readonly<CoastNow>, level: number): void;
  offer(now: Readonly<CoastNow>): Spot | null;
  leave(): void;
}

export function createFires(host: WorldHost, smoke: Material): FirePart {
  const at = new Float32Array(LIT * EACH * 3);
  const up = new Float32Array(LIT * EACH * 3);
  const ink = new Float32Array(LIT * EACH * 4);
  for (let n = 0; n < LIT * EACH; n += 1) up[n * 3 + 1] = 1;
  const index: number[] = [];
  for (let f = 0; f < LIT; f += 1) {
    let c = f * EACH;
    // A pool of light on the sand, a disc with nothing at its rim.
    for (let k = 0; k < RIM; k += 1) index.push(c, c + 1 + ((k + 1) % RIM), c + 1 + k);
    c += RIM + 1;
    for (let k = 0; k < TONGUES; k += 1, c += 5) {
      index.push(c, c + 1, c + 3, c, c + 3, c + 2, c + 2, c + 3, c + 4);
      index.push(c, c + 3, c + 1, c, c + 2, c + 3, c + 2, c + 4, c + 3);
    }
    for (let k = 0; k < SPARKS; k += 1, c += 3) index.push(c, c + 1, c + 2, c, c + 2, c + 1);
  }
  const places = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const inks = new BufferAttribute(ink, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('color', inks);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, smoke);
  mesh.name = 'coast-fires';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 6;
  mesh.visible = false;

  let isSitting = false;
  let heardS = 0;
  const put = (c: number, x: number, y: number, z: number, rgb: readonly number[], k: number, a: number): void => {
    at[c * 3] = x;
    at[c * 3 + 1] = y;
    at[c * 3 + 2] = z;
    for (let p = 0; p < 3; p += 1) ink[c * 4 + p] = rgb[p]! * k;
    ink[c * 4 + 3] = a;
  }; // prettier-ignore

  function write(f: number, now: Readonly<CoastNow>, level: number, lit: number): void {
    const fire = nearFire(now.z, f - 1);
    let c = f * EACH;
    if (fire === null) return;
    const t = now.elapsedS;
    const { x, y, z } = fire;
    const flick = 0.85 + 0.15 * Math.sin(t * 11 + f) * Math.sin(t * 7.3 + f * 2);
    const bright = 1.5 / Math.max(0.05, level);
    const r = 5.4 * flick;
    put(c, x, y + 0.12, z, RED, bright * 0.7, 0.42 * lit * smooth(0.12, -0.05, now.sunUp));
    for (let k = 0; k < RIM; k += 1) {
      const a = (k / RIM) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      put(c + 1 + k, px, host.groundAt(px, pz) + 0.07, pz, RED, bright * 0.5, 0);
    }
    c += RIM + 1;
    // Turned to whoever looks.
    const eye = now.camera.position;
    const long = Math.hypot(eye.x - x, eye.z - z) || 1;
    const [sx, sz] = [(eye.z - z) / long, -(eye.x - x) / long];
    for (let k = 0; k < TONGUES; k += 1, c += 5) {
      const turn = (k / TONGUES) * Math.PI * 2;
      const [bx, bz] = [x + Math.cos(turn) * 0.24 * (k % 3), z + Math.sin(turn) * 0.24 * (k % 3)];
      const beat = t * (5 + chance(k) * 4) + k * 2;
      const high = (0.75 + 0.5 * chance(k + 3)) * (0.7 + 0.3 * Math.sin(beat)) * lit * (k % 3 === 0 ? 1.45 : 1); // prettier-ignore
      const w = 0.19 + 0.08 * chance(k + 8);
      const bend = Math.sin(beat * 0.7) * 0.14 + 0.12;
      put(c, bx - sx * w * 0.6, y + 0.1, bz - sz * w * 0.6, HOT, bright * 1.7, 0.85);
      put(c + 1, bx + sx * w * 0.6, y + 0.1, bz + sz * w * 0.6, HOT, bright * 1.7, 0.85);
      put(c + 2, bx - sx * w + bend * 0.4, y + 0.1 + high * 0.42, bz - sz * w, HOT, bright * 1.5, 0.8); // prettier-ignore
      put(c + 3, bx + sx * w + bend * 0.4, y + 0.1 + high * 0.42, bz + sz * w, HOT, bright * 1.5, 0.8); // prettier-ignore
      put(c + 4, bx + bend, y + 0.1 + high, bz, RED, bright * 1.5, 0.25);
    }
    for (let k = 0; k < SPARKS; k += 1, c += 3) {
      const life = (t * (0.35 + chance(k) * 0.3) + chance(k + 4)) % 1;
      const [px, pz] = [x + Math.sin(life * 7 + k) * 0.35 + life * 1.3, z + Math.cos(life * 5 + k) * 0.35]; // prettier-ignore
      const py = y + 0.6 + life * 3.4;
      const s = 0.028 * (1 - life);
      put(c, px - sx * s, py, pz - sz * s, HOT, bright * 2, lit);
      put(c + 1, px + sx * s, py, pz + sz * s, HOT, bright * 2, lit);
      put(c + 2, px, py + s * 2, pz, HOT, bright * 2, lit);
    }
  }

  const standUp: Spot = {
    prompt: 'to get up',
    run(): void {
      isSitting = false;
      host.sit?.(false);
      host.mixer.cue('stepSand', { strength: 0.7 });
    },
  };

  return {
    mesh,
    get isSitting() {
      return isSitting;
    },
    step(now, level): void {
      const lit = smooth(FIRES.litBelow, FIRES.litBelow - 0.08, now.sunUp);
      const fire = nearFire(now.z);
      const away = fire === null ? Infinity : Math.hypot(now.x - fire.x, now.z - fire.z);
      mesh.visible = lit > 0 && away < 480;
      if (!mesh.visible) return;
      for (let f = 0; f < LIT; f += 1) write(f, now, level, lit);
      places.needsUpdate = true;
      inks.needsUpdate = true;
      heardS -= now.deltaS;
      if (away < 22 && heardS <= 0 && !now.held) {
        heardS = 2.25;
        playSound(host.mixer, crackle(), 0.32 * mix(1, 0.1, away / 22));
      }
    },
    offer(now): Spot | null {
      if (isSitting) return standUp;
      const fire = nearFire(now.z);
      if (fire === null || now.sunUp > FIRES.litBelow || !now.onFoot) return null;
      if (Math.hypot(now.x - fire.x, now.z - fire.z) > 3.4) return null;
      return {
        prompt: 'to sit by the fire',
        run(): void {
          // The fourth log is always free, and has the ocean behind the flames.
          const a = 4.9 + fire.z;
          // He sits in front of where he stands.
          const back = FIRES.seatM + 0.36;
          const [x, z] = [fire.x + Math.sin(a) * back, fire.z + Math.cos(a) * back];
          host.movePlayer({ x, z, headingRad: a + Math.PI }, fire.y);
          isSitting = true;
          host.sit?.(true);
          host.mixer.play('placeItem', { rate: 0.8, gain: 0.6 });
        },
      };
    },
    leave(): void {
      if (isSitting) host.sit?.(false);
      isSitting = false;
      mesh.visible = false;
    },
  };
}
