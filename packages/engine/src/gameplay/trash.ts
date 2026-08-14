/**
 * Trash bags, and the food that falls out of them.
 *
 * The first thing to do in the city that is not driving, and it works before there is a city
 * — which is the point. Punch a bag two to four times, it bursts, and what it drops is picked
 * up by walking over it.
 *
 * ## Placeholder art, on purpose
 *
 * A bag is a sphere and a pickup is a small box. `docs/GAMEPLAY.md` says the mechanic must
 * not depend on the art, and the cheapest way to keep that true is to build it against art
 * that is obviously provisional. Everything here shares one geometry and three materials, so
 * a hundred bags is a handful of draw calls rather than a hundred.
 */

import {
  BoxGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  type Material,
} from 'three';

import type { ItemKind } from './inventory.js';

/** How close the player has to be for a punch to connect. */
export const PUNCH_REACH_M = 1.9;

/**
 * How far off dead-ahead a punch still lands, as a cosine.
 *
 * 0.35 is a little over a 69° half-angle — a 138° arc in front of the player. Generous,
 * because the character turns to face travel and there is no lock-on: requiring a tight
 * cone would mean lining up on a sphere, which is not the game.
 */
const PUNCH_ARC_COS = 0.35;

/** Walk-over radius for a dropped item. Forgiving; there is no pickup prompt. */
export const PICKUP_RADIUS_M = 1.4;

const BAG_RADIUS_M = 0.36;
const PICKUP_SIZE_M = 0.24;
/** Pickups float at chest height so they read as collectable rather than as scenery. */
const PICKUP_HEIGHT_M = 0.55;

const MIN_HITS = 2;
const MAX_HITS = 4;

/** Radians per second, and metres of bob. Just enough motion to catch the eye. */
const PICKUP_SPIN_RAD_S = 1.6;
const PICKUP_BOB_M = 0.09;
const PICKUP_BOB_RAD_S = 2.4;

interface Bag {
  readonly mesh: Mesh;
  readonly x: number;
  readonly z: number;
  hitsLeft: number;
}

interface Pickup {
  readonly mesh: Mesh;
  readonly kind: ItemKind;
  readonly x: number;
  readonly z: number;
  /** Offset into the bob cycle, so a cluster of pickups does not pulse in unison. */
  readonly phase: number;
}

export interface TrashFieldOptions {
  readonly count?: number;
  /** Bags are scattered between the inner and outer radius, centred on the origin. */
  readonly innerRadiusM?: number;
  readonly outerRadiusM?: number;
  /** Injectable for tests. Defaults to `Math.random`. */
  readonly rng?: () => number;
}

export interface PunchOutcome {
  /** A bag was in range and took the hit. */
  readonly hit: boolean;
  /** That hit was the last one, and a pickup is now on the ground. */
  readonly broke: boolean;
  /** What the burst bag dropped, or `null` if nothing broke. */
  readonly dropped: ItemKind | null;
}

const MISSED: PunchOutcome = Object.freeze({ hit: false, broke: false, dropped: null });

export interface TrashField {
  /** Add this to the scene. Holds every bag and every dropped pickup. */
  readonly group: Group;
  readonly bagsRemaining: number;
  readonly pickupsOnGround: number;
  /**
   * Throws a punch from `(x, z)` along `headingRad`, hitting at most one bag — the nearest
   * one in the arc. One punch, one bag: a swing that bursts three at once reads as an
   * explosion rather than a hit.
   */
  punch(x: number, z: number, headingRad: number): PunchOutcome;
  /** Picks up one item within reach of `(x, z)`, nearest first, or `null`. */
  collect(x: number, z: number): ItemKind | null;
  /**
   * What {@link collect} would return, without taking it.
   *
   * The HUD needs this and cannot use `collect`, because a full inventory refuses a pickup
   * (`docs/GAMEPLAY.md` — refusing beats silently discarding) and the refusal is invisible:
   * the cube just sits there. Since 60% of drops are food, the item a player watches fail
   * to pick up is usually food, which reads exactly as "food never reaches my inventory".
   */
  pickupAt(x: number, z: number): ItemKind | null;
  update(deltaS: number, elapsedS: number): void;
  dispose(): void;
}

