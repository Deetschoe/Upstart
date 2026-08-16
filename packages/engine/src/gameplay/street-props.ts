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
 */

import type { SourceFeatureId } from '@grandfun/shared';
import type { PlacedFeature } from '../stream/delta-layer.js';
import { PUNCH_REACH_M } from './trash.js';
import type { ItemKind } from './inventory.js';

const PUNCH_ARC_COS = 0.35;
const CAN_COOLDOWN_S = 12;
const LOCK_HITS = 2;
export const TRASH_CAN_MODEL_ID = 'mdl_blocksftrashcan';
export const LOCKED_BIKE_MODEL_ID = 'mdl_blockcitybike';

export interface StreetPunchOutcome {
  readonly hit: boolean;
  /** Item shaken out of a can, already the caller's to bank or drop. */
  readonly dropped: ItemKind | null;
  /** Set when a lock broke: where the rideable bike should appear. */
  readonly jacked: { readonly x: number; readonly z: number; readonly yawRad: number } | null;
}

const MISS: StreetPunchOutcome = Object.freeze({ hit: false, dropped: null, jacked: null });

export interface StreetPropsSource {
  readonly version: number;
  features(): readonly PlacedFeature[];
  setFeatureVisible(featureId: SourceFeatureId, visible: boolean): boolean;
}

export interface StreetProps {
  punch(x: number, z: number, headingRad: number, elapsedS: number): StreetPunchOutcome;
  /** Nearest locked bike within `radius`, for the HUD prompt. */
  nearestLockedBike(x: number, z: number, radius: number): PlacedFeature | null;
  readonly locksBroken: number;
}

export function createStreetProps(source: StreetPropsSource): StreetProps {
  interface Tracked {
    readonly feature: PlacedFeature;
    hitsLeft: number;
    rearmAtS: number;
    gone: boolean;
  }
  let cans: Tracked[] = [];
  let bikes: Tracked[] = [];
  let seenVersion = -1;
  // Jacked bikes survive a rebuild: the delta layer re-applies on tile reload and the
  // instance would otherwise pop back while its rideable twin stands next to it.
  const jackedIds = new Set<SourceFeatureId>();
  let locksBroken = 0;

  function rebuild(): void {
    if (source.version === seenVersion) {
      return;
    }
    seenVersion = source.version;
    cans = [];
    bikes = [];
    for (const feature of source.features()) {
      if (feature.modelId === TRASH_CAN_MODEL_ID) {
        cans.push({ feature, hitsLeft: 1, rearmAtS: 0, gone: false });
      } else if (feature.modelId === LOCKED_BIKE_MODEL_ID) {
        if (jackedIds.has(feature.featureId)) {
          source.setFeatureVisible(feature.featureId, false);
        } else {
          bikes.push({ feature, hitsLeft: LOCK_HITS, rearmAtS: 0, gone: false });
        }
      }
    }
  }

  function nearestInArc(list: Tracked[], x: number, z: number, headingRad: number): Tracked | null {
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
      if (distance > PUNCH_REACH_M || distance >= bestDistance) {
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
      const bike = nearestInArc(bikes, x, z, headingRad);
      if (bike !== null) {
        bike.hitsLeft -= 1;
        if (bike.hitsLeft > 0) {
          return { hit: true, dropped: null, jacked: null };
        }
        bike.gone = true;
        jackedIds.add(bike.feature.featureId);
        locksBroken += 1;
        source.setFeatureVisible(bike.feature.featureId, false);
        return {
          hit: true,
          dropped: null,
          jacked: { x: bike.feature.x, z: bike.feature.z, yawRad: bike.feature.yawRad },
        };
      }
      const can = nearestInArc(cans, x, z, headingRad);
      if (can !== null) {
        if (elapsedS < can.rearmAtS) {
          return { hit: true, dropped: null, jacked: null };
        }
        can.rearmAtS = elapsedS + CAN_COOLDOWN_S;
        return { hit: true, dropped: canYield(can.feature, elapsedS), jacked: null };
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

    get locksBroken(): number {
      return locksBroken;
    },
  };
}
