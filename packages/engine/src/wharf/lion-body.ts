/**
 * The bodies of the sea lions: all of them in one mesh, bent on the processor.
 *
 * Each is a tube of rings along a spine that lies on its belly, with flippers, a jaw, ears, eyes
 * and whiskers (`lion-shape.ts`). A handful of numbers say how it holds itself (`lion-pose.ts`),
 * and from those every corner is worked out afresh, with the way it faces: they are wet and
 * round, and the light has to run over them without an edge.
 *
 * The few closest to the camera are drawn with all their corners, the rest with a quarter.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  MeshLambertMaterial,
  Sphere,
  Vector3,
  type Mesh,
} from 'three';

import { WHITE_SPOT } from '../people/people-paint.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf, type Origin } from '../sights/shapes.js';
import type { Act, Lion } from './lion-mind.js';
import { KEYS, posture, still, type Hold } from './lion-pose.js';
import {
  ACROSS,
  COUNT,
  EACH,
  EAR_RING,
  EYE_CORNERS,
  EYE_RING,
  FORE_SECTIONS,
  HEIGHTENS,
  HIND_SECTIONS,
  JAW,
  JAW_SECTIONS,
  LOOKS,
  MIDDLE,
  NOSE,
  PAD_RING,
  RINGS,
  SHOULDER,
  SIDES,
  STATIONS,
  UP,
  WHISKERS,
  WIDENS,
  earAt,
  eyeAt,
  foreAt,
  hindAt,
  paint,
  stitch,
  whiskersAt,
  type Coat,
} from './lion-shape.js';

/** How many are drawn with everything they have. */
const CLOSE = 16;
/** And nobody is who is looked at from farther off than this: there he is a few points long. */
const FINE_M = 70;
/** From so near one sees them move in every picture; from farther off every second one does. */
const NIGH_M = 9;
/** Whoever is close stays so until another is closer by this much, or they would flicker. */
const LOYAL_M = 1.5;

/** No one lies higher than this on the others: he sinks in between them instead. */
const HEAP_M = 0.62;

export interface Bodies {
  readonly mesh: Mesh;
  /** `eyeX` and `eyeZ` are where they are looked at from, in the city. */
  step(deltaS: number, nowS: number, eyeX: number, eyeZ: number): void;
}

type Vec = [number, number, number];
interface Frame {
  /** Forward, right and up of one ring, and its middle. */
  readonly f: Vec;
  readonly r: Vec;
  readonly u: Vec;
  readonly c: Vec;
}

const vec = (): Vec => [0, 0, 0];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
const bump = (at: number, middle: number, reach: number): number =>
  ease(1 - Math.abs(at - middle) / reach);

/** Which two stations each ring lies between, and how far along. */
const BETWEEN: readonly (readonly [below: number, above: number, t: number])[] = RINGS.map(
  ({ at }, r) => {
    const above = Math.max(
      1,
      STATIONS.findIndex((s) => s >= r),
    );
    const [a, b] = [RINGS[STATIONS[above - 1] ?? 0]?.at ?? 0, RINGS[STATIONS[above] ?? 0]?.at ?? 1];
    return [above - 1, above, (at - a) / (b - a)] as const;
  },
);
/** Where the hand of a flipper lies that is laid along the ribs. */
const RIBS = 8;
const LOIN = 6;
const LYING = STATIONS.length;
const SHOULDER_STATION = STATIONS.indexOf(SHOULDER);

/** How far along the spine each ring bends with the chest, the neck and the head. */
const BENDS = RINGS.map(({ at }) => ({
  chest: ease((at - 0.2) / 0.36),
  neck: ease((at - 0.56) / 0.22),
  head: ease((at - 0.78) / 0.11),
  crane: ease((at - 0.6) / 0.28),
  thick: bump(at, 0.68, 0.26),
  belly: bump(at, 0.46, 0.44),
  crown: bump(at, 0.882, 0.045),
  muzzle: ease((at - 0.925) / 0.03),
}));

/** Tipped by the pitch of the whole animal and turned by its heading. */
function spin(v: Vec, out: Vec, sp: number, cp: number, sy: number, cy: number): Vec {
  const y = v[1] * cp + v[2] * sp;
  const z = v[2] * cp - v[1] * sp;
  out[1] = y;
  out[2] = z * cy - v[0] * sy;
  out[0] = v[0] * cy + z * sy;
  return out;
}

/** A point on the axes of a ring: `x` to its right, `y` up, `z` on towards the nose. */
function along(fr: Frame, x: number, y: number, z: number, out: Vec): Vec {
  out[0] = fr.c[0] + fr.r[0] * x + fr.u[0] * y + fr.f[0] * z;
  out[1] = fr.c[1] + fr.r[1] * x + fr.u[1] * y + fr.f[1] * z;
  out[2] = fr.c[2] + fr.r[2] * x + fr.u[2] * y + fr.f[2] * z;
  return out;
}

