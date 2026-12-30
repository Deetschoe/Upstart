/**
 * What stands in the squares of downtown, North Beach and the waterfront, fetched on the way there.
 * Every square is one draw, put up in small pieces of work and taken down again behind the player.
 */

import type { Mesh } from 'three';

import { parkBuilder, putUp } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { Site } from './kit.js';
import { UNION } from './squares-plan.js';
import { unionSquare } from './union.js';

export interface Square {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  build(site: Site): Building<void>;
}

export const SQUARES: readonly Square[] = Object.freeze([
  {
    name: 'union-square',
    note: 'the column, palms and hearts of Union Square',
    ...{ x: UNION.x, z: UNION.z, seenM: 420 },
    build: unionSquare,
  },
]);

const FORGET = 1.2;

interface Up {
  readonly mesh: Mesh;
  readonly solids: readonly Blocker[];
  light(boost: number): void;
}

export interface NearSquares {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function nearSquares(host: WorldHost): NearSquares {
  const up = new Map<Square, Up>();
  let job: { readonly square: Square; readonly steps: Building<Up> } | null = null;
  let boosted = 1;

  function* raise(square: Square): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    yield* square.build({ b, ground: host.groundAt, solids, roll: dice(1849) });
    const { mesh, light } = putUp(host, square.name, b.finish(), { x: 0, y: 0, z: 0 });
    return { mesh, solids, light };
  }

  const down = (square: Square, { mesh }: Up): void => {
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    up.delete(square);
  };

  return {
    lookRound(x, z, isInCity): void {
      const awayFrom = (square: Square): number =>
        isInCity ? Math.hypot(x - square.x, z - square.z) : Infinity;
      for (const [square, it] of up) if (awayFrom(square) > square.seenM * FORGET) down(square, it);
      if (job !== null) return;
      const next = SQUARES.filter((one) => !up.has(one) && awayFrom(one) < one.seenM).sort(
        (one, other) => awayFrom(one) - awayFrom(other),
      )[0];
      if (next !== undefined) job = { square: next, steps: raise(next) };
    },
    build(untilMs): void {
      while (job !== null && performance.now() < untilMs) {
        const piece = job.steps.next();
        if (piece.done !== true) continue;
        const { square } = job;
        job = null;
        up.set(square, piece.value);
        host.budget.addMergedStatic(piece.value.mesh.name, piece.value.mesh, square.note);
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
      for (const [square, it] of up) down(square, it);
    },
  };
}
