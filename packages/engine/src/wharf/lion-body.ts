/**
 * The bodies of the sea lions: all of them in one mesh, bent on the processor.
 *
 * Each is a tube of rings along a spine that lies on its belly, with flippers of three slats, a
 * jaw, ears and eyes. A handful of numbers say how it holds itself (how far the chest is up, where
 * the neck goes, on which side it lies), and those glide from one posture to the next, so that no
 * movement was ever recorded and none looks quite like the last.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Sphere,
  Vector3,
  type Mesh,
} from 'three';

import { dice, regionUv } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf, type Origin } from '../sights/shapes.js';
import { isUp, periscope, turnTo, type Kind, type Lion } from './lion-mind.js';

/** From the hips to the nose: where, half as wide and half as high, all as shares of the length. */
const RINGS: readonly (readonly [at: number, wide: number, high: number])[] = Object.freeze([
  [0, 0.022, 0.02],
  [0.05, 0.056, 0.048],
  [0.14, 0.1, 0.088],
  [0.26, 0.134, 0.119],
  [0.39, 0.15, 0.137],
  [0.51, 0.153, 0.147],
  [0.61, 0.133, 0.132],
  [0.69, 0.1, 0.105],
  [0.76, 0.076, 0.081],
  [0.82, 0.062, 0.065],
  [0.868, 0.061, 0.061],
  [0.91, 0.054, 0.052],
  [0.95, 0.039, 0.033],
  [0.985, 0.027, 0.022],
] as const);
const COUNT = RINGS.length;
const SIDES = 10;
const FIRST_HEAD = 10;
const SHOULDER = 5;
/** The ring that lies where the lion says it is. */
const MIDDLE = 4;
/** Tube, nose, 4 flippers of 3 slats with 4 corners, 2 eyes of 5, 2 ears of 3, jaw of 6. */
const TUBE = COUNT * SIDES;
const NOSE = TUBE;
const FLIPPERS = NOSE + 1;
const EYES = FLIPPERS + 4 * 3 * 4;
const EARS = EYES + 2 * 5;
const JAW = EARS + 2 * 3;
const EACH = JAW + 6;

interface Look {
  readonly dry: readonly number[];
  readonly wet: number;
  /** How thick the neck is, and how high the bump on the forehead. */
  readonly neck: number;
  readonly crown: number;
  readonly stout: number;
}

const LOOKS: Readonly<Record<Kind, Look>> = Object.freeze({
  bull: {
    dry: [0x4d3222, 0x5c3c27, 0x3e2a1f],
    wet: 0x33241b,
    neck: 1.42,
    crown: 0.034,
    stout: 1.1,
  },
  cow: { dry: [0x9f7850, 0x84603f, 0xb39068], wet: 0x523a29, neck: 1, crown: 0, stout: 1 },
  young: { dry: [0x8a6747, 0xa6835b, 0x745540], wet: 0x4c3829, neck: 0.95, crown: 0, stout: 0.94 },
  pup: { dry: [0x4a3528, 0x6b4c35, 0x57402f], wet: 0x2a1f19, neck: 1.05, crown: 0, stout: 1.06 },
});
const SKIN = new Color(0x2b1f19);
const EYE = new Color(0x0b0908);
const MOUTH = new Color(0x8c4648);

/** How it holds itself. All of it glides towards where it should be. */
interface Hold {
  chest: number;
  neck: number;
  /** Of the head against the horizon. */
  head: number;
  bend: number;
  crane: number;
  roll: number;
  mouth: number;
  eye: number;
  /** 0 along the body, 1 the hand flat on the ground beside it. */
  prop: number;
  /** 0 trailing, 1 turned out to the sides, as they walk. */
  hind: number;
  /** One arm in the air. */
  wave: number;
  sway: number;
}
const KEYS = [
  'chest',
  'neck',
  'head',
  'bend',
  'crane',
  'roll',
  'mouth',
  'eye',
  'prop',
  'hind',
  'wave',
  'sway',
] as const;

const still = (): Hold => ({
  chest: 0,
  neck: 0,
  head: 0,
  bend: 0,
  crane: 0,
  roll: 0,
  mouth: 0,
  eye: 1,
  prop: 0,
  hind: 0,
  wave: 0,
  sway: 0,
});

