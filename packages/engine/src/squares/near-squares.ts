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
import { COIT, DRAVES, HUNTINGTON, PATRICIA, PLAZA, PORTSMOUTH, RINCON, SOUTH_PARK, SYDNEY, UNION, WASHINGTON, type Spot2 } from './squares-plan.js'; // prettier-ignore
import { dravesPark, patriciasGreen, southPark, sydneyWalton } from './neighbourhood.js';
import { coitPedestal, huntingtonPark, portsmouthSquare, washingtonSquare } from './northbeach.js';
import { yerbaBuena } from './gardens.js';
import { unionSquare } from './union.js';
import { embarcaderoPlaza, rincon } from './waterfront.js';

export interface Square {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  build(site: Site): Building<void>;
}

const square = (
  name: string,
  [x, z]: Spot2,
  seenM: number,
  note: string,
  build: Square['build'],
): Square => ({ name, note, x, z, seenM, build });

export const SQUARES: readonly Square[] = Object.freeze([
  square('union-square', [UNION.x, UNION.z], 420, 'the column, palms and hearts of Union Square', unionSquare),
  square('rincon-park', RINCON.bow, 600, 'the bow and arrow in Rincon Park', rincon),
  square('embarcadero-plaza', [PLAZA.x, PLAZA.z], 340, 'the statues and courts of Embarcadero Plaza', embarcaderoPlaza),
  square('washington-square', WASHINGTON.flag, 260, 'the statues and playground of Washington Square', washingtonSquare),
  square('huntington-park', HUNTINGTON.tortoises, 230, 'the fountains of Huntington Park', huntingtonPark),
  square('portsmouth-square', PORTSMOUTH.goddess, 230, 'the pavilion and card tables of Portsmouth Square', portsmouthSquare),
  square('yerba-buena', [1535, -590], 320, 'the falls, dancers and carousel of Yerba Buena Gardens', yerbaBuena),
  square('south-park', [SOUTH_PARK.x, SOUTH_PARK.z], 240, 'the path and playground of South Park', southPark),
  square('patricias-green', [PATRICIA.x, PATRICIA.z], 240, 'the art and climbing dome of Patricia’s Green', patriciasGreen),
  square('sydney-walton', SYDNEY.fountain, 220, 'the arch and fountain of Sydney Walton Square', sydneyWalton),
  square('draves-park', DRAVES.playground, 230, 'the court and playground of Victoria Manalo Draves Park', dravesPark),
  square('coit-pedestal', COIT.pedestal, 200, 'the empty pedestal by Coit Tower', coitPedestal),
]); // prettier-ignore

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