export function createTrashField(options: TrashFieldOptions = {}): TrashField {
  const { count = 14, innerRadiusM = 8, outerRadiusM = 34, rng = Math.random } = options;

  const group = new Group();
  group.name = 'trash';

  // One geometry and one material per visual kind, shared by every instance.
  const bagGeometry = new SphereGeometry(BAG_RADIUS_M, 10, 7);
  const pickupGeometry = new BoxGeometry(PICKUP_SIZE_M, PICKUP_SIZE_M, PICKUP_SIZE_M);
  const bagMaterial = new MeshLambertMaterial({ color: 0x2f3a33 });
  const materialFor: Readonly<Record<ItemKind, Material>> = Object.freeze({
    food: new MeshLambertMaterial({ color: 0x7bc96f, emissive: 0x1d3a1a }),
    drink: new MeshLambertMaterial({ color: 0xd9a441, emissive: 0x3a2a0d }),
  });

  const bags: Bag[] = [];
  const pickups: Pickup[] = [];

  for (let index = 0; index < count; index += 1) {
    // Even angular spacing with a jitter, rather than pure random: uniform random on a disc
    // clumps, and a clump of trash bags looks like a bug rather than like litter.
    const angle = ((index + rng()) / count) * Math.PI * 2;
    const radius = innerRadiusM + rng() * (outerRadiusM - innerRadiusM);
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;

    const mesh = new Mesh(bagGeometry, bagMaterial);
    mesh.position.set(x, BAG_RADIUS_M, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);

    bags.push({
      mesh,
      x,
      z,
      // Randomised so breaking one does not feel like a metronome.
      hitsLeft: MIN_HITS + Math.floor(rng() * (MAX_HITS - MIN_HITS + 1)),
    });
  }

  /** Index of the nearest pickup within reach of `(x, z)`, or `-1`. Shared so that what the
   * HUD reports and what walking over it collects can never disagree. */
  const nearestPickupIndex = (x: number, z: number): number => {
    let index = -1;
    let nearest = PICKUP_RADIUS_M;
    for (let candidate = 0; candidate < pickups.length; candidate += 1) {
      const pickup = pickups[candidate];
      if (pickup === undefined) {
        continue;
      }
      const distance = Math.hypot(pickup.x - x, pickup.z - z);
      if (distance <= nearest) {
        nearest = distance;
        index = candidate;
      }
    }
    return index;
  };

  const drop = (bag: Bag): ItemKind => {
    // Slightly more food than drink. Drink is the interesting one, but it is also the one
    // that hurts you, so it should not be the thing you mostly find.
    const kind: ItemKind = rng() < 0.6 ? 'food' : 'drink';
    const mesh = new Mesh(pickupGeometry, materialFor[kind]);
    mesh.position.set(bag.x, PICKUP_HEIGHT_M, bag.z);
    group.add(mesh);
    pickups.push({ mesh, kind, x: bag.x, z: bag.z, phase: rng() * Math.PI * 2 });
    return kind;
  };

  return {
    group,

    get bagsRemaining(): number {
      return bags.length;
    },

    get pickupsOnGround(): number {
      return pickups.length;
    },

    punch(x: number, z: number, headingRad: number): PunchOutcome {
      // The mesh faces +z, so heading maps to a direction the same way the controller
      // builds it: (sin, cos).
      const forwardX = Math.sin(headingRad);
      const forwardZ = Math.cos(headingRad);

      let target: Bag | null = null;
      let targetIndex = -1;
      let nearest = PUNCH_REACH_M;

      for (let index = 0; index < bags.length; index += 1) {
        const bag = bags[index];
        if (bag === undefined) {
          continue;
        }
        const dx = bag.x - x;
        const dz = bag.z - z;
        const distance = Math.hypot(dx, dz);
        if (distance > nearest) {
          continue;
        }
        // A bag the player is standing inside has no meaningful direction to it, so the arc
        // test is skipped rather than being decided by floating-point noise.
        if (distance > 1e-3 && (dx * forwardX + dz * forwardZ) / distance < PUNCH_ARC_COS) {
          continue;
        }
        nearest = distance;
        target = bag;
        targetIndex = index;
      }

      if (target === null) {
        return MISSED;
      }

      target.hitsLeft -= 1;
      if (target.hitsLeft > 0) {
        // Visible progress. Without it a bag that needs four hits looks like one that is
        // ignoring you.
        target.mesh.scale.multiplyScalar(0.88);
        return { hit: true, broke: false, dropped: null };
      }

      bags.splice(targetIndex, 1);
      target.mesh.removeFromParent();
      return { hit: true, broke: true, dropped: drop(target) };
    },

    pickupAt(x: number, z: number): ItemKind | null {
      const index = nearestPickupIndex(x, z);
      return index === -1 ? null : (pickups[index]?.kind ?? null);
    },

    collect(x: number, z: number): ItemKind | null {
      const index = nearestPickupIndex(x, z);
      if (index === -1) {
        return null;
      }
      const [taken] = pickups.splice(index, 1);
      if (taken === undefined) {
        return null;
      }
      taken.mesh.removeFromParent();
      return taken.kind;
    },

    update(deltaS: number, elapsedS: number): void {
      for (const pickup of pickups) {
        pickup.mesh.rotation.y += PICKUP_SPIN_RAD_S * deltaS;
        pickup.mesh.position.y =
          PICKUP_HEIGHT_M + Math.sin(elapsedS * PICKUP_BOB_RAD_S + pickup.phase) * PICKUP_BOB_M;
      }
    },

    dispose(): void {
      group.removeFromParent();
      group.clear();
      bagGeometry.dispose();
      pickupGeometry.dispose();
      bagMaterial.dispose();
      for (const material of Object.values(materialFor)) {
        material.dispose();
      }
      bags.length = 0;
      pickups.length = 0;
    },
  };
}