/** What each of them wants its body to look like right now. */
function posture(lion: Lion, nowS: number, to: Hold): number {
  Object.assign(to, STILL);
  const { act, actS, side, id } = lion;
  const slow = Math.sin(nowS * 0.7 + id * 1.9);
  let quick = 3.2;
  let up = 0;
  if (act === 'sleep') {
    to.eye = 0;
    to.bend = Math.sin(id * 3.1) * 0.55;
    to.crane = Math.sin(id * 5.3) * 0.6;
    to.head = -0.05;
    to.hind = 0.25 + 0.2 * Math.sin(id);
    to.prop = 0.12;
    // They dream.
    if (Math.sin(nowS * 0.31 + id * 2.7) > 0.93) to.wave = 0.12 + 0.12 * Math.sin(nowS * 11);
    quick = 1.6;
  } else if (act === 'side') {
    to.eye = Math.sin(nowS * 0.23 + id) > 0.8 ? 0.6 : 0;
    to.roll = side * 1.25;
    to.bend = Math.sin(id * 2.3) * 0.5;
    to.crane = -side * 0.25;
    to.wave = Math.max(0, 0.12 + 0.2 * slow);
    quick = 1.5;
  } else if (act === 'sit') {
    up = 0.75 + 0.12 * Math.sin(id * 4.1);
    to.crane = Math.sin(nowS * 0.45 + id * 2.2) * 0.7 + Math.sin(nowS * 0.17 + id) * 0.4;
    to.head = 0.1 + 0.18 * slow;
  } else if (act === 'bark') {
    const beat = Math.sin(actS * 9.5);
    up = 0.95 + 0.06 * Math.max(0, beat);
    to.head = 0.5 + 0.16 * beat;
    to.mouth = Math.max(0, beat);
    to.crane = Math.sin(nowS * 0.8 + id) * 0.35;
    quick = 9;
  } else if (act === 'stretch') {
    up = 1.15 * Math.sin(Math.min(1, actS / 1.2) * 1.57);
    to.head = 1.15;
    to.eye = 0.2;
    to.mouth = actS > 0.9 && actS < 1.9 ? 0.8 : 0.1;
    quick = 2.6;
  } else if (act === 'scratch') {
    up = 0.35;
    to.bend = side * 1.25;
    to.crane = side * 1.1;
    to.head = -0.25;
    to.wave = 0.9 + 0.22 * Math.sin(actS * 26);
    to.eye = 0.3;
    quick = 6;
  } else if (act === 'fight') {
    up = 0.95 + 0.12 * Math.sin(actS * 5.3 + id);
    to.head = 0.25 + 0.3 * Math.sin(actS * 6.1 + id * 1.7);
    to.mouth = 0.75 + 0.25 * Math.sin(actS * 13);
    to.crane = 0.45 * Math.sin(actS * 4.4 + id);
    to.bend = 0.2 * Math.sin(actS * 3.7 + id);
    quick = 10;
  } else if (act === 'shuffle' || act === 'slide') {
    const heave = Math.sin(actS * 7.4);
    up = 0.62 + 0.2 * heave;
    to.head = 0.05 - 0.15 * heave;
    to.sway = 0.1 * heave;
    to.hind = 0.9;
    quick = 9;
  } else if (act === 'shake') {
    up = 0.7;
    to.roll = Math.sin(actS * 34) * 0.28 * Math.max(0, 1 - actS / 1.1);
    to.crane = Math.sin(actS * 34 + 1.4) * 0.5 * Math.max(0, 1 - actS / 1.1);
    to.eye = actS < 1 ? 0 : 1;
    to.head = 0.2;
    quick = 22;
  } else if (act === 'climb') {
    up = 0.55;
    to.head = 0.3;
    to.prop = 1;
    quick = 6;
  } else if (act === 'leap') {
    to.wave = 0;
    to.sway = Math.sin(actS * 9) * 0.12;
    to.head = lion.pitch * 0.6;
    quick = 8;
  } else {
    // In the water: the head up to see and to breathe, the rest of it hidden.
    const isSeen = isUp(lion);
    // In no hurry it looks about; under way only the crown and the nose are out.
    const high = isSeen ? periscope(lion) : 0;
    to.chest = high * 0.85;
    to.neck = high * 0.95;
    to.head = isSeen ? 0.05 + 0.12 * slow : 0;
    to.crane = isSeen ? Math.sin(nowS * 0.6 + id) * 0.5 : 0;
    to.sway = Math.sin(nowS * 5 + id) * 0.1;
    to.bend = Math.sin(nowS * 2.4 + id) * 0.16;
    return 3;
  }
  if (up > 0) {
    to.chest = up * 0.92;
    to.neck = up * 0.5;
    to.prop = Math.min(1, up * 1.5);
    to.hind = Math.max(to.hind, 0.85);
  }
  if (lion.gaze !== null && act !== 'side' && act !== 'scratch' && act !== 'fight') {
    const wanted = turnTo(lion.yaw, Math.atan2(lion.gaze[0] - lion.x, lion.gaze[1] - lion.z));
    to.crane = Math.min(1.25, Math.max(-1.25, wanted));
    to.bend = Math.min(0.8, Math.max(-0.8, wanted * 0.35));
    to.eye = 1;
    if (act === 'sleep') {
      // Half an eye, and the chin off the boards.
      to.neck = 0.5;
      to.head = 0.25;
      to.eye = 0.7;
    }
  }
  if (to.eye > 0.5 && Math.sin(nowS * 1.3 + id * 7) > 0.985) to.eye = 0;
  return quick;
}
const STILL: Hold = Object.freeze(still());

