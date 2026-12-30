/**
 * What stands at the gates, and the four that keep the runways busy: in over the bay on to 28L,
 * round by the taxiways, and out to the north on 01L. One loop, so none is ever seen to vanish.
 */

import { InstancedMesh, Object3D, type Mesh } from 'three';

import type { Mixer, Sound } from '../audio/mixer.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';

import { AIRLINES, FLIGHTS, type Airline } from './flights.js';
import { AIRPORT_Y } from './land.js';
import { Shape, SKIN } from './shape.js';
import { writeOn } from './signs.js';
import { APRON_LIFT, FLOOR_LIFT, RUNWAYS } from './site.js';
import { headingOut, planeAt, type Gate, type Terminal } from './terminals.js';

/** From the middle of a plane forward to its front door, where the bridge ends. */
const DOOR_FORWARD_M = 10.2;
const HEAR_M = 1500;

/** Nose towards +z, wheels on the ground at the origin. About 800 triangles. */
export function drawPlane(shape: Shape, by: Airline): void {
  const white = 0xf3f4f5;
  const main = by.main;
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
      lid(down(q), down(r), r, q, main);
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
        main,
      );
      shape.tri([x, 1.9, 3.3], ring(to, 3.6, 0.95), ring(from, 3.6, 0.95), 0x23282e);
      shape.tri([x, 1.9, 0], ring(from, 0.2, 0.7), ring(to, 0.2, 0.7), 0x23282e);
    }
    shape.box(side * 2.6, 0, -1.4, 0.5, 1.1, 1.1, 0x23282e);
    shape.box(side * 2.6, 1, -1.4, 0.25, 1.6, 0.25, 0x9aa3a8);
    writeOn(
      shape,
      by.name.split(' ')[0]?.toUpperCase() ?? '',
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
    shape.quad(a, d, c, b, main);
    shape.quad(e, f, g, h, main);
    shape.quad(a, b, f, e, white);
    shape.quad(c, d, h, g, white);
    shape.quad(b, c, g, f, white);
  }
  // Every line has the same shape on its fin in its own colour, big enough to tell from the hall.
  for (const side of [-1, 1]) {
    shape.box(side * 0.2, 8.1, -15.2, 0.08, 1.5, 1.5, by.accent, SKIN.sign, 0, true);
    shape.box(side * 0.2, 6.9, -14.2, 0.08, 0.9, 1.7, by.accent, SKIN.sign, 0, true);
    shape.box(side * 1.98, 3.15, 1.5, 0.09, 0.16, 24, by.accent);
  }
  // The front door on the left, open, with the light on inside.
  shape.box(1.72, 2.62, DOOR_FORWARD_M, 0.5, 1.95, 1.05, 0xffe9bf, SKIN.sign, 0, true);
}

/** Hands every corner on to another shape, turned and moved. */
class Placed extends Shape {
  private readonly c: number;
  private readonly s: number;

  constructor(
    private readonly on: Shape,
    private readonly x: number,
    private readonly y: number,
    private readonly z: number,
    heading: number,
  ) {
    super(0, 0, 0);
    this.c = Math.cos(heading);
    this.s = Math.sin(heading);
  }

  override corner(x: number, y: number, z: number, hex: number, skin: number): void {
    this.on.corner(
      this.x + x * this.c + z * this.s,
      this.y + y,
      this.z - x * this.s + z * this.c,
      hex,
      skin,
    );
  }
}

/** Whose plane is at a gate, or `null` when it is out flying. The booked ones never are. */
export function planeOf(t: Terminal, g: Gate): Airline | null {
  const booked = FLIGHTS.find((one) => one.gate === g.id);
  if (booked !== undefined) return booked.airline;
  const n = t.gates.indexOf(g);
  if (n % 3 === 2) return null;
  const own = FLIGHTS.filter((one) => one.terminal === t.id).map((one) => one.airline);
  return own[n % own.length] ?? null;
}

/** All the planes at one terminal, in its own plan. */
export function drawParked(shape: Shape, t: Terminal): void {
  for (const g of t.gates) {
    const by = planeOf(t, g);
    if (by === null) continue;
    const [a, b] = planeAt(g);
    drawPlane(new Placed(shape, a, APRON_LIFT - FLOOR_LIFT, b, headingOut(g) + Math.PI), by);
  }
}

