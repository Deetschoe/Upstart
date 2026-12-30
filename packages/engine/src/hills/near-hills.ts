/**
 * What stands on the two heights in the south, fetched on the way there. Each has a part that is
 * seen from streets away and lies on level ground, and one for whoever is up there, which waits
 * until the ground round it has come.
 */

import type { Mesh } from 'three';

import { parkBuilder, putUp } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { mast, mastSolids, slopes, station } from './bernal.js';
import { BERNAL, isTrodden, RESERVOIR } from './hills-plan.js';
import { fenceRound, roofs, tableSolids } from './reservoir.js';

interface Part {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  /** Has to know the ground, which takes a moment to come. */
  readonly waits: boolean;
  build(host: WorldHost, b: PlaceBuilder, solids: Blocker[]): Building<void>;
}

const PARTS: readonly Part[] = Object.freeze([
  {
    name: 'hill-roofs',
    note: 'the sun panels on Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 1700, waits: false },
    *build(_, b, solids) {
      yield* roofs(b);
      solids.push(...tableSolids());
    },
  },
  {
    name: 'hill-fence',
    note: 'the fence round Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 420, waits: true },
    build: (host, b, solids) => fenceRound(b, host.groundAt, solids),
  },
  {
    name: 'hill-mast',
    note: 'the mast and the relay station on Bernal Heights',
    ...{ x: BERNAL.x, z: BERNAL.z, seenM: 3200, waits: false },
    *build(_, b, solids) {
      mast(b);
      station(b);
      solids.push(...mastSolids());
      yield;
    },
  },
  {
    name: 'hill-slopes',
    note: 'rock, grass and benches of Bernal Heights',
    ...{ x: BERNAL.x + 60, z: BERNAL.z, seenM: 560, waits: true },
    build: (host, b, solids) => slopes(b, host.groundAt, isTrodden, dice(1906), solids),
  },
]);

/** Everything here is far above this, so a lower answer is a ground that has not come yet. */
const LOWEST_Y = 60;
const FORGET = 1.2;

interface Up {
  readonly mesh: Mesh;
  readonly solids: readonly Blocker[];
  light(boost: number): void;
}

export interface NearHills {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function nearHills(host: WorldHost): NearHills {
  const up = new Map<Part, Up>();
  let job: { readonly part: Part; readonly steps: Building<Up> } | null = null;
  let boosted = 1;

  function* raise(part: Part): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    yield* part.build(host, b, solids);
    const { mesh, light } = putUp(host, part.name, b.finish(), { x: 0, y: 0, z: 0 });
    return { mesh, solids, light };
  }

  const down = (part: Part, { mesh }: Up): void => {
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    up.delete(part);
  };
  const isReady = (part: Part): boolean => {
    if (!part.waits) return true;
    const reachM = part.seenM * 0.6;
    return [-1, 0, 1].every((side) => host.groundAt(part.x + side * reachM, part.z) > LOWEST_Y);
  };

  return {
    lookRound(x, z, isInCity): void {
      const awayFrom = (part: Part): number =>
        isInCity ? Math.hypot(x - part.x, z - part.z) : Infinity;
      for (const [part, it] of up) if (awayFrom(part) > part.seenM * FORGET) down(part, it);
      if (job !== null) return;
      const part = PARTS.find((one) => !up.has(one) && awayFrom(one) < one.seenM && isReady(one));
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
    dispose(): void {
      job = null;
      for (const [part, it] of up) down(part, it);
    },
  };
}