export interface Bodies {
  readonly mesh: Mesh;
  step(deltaS: number, nowS: number): void;
}

type Vec = [number, number, number];

export function createBodies(
  host: WorldHost,
  name: string,
  at: Origin,
  lions: readonly Lion[],
): Bodies {
  const total = lions.length * EACH;
  const positions = new Float32Array(total * 3);
  const colours = new Float32Array(total * 3);
  const drys = new Float32Array(total * 3);
  const wets = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const white = regionUv('white');
  uvs.forEach((_, i) => {
    uvs[i] = i % 2 === 0 ? (white.u0 + white.u1) / 2 : (white.v0 + white.v1) / 2;
  });
  const index: number[] = [];
  lions.forEach((lion, i) => {
    stitch(index, i * EACH);
    paint(lion, i * EACH, drys, wets);
  });
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(total * 3).fill(0.577), 3));
  geometry.setAttribute('color', colour);
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(), 60);
  const mesh = meshOf(host, name, geometry, at);

  const holds = lions.map(() => still());
  const wanted = still();
  const shownWet = new Float32Array(lions.length).fill(-1);
  /** How far each ring is lifted by whoever lies under it, and how far it wants to be. */
  const lifts = new Float32Array(lions.length * COUNT);
  const liftTo = new Float32Array(lions.length * COUNT);
  /** Where each ring's belly is in the city, flat, for the ones that come to lie on it. */
  const spots = new Float32Array(lions.length * COUNT * 2);
  let turn = 0;
  let restS = 0;

  /** The belly line, and which way the body goes at each ring. */
  const bx = new Float32Array(COUNT);
  const by = new Float32Array(COUNT);
  const bz = new Float32Array(COUNT);
  const pitch = new Float32Array(COUNT);
  const yaw = new Float32Array(COUNT);
  const frame: { f: Vec; r: Vec; u: Vec; c: Vec }[] = RINGS.map(() => ({
    f: [0, 0, 1],
    r: [1, 0, 0],
    u: [0, 1, 0],
    c: [0, 0, 0],
  }));

  /** How high the back of `b` is under a point: 0 where it does not reach. */
  function backOver(b: number, x: number, z: number): number {
    const body = lions[b];
    if (body === undefined) return 0;
    let best = 0;
    for (let r = 1; r < COUNT - 1; r += 1) {
      const k = (b * COUNT + r) * 2;
      const [dx, dz] = [x - (spots[k] ?? 0), z - (spots[k + 1] ?? 0)];
      const wide = (RINGS[r]?.[1] ?? 0) * body.long * LOOKS[body.kind].stout * 1.15 + 0.04;
      const off = (dx * dx + dz * dz) / (wide * wide);
      if (off >= 1) continue;
      const high = (RINGS[r]?.[2] ?? 0) * body.long * 1.75;
      best = Math.max(best, high * Math.sqrt(1 - off) + (lifts[b * COUNT + r] ?? 0) * 0.9);
    }
    return best;
  }

  /** Who lies on whom: once in a while, for they do not move much. */
  function pile(i: number): void {
    const lion = lions[i];
    if (lion === undefined) return;
    const base = i * COUNT;
    liftTo.fill(0, base, base + COUNT);
    if (lion.raft < 0) return;
    lions.forEach((other, b) => {
      if (b === i || other.raft !== lion.raft || other.order > lion.order) return;
      if (Math.hypot(other.x - lion.x, other.z - lion.z) > (lion.long + other.long) * 0.62) return;
      for (let r = 0; r < COUNT; r += 1) {
        const k = (base + r) * 2;
        const up = backOver(b, spots[k] ?? 0, spots[k + 1] ?? 0);
        if (up > (liftTo[base + r] ?? 0)) liftTo[base + r] = up;
      }
    });
    // A spine is not a rope: what lifts one ring lifts its neighbours nearly as much.
    const give = 0.42 * lion.long;
    for (let r = 1; r < COUNT; r += 1) {
      const step = ((RINGS[r]?.[0] ?? 0) - (RINGS[r - 1]?.[0] ?? 0)) * give * 1.4;
      liftTo[base + r] = Math.max(liftTo[base + r] ?? 0, (liftTo[base + r - 1] ?? 0) - step);
    }
    for (let r = COUNT - 2; r >= 0; r -= 1) {
      const step = ((RINGS[r + 1]?.[0] ?? 0) - (RINGS[r]?.[0] ?? 0)) * give * 1.4;
      liftTo[base + r] = Math.max(liftTo[base + r] ?? 0, (liftTo[base + r + 1] ?? 0) - step);
    }
  }

  function wear(i: number, wet: number): void {
    shownWet[i] = wet;
    const from = i * EACH * 3;
    for (let k = from; k < from + EACH * 3; k += 1) {
      colours[k] = (drys[k] ?? 0) + ((wets[k] ?? 0) - (drys[k] ?? 0)) * wet;
    }
    colour.needsUpdate = true;
  }

  const put = (k: number, x: number, y: number, z: number): void => {
    positions[k * 3] = x;
    positions[k * 3 + 1] = y;
    positions[k * 3 + 2] = z;
  };

  function shape(i: number, deltaS: number, nowS: number): void {
    const lion = lions[i];
    const hold = holds[i];
    if (lion === undefined || hold === undefined) return;
    const quick = posture(lion, nowS, wanted);
    const near = 1 - Math.exp(-deltaS * quick);
    for (const key of KEYS) hold[key] += (wanted[key] - hold[key]) * near;
    // A mouth and an eyelid are quicker than a body.
    hold.eye += (wanted.eye - hold.eye) * Math.min(1, deltaS * 14);
    const { long } = lion;
    const look = LOOKS[lion.kind];
    const lies = 1 - Math.min(1, hold.chest * 1.3);
    const isDry = lion.raft >= 0;
    const breath = isDry ? 1 + 0.028 * Math.sin(nowS * (1.15 + (lion.id % 5) * 0.09) + lion.id) : 1;

    // Which way each ring goes, from the hips up.
    for (let r = 0; r < COUNT; r += 1) {
      const s = RINGS[r]?.[0] ?? 0;
      const chest = ease((s - 0.2) / 0.36) * hold.chest;
      const neck = ease((s - 0.56) / 0.22) * hold.neck;
      const raised = chest + neck;
      const head = ease((s - 0.78) / 0.12);
      pitch[r] =
        raised + (hold.head - raised) * head + Math.sin(s * 7 - 1) * hold.sway * (1 - head);
      yaw[r] =
        hold.bend * (s - (RINGS[MIDDLE]?.[0] ?? 0)) * 1.5 + ease((s - 0.6) / 0.3) * hold.crane;
    }
    walkSpine(long);
    const [sy, cy] = [Math.sin(lion.yaw), Math.cos(lion.yaw)];
    const [sp, cp] = [Math.sin(lion.pitch), Math.cos(lion.pitch)];
    const [ox, oy, oz] = [lion.x - at.x, lion.y - at.y, lion.z - at.z];
    const base = i * COUNT;
    const first = i * EACH;
    for (let r = 0; r < COUNT; r += 1) {
      const ring = RINGS[r];
      const fr = frame[r];
      if (ring === undefined || fr === undefined) continue;
      const lift =
        (lifts[base + r] ?? 0) +
        ((liftTo[base + r] ?? 0) - (lifts[base + r] ?? 0)) * Math.min(1, deltaS * 3.5);
      lifts[base + r] = lift;
      const s = ring[0];
      const thick = look.stout * (1 + (look.neck - 1) * bump(s, 0.71, 0.17));
      // Fat runs out sideways on whoever lies down.
      const wide = ring[1] * long * thick * (1 + 0.13 * lies * bump(s, 0.35, 0.3)) * breath;
      const high = ring[2] * long * thick * (1 - 0.13 * lies * bump(s, 0.35, 0.3)) * breath;
      const roll = hold.roll * (r >= FIRST_HEAD ? 0.55 : 1);
      const [sr, cr] = [Math.sin(roll), Math.cos(roll)];
      const rest = Math.hypot(wide * sr, high * cr);
      const [sP, cP] = [Math.sin(pitch[r] ?? 0), Math.cos(pitch[r] ?? 0)];
      const [sY, cY] = [Math.sin(yaw[r] ?? 0), Math.cos(yaw[r] ?? 0)];
      // On the lion's own axes: forward, then right and up turned by how far it is rolled over.
      const f: Vec = [sY * cP, sP, cY * cP];
      const right: Vec = [cY, 0, -sY];
      const up: Vec = [-sY * sP, cP, -cY * sP];
      const c: Vec = [
        (bx[r] ?? 0) + up[0] * rest,
        (by[r] ?? 0) + up[1] * rest,
        (bz[r] ?? 0) + up[2] * rest,
      ];
      const rr: Vec = [
        right[0] * cr + up[0] * sr,
        right[1] * cr + up[1] * sr,
        right[2] * cr + up[2] * sr,
      ];
      const uu: Vec = [
        up[0] * cr - right[0] * sr,
        up[1] * cr - right[1] * sr,
        up[2] * cr - right[2] * sr,
      ];
      // Into the city: the whole body tipped, then turned, then put where it is.
      spin(f, fr.f, sp, cp, sy, cy);
      spin(rr, fr.r, sp, cp, sy, cy);
      spin(uu, fr.u, sp, cp, sy, cy);
      spin(c, fr.c, sp, cp, sy, cy);
      fr.c[0] += ox;
      fr.c[1] += oy + lift;
      fr.c[2] += oz;
      const belly = spin([bx[r] ?? 0, 0, bz[r] ?? 0], SCRATCH, sp, cp, sy, cy);
      spots[(base + r) * 2] = belly[0] + lion.x;
      spots[(base + r) * 2 + 1] = belly[2] + lion.z;
      const crown = look.crown * long * bump(s, 0.875, 0.045);
      for (let side = 0; side < SIDES; side += 1) {
        const [ca, sa] = CIRCLE[side] ?? [0, 0];
        const h = sa * high + (sa > 0.5 ? crown : 0);
        const w = ca * wide;
        put(
          first + r * SIDES + side,
          fr.c[0] + fr.r[0] * w + fr.u[0] * h,
          fr.c[1] + fr.r[1] * w + fr.u[1] * h,
          fr.c[2] + fr.r[2] * w + fr.u[2] * h,
        );
      }
    }
    limbs(lion, hold, first, nowS, oy);
  }

  /** From the middle ring both ways, each a step on from the last. */
  function walkSpine(long: number): void {
    bx[MIDDLE] = by[MIDDLE] = bz[MIDDLE] = 0;
    for (const dir of [1, -1]) {
      for (let r = MIDDLE + dir; r >= 0 && r < COUNT; r += dir) {
        const from = r - dir;
        const step = ((RINGS[r]?.[0] ?? 0) - (RINGS[from]?.[0] ?? 0)) * long;
        const p = ((pitch[r] ?? 0) + (pitch[from] ?? 0)) / 2;
        const y = ((yaw[r] ?? 0) + (yaw[from] ?? 0)) / 2;
        bx[r] = (bx[from] ?? 0) + Math.sin(y) * Math.cos(p) * step;
        by[r] = (by[from] ?? 0) + Math.sin(p) * step;
        bz[r] = (bz[from] ?? 0) + Math.cos(y) * Math.cos(p) * step;
      }
    }
  }

  function limbs(lion: Lion, hold: Hold, first: number, nowS: number, floor: number): void {
    const { long } = lion;
    const isDry = lion.raft >= 0;
    const nose = frame[COUNT - 1];
    const skull = frame[FIRST_HEAD];
    const muzzle = frame[COUNT - 2];
    const brow = frame[COUNT - 3];
    const chest = frame[SHOULDER];
    const hips = frame[0];
    if (!nose || !skull || !muzzle || !brow || !chest || !hips) return;
    along(nose, 0, 0.004 * long, 0.022 * long, P);
    put(first + NOSE, P[0], P[1], P[2]);

    // Arms: from the shoulder to the ground and flat along it, or laid back along the ribs.
    const girth = (RINGS[SHOULDER]?.[1] ?? 0) * long * LOOKS[lion.kind].stout;
    for (const s of [1, -1]) {
      const slats = first + FLIPPERS + (s === 1 ? 0 : 12);
      const raised = s === lion.side ? hold.wave : 0;
      along(chest, s * girth * 0.86, -girth * 0.42, 0, A);
      const beat = isDry ? 0 : Math.sin(nowS * 4.2 + lion.id) * 0.35;
      const prop = hold.prop;
      // Three points on the axes of the chest: shoulder, wrist, tip.
      along(
        chest,
        s * (girth * (1.02 + 0.45 * prop) + 0.1 * long * (raised + (isDry ? 0 : 0.6))),
        -girth * (0.8 - 1.5 * raised) - 0.06 * long * prop + beat * 0.08 * long,
        -0.1 * long * (1 - prop) - 0.02 * long * prop,
        B,
      );
      along(
        chest,
        s * (girth * (1.1 + 1.1 * prop) + 0.17 * long * (raised + (isDry ? 0 : 0.7))),
        -girth * (0.95 - 3.1 * raised) - 0.06 * long * prop + beat * 0.2 * long,
        -0.24 * long * (1 - 0.72 * prop),
        C,
      );
      const isGrounded = isDry && raised < 0.3;
      if (isGrounded) {
        const deck = floor + 0.025;
        // A hand that props stands on the boards, or on whoever is under it.
        const under = lifts[lion.id * COUNT + SHOULDER] ?? 0;
        B[1] = mix(B[1], deck + under, prop);
        C[1] = mix(C[1], deck + under, Math.max(prop, 0.8));
      }
      slab(slats, A, B, C, chest.f, 0.058 * long, 0.075 * long, 0.03 * long, 0.016 * long);
    }
    // Feet: trailing in the water and at rest, turned out like a pair of shoes when it walks.
    for (const s of [1, -1]) {
      const slats = first + FLIPPERS + (s === 1 ? 24 : 36);
      const kick = isDry ? 0 : Math.sin(nowS * 5 + lion.id) * 0.05 * long;
      const out = hold.hind;
      along(hips, s * 0.02 * long, 0, 0.02 * long, A);
      along(hips, s * (0.045 + 0.07 * out) * long, -0.004 * long, (-0.08 + 0.07 * out) * long, B);
      along(
        hips,
        s * (0.06 + 0.15 * out) * long,
        kick - 0.008 * long,
        (-0.2 + 0.22 * out) * long,
        C,
      );
      if (isDry && hold.wave > 0.5 && lion.act === 'scratch' && s === lion.side) {
        // The foot goes to the neck, and very fast.
        const reach = 0.14 + 0.03 * Math.sin(nowS * 26);
        along(skull, s * -0.4 * reach * long, reach * long * 0.6, -0.1 * long, C);
        B[0] = (A[0] + C[0]) / 2;
        B[1] = (A[1] + C[1]) / 2 + 0.05 * long;
        B[2] = (A[2] + C[2]) / 2;
      } else if (isDry && Math.abs(hold.roll) < 0.4) {
        const under = lifts[lion.id * COUNT] ?? 0;
        B[1] = Math.max(B[1], floor + under + 0.02);
        C[1] = floor + under + 0.02;
      }
      slab(slats, A, B, C, hips.r, 0.026 * long, 0.034 * long, 0.05 * long, 0.012 * long);
    }

    // Eyes: little pyramids that flatten when they close.
    for (const s of [1, -1]) {
      const from = first + EYES + (s === 1 ? 0 : 5);
      const [w, h] = [0.0125 * long, 0.0125 * long * Math.max(0.12, hold.eye)];
      const [x, y] = [s * 0.0445 * long, 0.019 * long];
      along(brow, x * 1.13, y + h * 0.1, 0.008 * long, P);
      put(from, P[0], P[1], P[2]);
      const corners = [
        [0, h, 0],
        [0.2, 0, w],
        [0, -h, 0],
        [-0.1, 0, -w],
      ] as const;
      corners.forEach(([dx, dy, dz], k) => {
        along(brow, x - s * dx * 0.012 * long, y + dy, 0.006 * long + dz, P);
        put(from + 1 + k, P[0], P[1], P[2]);
      });
      // Ears, no more than two folds of skin.
      const ear = first + EARS + (s === 1 ? 0 : 3);
      along(skull, s * 0.055 * long, 0.02 * long, 0.006 * long, P);
      put(ear, P[0], P[1], P[2]);
      along(skull, s * 0.057 * long, 0.004 * long, 0.008 * long, P);
      put(ear + 1, P[0], P[1], P[2]);
      along(skull, s * 0.076 * long, 0.002 * long, -0.026 * long, P);
      put(ear + 2, P[0], P[1], P[2]);
    }
    // The jaw hangs from under the brow; what one sees behind it is the mouth.
    const open = hold.mouth * 0.55;
    const [so, co] = [Math.sin(open), Math.cos(open)];
    const jawed = (x: number, y: number, z: number, k: number): void => {
      along(brow, x * long, (y * co - z * so - 0.024) * long, (z * co + y * so - 0.004) * long, P);
      put(first + JAW + k, P[0], P[1], P[2]);
    };
    jawed(-0.034, 0, 0, 0);
    jawed(0.034, 0, 0, 1);
    jawed(-0.017, 0.003, 0.075, 2);
    jawed(0.017, 0.003, 0.075, 3);
    jawed(0, -0.024, 0.004, 4);
    jawed(0, -0.012, 0.07, 5);
  }

  const A: Vec = [0, 0, 0];
  const B: Vec = [0, 0, 0];
  const C: Vec = [0, 0, 0];
  const P: Vec = [0, 0, 0];

  const along = (
    fr: { f: Vec; r: Vec; u: Vec; c: Vec },
    x: number,
    y: number,
    z: number,
    out: Vec,
  ): void => {
    out[0] = fr.c[0] + fr.r[0] * x + fr.u[0] * y + fr.f[0] * z;
    out[1] = fr.c[1] + fr.r[1] * x + fr.u[1] * y + fr.f[1] * z;
    out[2] = fr.c[2] + fr.r[2] * x + fr.u[2] * y + fr.f[2] * z;
  };

  /** A flipper through three points, `w` half as broad at each, and thin. */
  function slab(
    k: number,
    p0: Vec,
    p1: Vec,
    p2: Vec,
    broad: Vec,
    w0: number,
    w1: number,
    w2: number,
    thick: number,
  ): void {
    const points = [p0, p1, p2];
    const wide = [w0, w1, w2];
    for (let i = 0; i < 3; i += 1) {
      const p = points[i] ?? p0;
      const a = points[Math.max(0, i - 1)] ?? p0;
      const b = points[Math.min(2, i + 1)] ?? p2;
      const w = wide[i] ?? 0;
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const run = Math.hypot(dx, dy, dz) || 1;
      // Square to the way it goes, as near to `broad` as that allows.
      const dot = (broad[0] * dx + broad[1] * dy + broad[2] * dz) / (run * run);
      let [vx, vy, vz] = [broad[0] - dx * dot, broad[1] - dy * dot, broad[2] - dz * dot];
      const size = Math.hypot(vx, vy, vz) || 1;
      vx *= w / size;
      vy *= w / size;
      vz *= w / size;
      const n = (thick * (1.4 - i * 0.5)) / 2 / (run * (w || 1));
      const nx = (dy * vz - dz * vy) * n;
      const ny = (dz * vx - dx * vz) * n;
      const nz = (dx * vy - dy * vx) * n;
      put(k + i * 4, p[0] + vx + nx, p[1] + vy + ny, p[2] + vz + nz);
      put(k + i * 4 + 1, p[0] - vx + nx, p[1] - vy + ny, p[2] - vz + nz);
      put(k + i * 4 + 2, p[0] - vx - nx, p[1] - vy - ny, p[2] - vz - nz);
      put(k + i * 4 + 3, p[0] + vx - nx, p[1] + vy - ny, p[2] + vz - nz);
    }
  }

  // Twice, so that whoever lies on somebody finds him there.
  for (let round = 0; round < 3; round += 1) {
    for (let i = 0; i < lions.length; i += 1) shape(i, 5, 0);
    const byOrder = lions
      .map((_, i) => i)
      .sort((a, b) => (lions[a]?.order ?? 0) - (lions[b]?.order ?? 0));
    for (const i of byOrder) {
      pile(i);
      lifts.set(liftTo.subarray(i * COUNT, (i + 1) * COUNT), i * COUNT);
    }
  }
  lions.forEach((lion, i) => {
    wear(i, lion.wet);
  });

  return {
    mesh,
    step(deltaS, nowS): void {
      turn += 1;
      restS += deltaS;
      const isTurnOver = turn % 3 === 0;
      lions.forEach((lion, i) => {
        const isResting = (lion.act === 'sleep' || lion.act === 'side') && lion.actS > 2.5;
        if (!isResting) shape(i, deltaS, nowS);
        else if (isTurnOver) shape(i, restS, nowS);
        if ((turn + i) % 11 === 0) pile(i);
        if ((turn + i) % 14 === 0 && Math.abs((shownWet[i] ?? 0) - lion.wet) > 0.03)
          wear(i, lion.wet);
      });
      if (isTurnOver) restS = 0;
      position.needsUpdate = true;
    },
  };
}

