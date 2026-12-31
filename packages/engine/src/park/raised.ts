/**
 * Keeps what somebody has built on a hill or in a park up while the player is near, and no longer:
 * a list of parts, each one draw of its own, seen from its own distance and put up a little at a
 * time. The two layers that use it, the hills in the south and the greens, only have to list theirs.
 */

import type { Mesh } from 'three';

import type { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { parkBuilder, putUp } from './parts.js';

export interface RaisedPart {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  /**
   * For one that has to know the ground, which takes a moment to come: how high the land is at the
   * least from so far west of it to so far east, and north and south too if it is round. A lower
   * answer is a ground that is not there yet.
   */
  readonly land?: {
    readonly overY: number;
    readonly withinM: number;
    readonly isRound?: boolean;
  };
  /**
   * The same where the ground is about as high as the sea: points whose height is known to the
   * centimetre, which the rough survey that stands in for the ground at first gets wrong.
   */
  readonly known?: readonly (readonly [x: number, z: number, y: number])[];
  build(host: WorldHost, b: PlaceBuilder, solids: Blocker[]): Building<void>;
  /** How far over the ground it has a floor of its own there. */
  floorAt?(x: number, z: number): number | null;
  /** How high it lies where it has a floor and there is no ground at all. */
  levelAt?(x: number, z: number): number | null;
}

const FORGET = 1.2;
const KNOWN_M = 0.1;

interface Up {
  readonly mesh: Mesh;
  readonly solids: readonly Blocker[];
  light(boost: number): void;
}

export interface Raised {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** How far over the ground there is a floor that has been put up, or null where there is none. */
  floorAt(x: number, z: number): number | null;
  /** The same as a height, for what stands out over the water. */
  levelAt(x: number, z: number): number | null;
  dispose(): void;
}

export function raiseParts(host: WorldHost, parts: readonly RaisedPart[]): Raised {
  const up = new Map<RaisedPart, Up>();
  let job: { readonly part: RaisedPart; readonly steps: Building<Up> } | null = null;
  let boosted = 1;

  function* raise(part: RaisedPart): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    yield* part.build(host, b, solids);
    const { mesh, light } = putUp(host, part.name, b.finish(), { x: 0, y: 0, z: 0 });
    return { mesh, solids, light };
  }

  const down = (part: RaisedPart, { mesh }: Up): void => {
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    up.delete(part);
  };
  const isReady = (part: RaisedPart): boolean => {
    const { x, z, land, known = [] } = part;
    return (
      known.every(([kx, kz, y]) => Math.abs(host.groundAt(kx, kz) - y) < KNOWN_M) &&
      (land === undefined ||
        [-1, 0, 1].every(
          (side) =>
            host.groundAt(x + side * land.withinM, z) > land.overY &&
            (land.isRound !== true || host.groundAt(x, z + side * land.withinM) > land.overY),
        ))
    );
  };

  const firstOf = (ask: (part: RaisedPart) => number | null | undefined): number | null => {
    for (const part of up.keys()) {
      const floor = ask(part) ?? null;
      if (floor !== null) return floor;
    }
    return null;
  };

  return {
    lookRound(x, z, isInCity): void {
      const awayFrom = (part: RaisedPart): number =>
        isInCity ? Math.hypot(x - part.x, z - part.z) : Infinity;
      for (const [part, it] of up) if (awayFrom(part) > part.seenM * FORGET) down(part, it);
      if (job !== null) return;
      const part = parts.find((one) => !up.has(one) && awayFrom(one) < one.seenM && isReady(one));
      if (part !== undefined) job = { part, steps: raise(part) };
    },
    build(untilMs): void {
      while (job !== null && performance.now() < untilMs) {
        const piece = job.steps.next();
        if (piece.done !== true) continue;
        const { part } = job;
        job = null;
        up.set(part, piece.value);
        host.budget.addMergedStatic(piece.value.mesh.name, piece.value.mesh, part.note);
        piece.value.light(boosted);
      }
    },
    light(boost): void {
      boosted = boost;
      for (const it of up.values()) it.light(boost);
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { solids } of up.values())
        for (const solid of solids)
          if (
            solid.minX < x + radiusM &&
            solid.maxX > x - radiusM &&
            solid.minZ < z + radiusM &&
            solid.maxZ > z - radiusM
          )
            out.push(solid);
    },
    floorAt: (x, z) => firstOf((part) => part.floorAt?.(x, z)),
    levelAt: (x, z) => firstOf((part) => part.levelAt?.(x, z)),
    dispose(): void {
      job = null;
      for (const [part, it] of up) down(part, it);
    },
  };
}
