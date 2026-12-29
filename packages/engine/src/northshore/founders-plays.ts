/**
 * What there is to do at Founders, Inc.: a submersible to steer round the pool, a car to race on a
 * screen, printers, a laser, an iron to solder with, weights, a stage, and lunch.
 */

import type { BufferAttribute, Mesh } from 'three';

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Spot, Step } from '../sights/scene.js';
import { ball, meshOf, strut, type Origin } from '../sights/shapes.js';
import { playSound, sound } from '../sights/sounds.js';
import { DARK, IRON, WARM, WHITE } from '../wharf/decking.js';

/** Where things are in the hall: metres from the way in, +z into it, +x to the left hand. */
export const LAB = Object.freeze({ x: -9.7, printers: 10.2, laser: 16.4, solder: 20.6 });
export const POOL = Object.freeze({ x: -8.7, z: 30, wide: 3.2, long: 6.1, rim: 1.25, deep: 0.35 });
export const RIGS = Object.freeze({ x: 8, z: [22.2, 24.9] as const, screen: 10.55 });
export const GYM = Object.freeze({ x: 8.1, lift: 31.2, bag: 35 });
export const STAGE = Object.freeze({ z: 41.2, deep: 4.4, wide: 11, high: 0.55 });
export const LUNCH = Object.freeze({ x: 8.9, z: 6 });

export interface Play {
  readonly meshes: readonly Mesh[];
  /** Where the player stands, in the hall's own metres. */
  offer(x: number, z: number): Spot | null;
  step(now: Readonly<Step>, x: number, z: number): void;
  /** He sits in it, or has its stick in his hands. */
  readonly isOn: boolean;
  stop(): void;
}

const near = (x: number, z: number, tx: number, tz: number, reach = 1.5): boolean =>
  Math.hypot(x - tx, z - tz) < reach;

/** A short clear note, for something found or finished. */
const pip = (hz: number): Float32Array =>
  sound(`north-pip-${String(hz)}`, 0.28, () => (t) => {
    const fall = Math.exp(-t * 14);
    return (Math.sin(t * hz * 6.283) + Math.sin(t * hz * 12.57) * 0.3) * fall * 0.6;
  });
/** The motors of a printer: three notes that never quite settle. */
const whirr = (): Float32Array =>
  sound('north-whirr', 1.4, () => (t) => {
    const hz = 210 + 70 * Math.sign(Math.sin(t * 9)) + 30 * Math.sin(t * 23);
    return Math.sin(t * hz * 6.283) * 0.22 * Math.min(1, t * 8, (1.4 - t) * 8);
  });
const buzz = (): Float32Array =>
  sound('north-buzz', 1.2, () => (t) => {
    const saw = ((t * 118) % 1) - 0.5;
    return saw * 0.35 * Math.min(1, t * 10, (1.2 - t) * 10);
  });
const sizzle = (): Float32Array =>
  sound('north-sizzle', 0.9, () => {
    let state = 7;
    return (t) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state / 2147483648 - 1) * 0.2 * Math.exp(-t * 4) * (0.6 + 0.4 * Math.sin(t * 160));
    };
  });

function placed(
  host: WorldHost,
  at: Origin,
  name: string,
  [x, y, z]: Point,
  build: (b: PlaceBuilder) => void,
  yaw = 0,
): Mesh {
  const own = new PlaceBuilder();
  build(own);
  const mesh = meshOf(host, `founders-${name}`, own.build(), {
    x: at.x + x,
    y: at.y + y,
    z: at.z + z,
  });
  mesh.rotation.set(0, yaw, 0, 'YXZ');
  return mesh;
}

// -- The pool --------------------------------------------------------------------------------------

function submersible(b: PlaceBuilder): void {
  const yellow: Paint = { hex: 0xf4b52c };
  ball(b, 0, 0, 0, [0.15, 0.13, 0.29], yellow, 10, 7);
  ball(b, 0, 0.02, 0.2, [0.1, 0.1, 0.11], { hex: 0x9fd8e8, glow: 1.3 }, 8, 6);
  for (const s of [-1, 1]) {
    strut(b, [s * 0.17, -0.12, -0.2], [s * 0.17, -0.12, 0.2], 0.04, DARK);
    b.tin(s * 0.2, -0.02, -0.12, 0.07, 0.07, 0.05, IRON, { sides: 8 });
    ball(b, s * 0.09, -0.08, 0.25, [0.03, 0.03, 0.03], WARM, 5, 4);
  }
  b.box(0, 0.12, -0.04, 0.1, 0.09, 0.16, { hex: 0xe4574a });
  b.quad([0, 0.02, -0.38], [0, 0.02, -0.24], [0, 0.17, -0.27], [0, 0.17, -0.36], yellow);
  b.quad([0, 0.02, -0.24], [0, 0.02, -0.38], [0, 0.17, -0.36], [0, 0.17, -0.27], yellow);
}

