/**
 * The people of the wharf: they hang over the railing and take pictures of the sea lions, laugh
 * when one goes in, stroll up and down the planks, and stand round whoever performs.
 *
 * One set of corners, drawn in as many pieces as the caller asks for. Those near the camera move
 * every frame, the others take turns.
 */

import { type BufferAttribute, DynamicDrawUsage, type Mesh, Vector3 } from 'three';

import { createExtra, offerExtras, type Extra, type ExtraPlace } from '../people/extras.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { meshOf, type Laid, type Origin } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { buildVisitor, JOINTS, PART, PARTS } from './folk.js';
import { inPieces } from './pieces.js';
import type { Spot2 } from './wharf-plan.js';

const SEEN_M = 170;
const LIVELY_M = 42;
/** The others are redrawn once in so many frames. */
const TURNS = 5;
const POLITE_M = 1.5;
/** Nobody about, for the first pose. */
const STILL = Object.freeze({ x: 1e6, z: 1e6 });

type Doing = 'rail' | 'watch' | 'stroll' | 'juggle' | 'serve';

/** Somebody's day, on the axes of the pier or of the street. */
export interface Role {
  readonly doing: Doing;
  /** Where he stands, or the way he walks up and down. */
  readonly path: readonly Spot2[];
  /** Which way somebody faces who stands. */
  readonly yaw: number;
  readonly isChild?: boolean;
  /** On a stool, at a bench. Only for somebody who stays. */
  readonly isSeated?: boolean;
  /** How fast somebody goes who strolls; a runner takes three times a walker's. */
  readonly mps?: number;
}

interface Visitor {
  readonly doing: Doing;
  readonly path: readonly Spot2[];
  readonly long: number;
  readonly size: number;
  readonly beat: number;
  readonly mps: number;
  /** Where in the mesh his parts end. */
  readonly ends: readonly number[];
  readonly from: number;
  readonly piece: number;
  /** Himself, on offer to whoever has a face for him. */
  readonly extra: Extra;
  wasPlayed: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkedM: number;
  isBack: boolean;
  /** How long he goes on taking a picture, and laughing. */
  shootS: number;
  laughS: number;
  /** 0 arm down, 1 up at the eye. */
  raised: number;
}

/** As the street knows it. */
function doingOf({ doing, mps, isSeated }: Role): Extra['doing'] {
  if (doing === 'juggle' || doing === 'serve') return doing;
  if (doing === 'stroll') return (mps ?? 1) > 2 ? 'jog' : 'walk';
  return isSeated === true ? 'sit' : 'look';
}

