/**
 * Punchable street furniture, fed by the delta layer's placed features.
 *
 * Two nouns from the Stonemill block are interactive:
 *
 *   - `mdl_blocksftrashcan` — a punch may shake loose food or drink, straight into the
 *     inventory (unlike the trash bags there is no ground pickup: a fixed city can
 *     cannot be destroyed, so the reward is the yield, not the demolition). Each can
 *     re-arms after a cooldown.
 *   - `mdl_blockcitybike`  — two punches break the lock; the instance is hidden and the
 *     caller receives the jack, which the runtime turns into a rideable bike.
 *
 * Same hit rules as `gameplay/trash.ts`: 1.9 m reach, ~±69° arc, nearest wins. The
 * feature list is rebuilt lazily off the delta layer's version counter.
 *
 * Every hit answers, including one on a can that has nothing left: the outcome says what was
 * struck, where and which way, and the prop rocks if the source can tilt an instance.
 */

import type { SourceFeatureId } from '@grandfun/shared';
import type { PlacedFeature } from '../stream/delta-layer.js';
import type { MeleeSpot } from './melee.js';
import { PUNCH_REACH_M } from './trash.js';
import type { ItemKind } from './inventory.js';

const PUNCH_ARC_COS = 0.35;

/**
 * Reach to a locked bike, measured to the middle of it. Longer than a punch because the bike is:
 * its wheel is under the player's fist while its middle is still most of a metre further on.
 */
export const LOCK_REACH_M = 2.6;
const CAN_COOLDOWN_S = 12;
const LOCK_HITS = 2;
export const TRASH_CAN_MODEL_ID = 'mdl_blocksftrashcan';
export const LOCKED_BIKE_MODEL_ID = 'mdl_blockcitybike';

/** Rock of a bolted-down prop: small, stiff and over in half a second. */
const ROCK_STIFFNESS = 260;
const ROCK_DAMPING = 13;
const ROCK_KICK_RAD_S = 2.4;
const MAX_STEP_S = 1 / 60;

/** What a fist landed on, for the sound, the controller and the bits that fly off. */
export interface StreetStrike {
  readonly kind: 'can' | 'bike';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Unit vector away from the puncher. */
  readonly directionX: number;
  readonly directionZ: number;
  /** A can still on its cooldown: a hollow knock, and nothing comes out. */
  readonly empty: boolean;
  /** Hits a lock still takes. `0` for a broken lock and for any can. */
  readonly hitsLeft: number;
}

export interface StreetPunchOutcome {
  readonly hit: boolean;
  /** Item shaken out of a can, already the caller's to bank or drop. */
  readonly dropped: ItemKind | null;
  /** Set when a lock broke: where the rideable bike should appear. */
  readonly jacked: { readonly x: number; readonly z: number; readonly yawRad: number } | null;
  /** What was struck, or `null` for a miss. */
  readonly struck: StreetStrike | null;
}

const MISS: StreetPunchOutcome = Object.freeze({
  hit: false,
  dropped: null,
  jacked: null,
  struck: null,
});

export interface StreetPropsSource {
  readonly version: number;
  features(): readonly PlacedFeature[];
  setFeatureVisible(featureId: SourceFeatureId, visible: boolean): boolean;
  /**
   * Leans one placed instance by `angleRad` about its base, along a unit direction. Zero puts
   * it back exactly. Must not bump `version`: nothing was placed or removed. Optional, and
   * without it a struck prop is reported but does not move.
   */
  tiltFeature?(
    featureId: SourceFeatureId,
    directionX: number,
    directionZ: number,
    angleRad: number,
  ): boolean;
}

export interface StreetProps {
  punch(x: number, z: number, headingRad: number, elapsedS: number): StreetPunchOutcome;
  /** Nearest locked bike within `radius`, for the HUD prompt. */
  nearestLockedBike(x: number, z: number, radius: number): PlacedFeature | null;
  /** Everything here a fist can land on, for turning a swing towards it. */
  punchable(): readonly MeleeSpot[];
  readonly locksBroken: number;
  /** Swings whatever was struck back upright. Call once a frame; free when nothing rocks. */
  update(deltaS: number): void;
}