// --- The runways at work ----------------------------------------------------------------------------

interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface OnTheWay {
  readonly x: number;
  /** Above the tarmac. */
  readonly up: number;
  readonly z: number;
  readonly headingRad: number;
  readonly pitchRad: number;
  /** 0 to 1: how hard the engines are working. */
  readonly loud: number;
}

const [, LAND_ON, LEAVE_BY] = RUNWAYS;
if (LAND_ON === undefined || LEAVE_BY === undefined) throw new Error('The airport has no runways');
const unit = (x: number, z: number): Spot => {
  const long = Math.hypot(x, z);
  return { x: x / long, z: z / long };
};
/** Down 28L, from its far end; and up 01L, from its near one. */
const IN = unit(LAND_ON.ax - LAND_ON.bx, LAND_ON.az - LAND_ON.bz);
const OUT = unit(LEAVE_BY.bx - LEAVE_BY.ax, LEAVE_BY.bz - LEAVE_BY.az);
const LAND_LONG = Math.hypot(LAND_ON.ax - LAND_ON.bx, LAND_ON.az - LAND_ON.bz);

const LAND_MPS = 70;
const TAXI_MPS = 16;
const APPROACH_S = 42;
const GLIDE = 0.055;
const TOUCH_M = 350;
/** How far from the end of the runway it turns off, and from where the other one lines up. */
const LEAVE_M = 80;
const LINE_UP_M = 90;
const ROLL_M = LAND_LONG - TOUCH_M - LEAVE_M;
const BRAKE = (LAND_MPS ** 2 - TAXI_MPS ** 2) / (2 * ROLL_M);
const ROLL_S = (LAND_MPS - TAXI_MPS) / BRAKE;

const TOUCH: Spot = { x: LAND_ON.bx + IN.x * TOUCH_M, z: LAND_ON.bz + IN.z * TOUCH_M };
const HOLD: Spot = { x: LEAVE_BY.ax + OUT.x * LINE_UP_M, z: LEAVE_BY.az + OUT.z * LINE_UP_M };
/** Straight on for this much at either end of the taxiways, so that no nose swings on the spot. */
const STRAIGHT_M = 45;
/** Along the taxiways: off one runway, past the terminals, on to the other. */
const TAXI: readonly Spot[] = [
  { x: LAND_ON.ax - IN.x * LEAVE_M, z: LAND_ON.az - IN.z * LEAVE_M },
  { x: LAND_ON.ax - IN.x * (LEAVE_M - STRAIGHT_M), z: LAND_ON.az - IN.z * (LEAVE_M - STRAIGHT_M) },
  { x: 2211, z: 17363 },
  { x: 3194, z: 17886 },
  { x: 2641, z: 18926 },
  { x: HOLD.x - OUT.x * STRAIGHT_M, z: HOLD.z - OUT.z * STRAIGHT_M },
  HOLD,
];
const LEGS = TAXI.slice(1).map((to, n) => {
  const from = TAXI[n] ?? to;
  return { from, to, long: Math.hypot(to.x - from.x, to.z - from.z) };
});
const TAXI_M = LEGS.reduce((sum, leg) => sum + leg.long, 0);
const TAXI_S = TAXI_M / TAXI_MPS;

const PUSH = 3.2;
const LIFT_MPS = 76;
const RUN_S = LIFT_MPS / PUSH;
const CLIMB = 0.14;
const AWAY_S = 44;

export const LOOP_S = APPROACH_S + ROLL_S + TAXI_S + RUN_S + AWAY_S;

function onTaxi(along: number): Spot {
  let left = Math.min(TAXI_M, Math.max(0, along));
  for (const { from, to, long } of LEGS) {
    if (left <= long) {
      const t = left / long;
      return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    }
    left -= long;
  }
  return HOLD;
}

