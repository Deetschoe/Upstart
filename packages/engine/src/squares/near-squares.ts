/**
 * What stands in the squares of downtown, North Beach and the waterfront, fetched on the way there.
 * Every square is one draw, put up in small pieces of work and taken down again behind the player.
 */

import type { Mesh } from 'three';

import { underLamps } from '../missionbay/lamplight.js';
import { layOver } from '../missionbay/over-street.js';
import { parkBuilder, putUp } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { Built } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Origin } from '../sights/shapes.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { Site } from './kit.js';
import { COIT, DRAVES, HUNTINGTON, PALM_PLAZA, PATRICIA, PLAZA, PORTSMOUTH, RINCON, SOUTH_PARK, SYDNEY, UNION, WASHINGTON, type Spot2 } from './squares-plan.js'; // prettier-ignore
import { ballparkPlaza, ballparkSeal } from './ballpark.js';
import { dravesPark, patriciasGreen, southPark, sydneyWalton } from './neighbourhood.js';
import { filbertSteps } from './north/filbert.js';
import { fogBridge } from './north/fogbridge.js';
import { peacePlaza } from './north/japantown.js';
import { lombardBends } from './north/lombard.js';
import { lyonSteps } from './north/lyon.js';
import { FILBERT, LOMBARD, LYON, PEACE, POWELL } from './north/plan.js';
import { powellTurntable } from './north/powell.js';
import { redwoodPark } from './north/redwoods.js';
import { coitPedestal, huntingtonPark, portsmouthSquare, washingtonSquare } from './northbeach.js';
import { yerbaBuena } from './gardens.js';
import { SALESFORCE_PARK, salesforcePark } from './salesforce-park.js';
import { unionSquare } from './union.js';
import { embarcaderoPlaza, rincon } from './waterfront.js';

/** What a square may use beyond the ground it stands on. */
export interface SquareTools {
  readonly host: WorldHost;
  /** Puts him on a floor that he has not walked to. */
  moveTo(x: number, z: number, headingRad: number, y: number): void;
  /** A second mesh, for what moves or blinks. It is lit, and taken down, with the square. */
  hang(name: string, note: string, built: Built): Mesh;
  /** A mesh that is made already, with paint of its own. It is taken down with the square too. */
  bring(mesh: Mesh, note: string): void;
}

/** What a square does that has a floor of its own, high over the streets. */
export interface SquareLife {
  /** In the way only of who has his feet higher than `fromY`. */
  readonly above: { readonly solids: readonly Blocker[]; readonly fromY: number };
  readonly inSeat: boolean;
  landAt(x: number, z: number, who: Origin): number | null;
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
  leave(): void;
  /** What of it drives in the street, where the cars have to mind it. */
  collectMovers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
}

export interface Square {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  /** Its ground is higher than this once it is there. Without it the ground is always there first. */
  readonly landY?: number;
  /** For what must lie on the ground as it is drawn, which is fetched after its heights. */
  isReady?(host: WorldHost): boolean;
  /** Paint on a street, which would cover it from a little higher up. */
  readonly isOnRoad?: true;
  /** It lies in the street, and takes the light of the street lamps that the street is painted with. */
  readonly isUnderLamps?: true;
  build(site: Site, tools: SquareTools): Building<SquareLife | void>;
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
  square('salesforce-park', SALESFORCE_PARK, 480, 'the gardens on the roof of the bus terminal', salesforcePark),
  square('washington-square', WASHINGTON.flag, 260, 'the statues and playground of Washington Square', washingtonSquare),
  square('huntington-park', HUNTINGTON.tortoises, 230, 'the fountains of Huntington Park', huntingtonPark),
  square('portsmouth-square', PORTSMOUTH.goddess, 230, 'the pavilion and card tables of Portsmouth Square', portsmouthSquare),
  square('yerba-buena', [1535, -590], 320, 'the falls, dancers and carousel of Yerba Buena Gardens', yerbaBuena),
  square('south-park', [SOUTH_PARK.x, SOUTH_PARK.z], 240, 'the path and playground of South Park', southPark),
  square('patricias-green', [PATRICIA.x, PATRICIA.z], 240, 'the art and climbing dome of Patricia’s Green', patriciasGreen),
  square('sydney-walton', SYDNEY.fountain, 220, 'the arch and fountain of Sydney Walton Square', sydneyWalton),
  square('draves-park', DRAVES.playground, 230, 'the court and playground of Victoria Manalo Draves Park', dravesPark),
  square('ballpark-plaza', PALM_PLAZA.batter, 340, 'the palms and the bronze players at the ballpark', ballparkPlaza),
  square('ballpark-seal', PALM_PLAZA.seal, 200, 'the seal with a baseball by the water', ballparkSeal),
  square('coit-pedestal', COIT.pedestal, 200, 'the empty pedestal by Coit Tower', coitPedestal),
  square('japantown-peace', PEACE.pagoda, 420, 'the pagoda, cherry trees and drum of the Peace Plaza', peacePlaza),
  square('powell-turntable', [POWELL.x, POWELL.z], 260, 'the turntable and rails at the foot of Powell Street', powellTurntable),
  square('lombard-bends', LOMBARD.middle, 300, 'the bricks, beds and steps of the crooked block of Lombard', lombardBends),
  square('fog-bridge', [1820, -2512], 320, 'the bridge and the ball of lights by the Exploratorium', fogBridge),
  square('redwood-park', [1488, -1820], 300, 'the redwoods, pond and frogs under the pyramid', redwoodPark),
  square('lyon-steps', LYON.middle, 300, 'the hedges, stairs and heart of the Lyon Street Steps', lyonSteps),
  square('filbert-steps', FILBERT.middle, 240, 'the planks and gardens of the Filbert Steps', filbertSteps),
]); // prettier-ignore