export interface Crowd {
  readonly meshes: readonly Mesh[];
  /** Something funny happened over there. */
  laugh(x: number, z: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  step(now: Pick<Step, 'deltaS' | 'elapsedS' | 'x' | 'z' | 'camera'>): void;
}

const lengthOf = (path: readonly Spot2[]): number =>
  path.reduce((sum, [x, z], i) => {
    const [px, pz] = path[i - 1] ?? [x, z];
    return sum + Math.hypot(x - px, z - pz);
  }, 0);

export function* createCrowd(
  host: WorldHost,
  name: string,
  at: Origin,
  laid: Laid,
  roles: readonly Role[],
  /** Who is drawn together: those who keep to the same stretch, so that they go out of view together. */
  pieceOf: (role: Role) => number = () => 0,
  /** How high the ground is under them, in metres of the city. Left out, all of it is level. */
  floorAt: (x: number, z: number) => number = () => laid.at.y,
  /** Whose lines they have when somebody talks to them. */
  place: ExtraPlace = 'pier',
): Building<Crowd> {
  const roll = dice(808);
  const b = new PlaceBuilder();
  const people: Visitor[] = [];
  for (const role of roles) {
    const from = b.triangles * 3;
    const ends: number[] = [];
    const size = role.isChild === true ? 0.62 + roll() * 0.12 : 0.94 + roll() * 0.12;
    const clothes = buildVisitor(
      b,
      roll,
      { size, hasPhone: role.doing === 'rail' && roll() < 0.7, isSeated: role.isSeated === true },
      () => {
        ends.push(b.triangles * 3);
      },
    );
    const beat = roll() * 20;
    const path = role.path.map(([x, z]) => laid.out(x, z));
    const [x, z] = path[0] ?? [at.x, at.z];
    people.push({
      doing: role.doing,
      path,
      long: lengthOf(path),
      size,
      beat,
      mps: role.mps ?? 0.95 + (beat % 1) * 0.4,
      ends,
      from,
      piece: pieceOf(role),
      extra: createExtra({
        clothes,
        place,
        isChild: role.isChild === true,
        isSeated: role.isSeated === true,
        doing: doingOf(role),
        size,
      }),
      wasPlayed: false,
      x: x - at.x,
      y: floorAt(x, z) - at.y,
      z: z - at.z,
      yaw: role.yaw + laid.yawRad,
      walkedM: roll() * lengthOf(path),
      isBack: roll() < 0.5,
      shootS: roll() * 3,
      laughS: 0,
      raised: 0,
    });
    if (people.length % 6 === 0) yield;
  }
  const geometry = b.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = meshOf(host, name, geometry, at);
  mesh.castShadow = true;
  yield;
  const pieceAt = people.flatMap((one) =>
    Array<number>(((one.ends.at(-1) ?? one.from) - one.from) / 3).fill(one.piece),
  );
  const numbers = [...new Set(people.map((one) => one.piece))].sort((one, two) => one - two);
  const meshes = inPieces(mesh, (_x, _y, _z, triangle) => pieceAt[triangle] ?? 0);
  const p = new Vector3();
  meshes.forEach((one, i) => {
    // They walk about, so what counts is everywhere they go and not where they are.
    const spots = people
      .filter(({ piece }) => piece === numbers[i])
      .flatMap(({ path }) => path.map(([x, z]) => [x - at.x, z - at.z] as const));
    const [xs, zs] = [spots.map(([x]) => x), spots.map(([, z]) => z)];
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const ys = people.filter(({ piece }) => piece === numbers[i]).map(({ y }) => y);
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    p.set((x0 + x1) / 2, (y0 + y1) / 2 + 1, (z0 + z1) / 2);
    one.geometry.boundingSphere?.set(p, Math.hypot(x1 - x0, y1 - y0 + 2, z1 - z0) / 2 + 2);
  });
  const extras = people.map((one) => one.extra);
  meshes[0]?.geometry.addEventListener('dispose', offerExtras(extras));
  const turns = new Float32Array(PARTS);
  const seen = new Set<number>();
  let frame = 0;
  let laughS = 0;

  /** Leaves out whoever has a full body standing in for him. */
  function redraw(): void {
    let isChanged = false;
    for (const one of people) {
      if (one.wasPlayed === one.extra.isPlayed) continue;
      one.wasPlayed = one.extra.isPlayed;
      isChanged = true;
    }
    if (!isChanged) return;
    meshes.forEach(({ geometry: part }, i) => {
      const index = part.getIndex();
      if (index === null) return;
      let n = 0;
      for (const one of people) {
        if (one.piece !== numbers[i] || one.wasPlayed) continue;
        const end = one.ends.at(-1) ?? one.from;
        for (let k = one.from; k < end; k += 1) index.array[n++] = k;
      }
      part.setDrawRange(0, n);
      index.needsUpdate = true;
    });
  }

  /** Everybody's parts turned about their joints, and the whole of him put where he is. */
  function pose(one: Visitor, elapsedS: number): void {
    const t = elapsedS + one.beat;
    const isWalking = one.doing === 'stroll' && one.raised > 0;
    const swing = isWalking ? Math.sin((one.walkedM / (0.72 * one.size)) * Math.PI) * 0.55 : 0;
    const shakes = one.laughS > 0 ? Math.sin(t * 17) * 0.05 : 0;
    const leans = one.doing === 'rail' ? 0.16 : 0;
    const up = one.doing === 'rail' ? one.raised : 0;
    turns[PART.body] = leans + shakes + Math.sin(t * 0.9) * 0.012;
    turns[PART.head] = one.doing === 'rail' ? 0.12 - up * 0.12 + shakes : Math.sin(t * 0.5) * 0.05;
    const claps = one.doing === 'watch' && one.laughS > 0;
    const hands = claps ? -1.1 + Math.sin(t * 15) * 0.16 : 0;
    const tosses = one.doing === 'juggle' ? -1 + Math.sin(t * 7) * 0.4 : 0;
    const rests = one.doing === 'rail' ? -0.75 : 0;
    // Whoever sells is always busy with something on the counter.
    const works = one.doing === 'serve' ? -0.85 : 0;
    turns[PART.armL] = -swing + hands + tosses + rests + works * (1 + Math.sin(t * 2.3) * 0.25);
    turns[PART.armR] =
      swing +
      hands +
      (one.doing === 'juggle' ? -1 - Math.sin(t * 7) * 0.4 : 0) +
      rests * (1 - up) -
      up * 2 +
      works * (1 + Math.sin(t * 3.1) * 0.3);
    turns[PART.legL] = swing;
    turns[PART.legR] = -swing;
    const look = one.yaw + (one.doing === 'stroll' ? 0 : Math.sin(t * 0.37) * 0.2);
    const [s, c] = [Math.sin(look), Math.cos(look)];
    const bob = isWalking
      ? Math.abs(Math.cos((one.walkedM / (0.72 * one.size)) * Math.PI)) * 0.03
      : 0;
    const { extra } = one;
    extra.isShown = true;
    extra.x = one.x + at.x;
    extra.y = one.y + at.y;
    extra.z = one.z + at.z;
    extra.floor = extra.y;
    extra.yaw = look;
    extra.mps = isWalking && !extra.isHeld ? one.mps : 0;
    // Here a limb is turned back by more, and there it is swung forward.
    turns.forEach((turn, part) => (extra.swing[part] = -turn));
    if (one.wasPlayed) return;
    const [bodySin, bodyCos] = [Math.sin(turns[0] ?? 0), Math.cos(turns[0] ?? 0)];
    const out = position.array;
    let k = one.from;
    for (let part = 0; part < PARTS; part += 1) {
      const end = one.ends[part] ?? k;
      const joint = JOINTS[part];
      const jy = (joint?.[1] ?? 0) * one.size;
      const turn = turns[part] ?? 0;
      const [ps, pc] = [Math.sin(turn), Math.cos(turn)];
      const isCarried = part > 0 && part < 4;
      const hip = (JOINTS[0]?.[1] ?? 0) * one.size;
      for (; k < end; k += 1) {
        const x = flat[k * 3] ?? 0;
        const y0 = (flat[k * 3 + 1] ?? 0) - jy;
        const z0 = flat[k * 3 + 2] ?? 0;
        let y = jy + y0 * pc - z0 * ps;
        let z = z0 * pc + y0 * ps;
        if (isCarried) {
          // Whatever hangs on the body goes where that leans.
          const over = y - hip;
          y = hip + over * bodyCos - z * bodySin;
          z = z * bodyCos + over * bodySin;
        }
        out[k * 3] = one.x + x * c + z * s;
        out[k * 3 + 1] = one.y + y + bob;
        out[k * 3 + 2] = one.z - x * s + z * c;
      }
    }
    position.addUpdateRange(one.from * 3, (k - one.from) * 3);
  }

  function live(one: Visitor, now: Pick<Step, 'x' | 'z'>, deltaS: number): void {
    // Whoever is being talked to, or picks himself up off the planks, is waited for.
    if (one.extra.isHeld) return;
    one.laughS = Math.max(0, one.laughS - deltaS);
    if (one.doing === 'rail') {
      one.shootS -= deltaS;
      if (one.shootS < -5 - (one.beat % 7)) one.shootS = 2.5 + (one.beat % 3);
      const wanted = one.shootS > 0 ? 1 : 0;
      one.raised += (wanted - one.raised) * Math.min(1, deltaS * 6);
      return;
    }
    if (one.doing !== 'stroll') return;
    const away = Math.hypot(now.x - at.x - one.x, now.z - at.z - one.z);
    const ahead =
      Math.sin(one.yaw) * (now.x - at.x - one.x) + Math.cos(one.yaw) * (now.z - at.z - one.z) > 0;
    const isStopped = away < POLITE_M && ahead;
    one.raised = isStopped ? 0 : 1;
    if (isStopped) return;
    one.walkedM += deltaS * one.mps;
    if (one.walkedM > one.long) {
      one.walkedM = 0;
      one.isBack = !one.isBack;
    }
    let left = one.isBack ? one.long - one.walkedM : one.walkedM;
    for (let i = 1; i < one.path.length; i += 1) {
      const [p, q] = [one.path[i - 1] ?? [0, 0], one.path[i] ?? [0, 0]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (left > long && i + 1 < one.path.length) {
        left -= long;
        continue;
      }
      const s = Math.min(1, left / long);
      one.x = p[0] + (q[0] - p[0]) * s - at.x;
      one.z = p[1] + (q[1] - p[1]) * s - at.z;
      one.y = floorAt(one.x + at.x, one.z + at.z) - at.y;
      const heading = Math.atan2(q[0] - p[0], q[1] - p[1]) + (one.isBack ? Math.PI : 0);
      const off = Math.atan2(Math.sin(heading - one.yaw), Math.cos(heading - one.yaw));
      one.yaw += off * Math.min(1, deltaS * 5);
      return;
    }
  }

  for (const one of people) {
    live(one, STILL, 0.001);
    pose(one, 0);
  }
  for (const extra of extras) extra.isShown = false;
  position.clearUpdateRanges();

  return {
    meshes,
    laugh(x, z): void {
      let isHeard = false;
      for (const one of people) {
        if (one.doing === 'stroll' || Math.hypot(one.x + at.x - x, one.z + at.z - z) > 45) continue;
        if ((one.beat * 7) % 3 > 1.6) continue;
        one.laughS = 1.2 + (one.beat % 1.5);
        isHeard = true;
      }
      if (!isHeard || laughS > 0) return;
      laughS = 7;
      host.mixer.cue('laugh', { at: { x, z }, delayS: 0.35 });
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const one of people) {
        if (one.wasPlayed) continue;
        const [ox, oz] = [one.x + at.x, one.z + at.z];
        if (Math.abs(ox - x) > radiusM + 0.3 || Math.abs(oz - z) > radiusM + 0.3) continue;
        const [minX, maxX, minZ, maxZ] = [ox - 0.22, ox + 0.22, oz - 0.22, oz + 0.22];
        out.push({ minX, maxX, minZ, maxZ, maxY: at.y + one.y + 1.75 });
      }
    },
    step(now): void {
      laughS = Math.max(0, laughS - now.deltaS);
      const eye = now.camera.position;
      frame = (frame + 1) % TURNS;
      let isAny = false;
      seen.clear();
      position.clearUpdateRanges();
      redraw();
      people.forEach((one, i) => {
        const away = Math.hypot(one.x + at.x - eye.x, one.z + at.z - eye.z);
        one.extra.isShown = away <= SEEN_M;
        if (away > SEEN_M) return;
        seen.add(one.piece);
        const isLively = away < LIVELY_M;
        if (!isLively && i % TURNS !== frame) return;
        live(one, now, isLively ? now.deltaS : now.deltaS * TURNS);
        pose(one, now.elapsedS);
        isAny = true;
      });
      meshes.forEach((mesh, i) => {
        mesh.visible = seen.has(numbers[i] ?? 0);
      });
      if (isAny) position.needsUpdate = true;
    },
  };
}
