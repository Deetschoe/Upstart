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
 *
 * ## Two modes, one mechanic
 *
 * Offline the field is self-contained, exactly as it always was. Connected, the relay's
 * world arbiter owns the bookkeeping — which objects exist, hits left, who got the
 * sandwich — and this field becomes its view: {@link TrashField.attachRemote} routes
 * punches, walk-overs and spawn commands out as requests through a {@link TrashRemotePort},
 * and the `remote*` methods apply the server's answers. Extension, not fork: the reach,
 * the arc, the shrink step and the meshes are the same code in both modes.
 */

import {
  BoxGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  type Material,
} from 'three';

import { scatterTrashRing } from '@grandfun/shared';
import type { WorldObjectKind } from '@grandfun/shared';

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

/** The visible progress per surviving hit. Without it a four-hit bag looks like one that
 * is ignoring you. Applied locally offline, and on the server's `object_shrink` online. */
const SHRINK_SCALE = 0.88;

/** Radians per second, and metres of bob. Just enough motion to catch the eye. */
const PICKUP_SPIN_RAD_S = 1.6;
const PICKUP_BOB_M = 0.09;
const PICKUP_BOB_RAD_S = 2.4;

interface Bag {
  readonly mesh: Mesh;
  readonly x: number;
  readonly z: number;
  /**
   * Height of the street under it, world metres.
   *
   * Carried rather than assumed, because a bag put down by `/trash` is on whatever the player
   * is standing on and the Mission's streets run 9 to 15 m above the frame origin. It is also
   * what a pickup inherits when the bag bursts — food that dropped to `y = 0` would fall
   * through the road it was standing on.
   *
   * Mutable because {@link TrashField.settle} rewrites it once there is a street to probe.
   */
  groundY: number;
  hitsLeft: number;
  /** The server's name for it, or `null` for an offline (or `building`) object. */
  readonly objectId: number | null;
}

interface Pickup {
  readonly mesh: Mesh;
  readonly kind: ItemKind;
  readonly x: number;
  readonly z: number;
  /** Where it floats, before the bob. See {@link Bag.groundY}. */
  baseY: number;
  /** Offset into the bob cycle, so a cluster of pickups does not pulse in unison. */
  readonly phase: number;
  /** See {@link Bag.objectId}. */
  readonly objectId: number | null;
}

/**
 * Where a connected field sends its intents. The port owns the wire (and any throttling);
 * the field only decides *what* to ask for — the same division as commands and the
 * runtime everywhere else in `gameplay/`.
 */
export interface TrashRemotePort {
  /** A punch connected with this shared bag. The shrink or burst comes back as a fact. */
  hit(objectId: number): void;
  /** The player is standing on this shared pickup with a free slot. */
  pickup(objectId: number): void;
  /** `/trash`, `/food` or `/drink` proposed a spawn at a client-authored spot. */
  spawn(kind: WorldObjectKind, x: number, y: number, z: number): void;
}