const RINGS: readonly (readonly [x: number, z: number, hex: number])[] = Object.freeze([
  [-0.95, -2.3, 0xe4574a],
  [1, -1.1, 0x58c46b],
  [-0.7, 0.5, 0xf29bd0],
  [0.9, 1.6, 0xffffff],
  [-0.9, 2.5, 0xf4b52c],
]);

export function createPool(host: WorldHost, at: Origin): Play {
  const floorY = POOL.deep + 0.14;
  const sub = placed(host, at, 'sub', [POOL.x, 0.95, POOL.z], submersible);
  const shade = placed(host, at, 'sub-shade', [POOL.x, floorY + 0.01, POOL.z], (b) => {
    b.tin(0, 0, 0, 0.2, 0.2, 0.012, { hex: 0x176078 }, { sides: 10 });
  });
  const rings = RINGS.map(([x, z, hex], i) =>
    placed(host, at, `ring-${String(i)}`, [POOL.x + x, floorY + 0.03, POOL.z + z], (b) => {
      const on = (a: number): Point => [Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17];
      for (let k = 0; k < 10; k += 1)
        strut(b, on((k / 10) * 6.2832), on(((k + 1) / 10) * 6.2832), 0.07, { hex, glow: 1.2 });
    }),
  );
  const [hx, hz] = [POOL.wide / 2 - 0.34, POOL.long / 2 - 0.34];
  let [x, z, vx, vz, yaw] = [0, 0, 0, 0, 0];
  let [found, restS] = [0, 0];
  let isOn = false;
  let water: ReturnType<typeof host.mixer.cueLoop> | null = null;
  const stop = (): void => {
    isOn = false;
    water?.stop(0.4);
    water = null;
  };
  const take: Spot = {
    prompt: 'to steer the submersible',
    run: () => {
      isOn = true;
      water = host.mixer.cueLoop('ambWater', { fadeInS: 0.4, strength: 0.7 });
      host.mixer.cue('splash', { strength: 0.35, rate: 1.5 });
    },
  };
  const put: Spot = {
    prompt: 'to put the stick down',
    run: () => {
      stop();
      host.mixer.cue('putDown', { strength: 0.6 });
    },
  };
  return {
    meshes: [sub, shade, ...rings],
    get isOn() {
      return isOn;
    },
    stop,
    offer(px, pz): Spot | null {
      if (isOn) return put;
      return px > POOL.x && Math.abs(px - POOL.x) < 3.1 && Math.abs(pz - POOL.z) < 2.4
        ? take
        : null;
    },
    step(now): void {
      const t = now.elapsedS;
      const dt = now.deltaS;
      if (isOn) {
        // Seen from the side of the pool: ahead is away from there, and right is towards the door.
        vx += (-now.steerZ * 1.5 - vx) * Math.min(1, dt * 2.2);
        vz += (-now.steerX * 1.7 - vz) * Math.min(1, dt * 2.2);
      } else {
        // Left to itself it goes slowly round.
        vx += (Math.cos(t * 0.35) * 0.32 - vx - (x / hx) * 0.2) * Math.min(1, dt * 2);
        vz += (-Math.sin(t * 0.35) * 0.7 - vz - (z / hz) * 0.3) * Math.min(1, dt * 2);
      }
      x += vx * dt;
      z += vz * dt;
      if (Math.abs(x) > hx) {
        x = Math.sign(x) * hx;
        if (isOn && Math.abs(vx) > 0.5) host.mixer.cue('crashSoft', { strength: 0.25, rate: 1.6 });
        vx *= -0.35;
      }
      if (Math.abs(z) > hz) {
        z = Math.sign(z) * hz;
        if (isOn && Math.abs(vz) > 0.5) host.mixer.cue('crashSoft', { strength: 0.25, rate: 1.6 });
        vz *= -0.35;
      }
      const speed = Math.hypot(vx, vz);
      if (speed > 0.06) {
        const off = Math.atan2(vx, vz) - yaw;
        yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 5);
      }
      sub.position.set(
        at.x + POOL.x + x,
        at.y + 0.92 + Math.sin(t * 1.7) * 0.03,
        at.z + POOL.z + z,
      );
      sub.rotation.set(-speed * 0.07, yaw, Math.sin(t * 2.1) * 0.05);
      shade.position.x = sub.position.x + 0.07;
      shade.position.z = sub.position.z + 0.05;
      restS = Math.max(0, restS - dt);
      rings.forEach((ring, i) => {
        const [rx, rz] = RINGS[i] ?? [0, 0];
        const isTaken = (found & (1 << i)) !== 0;
        if (!isTaken && isOn && Math.hypot(rx - x, rz - z) < 0.36) {
          found |= 1 << i;
          const count = RINGS.filter((_, k) => (found & (1 << k)) !== 0).length;
          playSound(host.mixer, pip(520 + count * 110), 0.5);
          if (count === RINGS.length) {
            restS = 3.5;
            host.mixer.cue('applause', { strength: 0.7, delayS: 0.2 });
            host.mixer.cue('arrived', { strength: 0.6, delayS: 0.1 });
          }
        }
        // It comes up to whoever has it and is gone.
        const wanted = isTaken ? 0.001 : 1;
        const size = ring.scale.x + (wanted - ring.scale.x) * Math.min(1, dt * 7);
        ring.scale.setScalar(Math.max(0.001, size));
        ring.position.y = at.y + floorY + 0.03 + (1 - size) * 0.45;
        ring.visible = size > 0.02;
      });
      if (found === (1 << RINGS.length) - 1 && restS <= 0) found = 0;
      if (!isOn) return;
      now.camera.position.set(at.x + POOL.x + 3.1, at.y + 3.7, at.z + POOL.z);
      now.camera.lookAt(at.x + POOL.x - 0.1, at.y + 0.55, at.z + POOL.z);
    },
  };
}

