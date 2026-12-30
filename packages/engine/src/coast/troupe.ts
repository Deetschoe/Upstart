/**
 * Everybody who moves on the coast: people, dogs, kites. Each is a handful of parts that turn about
 * their joints; all of them together are one buffer that is written again as they move, and so one
 * draw. What each does is worked out from the clock, never remembered, so that it costs nothing
 * while nobody is looking.
 */

import { type BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf } from '../sights/shapes.js';
import {
  createExtra,
  offerExtras,
  type Extra,
  type ExtraDoing,
  type ExtraPlace,
} from '../people/extras.js';
import { JOINTS, PARTS } from '../wharf/folk.js';
import type { CoastNow } from './part.js';

export const MOST_PARTS = 8;
/** Those this near move every frame, the others take turns. */
const LIVELY_M = 45;
const TURNS = 3;
/** The buffer is measured from a place near the player, or a hand would tremble. */
const SNAP_M = 64;

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Leans forward, and to a side, about {@link pivotY}. */
  pitch: number;
  roll: number;
  pivotY: number;
  /** Stretches along its own z: the string of a kite. */
  long: number;
  /** Each part about its joint. */
  readonly turns: Float32Array;
}

export interface Meets {
  readonly place: ExtraPlace;
  readonly doing: ExtraDoing;
  readonly isSeated?: boolean;
  readonly isChild?: boolean;
  readonly keepsFigure?: boolean;
  readonly mps?: number;
  /** Where he sits is not where his figure starts, on a bicycle or by a fire. */
  readonly fit?: (extra: Extra) => void;
}

export interface Member {
  readonly size?: number;
  /** Where the parts turn: how high, and how far in front. Those of a visitor unless given. */
  readonly joints?: readonly (readonly [y: number, z: number])[];
  /** Says what somebody has on who can be met. */
  readonly build: (
    b: PlaceBuilder,
    roll: () => number,
    mark: (part: number) => void,
  ) => Extra['clothes'] | null;
  /** For somebody who can be met: what the street has to know (`people/extras.ts`). */
  readonly meets?: Meets;
  /** Where he is now. False for somebody who is not there at all. */
  readonly move: (now: Readonly<CoastNow>, pose: Pose) => boolean;
  readonly seenM?: number;
}

interface Placed {
  readonly member: Member;
  readonly from: number;
  readonly ends: readonly number[];
  readonly parts: readonly number[];
  readonly extra: Extra | null;
  /** How long he has stood still to talk, and how far he has turned to whom he talks to. */
  lateS: number;
  heed: number;
  isHidden: boolean;
  away: number;
}

export interface Troupe {
  readonly mesh: Mesh;
  readonly triangles: number;
  step(now: Readonly<CoastNow>): void;
  /** Nobody of it is to be seen for now. */
  rest(): void;
}

const VISITOR = JOINTS.map(([, y]) => [y, 0] as const);