export interface TrashFieldOptions {
  readonly count?: number;
  /** Bags are scattered between the inner and outer radius, centred on the origin. */
  readonly innerRadiusM?: number;
  readonly outerRadiusM?: number;
  /**
   * Where the ring is centred, in local ENU metres. Defaults to the origin.
   *
   * The origin is City Hall, and the player spawns on a tile in the Mission — so a field
   * centred on the default is a kilometre from anyone who could punch it. The runtime passes
   * the spawn.
   */
  readonly centreX?: number;
  readonly centreZ?: number;
  /**
   * Height of the street the ring is scattered on. Defaults to `0`.
   *
   * Usually wrong at construction and corrected by {@link TrashField.settle}: the field is
   * built before the first tile has streamed in, so there is nothing to probe against yet.
   */
  readonly groundY?: number;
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

/**
 * The field the running game is using, for the shell to wire multiplayer onto.
 *
 * The runtime builds its field internally and `Runtime` does not expose it, so this
 * module-level register is the seam `wireWorldSync` reaches it through. One tab runs one
 * runtime, which makes "the most recently created field" *the* field.
 * ponytail: module singleton — give `Runtime` a real accessor if two runtimes ever coexist.
 */
let activeField: TrashField | null = null;

export function activeTrashField(): TrashField | null {
  return activeField;
}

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
  /**
   * Puts one more bag down, standing on `groundY`.
   *
   * `/trash` is what calls this, and it is a testing tool with a real use: the field is
   * scattered once, around the spawn, and a player who has walked half a kilometre or typed
   * `/sf` has nothing left to punch. It takes the same number of hits as any other bag.
   */
  spawnBag(x: number, z: number, groundY: number): void;
  /** Puts a loose pickup on the ground, as though a bag had just burst there. */
  spawnPickup(kind: ItemKind, x: number, z: number, groundY: number): void;
  /**
   * Re-seats every bag and pickup on the ground `heightAt` reports.
   *
   * The field is built during construction, which is before a single tile has arrived, so its
   * only honest answer for the street height is zero — and zero is eleven metres under the
   * Mission. The bags were there the whole time; they were inside the road. The runtime calls
   * this once the streamer has something to probe.
   */
  settle(heightAt: (x: number, z: number) => number): void;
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
  /**
   * Hand the bookkeeping to the relay's world arbiter.
   *
   * Clears the self-scattered field — the server's is the same street, and one truth —
   * keeping only local `building` pickups, which were never the server's to arbitrate.
   * From here punches, walk-overs and the spawn commands become requests through `port`,
   * and the world re-materialises through the `remote*` methods below. Calling it again
   * (a reconnect) resets to an empty shared field for the next catch-up.
   */
  attachRemote(port: TrashRemotePort): void;
  /**
   * A server fact: this object exists. Idempotent by `objectId`, because the catch-up
   * lists objects the event stream may already have delivered. `y` is advisory — once
   * {@link settle} has run, the local ground probe wins, exactly as `/trash` heights do.
   */
  remoteSpawn(
    objectId: number,
    kind: WorldObjectKind,
    x: number,
    y: number,
    z: number,
    shrinks?: number,
  ): void;
  /** A server fact: the bag took a hit and survived. One visual shrink step. */
  remoteShrink(objectId: number): void;
  /** A server fact: the bag is gone. Its drop arrives as its own {@link remoteSpawn}. */
  remoteBurst(objectId: number): void;
  /**
   * A server fact: the object no longer exists — granted to someone, or expired. Returns
   * the collectable kind so the caller can bank it when the grant names the local player,
   * or `null` when the object was a bag (the cap can expire those too).
   */
  remoteRemove(objectId: number): ItemKind | null;
}