const FORGET = 1.2;
const HERE: Origin = Object.freeze({ x: 0, y: 0, z: 0 });

interface Hung {
  readonly mesh: Mesh;
  readonly note: string;
  light(boost: number): void;
}

interface Up extends Hung {
  readonly hung: readonly Hung[];
  readonly solids: readonly Blocker[];
  readonly life: SquareLife | null;
  warm(isNight: boolean): void;
}

export interface NearSquares {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, y: number, z: number, radiusM: number, out: Blocker[]): void;
  collectMovers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  readonly inSeat: boolean;
  /** The floor of a square that has its own, for somebody who is on it. */
  landAt(x: number, z: number, who: Origin): number | null;
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
  leave(): void;
  dispose(): void;
}

export function nearSquares(
  host: WorldHost,
  moveTo: (x: number, z: number, headingRad: number, y: number) => void,
  squares: readonly Square[] = SQUARES,
): NearSquares {
  const up = new Map<Square, Up>();
  let job: { readonly square: Square; readonly steps: Building<Up>; readonly hung: Hung[] } | null =
    null;
  let boosted = 1;

  function* raise(square: Square, hung: Hung[]): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    const site: Site = { b, ground: host.groundAt, solids, roll: dice(1849) };
    const hang: SquareTools['hang'] = (name, note, built) => {
      const { mesh, light } = putUp(host, name, built, HERE, false);
      hung.push({ mesh, note, light });
      return mesh;
    };
    const bring: SquareTools['bring'] = (mesh, note) => {
      hung.push({ mesh, note, light: () => undefined });
    };
    const life = (yield* square.build(site, { host, moveTo, hang, bring })) ?? null;
    const { mesh, light } = putUp(host, square.name, b.finish(), HERE);
    if (square.isOnRoad) layOver(mesh);
    const toWarm = square.isUnderLamps ? underLamps(mesh.geometry) : null;
    return {
      mesh,
      note: square.note,
      hung,
      solids,
      life,
      light,
      warm(isNight): void {
        if (toWarm?.(isNight) !== true) return;
        // Its own lamps are painted again over that.
        light(0);
        light(boosted);
      },
    };
  }

  const down = (square: Square, it: Up): void => {
    it.life?.leave();
    for (const { mesh } of [it, ...it.hung]) {
      host.budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    up.delete(square);
  };

  const isThere = (square: Square): boolean =>
    (square.landY === undefined || host.groundAt(square.x, square.z) > square.landY) &&
    (square.isReady?.(host) ?? true);

  return {
    lookRound(x, z, isInCity): void {
      const awayFrom = (square: Square): number =>
        isInCity ? Math.hypot(x - square.x, z - square.z) : Infinity;
      for (const [square, it] of up) if (awayFrom(square) > square.seenM * FORGET) down(square, it);
      if (job !== null) return;
      const next = squares
        .filter((one) => !up.has(one) && awayFrom(one) < one.seenM && isThere(one))
        .sort((one, other) => awayFrom(one) - awayFrom(other))[0];
      if (next === undefined) return;
      const hung: Hung[] = [];
      job = { square: next, steps: raise(next, hung), hung };
    },
    build(untilMs): void {
      while (job !== null && performance.now() < untilMs) {
        const piece = job.steps.next();
        if (piece.done !== true) continue;
        const { square } = job;
        job = null;
        up.set(square, piece.value);
        for (const { mesh, note, light } of [piece.value, ...piece.value.hung]) {
          host.budget.addMergedStatic(mesh.name, mesh, note);
          light(boosted);
        }
      }
    },
    light(boost): void {
      boosted = boost;
      for (const it of up.values()) for (const { light } of [it, ...it.hung]) light(boost);
    },
    collectBlockers(x, y, z, radiusM, out): void {
      const add = (solids: readonly Blocker[]): void => {
        for (const solid of solids)
          if (
            solid.minX < x + radiusM &&
            solid.maxX > x - radiusM &&
            solid.minZ < z + radiusM &&
            solid.maxZ > z - radiusM
          )
            out.push(solid);
      };
      for (const { solids, life } of up.values()) {
        const isAbove = life !== null && y > life.above.fromY;
        add(isAbove ? life.above.solids : solids);
      }
    },
    collectMovers(x, z, radiusM, out): void {
      for (const { life } of up.values()) life?.collectMovers?.(x, z, radiusM, out);
    },
    get inSeat() {
      return [...up.values()].some(({ life }) => life?.inSeat === true);
    },
    landAt(x, z, who): number | null {
      for (const { life } of up.values()) {
        const y = life?.landAt(x, z, who) ?? null;
        if (y !== null) return y;
      }
      return null;
    },
    step(now): void {
      for (const { life, warm } of up.values()) {
        warm(now.night);
        life?.step(now);
      }
    },
    offer(now): Spot | null {
      for (const { life } of up.values()) {
        const spot = life?.offer(now) ?? null;
        if (spot !== null) return spot;
      }
      return null;
    },
    leave(): void {
      for (const { life } of up.values()) life?.leave();
    },
    dispose(): void {
      for (const { mesh } of job?.hung ?? []) mesh.geometry.dispose();
      job = null;
      for (const [square, it] of up) down(square, it);
    },
  };
}