export function createStreetProps(source: StreetPropsSource): StreetProps {
  interface Tracked {
    readonly feature: PlacedFeature;
    hitsLeft: number;
    rearmAtS: number;
    gone: boolean;
  }
  interface Rock {
    readonly featureId: SourceFeatureId;
    readonly directionX: number;
    readonly directionZ: number;
    angleRad: number;
    speed: number;
  }
  let cans: Tracked[] = [];
  let bikes: Tracked[] = [];
  let seenVersion = -1;
  // Jacked bikes survive a rebuild: the delta layer re-applies on tile reload and the
  // instance would otherwise pop back while its rideable twin stands next to it.
  const jackedIds = new Set<SourceFeatureId>();
  let locksBroken = 0;
  const rocks: Rock[] = [];

  function strike(
    kind: 'can' | 'bike',
    tracked: Tracked,
    x: number,
    z: number,
    headingRad: number,
    empty: boolean,
  ): StreetStrike {
    const { feature } = tracked;
    const awayX = feature.x - x;
    const awayZ = feature.z - z;
    const away = Math.hypot(awayX, awayZ);
    const directionX = away > 0.001 ? awayX / away : Math.sin(headingRad);
    const directionZ = away > 0.001 ? awayZ / away : Math.cos(headingRad);
    const already = rocks.findIndex((rock) => rock.featureId === feature.featureId);
    if (already !== -1) {
      rocks.splice(already, 1);
    }
    if (source.tiltFeature !== undefined && !tracked.gone) {
      const { featureId } = feature;
      rocks.push({ featureId, directionX, directionZ, angleRad: 0, speed: ROCK_KICK_RAD_S });
    }
    return {
      kind,
      x: feature.x,
      y: feature.y,
      z: feature.z,
      directionX,
      directionZ,
      empty,
      hitsLeft: kind === 'bike' ? tracked.hitsLeft : 0,
    };
  }

  function rebuild(): void {
    if (source.version === seenVersion) {
      return;
    }
    // Kept by id across a rebuild. The version moves whenever any tile arrives and whenever a
    // bike is jacked, and starting over re-armed every can and re-locked every half-open lock.
    const known = new Map<SourceFeatureId, Tracked>();
    for (const tracked of [...cans, ...bikes]) {
      known.set(tracked.feature.featureId, tracked);
    }
    cans = [];
    bikes = [];
    for (const feature of source.features()) {
      if (feature.modelId === TRASH_CAN_MODEL_ID) {
        const rearmAtS = known.get(feature.featureId)?.rearmAtS ?? 0;
        cans.push({ feature, hitsLeft: 1, rearmAtS, gone: false });
      } else if (feature.modelId === LOCKED_BIKE_MODEL_ID) {
        if (jackedIds.has(feature.featureId)) {
          source.setFeatureVisible(feature.featureId, false);
        } else {
          const hitsLeft = known.get(feature.featureId)?.hitsLeft ?? LOCK_HITS;
          bikes.push({ feature, hitsLeft, rearmAtS: 0, gone: false });
        }
      }
    }
    // Read last: hiding a jacked bike above moves the version itself, and reading it first
    // meant one stolen bike rebuilt this list on every frame from then on.
    seenVersion = source.version;
  }

  function nearestInArc(
    list: Tracked[],
    x: number,
    z: number,
    headingRad: number,
    reachM: number,
  ): Tracked | null {
    const forwardX = Math.sin(headingRad);
    const forwardZ = Math.cos(headingRad);
    let best: Tracked | null = null;
    let bestDistance = Infinity;
    for (const tracked of list) {
      if (tracked.gone) {
        continue;
      }
      const dx = tracked.feature.x - x;
      const dz = tracked.feature.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance > reachM || distance >= bestDistance) {
        continue;
      }
      if (distance > 0.001 && (dx * forwardX + dz * forwardZ) / distance < PUNCH_ARC_COS) {
        continue;
      }
      best = tracked;
      bestDistance = distance;
    }
    return best;
  }

  /** Deterministic per-can, per-punch yield: about half food, a third drink, the rest air. */
  function canYield(feature: PlacedFeature, elapsedS: number): ItemKind | null {
    let hash = 2166136261;
    const key = `${feature.featureId}:${String(Math.floor(elapsedS))}`;
    for (let index = 0; index < key.length; index += 1) {
      hash ^= key.charCodeAt(index);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const roll = hash % 10;
    if (roll < 5) {
      return 'food';
    }
    if (roll < 8) {
      return 'drink';
    }
    return null;
  }

  return {
    punch(x: number, z: number, headingRad: number, elapsedS: number): StreetPunchOutcome {
      rebuild();
      const bike = nearestInArc(bikes, x, z, headingRad, LOCK_REACH_M);
      if (bike !== null) {
        bike.hitsLeft -= 1;
        if (bike.hitsLeft > 0) {
          const struck = strike('bike', bike, x, z, headingRad, false);
          return { hit: true, dropped: null, jacked: null, struck };
        }
        bike.gone = true;
        jackedIds.add(bike.feature.featureId);
        locksBroken += 1;
        source.setFeatureVisible(bike.feature.featureId, false);
        return {
          hit: true,
          dropped: null,
          jacked: { x: bike.feature.x, z: bike.feature.z, yawRad: bike.feature.yawRad },
          struck: strike('bike', bike, x, z, headingRad, false),
        };
      }
      const can = nearestInArc(cans, x, z, headingRad, PUNCH_REACH_M);
      if (can !== null) {
        if (elapsedS < can.rearmAtS) {
          const struck = strike('can', can, x, z, headingRad, true);
          return { hit: true, dropped: null, jacked: null, struck };
        }
        can.rearmAtS = elapsedS + CAN_COOLDOWN_S;
        return {
          hit: true,
          dropped: canYield(can.feature, elapsedS),
          jacked: null,
          struck: strike('can', can, x, z, headingRad, false),
        };
      }
      return MISS;
    },

    nearestLockedBike(x: number, z: number, radius: number): PlacedFeature | null {
      rebuild();
      let best: PlacedFeature | null = null;
      let bestDistance = radius;
      for (const tracked of bikes) {
        if (tracked.gone) {
          continue;
        }
        const distance = Math.hypot(tracked.feature.x - x, tracked.feature.z - z);
        if (distance < bestDistance) {
          best = tracked.feature;
          bestDistance = distance;
        }
      }
      return best;
    },

    punchable(): readonly MeleeSpot[] {
      rebuild();
      return [
        ...cans.map(({ feature }) => ({ x: feature.x, z: feature.z })),
        ...bikes
          .filter(({ gone }) => !gone)
          .map(({ feature }) => ({ x: feature.x, z: feature.z, reachM: LOCK_REACH_M })),
      ];
    },

    get locksBroken(): number {
      return locksBroken;
    },

    update(deltaS: number): void {
      const step = Math.min(deltaS, MAX_STEP_S);
      for (let index = rocks.length - 1; index >= 0; index -= 1) {
        const rock = rocks[index];
        if (rock === undefined) {
          continue;
        }
        rock.speed += (-ROCK_STIFFNESS * rock.angleRad - ROCK_DAMPING * rock.speed) * step;
        rock.angleRad += rock.speed * step;
        const still = Math.abs(rock.angleRad) < 0.002 && Math.abs(rock.speed) < 0.03;
        const angleRad = still ? 0 : rock.angleRad;
        const { featureId, directionX, directionZ } = rock;
        const present = source.tiltFeature?.(featureId, directionX, directionZ, angleRad);
        // `false` is a tile that streamed out from under it.
        if (still || present !== true) {
          rocks.splice(index, 1);
        }
      }
    },
  };
}