/** The same for a direction, of length 1. */
function facing(fr: Frame, x: number, y: number, z: number, out: Vec): Vec {
  const size = Math.hypot(x, y, z) || 1;
  for (let i = 0; i < 3; i += 1) {
    out[i] = ((fr.r[i] ?? 0) * x + (fr.u[i] ?? 0) * y + (fr.f[i] ?? 0) * z) / size;
  }
  return out;
}

/** Half the breadth and half the thickness of the flippers at each section, of the length. */
const FORE_WIDE = [0.052, 0.05, 0.052, 0.058, 0.026] as const;
const FORE_THICK = [0.036, 0.027, 0.014, 0.009, 0.004] as const;
const HIND_WIDE = [0.022, 0.026, 0.044, 0.062] as const;
const HIND_THICK = [0.018, 0.013, 0.008, 0.004] as const;

export function createBodies(
  host: WorldHost,
  name: string,
  at: Origin,
  lions: readonly Lion[],
): Bodies {
  const total = lions.length * EACH;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colours = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  for (let i = 0; i < total; i += 1) {
    uvs[i * 2] = WHITE_SPOT.u;
    uvs[i * 2 + 1] = WHITE_SPOT.v;
  }
  const coat: Coat = {
    dry: new Float32Array(total * 3),
    wet: new Float32Array(total * 3),
    late: new Float32Array(total),
  };
  lions.forEach((lion, i) => {
    paint(lion, i * EACH, coat);
  });
  const [closeUp, afar] = [stitch(true), stitch(false)];
  const near = Math.min(CLOSE, lions.length);
  const corners = new Uint32Array(near * closeUp.length + (lions.length - near) * afar.length);
  const isClose: boolean[] = lions.map(() => false);

  const geometry = new BufferGeometry();
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(normals, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  const index = new BufferAttribute(corners, 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', colour);
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(), 60);
  const mesh = meshOf(host, name, geometry, at);
  // The rooms' material shows every triangle for what it is. The people's is round.
  const smooth = host.materials.get('people');
  if (smooth instanceof MeshLambertMaterial) mesh.material = smooth;

  function join(): void {
    let to = 0;
    isClose.forEach((close, i) => {
      for (const k of close ? closeUp : afar) corners[to++] = i * EACH + k;
    });
    geometry.setDrawRange(0, to);
    index.needsUpdate = true;
  }
  join();

  const isNigh: boolean[] = lions.map(() => false);
  /** Who is near enough to be drawn in full: never more than so many of them. */
  const aways = lions.map((_, i) => i);
  const metresTo = new Float32Array(lions.length);
  function rank(eyeX: number, eyeZ: number): void {
    const far = (i: number): number => {
      const lion = lions[i];
      if (lion === undefined) return Infinity;
      // A bull shows his corners from farther off than a pup does.
      const metres = Math.hypot(lion.x - eyeX, lion.z - eyeZ);
      isNigh[i] = metres < NIGH_M;
      metresTo[i] = metres;
      return (metres - (isClose[i] === true ? LOYAL_M : 0)) / lion.long;
    };
    aways.sort((a, b) => far(a) - far(b));
    const isFine = (i: number, place: number): boolean =>
      place < near && (metresTo[i] ?? 0) < FINE_M + (isClose[i] === true ? LOYAL_M : 0);
    if (aways.every((i, place) => isClose[i] === isFine(i, place))) return;
    aways.forEach((i, place) => {
      const fine = isFine(i, place);
      if (isClose[i] !== fine) isStale[i] = true;
      isClose[i] = fine;
    });
    join();
  }

  const holds = lions.map(() => still());
  const wanted = still();
  /** Those whose corners have to be worked out again, though they lie still. */
  const isStale: boolean[] = lions.map(() => false);
  const shownWet = new Float32Array(lions.length).fill(-1);
  /** How far each station is lifted by whoever lies under it, and how far it wants to be. */
  const lifts = new Float32Array(lions.length * LYING);
  const liftTo = new Float32Array(lions.length * LYING);
  /** Where each station's belly is in the city, flat, for the ones that come to lie on it. */
  const spots = new Float32Array(lions.length * LYING * 2);
  let turn = 0;
  /** How long it is since each was last bent. */
  const waitedS = new Float32Array(lions.length);
  /** Where they were looked at from when it was last settled who is close. */
  let [seenX, seenZ] = [Infinity, Infinity];

  /** The belly line, and which way the body goes at each ring. */
  const bx = new Float32Array(COUNT);
  const by = new Float32Array(COUNT);
  const bz = new Float32Array(COUNT);
  const pitch = new Float32Array(COUNT);
  const yaw = new Float32Array(COUNT);
  const frames: readonly Frame[] = RINGS.map(() => ({ f: vec(), r: vec(), u: vec(), c: vec() }));
  /** Half as wide and as high as each ring is just now, in metres. */
  const wides = new Float32Array(COUNT);
  const highs = new Float32Array(COUNT);

  const stationAt = (s: number): (typeof RINGS)[number] => RINGS[STATIONS[s] ?? 0] ?? RINGS_FIRST;

  /** How high the back of `b` is under a point: 0 where it does not reach. */
  function backOver(b: number, x: number, z: number): number {
    const body = lions[b];
    if (body === undefined) return 0;
    let best = 0;
    for (let s = 1; s < LYING - 1; s += 1) {
      const k = (b * LYING + s) * 2;
      const [dx, dz] = [x - (spots[k] ?? 0), z - (spots[k + 1] ?? 0)];
      const { wide: w, high: h } = stationAt(s);
      const wide = w * body.long * LOOKS[body.kind].stout * 1.15 + 0.05;
      const off = (dx * dx + dz * dz) / (wide * wide);
      if (off >= 1) continue;
      const high = h * body.long * 1.55;
      best = Math.max(best, high * Math.sqrt(1 - off) + (lifts[b * LYING + s] ?? 0) * 0.9);
    }
    return best;
  }

  /** Who lies on whom: once in a while, for they do not move much. */
  function pile(i: number): void {
    const lion = lions[i];
    if (lion === undefined) return;
    const base = i * LYING;
    liftTo.fill(0, base, base + LYING);
    if (lion.raft < 0) return;
    lions.forEach((other, b) => {
      if (b === i || other.raft !== lion.raft || other.order > lion.order) return;
      if (Math.hypot(other.x - lion.x, other.z - lion.z) > (lion.long + other.long) * 0.62) return;
      for (let s = 0; s < LYING; s += 1) {
        const k = (base + s) * 2;
        const up = backOver(b, spots[k] ?? 0, spots[k + 1] ?? 0);
        if (up > (liftTo[base + s] ?? 0)) liftTo[base + s] = up;
      }
    });
    // A spine is not a rope: what lifts one part lifts the next nearly as much.
    const give = 0.42 * lion.long;
    for (let s = base; s < base + LYING; s += 1) liftTo[s] = Math.min(liftTo[s] ?? 0, HEAP_M);
    for (let s = 1; s < LYING; s += 1) {
      const step = (stationAt(s).at - stationAt(s - 1).at) * give;
      liftTo[base + s] = Math.max(liftTo[base + s] ?? 0, (liftTo[base + s - 1] ?? 0) - step);
    }
    for (let s = LYING - 2; s >= 0; s -= 1) {
      const step = (stationAt(s + 1).at - stationAt(s).at) * give;
      liftTo[base + s] = Math.max(liftTo[base + s] ?? 0, (liftTo[base + s + 1] ?? 0) - step);
    }
    // Nor is it a roof: it goes over the top in a curve.
    for (let round = 0; round < 2; round += 1) {
      let last = liftTo[base] ?? 0;
      for (let s = 1; s < LYING - 1; s += 1) {
        const own = liftTo[base + s] ?? 0;
        liftTo[base + s] = (last + 2 * own + (liftTo[base + s + 1] ?? 0)) / 4;
        last = own;
      }
    }
  }

  /** It dries in patches: the back first, the belly and the flippers last. */
  function wear(i: number, wet: number): void {
    shownWet[i] = wet;
    for (let k = i * EACH; k < (i + 1) * EACH; k += 1) {
      const damp = ease((wet * 1.7 - 0.7 * (1 - (coat.late[k] ?? 0))) / 0.55);
      for (let c = k * 3; c < k * 3 + 3; c += 1) {
        colours[c] = mix(coat.dry[c] ?? 0, coat.wet[c] ?? 0, damp);
      }
    }
    colour.needsUpdate = true;
  }

  const put = (k: number, p: Readonly<Vec>, n: Readonly<Vec>): void => {
    positions[k * 3] = p[0];
    positions[k * 3 + 1] = p[1];
    positions[k * 3 + 2] = p[2];
    normals[k * 3] = n[0];
    normals[k * 3 + 1] = n[1];
    normals[k * 3 + 2] = n[2];
  };

  /** From the middle ring both ways, each a step on from the last. */
  function walkSpine(long: number, isDry: boolean): void {
    bx[MIDDLE] = by[MIDDLE] = bz[MIDDLE] = 0;
    let lowest = 0;
    for (const dir of [1, -1]) {
      for (let r = MIDDLE + dir; r >= 0 && r < COUNT; r += dir) {
        const from = r - dir;
        const step = ((RINGS[r]?.at ?? 0) - (RINGS[from]?.at ?? 0)) * long;
        const p = ((pitch[r] ?? 0) + (pitch[from] ?? 0)) / 2;
        const y = ((yaw[r] ?? 0) + (yaw[from] ?? 0)) / 2;
        const cp = Math.cos(p);
        bx[r] = (bx[from] ?? 0) + Math.sin(y) * cp * step;
        by[r] = (by[from] ?? 0) + Math.sin(p) * step;
        bz[r] = (bz[from] ?? 0) + Math.cos(y) * cp * step;
        if (r < MIDDLE) lowest = Math.min(lowest, by[r] ?? 0);
      }
    }
    // Whoever sits up sits on its hips, not in the boards.
    if (isDry) for (let r = 0; r < COUNT; r += 1) by[r] = (by[r] ?? 0) - lowest;
  }

  function shape(i: number, deltaS: number, nowS: number): void {
    const lion = lions[i];
    const hold = holds[i];
    if (lion === undefined || hold === undefined) return;
    isStale[i] = false;
    const quick = posture(lion, nowS, wanted);
    const glide = 1 - Math.exp(-deltaS * quick);
    for (const key of KEYS) hold[key] += (wanted[key] - hold[key]) * glide;
    // A mouth and an eyelid are quicker than a body.
    hold.eye += (wanted.eye - hold.eye) * Math.min(1, deltaS * 14);
    const { long } = lion;
    const look = LOOKS[lion.kind];
    const lies = 1 - Math.min(1, hold.chest * 1.3);
    const isDry = lion.raft >= 0;
    const breath = isDry ? 1 + 0.028 * Math.sin(nowS * (1.15 + (lion.id % 5) * 0.09) + lion.id) : 1;
    const isFull = isClose[i] === true;
    const every = isFull ? 1 : 2;

    // Which way each ring goes, from the hips up.
    for (let r = 0; r < COUNT; r += 1) {
      const s = RINGS[r]?.at ?? 0;
      const bend = BENDS[r] ?? BENDS_FIRST;
      const raised = bend.chest * hold.chest + bend.neck * hold.neck;
      pitch[r] =
        raised +
        (hold.head - raised) * bend.head +
        Math.sin(s * 7 - 1) * hold.sway * (1 - bend.head);
      yaw[r] = hold.bend * (s - (RINGS[MIDDLE]?.at ?? 0)) * 1.5 + bend.crane * hold.crane;
    }
    walkSpine(long, isDry);
    const [sy, cy] = [Math.sin(lion.yaw), Math.cos(lion.yaw)];
    const [sp, cp] = [Math.sin(lion.pitch), Math.cos(lion.pitch)];
    const [ox, oy, oz] = [lion.x - at.x, lion.y - at.y, lion.z - at.z];
    const base = i * LYING;
    const first = i * EACH;
    const settle = Math.min(1, deltaS * 3.5);
    for (let s = base; s < base + LYING; s += 1) {
      lifts[s] = mix(lifts[s] ?? 0, liftTo[s] ?? 0, settle);
    }
    let station = 0;
    for (let r = 0; r < COUNT; r += 1) {
      const ring = RINGS[r] ?? RINGS_FIRST;
      const fr = frames[r];
      const bend = BENDS[r] ?? BENDS_FIRST;
      if (fr === undefined) continue;
      const between = BETWEEN[r] ?? BETWEEN_FIRST;
      const below = between[0];
      const above = between[1];
      const lift = mix(lifts[base + below] ?? 0, lifts[base + above] ?? 0, between[2]);
      const run = (stationAt(above).at - stationAt(below).at) * long;
      const rises = ((lifts[base + above] ?? 0) - (lifts[base + below] ?? 0)) / run;
      const thick = look.stout * (1 + (look.neck - 1) * bend.thick) * breath;
      // Fat runs out sideways on whoever lies down.
      const wide = ring.wide * long * thick * (1 + 0.16 * lies * bend.belly);
      const high = ring.high * long * thick * (1 - 0.18 * lies * bend.belly);
      wides[r] = wide;
      highs[r] = high;
      const roll = hold.roll * (1 - 0.5 * bend.head);
      const [sr, cr] = [Math.sin(roll), Math.cos(roll)];
      // The belly is flat where it lies on something.
      const flat = high * (1 - 0.22 * lies * bend.belly * Math.max(0, cr));
      const rest = Math.hypot(wide * sr, flat * cr) + ring.up * long;
      const [sP, cP] = [Math.sin(pitch[r] ?? 0), Math.cos(pitch[r] ?? 0)];
      const [sY, cY] = [Math.sin(yaw[r] ?? 0), Math.cos(yaw[r] ?? 0)];
      // On the lion's own axes: forward, then right and up turned by how far it is rolled over.
      set(A, sY * cP, sP, cY * cP);
      spin(A, fr.f, sp, cp, sy, cy);
      const [ux, uy, uz] = [-sY * sP, cP, -cY * sP];
      set(A, cY * cr + ux * sr, uy * sr, -sY * cr + uz * sr);
      spin(A, fr.r, sp, cp, sy, cy);
      set(A, ux * cr - cY * sr, uy * cr, uz * cr + sY * sr);
      spin(A, fr.u, sp, cp, sy, cy);
      const [lx, ly, lz] = [bx[r] ?? 0, by[r] ?? 0, bz[r] ?? 0];
      set(A, lx + ux * rest, ly + uy * rest, lz + uz * rest);
      spin(A, fr.c, sp, cp, sy, cy);
      fr.c[0] += ox;
      fr.c[1] += oy + lift;
      fr.c[2] += oz;
      const isStation = STATIONS[station] === r;
      if (isStation) {
        set(A, lx, 0, lz);
        spin(A, B, sp, cp, sy, cy);
        spots[(base + station) * 2] = B[0] + lion.x;
        spots[(base + station) * 2 + 1] = B[2] + lion.z;
        station += 1;
      } else if (!isFull) continue;
      const crown = look.crown * long * bend.crown;
      const slopeW = (WIDENS[r] ?? 0) * thick;
      const slopeH = (HEIGHTENS[r] ?? 0) * thick;
      // An open mouth takes the lower half of the muzzle with it.
      const chin = flat * (1 - 0.55 * bend.muzzle * clamp01(hold.mouth));
      const cx = fr.c[0];
      const cyy = fr.c[1];
      const cz = fr.c[2];
      const rx = fr.r[0];
      const ry = fr.r[1];
      const rz = fr.r[2];
      const vx = fr.u[0];
      const vy = fr.u[1];
      const vz = fr.u[2];
      const fx = fr.f[0];
      const fy = fr.f[1];
      const fz = fr.f[2];
      for (let side = 0; side < SIDES; side += every) {
        const ca = ACROSS[side] ?? 0;
        const sa = UP[side] ?? 0;
        const tall = sa < 0 ? chin : high + crown * sa;
        const w = ca * wide;
        const h = sa * tall;
        const k = (first + r * SIDES + side) * 3;
        positions[k] = cx + rx * w + vx * h;
        positions[k + 1] = cyy + ry * w + vy * h;
        positions[k + 2] = cz + rz * w + vz * h;
        // Square to the ellipse, and leaning back or forward as the body swells or narrows.
        const nr = ca * tall;
        const nu = sa * wide;
        const flank = nr * ry + nu * vy;
        const nf = -(ca * ca * slopeW * tall + sa * sa * slopeH * wide) - flank * rises;
        const nx = rx * nr + vx * nu + fx * nf;
        const ny = ry * nr + vy * nu + fy * nf;
        const nz = rz * nr + vz * nu + fz * nf;
        const size = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        normals[k] = nx * size;
        normals[k + 1] = ny * size;
        normals[k + 2] = nz * size;
      }
    }
    limbs(lion, hold, i, nowS, oy, isFull);
    face(lion, hold, first, isFull);
  }

  /** What the flippers stand on: the boards, or whoever is under them. */
  function limbs(
    lion: Lion,
    hold: Hold,
    i: number,
    nowS: number,
    floor: number,
    isFull: boolean,
  ): void {
    const { long, act } = lion;
    const first = i * EACH;
    const isDry = lion.raft >= 0;
    const chest = frames[SHOULDER];
    const hips = frames[0];
    const nape = frames[EAR_RING - 2];
    const [ribs, loin] = [frames[RIBS], frames[LOIN]];
    if (!chest || !hips || !nape || !ribs || !loin) return;
    const [wide, high] = [wides[SHOULDER] ?? 0, highs[SHOULDER] ?? 0];
    const isRolled = isDry && Math.abs(hold.roll) > 0.4;
    const deck = floor + (lifts[i * LYING + SHOULDER_STATION] ?? 0) + 0.02;

    for (const s of [1, -1]) {
      const raised = s === lion.side ? hold.wave : 0;
      const { prop } = hold;
      const beat = isDry ? 0 : Math.sin(nowS * 4.2 + lion.id) * 0.35;
      along(chest, s * wide * 0.72, -high * 0.42, 0, A);
      facing(chest, s, 0, 0, O);
      const isGrounded = isDry && raised < 0.3 && (!isRolled || s * hold.roll > 0);
      if (isGrounded) {
        // Laid out beside the ribs, or standing on it: the wrist beside the chest, the hand flat.
        const [ax, az] = [chest.r[0], chest.r[2]];
        const flat = Math.hypot(ax, az) || 1;
        const [hx, hz] = [(ax / flat) * s * long, (az / flat) * s * long];
        const [gx, gz] = [(-az / flat) * long, (ax / flat) * long];
        const out = wide / long + mix(0.045, 0.03, prop);
        const back = mix(-0.07, 0.03, prop);
        set(B, chest.c[0] + hx * out + gx * back, 0, chest.c[2] + hz * out + gz * back);
        B[1] = deck + mix(0.03, 0.012, prop) * long;
        const [side, on] = [mix(0.075, 0.13, prop), mix(-0.13, -0.06, prop)];
        set(C, B[0] + hx * side + gx * on, deck, B[2] + hz * side + gz * on);
        for (let c = 0; c < 3; c += 1) O[c] = (O[c] ?? 0) * prop;
        O[1] += 1 - prop * 0.8;
        set(M, 0, 1, 0);
      } else if (isDry) {
        // Laid on the ribs, or lifted off them to scratch the air.
        const lifted = raised * 0.13 * long;
        along(ribs, s * ((wides[RIBS] ?? 0) + lifted), high * 0.1, 0, B);
        along(loin, s * ((wides[LOIN] ?? 0) + 0.004 * long + lifted * 1.8), high * 0.16, 0, C);
        set(M, O[0], O[1], O[2]);
      } else {
        // Stroking the water.
        const far = 0.6 + raised;
        along(
          chest,
          s * (wide + (0.02 + 0.08 * far) * long),
          -high * 0.7 + beat * 0.08 * long,
          -0.07 * long,
          B,
        );
        along(
          chest,
          s * (wide + (0.05 + 0.13 * far) * long),
          -high * 0.8 + beat * 0.2 * long,
          -0.2 * long,
          C,
        );
        for (let c = 0; c < 3; c += 1) O[c] = M[c] = chest.u[c] ?? 0;
      }
      // Through all three in one curve, for there is no corner in it.
      for (let c = 0; c < 3; c += 1) K[c] = 2 * (B[c] ?? 0) - ((A[c] ?? 0) + (C[c] ?? 0)) / 2;
      const from = first + foreAt(s);
      for (let k = 0; k < FORE_SECTIONS; k += isFull ? 1 : 2) {
        const t = k / (FORE_SECTIONS - 1);
        const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
        for (let c = 0; c < 3; c += 1) {
          P[c] = p * (A[c] ?? 0) + q * (K[c] ?? 0) + r * (C[c] ?? 0);
          D[c] = (1 - t) * ((K[c] ?? 0) - (A[c] ?? 0)) + t * ((C[c] ?? 0) - (K[c] ?? 0));
          T[c] = mix(O[c] ?? 0, M[c] ?? 0, clamp01(t * 2));
        }
        if (isGrounded) P[1] = Math.max(P[1], deck);
        section(from + k * 4, T, (FORE_WIDE[k] ?? 0) * long, (FORE_THICK[k] ?? 0) * long);
      }
    }
    // Feet: trailing in the water and at rest, turned out like a pair of shoes when it walks.
    const heel = floor + (lifts[i * LYING] ?? 0) + 0.015;
    for (const s of [1, -1]) {
      const kick = isDry ? 0 : Math.sin(nowS * 5 + lion.id) * 0.05 * long;
      const out = hold.hind;
      along(hips, s * 0.014 * long, 0, 0.015 * long, A);
      along(hips, s * (0.04 + 0.07 * out) * long, -0.004 * long, (-0.08 + 0.06 * out) * long, B);
      along(hips, s * (0.06 + 0.15 * out) * long, kick, (-0.2 + 0.23 * out) * long, C);
      if (isDry && hold.wave > 0.5 && act === 'scratch' && s === lion.side) {
        // The foot goes to the neck, and very fast.
        const reach = 0.12 + 0.03 * Math.sin(nowS * 26);
        along(nape, s * 0.5 * reach * long, reach * long * 0.6, -0.04 * long, C);
        for (let c = 0; c < 3; c += 1) B[c] = ((A[c] ?? 0) + (C[c] ?? 0)) / 2;
        B[1] += 0.05 * long;
      } else if (isDry && Math.abs(hold.roll) < 0.4) {
        B[1] = Math.max(B[1], heel + 0.01);
        C[1] = heel;
      }
      const from = first + hindAt(s);
      for (let k = 0; k < HIND_SECTIONS; k += isFull ? 1 : HIND_SECTIONS - 1) {
        const t = k / (HIND_SECTIONS - 1);
        const [p, q] = t <= 0.5 ? [A, B] : [B, C];
        const u = t <= 0.5 ? t * 2 : t * 2 - 1;
        for (let c = 0; c < 3; c += 1) P[c] = mix(p[c] ?? 0, q[c] ?? 0, u);
        const [a, b] = k === 0 ? [A, B] : [B, C];
        set(D, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        section(from + k * 4, hips.u, (HIND_WIDE[k] ?? 0) * long, (HIND_THICK[k] ?? 0) * long);
      }
      // Three toes, the outer ones longer.
      const toe = from + HIND_SECTIONS * 4;
      const end = (HIND_WIDE[HIND_SECTIONS - 1] ?? 0) * long;
      for (let k = 0; k < 3; k += 1) {
        const side = (1 - k) * end * 0.86;
        const on = (k === 1 ? 0.034 : 0.05) * long;
        for (let c = 0; c < 3; c += 1) {
          P[c] = (C[c] ?? 0) + (V[c] ?? 0) * side + (D[c] ?? 0) * on;
        }
        put(toe + k, P, N);
      }
    }
  }

  /**
   * One section of a flipper at P, on its way along D, with its back towards `top` as near as that
   * allows: `wide` half as broad and `thick` half as thick. Leaves V (broad) and N (up).
   */
  function section(k: number, top: Vec, wide: number, thick: number): void {
    unit(D);
    set(
      V,
      top[1] * D[2] - top[2] * D[1],
      top[2] * D[0] - top[0] * D[2],
      top[0] * D[1] - top[1] * D[0],
    );
    unit(V);
    N[0] = D[1] * V[2] - D[2] * V[1];
    N[1] = D[2] * V[0] - D[0] * V[2];
    N[2] = D[0] * V[1] - D[1] * V[0];
    for (let corner = 0; corner < 4; corner += 1) {
      const v = corner === 0 ? 1 : corner === 2 ? -1 : 0;
      const n = corner === 1 ? 1 : corner === 3 ? -1 : 0;
      for (let c = 0; c < 3; c += 1) {
        Q[c] = (P[c] ?? 0) + (V[c] ?? 0) * v * wide + (N[c] ?? 0) * n * thick;
        // The edges are thin, and take their light from above.
        R[c] = (V[c] ?? 0) * v * 0.8 + (N[c] ?? 0) * (n === 0 ? 0.6 : n);
      }
      unit(R);
      put(k + corner, Q, R);
    }
  }

  function face(lion: Lion, hold: Hold, first: number, isFull: boolean): void {
    const { long } = lion;
    const nose = frames[COUNT - 1];
    const brow = frames[EYE_RING];
    const skull = frames[EAR_RING];
    const pad = frames[PAD_RING];
    if (!nose || !brow || !skull || !pad) return;
    along(nose, 0, 0.002 * long, 0.005 * long, P);
    put(first + NOSE, P, nose.f);

    const [ew, eh] = [wides[EYE_RING] ?? 0, highs[EYE_RING] ?? 0];
    for (const s of [1, -1]) {
      // Big and dark, a little forward, under the edge of the brow.
      const [ca, sa] = [0.88, 0.475];
      facing(brow, s * 0.8, 0.42, 0.42, N);
      const from = first + eyeAt(s);
      const size = 0.0162 * long * (lion.kind === 'pup' ? 1.2 : lion.kind === 'bull' ? 0.86 : 1);
      along(brow, s * ew * ca, eh * sa, 0, A);
      // V up the face, D on towards the nose, both flat on the cheek.
      facing(brow, -s * 0.3, 1, 0, V);
      const lean = V[0] * N[0] + V[1] * N[1] + V[2] * N[2];
      set(V, V[0] - N[0] * lean, V[1] - N[1] * lean, V[2] - N[2] * lean);
      unit(V);
      set(
        D,
        (V[1] * N[2] - V[2] * N[1]) * -s,
        (V[2] * N[0] - V[0] * N[2]) * -s,
        (V[0] * N[1] - V[1] * N[0]) * -s,
      );
      const open = size * Math.max(0.16, hold.eye);
      const on = (k: number, up: number, ahead: number, out: number): void => {
        for (let c = 0; c < 3; c += 1) {
          P[c] =
            (A[c] ?? 0) +
            (V[c] ?? 0) * up * open +
            (D[c] ?? 0) * ahead * size +
            (N[c] ?? 0) * out * size;
        }
        put(k, P, N);
      };
      on(from, 0, 0, 0.42);
      for (let k = 0; k < EYE_CORNERS; k += 1) {
        const a = (k / EYE_CORNERS) * Math.PI * 2;
        on(from + 1 + k, Math.cos(a), Math.sin(a), -0.12);
      }
      if (!isFull) continue;
      const light = from + 1 + EYE_CORNERS;
      const shines = hold.eye > 0.5 ? 0.24 : 0;
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2;
        on(light + k, 0.36 + Math.cos(a) * shines, 0.22 + Math.sin(a) * shines, 0.45);
      }

      // Ears, no more than two little rolls of skin.
      const ear = first + earAt(s);
      const [w, h] = [wides[EAR_RING] ?? 0, highs[EAR_RING] ?? 0];
      facing(skull, s, 0.5, 0, N);
      const flap = (k: number, x: number, y: number, z: number): void => {
        put(ear + k, along(skull, s * x, y, z * long, P), N);
      };
      flap(0, w * 0.93, h * 0.34, 0.006);
      flap(1, w * 0.97, h * 0.1, 0.004);
      flap(2, w + 0.012 * long, h * 0.2, -0.004);
      flap(3, w + 0.013 * long, h * 0.02, -0.03);
      flap(4, w * 0.95, h * 0.2, -0.012);

      const bristles = first + whiskersAt(s);
      const [pw, ph] = [wides[PAD_RING] ?? 0, highs[PAD_RING] ?? 0];
      facing(pad, s * 0.4, 1, 0, N);
      for (let k = 0; k < WHISKERS; k += 1) {
        const [y, z] = [ph * (0.12 - (k % 3) * 0.24), (-0.004 - k * 0.0045) * long];
        const reach = (0.05 + 0.008 * ((k * 2) % 3)) * long;
        const root = pw * 0.94;
        put(bristles + k * 3, along(pad, s * root, y + 0.0011 * long, z, P), N);
        put(bristles + k * 3 + 1, along(pad, s * root, y - 0.0011 * long, z, P), N);
        put(
          bristles + k * 3 + 2,
          along(pad, s * (root + reach * 0.8), y - reach * (0.12 + 0.12 * k), z - reach * 0.55, P),
          N,
        );
      }
    }
    if (!isFull) return;
    // The jaw hangs from under the brow; what one sees on it is the gums.
    const swing = hold.mouth * 0.52;
    const [so, co] = [Math.sin(swing), Math.cos(swing)];
    const chin = -eh;
    for (let s = 0; s < JAW_SECTIONS; s += 1) {
      const z = (0.004 + s * 0.031) * long;
      const [wide, deep] = [(0.0395 - s * 0.0055) * long, (0.0215 - s * 0.002) * long];
      const from = first + JAW + s * 7;
      for (let k = 0; k < 7; k += 1) {
        const isGum = k >= 5;
        const a = (k / 4) * Math.PI;
        const x = isGum ? (k === 5 ? 1 : -1) * wide * 0.86 : Math.cos(a) * wide;
        const y = isGum ? deep * 0.92 : deep * (1 - Math.sin(a)) - 0.0015 * long;
        // Turned about the hinge, which is at the height of the lips.
        const [dy, dz] = [y - deep, z];
        along(brow, x, chin + deep + dy * co - dz * so, dz * co + dy * so, P);
        if (isGum) facing(brow, 0, co, so, N);
        else facing(brow, Math.cos(a), -Math.sin(a), s === JAW_SECTIONS - 1 ? 0.5 : 0, N);
        put(from + k, P, N);
      }
    }
  }

  const [A, B, C, P, Q] = [vec(), vec(), vec(), vec(), vec()];
  const [D, V, N, M] = [vec(), vec(), vec(), vec()];
  const [K, O, R, T] = [vec(), vec(), vec(), vec()];

  // More than once, so that whoever lies on somebody finds him there.
  for (let round = 0; round < 3; round += 1) {
    for (let i = 0; i < lions.length; i += 1) shape(i, 5, 0);
    const byOrder = lions
      .map((_, i) => i)
      .sort((a, b) => (lions[a]?.order ?? 0) - (lions[b]?.order ?? 0));
    for (const i of byOrder) {
      pile(i);
      lifts.set(liftTo.subarray(i * LYING, (i + 1) * LYING), i * LYING);
    }
  }
  lions.forEach((lion, i) => {
    wear(i, lion.wet);
  });

  return {
    mesh,
    step(deltaS, nowS, eyeX, eyeZ): void {
      turn += 1;
      if (turn % 24 === 0 || Math.hypot(eyeX - seenX, eyeZ - seenZ) > LOYAL_M) {
        [seenX, seenZ] = [eyeX, eyeZ];
        rank(eyeX, eyeZ);
      }
      lions.forEach((lion, i) => {
        waitedS[i] = (waitedS[i] ?? 0) + deltaS;
        // Whoever sleeps breathes every third picture, whoever sits about moves every second.
        const { act } = lion;
        const isResting = (act === 'sleep' || act === 'side') && lion.actS > 2.5;
        const isBusy = isNigh[i] === true || lion.mps > 0.3 || QUICK.has(act);
        const every = isResting ? 3 : isBusy ? 1 : 2;
        if ((turn + i) % every === 0 || isStale[i] === true) {
          shape(i, waitedS[i] ?? 0, nowS);
          waitedS[i] = 0;
        }
        if ((turn + i) % 11 === 0) pile(i);
        if ((turn + i) % 14 === 0 && Math.abs((shownWet[i] ?? 0) - lion.wet) > 0.03)
          wear(i, lion.wet);
      });
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
  };
}

/** What is too fast to be shown every second picture. */
const QUICK: ReadonlySet<Act> = new Set<Act>(['bark', 'fight', 'scratch', 'shake']);
const BETWEEN_FIRST = [0, 1, 0] as const;
const RINGS_FIRST = RINGS[0] ?? { at: 0, wide: 0, high: 0, up: 0 };
const BENDS_FIRST = {
  chest: 0,
  neck: 0,
  head: 0,
  crane: 0,
  thick: 0,
  belly: 0,
  crown: 0,
  muzzle: 0,
};

function set(v: Vec, x: number, y: number, z: number): void {
  v[0] = x;
  v[1] = y;
  v[2] = z;
}

function unit(v: Vec): void {
  const size = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= size;
  v[1] /= size;
  v[2] /= size;
}