const SCRATCH: Vec = [0, 0, 0];
const CIRCLE: readonly (readonly [number, number])[] = Object.freeze(
  Array.from({ length: SIDES }, (_, i) => {
    const a = (i / SIDES) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(a), Math.sin(a)] as const;
  }),
);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const bump = (at: number, middle: number, reach: number): number =>
  ease(1 - Math.abs(at - middle) / reach);

/** Tipped by the pitch of the whole animal and turned by its heading. */
function spin(v: Vec, out: Vec, sp: number, cp: number, sy: number, cy: number): Vec {
  const y = v[1] * cp + v[2] * sp;
  const z = v[2] * cp - v[1] * sp;
  out[1] = y;
  out[2] = z * cy - v[0] * sy;
  out[0] = v[0] * cy + z * sy;
  return out;
}

/** The triangles of one animal, all seen from outside. */
function stitch(index: number[], from: number): void {
  const at = (r: number, side: number): number => from + r * SIDES + (side % SIDES);
  for (let side = 0; side < SIDES; side += 1) {
    for (let r = 0; r + 1 < COUNT; r += 1) {
      index.push(at(r, side), at(r, side + 1), at(r + 1, side + 1));
      index.push(at(r, side), at(r + 1, side + 1), at(r + 1, side));
    }
    index.push(from + NOSE, at(COUNT - 1, side), at(COUNT - 1, side + 1));
  }
  for (let flipper = 0; flipper < 4; flipper += 1) {
    const k = from + FLIPPERS + flipper * 12;
    for (let i = 0; i < 2; i += 1) {
      const a = k + i * 4;
      for (let side = 0; side < 4; side += 1) {
        const [p, q] = [a + side, a + ((side + 1) % 4)];
        index.push(p, q, q + 4, p, q + 4, p + 4);
      }
    }
    index.push(k + 8, k + 9, k + 10, k + 8, k + 10, k + 11);
  }
  for (const s of [0, 1]) {
    const eye = from + EYES + s * 5;
    for (let k = 0; k < 4; k += 1) {
      const [p, q] = [eye + 1 + k, eye + 1 + ((k + 1) % 4)];
      index.push(eye, s === 0 ? p : q, s === 0 ? q : p);
    }
    const ear = from + EARS + s * 3;
    index.push(ear, ear + 1, ear + 2, ear, ear + 2, ear + 1);
  }
  const j = from + JAW;
  index.push(j, j + 2, j + 3, j, j + 3, j + 1);
  index.push(j, j + 4, j + 5, j, j + 5, j + 2);
  index.push(j + 1, j + 5, j + 4, j + 1, j + 3, j + 5);
  index.push(j + 2, j + 5, j + 3);
}