export function createTroupe(
  host: WorldHost,
  name: string,
  cast: readonly Member[],
  seed: number,
): Troupe {
  const b = new PlaceBuilder();
  const roll = dice(seed);
  const all: Placed[] = cast.map((member) => {
    const from = b.triangles * 3;
    const ends: number[] = [];
    const parts: number[] = [];
    const clothes = member.build(b, roll, (part) => {
      ends.push(b.triangles * 3);
      parts.push(part);
    });
    const { meets } = member;
    const extra =
      clothes === null || meets === undefined
        ? null
        : createExtra({
            clothes,
            place: meets.place,
            doing: meets.doing,
            isChild: meets.isChild ?? false,
            isSeated: meets.isSeated ?? false,
            size: member.size ?? 1,
            keepsFigure: meets.keepsFigure ?? false,
          });
    return { member, from, ends, parts, extra, lateS: 0, heed: 0, isHidden: false, away: 0 };
  });
  const extras = all.flatMap(({ extra }) => (extra === null ? [] : [extra]));
  const geometry = b.build();
  // The place takes its meshes down itself, and these go with them.
  geometry.addEventListener('dispose', offerExtras(extras));
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const out = position.array;
  const mesh = meshOf(host, name, geometry, { x: 0, y: 0, z: 0 }, 'sights');
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const pose: Pose = {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, pivotY: 0, long: 1,
    turns: new Float32Array(MOST_PARTS),
  }; // prettier-ignore
  let frame = 0;

  function write({ member, from, ends, parts, extra }: Placed): void {
    const size = member.size ?? 1;
    const joints = member.joints ?? VISITOR;
    const { long, pivotY, turns } = pose;
    const [ys, yc] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
    const [ps, pc] = [Math.sin(pose.pitch), Math.cos(pose.pitch)];
    const [rs, rc] = [Math.sin(pose.roll), Math.cos(pose.roll)];
    const [ox, oy, oz] = [pose.x - mesh.position.x, pose.y + pivotY, pose.z - mesh.position.z];
    let k = from * 3;
    for (let n = 0; n < ends.length; n += 1) {
      const part = parts[n]!;
      if (extra?.isPlayed === true && part < PARTS) {
        // Somebody of the street stands there. What he rides is still here.
        out.fill(0, k, ends[n]! * 3);
        k = ends[n]! * 3;
        continue;
      }
      const [jy, jz] = joints[part] ?? [0, 0];
      const [hy, hz] = [jy * size, jz * size];
      const turn = turns[part]!;
      const [ts, tc] = [Math.sin(turn), Math.cos(turn)];
      for (const end = ends[n]! * 3; k < end; k += 3) {
        const x0 = flat[k]!;
        const y0 = flat[k + 1]! - hy;
        const z0 = flat[k + 2]! - hz;
        const y1 = hy + y0 * tc - z0 * ts - pivotY;
        const z1 = (hz + z0 * tc + y0 * ts) * long;
        const x2 = x0 * rc - y1 * rs;
        const y2 = y1 * rc + x0 * rs;
        const y3 = y2 * pc - z1 * ps;
        const z3 = z1 * pc + y2 * ps;
        out[k] = ox + x2 * yc + z3 * ys;
        out[k + 1] = oy + y3;
        out[k + 2] = oz - x2 * ys + z3 * yc;
      }
    }
  }

  function tell({ member, extra }: Placed, isShown: boolean): void {
    if (extra === null) return;
    extra.isShown = isShown;
    if (!isShown) return;
    extra.x = pose.x;
    extra.y = extra.floor = pose.y;
    extra.z = pose.z;
    extra.yaw = pose.yaw;
    extra.lean = pose.pitch;
    extra.mps = member.meets?.mps ?? 0;
    // A limb is turned back here and swung forward there.
    for (let part = 0; part < PARTS; part += 1) extra.swing[part] = -pose.turns[part]!;
    member.meets?.fit?.(extra);
  }

  /** Whoever keeps his figure turns it to the player himself. */
  function face(one: Placed, now: Readonly<CoastNow>): void {
    const { extra } = one;
    if (extra?.keepsFigure !== true) return;
    const to = extra.isHeld ? 1 : 0;
    one.heed += Math.max(-now.deltaS * 3, Math.min(now.deltaS * 3, to - one.heed));
    if (one.heed <= 0) return;
    const off = Math.atan2(now.x - pose.x, now.z - pose.z) - pose.yaw;
    pose.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * one.heed;
  }

  return {
    mesh,
    triangles: b.triangles,
    rest(): void {
      for (const extra of extras) extra.isShown = false;
    },
    step(now): void {
      frame = (frame + 1) % TURNS;
      const eye = now.camera.position;
      const [sx, sz] = [Math.round(now.x / SNAP_M) * SNAP_M, Math.round(now.z / SNAP_M) * SNAP_M];
      const isMoved = sx !== mesh.position.x || sz !== mesh.position.z;
      if (isMoved) mesh.position.set(sx, 0, sz);
      let isAny = isMoved;
      for (let n = 0; n < all.length; n += 1) {
        const one = all[n]!;
        if (one.extra?.isHeld === true) one.lateS += now.deltaS;
        if (!isMoved && one.away > LIVELY_M && n % TURNS !== frame) continue;
        pose.pitch = pose.roll = pose.pivotY = 0;
        pose.long = 1;
        pose.turns.fill(0);
        const isThere = one.member.move(
          one.lateS > 0 ? { ...now, elapsedS: now.elapsedS - one.lateS } : now,
          pose,
        );
        one.away = Math.hypot(pose.x - eye.x, pose.z - eye.z);
        if (isThere) face(one, now);
        tell(one, isThere && one.away < LIVELY_M);
        if (isThere && one.away < (one.member.seenM ?? 190)) {
          write(one);
          one.isHidden = false;
          isAny = true;
        } else if (!one.isHidden || isMoved) {
          // All its corners in one point are nothing to draw.
          out.fill(0, one.from * 3, one.ends.at(-1)! * 3);
          one.isHidden = true;
          isAny = true;
        }
      }
      if (isAny) position.needsUpdate = true;
    },
  };
}

/** A place on a long shore, shifted by whole lengths until it is near somebody. */
export const nearest = (z: number, middle: number, length: number): number =>
  z + Math.round((middle - z) / length) * length;

/** Legs and arms of somebody who has walked so far. */
export function stride(turns: Float32Array, walkedM: number, reach = 0.55): void {
  const swing = Math.sin((walkedM / 0.72) * Math.PI) * reach;
  turns[4] = swing;
  turns[5] = -swing;
  turns[2] = -swing;
  turns[3] = swing;
}