// -- The race --------------------------------------------------------------------------------------

const SEGMENTS = 18;
const SCREEN = Object.freeze({ wide: 2.5, high: 1.2, sky: 0.62 });
const LAP_M = 1100;
const FAST_MPS = 62;
/** Half of the road, in the metres its middle is off by. */
const ROAD_HALF = 5;
const bend = (m: number): number => Math.sin(m * 0.0114) * 0.9 + Math.sin(m * 0.0263 + 1) * 0.6;

/** Strips of grass, kerb and road, which a frame lays out anew. `[in from, in to]` of the road. */
const STRIPS: readonly (readonly [from: number, to: number, light: number, dark: number])[] =
  Object.freeze([
    [-400, 400, 0x6fae4a, 0x62a03f],
    [-ROAD_HALF - 1, ROAD_HALF + 1, 0xf4efe4, 0xd9452f],
    [-ROAD_HALF, ROAD_HALF, 0x565b62, 0x50555c],
    [-0.16, 0.16, 0xf4efe4, 0x50555c],
  ]);

export function createRace(host: WorldHost, at: Origin): Play {
  const [rigZ] = RIGS.z;
  const code = 10;
  const screen = placed(
    host,
    at,
    'race',
    [RIGS.screen - 0.04, 0.82, rigZ],
    (b) => {
      // Every corner says for now which segment, strip, side and end it is.
      for (let i = SEGMENTS - 1; i >= 0; i -= 1)
        STRIPS.forEach(([, , light, dark], k) => {
          const hex = i % 2 === 0 ? light : dark;
          const [x, y] = [k * code, i * code];
          b.quad([x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0], { hex, glow: 1.1 });
        });
    },
    -Math.PI / 2,
  );
  const spots = screen.geometry.getAttribute('position') as BufferAttribute;
  const codes = Float32Array.from(spots.array);
  let [m, speed, off] = [0, 0, 0];
  let isOn = false;
  let noise: ReturnType<typeof host.mixer.cueLoop> | null = null;
  let squealS = 0;
  const { wide, high, sky } = SCREEN;

  function draw(): void {
    const long = 7;
    const phase = (m / long) % 2;
    const depthOf = (i: number): number => 4.2 + Math.max(0, i - phase) * long;
    const out = spots.array;
    const here = bend(m);
    for (let v = 0; v < codes.length; v += 3) {
      const [cx, cy] = [codes[v] ?? 0, codes[v + 1] ?? 0];
      const [strip, i] = [Math.floor(cx / code), Math.floor(cy / code)];
      const depth = depthOf(i + (cy - i * code));
      const [from, to] = STRIPS[strip] ?? [0, 0];
      const side = cx - strip * code > 0.5 ? to : from;
      const curve = here * depth * depth * 0.0022;
      const x = (side + curve - off) / depth;
      out[v] = Math.max(-wide / 2, Math.min(wide / 2, x * 1.05));
      out[v + 1] = Math.max(0, high * sky - (high * sky * 4.2) / depth);
      out[v + 2] = 0.004 + strip * 0.004;
    }
    spots.needsUpdate = true;
  }
  draw();
  const stop = (): void => {
    isOn = false;
    speed = 0;
    noise?.stop(0.3);
    noise = null;
  };
  const sit: Spot = {
    prompt: 'to race',
    run: () => {
      isOn = true;
      [m, speed, off] = [0, 0, 0];
      host.mixer.cue('engineStart', { strength: 0.8, rate: 1.2 });
      noise = host.mixer.cueLoop('ambTraffic', { fadeInS: 1, strength: 0.9 });
    },
  };
  const rise: Spot = {
    prompt: 'to get up',
    run: () => {
      stop();
      host.mixer.cue('clothes', { strength: 0.6 });
    },
  };
  return {
    meshes: [screen],
    get isOn() {
      return isOn;
    },
    stop,
    offer: (x, z) => (isOn ? rise : near(x, z, RIGS.x - 0.7, rigZ, 1.35) ? sit : null),
    step(now): void {
      const dt = now.deltaS;
      if (isOn) {
        const isOut = Math.abs(off) > ROAD_HALF;
        const wanted = (isOut ? 0.4 : 1) * FAST_MPS * (0.72 + now.steerZ * 0.28);
        speed += (wanted - speed) * Math.min(1, dt * (wanted > speed ? 0.7 : 2.2));
        const share = speed / FAST_MPS;
        off += (now.steerX * 9 * share - bend(m) * share * share * 6.2) * dt;
        off = Math.max(-9, Math.min(9, off));
        squealS -= dt;
        if (squealS <= 0 && share > 0.4 && (isOut || Math.abs(off) > ROAD_HALF - 0.7)) {
          squealS = 0.7;
          host.mixer.cue(isOut ? 'tyreRoll' : 'tyreSqueal', { strength: 0.35 });
        }
        const lap = Math.floor(m / LAP_M);
        m += speed * dt;
        if (Math.floor(m / LAP_M) > lap) {
          host.mixer.cue('arrived', { strength: 0.7 });
          host.mixer.cue('gearShift', { strength: 0.6 });
        }
        now.camera.position.set(at.x + RIGS.x + 0.35, at.y + 1.5, at.z + rigZ);
        now.camera.lookAt(at.x + RIGS.screen, at.y + 1.32, at.z + rigZ);
      } else {
        // Nobody at the wheel: the game shows itself, close by only.
        speed = 24;
        m += speed * dt;
        off = Math.sin(now.elapsedS * 0.6) * 1.6;
      }
      if (dt > 0) draw();
    },
  };
}