/** What it wears dry, and what wet. */
function paint(lion: Lion, from: number, drys: Float32Array, wets: Float32Array): void {
  const look = LOOKS[lion.kind];
  const roll = dice(4100 + lion.id);
  const dry = new Color(look.dry[Math.floor(lion.coat * look.dry.length)] ?? 0x9a6a3f);
  dry.multiplyScalar(0.88 + roll() * 0.26);
  const wet = new Color(look.wet).multiplyScalar(0.85 + roll() * 0.4);
  const one = new Color();
  const set = (k: number, colour: Color, by: number, skin: number, own = 0): void => {
    for (const [into, coat] of [
      [drys, colour],
      [wets, own > 0 ? colour : wet],
    ] as const) {
      one.copy(coat).lerp(SKIN, skin).multiplyScalar(by);
      into[(from + k) * 3] = one.r;
      into[(from + k) * 3 + 1] = one.g;
      into[(from + k) * 3 + 2] = one.b;
    }
  };
  for (let r = 0; r < COUNT; r += 1) {
    const s = RINGS[r]?.[0] ?? 0;
    for (let side = 0; side < SIDES; side += 1) {
      const up = CIRCLE[side]?.[1] ?? 0;
      // Darker below, where it is damp, and paler over the crown and the cheeks.
      let by = 0.94 + up * 0.1 + (roll() - 0.5) * 0.09;
      if (r >= FIRST_HEAD && r < COUNT - 1) by *= 1.14;
      if (look.crown > 0 && r === FIRST_HEAD && up > 0.5) by *= 1.9;
      set(r * SIDES + side, dry, by, s < 0.06 ? 0.5 : r === COUNT - 1 ? 0.55 : 0);
    }
  }
  set(NOSE, EYE, 1, 0, 1);
  for (let k = 0; k < 48; k += 1) set(FLIPPERS + k, dry, 0.9, k % 12 < 4 ? 0.35 : 0.85);
  for (let k = 0; k < 10; k += 1) set(EYES + k, EYE, k % 5 === 0 ? 5 : 1, 0, 1);
  for (let k = 0; k < 6; k += 1) set(EARS + k, dry, 0.8, 0.4);
  for (let k = 0; k < 6; k += 1) set(JAW + k, k < 4 ? MOUTH : dry, 1, 0, k < 4 ? 1 : 0);
}