export function createTrashField(options: TrashFieldOptions = {}): TrashField {
  const {
    count = 14,
    innerRadiusM = 8,
    outerRadiusM = 34,
    centreX = 0,
    centreZ = 0,
    groundY = 0,
    rng = Math.random,
  } = options;

  const group = new Group();
  group.name = 'trash';

  // One geometry and one material per visual kind, shared by every instance.
  const bagGeometry = new SphereGeometry(BAG_RADIUS_M, 10, 7);
  const pickupGeometry = new BoxGeometry(PICKUP_SIZE_M, PICKUP_SIZE_M, PICKUP_SIZE_M);
  const bagMaterial = new MeshLambertMaterial({ color: 0x2f3a33 });
  const materialFor: Readonly<Record<ItemKind, Material>> = Object.freeze({
    food: new MeshLambertMaterial({ color: 0x7bc96f, emissive: 0x1d3a1a }),
    drink: new MeshLambertMaterial({ color: 0xd9a441, emissive: 0x3a2a0d }),
    // Never dropped by a bag — bags hold food and drink. It is here because `spawnPickup`
    // takes any `ItemKind`, and `/spawn building` is how a survival player gets one to place.
    building: new MeshLambertMaterial({ color: 0x8fa9c4, emissive: 0x1b2430 }),
  });

  const bags: Bag[] = [];
  const pickups: Pickup[] = [];

  /** Non-null while the relay's world arbiter owns the bookkeeping. */
  let remote: TrashRemotePort | null = null;
  /** The last {@link TrashField.settle} probe, so late remote spawns seat themselves. */
  let probe: ((x: number, z: number) => number) | null = null;

  const removeBagAt = (index: number): Bag | null => {
    const [bag] = bags.splice(index, 1);
    if (bag === undefined) return null;
    bag.mesh.removeFromParent();
    return bag;
  };

  const removePickupAt = (index: number): Pickup | null => {
    const [pickup] = pickups.splice(index, 1);
    if (pickup === undefined) return null;
    pickup.mesh.removeFromParent();
    return pickup;
  };

  const addBag = (
    x: number,
    z: number,
    groundY: number,
    objectId: number | null = null,
    shrinks = 0,
  ): void => {
    const mesh = new Mesh(bagGeometry, bagMaterial);
    mesh.position.set(x, groundY + BAG_RADIUS_M, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // A half-punched bag from the catch-up arrives at the size everyone else watched it
    // shrink to — the visual, reconstructed; the hit count stays the server's secret.
    if (shrinks > 0) mesh.scale.multiplyScalar(SHRINK_SCALE ** shrinks);
    group.add(mesh);

    bags.push({
      mesh,
      x,
      z,
      groundY,
      // Randomised so breaking one does not feel like a metronome. Meaningless for a
      // shared bag — the server rolled its own — but rolled anyway, so offline and
      // online fields consume the injected rng identically.
      hitsLeft: MIN_HITS + Math.floor(rng() * (MAX_HITS - MIN_HITS + 1)),
      objectId,
    });
  };

  const addPickup = (
    kind: ItemKind,
    x: number,
    z: number,
    groundY: number,
    objectId: number | null = null,
  ): void => {
    const baseY = groundY + PICKUP_HEIGHT_M;
    const mesh = new Mesh(pickupGeometry, materialFor[kind]);
    mesh.position.set(x, baseY, z);
    group.add(mesh);
    pickups.push({ mesh, kind, x, z, baseY, phase: rng() * Math.PI * 2, objectId });
  };

  // Ground height is zero here and not a probe, because there is no ground yet: the field is
  // built before the first tile has finished streaming, so a probe would answer zero anyway
  // and pretend it had asked. `groundY` is the option the runtime has for a scatter that
  // knows where the street is.
  const spots = scatterTrashRing({ count, centreX, centreZ, innerRadiusM, outerRadiusM, rng });
  for (const spot of spots) {
    addBag(spot.x, spot.z, groundY);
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
    addPickup(kind, bag.x, bag.z, bag.groundY);
    return kind;
  };

  const field: TrashField = {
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

      if (remote !== null && target.objectId !== null) {
        // A shared bag: claim the hit and change nothing — the shrink or the burst
        // arrives on the relay's echo, which at friends-scale latency is inside the punch
        // clip's own contact-to-visible window. `hit` is still true, because the fist
        // really did land on something and the impact sound belongs to this frame.
        remote.hit(target.objectId);
        return { hit: true, broke: false, dropped: null };
      }

      target.hitsLeft -= 1;
      if (target.hitsLeft > 0) {
        target.mesh.scale.multiplyScalar(SHRINK_SCALE);
        return { hit: true, broke: false, dropped: null };
      }

      removeBagAt(targetIndex);
      return { hit: true, broke: true, dropped: drop(target) };
    },

    spawnBag(x: number, z: number, y: number): void {
      if (remote !== null) {
        // Position stays client-authored; the id and the echo are the server's.
        remote.spawn('trash', x, y, z);
        return;
      }
      addBag(x, z, y);
    },

    spawnPickup(kind: ItemKind, x: number, z: number, y: number): void {
      if (remote !== null && kind !== 'building') {
        remote.spawn(kind, x, y, z);
        return;
      }
      // A `building` never goes on the wire: placed buildings are session-local by
      // contract (`docs/GAMEPLAY.md`), so its pickup is too.
      addPickup(kind, x, z, y);
    },

    settle(heightAt: (x: number, z: number) => number): void {
      probe = heightAt;
      for (const bag of bags) {
        bag.groundY = heightAt(bag.x, bag.z);
        bag.mesh.position.y = bag.groundY + BAG_RADIUS_M;
      }
      for (const pickup of pickups) {
        pickup.baseY = heightAt(pickup.x, pickup.z) + PICKUP_HEIGHT_M;
        // Written straight away rather than left to the next `update`, which would otherwise
        // draw one frame of a pickup at the old height.
        pickup.mesh.position.y = pickup.baseY;
      }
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
      const pickup = pickups[index];
      if (pickup === undefined) {
        return null;
      }
      if (remote !== null && pickup.objectId !== null) {
        // Exclusive pickups: ask, and collect nothing until the `object_removed` naming
        // us arrives — the caller banks it then, via {@link TrashField.remoteRemove}. The
        // port throttles the asking; standing on a cube asks sixty times a second.
        remote.pickup(pickup.objectId);
        return null;
      }
      removePickupAt(index);
      return pickup.kind;
    },

    update(deltaS: number, elapsedS: number): void {
      for (const pickup of pickups) {
        pickup.mesh.rotation.y += PICKUP_SPIN_RAD_S * deltaS;
        pickup.mesh.position.y =
          pickup.baseY + Math.sin(elapsedS * PICKUP_BOB_RAD_S + pickup.phase) * PICKUP_BOB_M;
      }
    },

    attachRemote(port: TrashRemotePort): void {
      remote = port;
      // One street, one truth: everything the server did not name goes, which on a
      // reconnect also resets the shared field for the catch-up about to arrive. Local
      // `building` pickups stay — they were never the server's to arbitrate.
      for (let index = bags.length - 1; index >= 0; index -= 1) {
        removeBagAt(index);
      }
      for (let index = pickups.length - 1; index >= 0; index -= 1) {
        if (pickups[index]?.kind !== 'building') {
          removePickupAt(index);
        }
      }
    },

    remoteSpawn(
      objectId: number,
      kind: WorldObjectKind,
      x: number,
      y: number,
      z: number,
      shrinks = 0,
    ): void {
      // Idempotent: a replayed catch-up (the client keeps the newest `world` message and
      // hands it to late listeners) must not double the field.
      if (
        bags.some((bag) => bag.objectId === objectId) ||
        pickups.some((pickup) => pickup.objectId === objectId)
      ) {
        return;
      }
      // The server's `y` is advisory; once there is a street to probe, the street wins —
      // seeded bags arrive at y 0, which is eleven metres under the Mission.
      const seatedY = probe === null ? y : probe(x, z);
      if (kind === 'trash') {
        addBag(x, z, seatedY, objectId, shrinks);
      } else {
        addPickup(kind, x, z, seatedY, objectId);
      }
    },

    remoteShrink(objectId: number): void {
      const bag = bags.find((candidate) => candidate.objectId === objectId);
      bag?.mesh.scale.multiplyScalar(SHRINK_SCALE);
    },

    remoteBurst(objectId: number): void {
      const index = bags.findIndex((candidate) => candidate.objectId === objectId);
      if (index !== -1) {
        removeBagAt(index);
      }
    },

    remoteRemove(objectId: number): ItemKind | null {
      const pickupIndex = pickups.findIndex((candidate) => candidate.objectId === objectId);
      if (pickupIndex !== -1) {
        return removePickupAt(pickupIndex)?.kind ?? null;
      }
      // The cap can expire a bag too; it just yields nothing collectable.
      const bagIndex = bags.findIndex((candidate) => candidate.objectId === objectId);
      if (bagIndex !== -1) {
        removeBagAt(bagIndex);
      }
      return null;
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
      if (activeField === field) {
        activeField = null;
      }
    },
  };

  activeField = field;
  return field;
}