// -- The lab ---------------------------------------------------------------------------------------

const PRINT_S = 9;
const LASER_S = 5;
const SOLDER_S = 2.4;

export function createLab(host: WorldHost, at: Origin): Play {
  const { x, printers, laser, solder } = LAB;
  const heads = placed(host, at, 'print-heads', [x, 0, printers], (b) => {
    for (const up of [0, 1]) {
      for (let i = 0; i < 4; i += 1) {
        const [y, z] = [1.26 + up * 0.78, (i - 1.5) * 1.02 - 0.12];
        b.box(0.05, y, z, 0.12, 0.09, 0.1, { hex: 0xe4574a });
        b.tin(0.05, y - 0.05, z, 0.008, 0.025, 0.05, { ...WARM, glow: 1.8 }, { sides: 4 });
      }
    }
  });
  // A small bridge with two towers, which is what everybody here prints first.
  const made = placed(host, at, 'print', [x + 0.05, 0.97, printers + 0.51], (b) => {
    const red: Paint = { hex: 0xd9502f };
    b.box(0, 0.06, 0, 0.09, 0.02, 0.5, red);
    for (const z of [-0.13, 0.13]) {
      for (const s of [-1, 1]) b.box(s * 0.035, 0, z, 0.018, 0.24, 0.022, red);
      b.box(0, 0.2, z, 0.08, 0.018, 0.02, red);
    }
    for (const s of [-0.035, 0.035]) {
      strut(b, [s, 0.23, -0.13], [s, 0.1, 0], 0.01, red, 3);
      strut(b, [s, 0.1, 0], [s, 0.23, 0.13], 0.01, red, 3);
    }
  });
  const spark = placed(host, at, 'spark', [x + 0.1, 1.09, laser], (b) => {
    ball(b, 0, 0, 0, [0.035, 0.035, 0.035], { hex: 0xfff2c8, glow: 2.6 }, 6, 4);
    b.tin(0, 0.03, 0, 0.012, 0.03, 0.24, { hex: 0xff6a4a, glow: 2 }, { sides: 4 });
  });
  const tip = placed(host, at, 'tip', [x + 0.32, 1.02, solder], (b) => {
    strut(b, [0, 0, 0], [0.2, 0.22, 0.05], 0.03, { hex: 0x2f6fa8 });
    ball(b, 0, 0, 0, [0.02, 0.02, 0.02], { hex: 0xffb050, glow: 2.4 }, 5, 4);
  });
  let [printS, laserS, solderS, humS] = [0, 0, 0, 0];
  let isDone = true;
  const print: Spot = {
    prompt: 'to print',
    run: () => {
      printS = PRINT_S;
      humS = 0;
      isDone = false;
      host.mixer.cue('uiSelect', { strength: 0.6 });
    },
  };
  const cut: Spot = {
    prompt: 'to cut',
    run: () => {
      laserS = LASER_S;
      host.mixer.cue('slidingDoor', { strength: 0.4, rate: 1.5 });
    },
  };
  const melt: Spot = {
    prompt: 'to solder',
    run: () => {
      solderS = SOLDER_S;
      playSound(host.mixer, sizzle(), 0.8);
    },
  };
  let buzzS = 0;
  return {
    meshes: [heads, made, spark, tip],
    isOn: false,
    stop(): void {
      [printS, laserS, solderS] = [0, 0, 0];
    },
    offer(px, pz): Spot | null {
      if (printS <= 0 && near(px, pz, x + 1.4, printers, 1.7)) return print;
      if (laserS <= 0 && near(px, pz, x + 1.4, laser, 1.4)) return cut;
      if (solderS <= 0 && near(px, pz, x + 1.4, solder, 1.4)) return melt;
      return null;
    },
    step(now, px, pz): void {
      const t = now.elapsedS;
      heads.position.z = at.z + printers + Math.sin(t * 3.1) * 0.13 + 0.12;
      heads.position.x = at.x + x + Math.sin(t * 1.3) * 0.05;
      printS = Math.max(0, printS - now.deltaS);
      const grown = 1 - printS / PRINT_S;
      made.scale.y = Math.max(0.02, grown);
      if (printS > 0) {
        humS -= now.deltaS;
        if (humS <= 0) {
          humS = 1.5;
          const away = Math.hypot(px - x, pz - printers);
          playSound(host.mixer, whirr(), Math.max(0.05, 0.4 - away * 0.03));
        }
      } else if (!isDone) {
        isDone = true;
        playSound(host.mixer, pip(880), 0.5);
        host.mixer.cue('craft', { strength: 0.6, delayS: 0.15 });
      }
      // Round a gear, tooth by tooth.
      if (laserS > 0) {
        const before = laserS;
        laserS = Math.max(0, laserS - now.deltaS);
        const a = (1 - laserS / LASER_S) * Math.PI * 2;
        const r = 0.22 + 0.035 * Math.sign(Math.sin(a * 10));
        spark.position.x = at.x + x + 0.05 + Math.sin(a) * r;
        spark.position.z = at.z + laser + Math.cos(a) * r;
        buzzS -= now.deltaS;
        if (buzzS <= 0) {
          buzzS = 1.15;
          playSound(host.mixer, buzz(), 0.4);
        }
        if (before > 0 && laserS === 0) host.mixer.cue('pickup', { strength: 0.6 });
      } else buzzS = 0;
      spark.visible = laserS > 0;
      if (solderS > 0) {
        solderS = Math.max(0, solderS - now.deltaS);
        tip.position.y = at.y + 1.02 + Math.abs(Math.sin(solderS * 4)) * 0.06;
        tip.position.z = at.z + solder + Math.floor(solderS * 2) * 0.07 - 0.14;
        if (solderS === 0) playSound(host.mixer, pip(1040), 0.4);
      }
    },
  };
}