/** Where a plane is, so many seconds into the loop. */
export function planeAfter(seconds: number): OnTheWay {
  let t = ((seconds % LOOP_S) + LOOP_S) % LOOP_S;
  const inHeading = Math.atan2(IN.x, IN.z);
  if (t < APPROACH_S) {
    const left = (APPROACH_S - t) * LAND_MPS;
    // The nose comes up in the last few seconds, and the sink stops with it.
    const flare = Math.min(1, left / 420);
    return {
      x: TOUCH.x - IN.x * left,
      z: TOUCH.z - IN.z * left,
      up: left * GLIDE * (0.55 + flare * 0.45),
      headingRad: inHeading,
      pitchRad: 0.03 + (1 - flare) * 0.06,
      loud: 0.55,
    };
  }
  t -= APPROACH_S;
  if (t < ROLL_S) {
    const gone = LAND_MPS * t - (BRAKE * t * t) / 2;
    return {
      x: TOUCH.x + IN.x * gone,
      z: TOUCH.z + IN.z * gone,
      up: 0,
      headingRad: inHeading,
      pitchRad: Math.max(0, 0.09 - t * 0.03),
      loud: t < 9 ? 0.8 : 0.35,
    };
  }
  t -= ROLL_S;
  if (t < TAXI_S) {
    const along = t * TAXI_MPS;
    // The mean of a stretch rounds the corners off, as the nose wheel does.
    const ends = [onTaxi(along - 26), onTaxi(along - 9), onTaxi(along + 9), onTaxi(along + 26)];
    const [first, , , last] = ends;
    const fade = Math.min(1, Math.min(along, TAXI_M - along) / 26);
    const here = onTaxi(along);
    const mean = {
      x: ends.reduce((sum, p) => sum + p.x, 0) / 4,
      z: ends.reduce((sum, p) => sum + p.z, 0) / 4,
    };
    const way = unit((last?.x ?? 0) - (first?.x ?? 0), (last?.z ?? 0) - (first?.z ?? 0));
    return {
      x: here.x + (mean.x - here.x) * fade,
      z: here.z + (mean.z - here.z) * fade,
      up: 0,
      headingRad: Math.atan2(way.x, way.z),
      pitchRad: 0,
      loud: 0.25,
    };
  }
  t -= TAXI_S;
  const run = Math.min(t, RUN_S);
  const air = Math.max(0, t - RUN_S);
  const gone = (PUSH * run * run) / 2 + air * LIFT_MPS;
  const climb = Math.min(1, air / 5);
  return {
    x: HOLD.x + OUT.x * gone,
    z: HOLD.z + OUT.z * gone,
    up: air * LIFT_MPS * CLIMB * (0.5 + climb / 2),
    headingRad: Math.atan2(OUT.x, OUT.z),
    pitchRad: CLIMB * 1.35 * climb,
    loud: 1,
  };
}

const FLYING = 4;

export interface Planes {
  readonly mesh: Mesh;
  /** They only fly while somebody is near enough to see or hear it. */
  update(deltaS: number, x: number, z: number, mayFly: boolean): void;
  dispose(): void;
}

export function createPlanes(
  budget: SceneBudget,
  materials: MaterialRegistry,
  mixer: Mixer,
): Planes {
  const shape = new Shape(0, 0, 0);
  drawPlane(shape, AIRLINES.farallon);
  const geometry = shape.geometry();
  const mesh = new InstancedMesh(geometry, materials.get('buildings'), FLYING);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  // They leave any fixed bounds.
  mesh.frustumCulled = false;
  budget.addInstanced('airport-planes', mesh, 'the planes that come and go');
  const pose = new Object3D();
  pose.rotation.order = 'YXZ';
  let clock = 20;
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
        return;
      }
      clock += deltaS;
      let loudest = 0;
      let effort = 0;
      for (let n = 0; n < FLYING; n += 1) {
        const at = planeAfter(clock + (n * LOOP_S) / FLYING);
        pose.position.set(at.x, AIRPORT_Y + 0.13 + at.up, at.z);
        pose.rotation.set(-at.pitchRad, at.headingRad, 0);
        pose.updateMatrix();
        mesh.setMatrixAt(n, pose.matrix);
        const away = Math.hypot(at.x - x, at.z - z, at.up);
        const loud = Math.max(0, 1 - away / HEAR_M) ** 2 * at.loud * 0.5;
        if (loud > loudest) [loudest, effort] = [loud, at.loud];
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (loudest > 0.004) {
        sound ??= mixer.cueLoop('planeRumble', { strength: 0 });
        sound?.setGain(Math.min(1, loudest * 2));
        sound?.setRate(0.5 + effort * 0.4);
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