// -- The gym ---------------------------------------------------------------------------------------

export function createGym(host: WorldHost, at: Origin): Play {
  const { x, lift, bag } = GYM;
  const low = 1.08;
  const bar = placed(host, at, 'bar', [x + 0.55, low, lift], (b) => {
    strut(b, [0, 0, -1.05], [0, 0, 1.05], 0.045, IRON);
    for (const s of [-1, 1]) {
      b.at(0, 0, s * 0.84, 0, () => {
        for (const [r, z, hex] of [
          [0.23, 0, 0xc23b32],
          [0.17, s * 0.09, 0x2f6fa8],
        ] as const)
          // prettier-ignore
          for (let i = 0; i < 12; i += 1) {
            const on = (k: number, to: number): Point => [
              Math.sin((k / 12) * 6.2832) * r,
              Math.cos((k / 12) * 6.2832) * r,
              z + to,
            ];
            b.triangle([0, 0, z + 0.04], on(i + 1, 0.04), on(i, 0.04), { hex });
            b.triangle([0, 0, z - 0.04], on(i, -0.04), on(i + 1, -0.04), { hex });
            b.quad(on(i, 0.04), on(i + 1, 0.04), on(i + 1, -0.04), on(i, -0.04), DARK);
          }
      });
    }
  });
  const sack = placed(host, at, 'bag', [x + 0.4, 3.1, bag], (b) => {
    strut(b, [0, 0, 0], [0, -0.75, 0], 0.04, IRON, 3);
    b.tin(0, -1.95, 0, 0.2, 0.21, 1.2, { hex: 0x23262a }, { sides: 10, under: DARK });
    b.tin(0, -1.45, 0, 0.215, 0.215, 0.22, { hex: 0xc23b32 }, { sides: 10, top: null });
  });
  let [liftS, count] = [0, 0];
  let [swing, rate] = [0, 0];
  const press: Spot = {
    prompt: 'to lift',
    run: () => {
      liftS = 1.5;
      count += 1;
      host.mixer.cue('swing', { strength: 0.5, rate: 0.7 });
      host.mixer.cue('putDown', { strength: 0.9, rate: 0.8, delayS: 1.35 });
      // Ten of them is a set.
      if (count % 10 === 0) host.mixer.cue('applause', { strength: 0.5, delayS: 1.2 });
    },
  };
  const hit: Spot = {
    prompt: 'to hit the bag',
    run: () => {
      rate += 3.4;
      host.mixer.cue('punch', { strength: 0.8 });
    },
  };
  return {
    meshes: [bar, sack],
    isOn: false,
    stop(): void {
      liftS = 0;
    },
    offer(px, pz): Spot | null {
      if (liftS <= 0 && near(px, pz, x - 0.4, lift, 1.4)) return press;
      return near(px, pz, x + 0.2, bag, 1.5) ? hit : null;
    },
    step(now): void {
      liftS = Math.max(0, liftS - now.deltaS);
      const up = liftS > 0 ? Math.sin((1 - liftS / 1.5) * Math.PI) : 0;
      bar.position.y = at.y + low + up * 0.55;
      bar.rotation.x = up * Math.sin(now.elapsedS * 9) * 0.02;
      rate += (-swing * 9.5 - rate * 0.9) * now.deltaS;
      swing += rate * now.deltaS;
      sack.rotation.z = Math.max(-0.7, Math.min(0.7, swing));
    },
  };
}

// -- The stage and the kitchen ---------------------------------------------------------------------

const DEMO_S = 9;

/** `cheer` is for the people who watch: the crowd laughs, and turns to look. */
export function createStage(host: WorldHost, at: Origin, cheer: () => void): Play {
  // The robot that walks up and down there: four legs, and a head that is one eye.
  const legs = [0, 1].map((k) =>
    placed(host, at, `robot-legs-${String(k)}`, [0, STAGE.high + 0.42, STAGE.z], (b) => {
      for (const [x, z] of k === 0
        ? [
            [0.12, 0.24],
            [-0.12, -0.24],
          ]
        : [
            [-0.12, 0.24],
            [0.12, -0.24],
          ]) {
        // prettier-ignore
        strut(b, [x ?? 0, 0, z ?? 0], [x ?? 0, -0.2, (z ?? 0) - 0.08], 0.06, DARK);
        strut(b, [x ?? 0, -0.2, (z ?? 0) - 0.08], [x ?? 0, -0.42, z ?? 0], 0.045, IRON);
      }
    }),
  );
  const robot = placed(host, at, 'robot', [0, STAGE.high + 0.42, STAGE.z], (b) => {
    b.box(0, -0.05, 0, 0.25, 0.17, 0.66, { hex: 0xf4b52c });
    b.box(0, 0.12, -0.1, 0.17, 0.07, 0.3, DARK);
    b.box(0, 0.02, 0.42, 0.17, 0.15, 0.2, WHITE);
    ball(b, 0, 0.095, 0.53, [0.05, 0.05, 0.03], { hex: 0x7fe0ff, glow: 2 }, 7, 5);
  });
  let [demoS, away, hopS] = [0, 0, 0];
  const show: Spot = {
    prompt: 'to show what you built',
    run: () => {
      demoS = DEMO_S;
      host.mixer.cue('note', { strength: 0.6 });
    },
  };
  return {
    meshes: [robot, ...legs],
    isOn: false,
    stop(): void {
      demoS = 0;
    },
    offer: (x, z) =>
      demoS <= 0 && Math.abs(x) < 3.4 && z > STAGE.z - STAGE.deep / 2 - 1.5 && z < STAGE.z + 1.4
        ? show
        : null,
    step(now): void {
      const before = demoS;
      demoS = Math.max(0, demoS - now.deltaS);
      const lively = demoS > 0 ? 2.3 : 1;
      away += now.deltaS * lively * 0.42;
      const x = Math.sin(away) * 3.4;
      const z = STAGE.z - 0.5 + Math.sin(away * 2) * 0.55;
      const yaw = Math.atan2(Math.cos(away) * 3.4, Math.cos(away * 2) * 1.1);
      // Half way through it jumps, which is what they have all come for.
      const jumpAt = DEMO_S * 0.45;
      if (before > jumpAt && demoS <= jumpAt && demoS > 0) {
        hopS = 0.9;
        host.mixer.cue('swing', { strength: 0.7, rate: 1.3 });
        cheer();
      }
      hopS = Math.max(0, hopS - now.deltaS);
      const hop = Math.sin((hopS / 0.9) * Math.PI) * 0.75;
      for (const one of [robot, ...legs])
        one.position.set(at.x + x, at.y + STAGE.high + 0.42 + hop, at.z + z);
      const turn = hopS > 0 ? (1 - hopS / 0.9) * Math.PI * 2 : 0;
      robot.rotation.set(-turn, yaw, 0);
      const gait = Math.sin(away * 15) * 0.42;
      legs.forEach((one, k) => {
        one.rotation.set(-turn + (k === 0 ? gait : -gait), yaw, 0);
      });
      if (before > 0 && demoS === 0) {
        host.mixer.cue('applause', { strength: 1 });
        host.mixer.cue('arrived', { strength: 0.6, delayS: 0.3 });
        cheer();
      }
    },
  };
}

export function createLunch(host: WorldHost): Play {
  // One plate for each visit: it is for those who build here.
  let isEaten = false;
  const eat: Spot = {
    prompt: 'to take lunch',
    run: () => {
      if (host.inventory.full) {
        host.mixer.cue('refused');
        return;
      }
      isEaten = true;
      host.inventory.add('food');
      host.mixer.cue('crockery', { strength: 0.8 });
      host.mixer.cue('bagged', { strength: 0.5, delayS: 0.4 });
    },
  };
  return {
    meshes: [],
    isOn: false,
    stop(): void {
      isEaten = false;
    },
    offer: (x, z) =>
      !isEaten && Math.abs(x - LUNCH.x + 1.6) < 1.3 && Math.abs(z - LUNCH.z) < 2.6 ? eat : null,
    step: () => undefined,
  };
}
