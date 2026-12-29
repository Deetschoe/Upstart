/**
 * Trash bags, and the food that falls out of them.
 *
 * The first thing to do in the city that is not driving, and it works before there is a city
 * — which is the point. Punch a bag two to four times, it bursts, and what it drops is picked
 * up by walking over it.
 *
 * ## A bag is a cart now
 *
 * What stands on the street is a San Francisco kerbside cart, black, blue or green. The code
 * and the wire still say *bag*, because the server does and renaming a protocol for its art
 * is how two builds stop talking. The mechanic does not depend on the art: this file never
 * touches a mesh, `trash-visuals.ts` draws all of it in two draw calls, and no rule reads
 * anything back from there. Where a cart may stand is `trash-site.ts`.
 *
 * ## Two modes, one mechanic
 *
 * Offline the field is self-contained, exactly as it always was. Connected, the relay's
 * world arbiter owns the bookkeeping — which objects exist, hits left, who got the
 * sandwich — and this field becomes its view: {@link TrashField.attachRemote} routes
 * punches, walk-overs and spawn commands out as requests through a {@link TrashRemotePort},
 * and the `remote*` methods apply the server's answers. Extension, not fork: the reach,
 * the arc, the damage step and the drawing are the same code in both modes.
 */

import type { Group } from 'three';

import { scatterTrashRing } from '@upstart/shared';
import type { WorldObjectKind } from '@upstart/shared';

import { createRng } from '../core/rng.js';
import { doorways, isInDoorway } from '../world/doorways.js';
import type { ItemKind } from './inventory.js';
import { PUNCH_REACH_M, nearestInArc } from './melee.js';
import { CART_KINDS, type CartKind } from './trash-geometry.js';
import {
  SITE_ATTEMPTS,
  isWalkable,
  judgeSite,
  kerbHeading,
  siteCandidate,
  streetNear,
  wallHeading,
  type HeightProbe,
  type SurfaceProbe,
} from './trash-site.js';
import {
  createTrashVisuals,
  type CartVisual,
  type GroundSlope,
  type PickupVisual,
} from './trash-visuals.js';

// Re-exported where it always lived; the rule itself moved to `melee.ts` when remote
// players became punchable, so bags and people can never drift onto different reach.
export { PUNCH_REACH_M };

/** Walk-over radius for a dropped item. Forgiving; there is no pickup prompt. */
export const PICKUP_RADIUS_M = 1.4;

/** Pickups float at chest height so they read as collectable rather than as scenery. */
const PICKUP_HEIGHT_M = 0.55;

const MIN_HITS = 2;
const MAX_HITS = 4;

/** Never closer together than this, or two carts stand inside each other. */
const CART_SPACING_M = 1.6;
/** Room for the player and whoever they talk to, and for the camera behind them. */
const KEEP_FREE_M = 2.8;

/** How long a street stays without the cart that was punched off it. */
const RESPAWN_AFTER_S = 45;
/** How long before looking again for a spot, where none was found. */
const RESITE_AFTER_S = 3;
/** How far the player moves before the street he stands on is looked for again. */
const STREET_STALE_M = 6;
/** Candidates looked at in a frame while carts are owed to a street just arrived in. */
const BARE_STREET_LOOKS = 4;
/** One respawn try in this many may settle for a road or open ground. */
const FALLBACK_EVERY = 8;
/** Seconds between two tries at a respawn. Each costs a few rays, so they are rationed. */
const RESPAWN_TRY_EVERY_S = 0.12;
/** A cart may come back this close to the player, and only behind them. */
const RESPAWN_MIN_DISTANCE_M = 18;
/** Outside this half-angle, as a cosine, is out of sight. Wider than the camera's own. */
const RESPAWN_VIEW_COS = 0;
/** Half the width of ground a pickup's ring is laid along. */
const SLOPE_REACH_M = 0.4;
const LEVEL: GroundSlope = { x: 0, z: 0 };
/** A cart this far behind is somebody else's street: it is moved to where the player is. */
const RECYCLE_DISTANCE_M = 120;

/** One cart as the rest of the game may see it. */
export interface TrashCartInfo {
  readonly x: number;
  readonly z: number;
  /** Height of the street under it, world metres. */
  readonly groundY: number;
  readonly kind: CartKind;
  /** Hits taken so far. Drives the dents and the lean. */
  readonly damage: number;
  /** The server's name for it, or `null` for an offline cart. */
  readonly objectId: number | null;
}

/** One dropped item as the rest of the game may see it. */
export interface TrashPickupInfo {
  readonly x: number;
  /** The height it was last drawn at, bob included. */
  readonly y: number;
  readonly z: number;
  readonly kind: ItemKind;
  /** See {@link TrashCartInfo.objectId}. */
  readonly objectId: number | null;
}

/** Something struck a cart, for whoever makes the noise and shakes the controller. */
export interface TrashImpact {
  /** `landed` is the emptied cart slamming onto its side, half a second after `burst`. */
  readonly phase: 'hit' | 'burst' | 'landed';
  readonly kind: CartKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Unit vector the cart was knocked along, away from the puncher. */
  readonly directionX: number;
  readonly directionZ: number;
  /** Hits taken, this one included. */
  readonly damage: number;
  /** True when this tab's own player threw the punch. */
  readonly local: boolean;
}

/** Where the player is and which way the camera looks, so nothing appears in plain sight. */
export interface TrashViewer {
  readonly x: number;
  readonly z: number;
  /** Camera heading, not the character's: `0` looks along +z. */
  readonly headingRad: number;
}

interface Bag {
  readonly visual: CartVisual;
  x: number;
  z: number;
  /**
   * Height of the street under it, world metres.
   *
   * Carried rather than assumed, because a bag put down by `/trash` is on whatever the player
   * is standing on and the Mission's streets run 9 to 15 m above the frame origin. It is also
   * what a pickup inherits when the bag bursts: food that dropped to `y = 0` would fall
   * through the road it was standing on.
   *
   * Mutable because {@link TrashField.settle} rewrites it once there is a street to probe.
   */
  groundY: number;
  yaw: number;
  readonly kind: CartKind;
  damage: number;
  hitsLeft: number;
  /** The server's name for it, or `null` for an offline (or `building`) object. */
  readonly objectId: number | null;
  /** Part of the scatter, so it is replaced when it goes. A `/trash` cart is not. */
  readonly ambient: boolean;
  /** Our own punches the server has not answered yet: their rock has already been shown. */
  unanswered: number;
  /** Which way it was last knocked. */
  directionX: number;
  directionZ: number;
}

interface Pickup {
  readonly visual: PickupVisual;
  readonly kind: ItemKind;
  readonly x: number;
  readonly z: number;
  /** Last drawn height. */
  y: number;
  groundY: number;
  slope: GroundSlope;
  /** Offset into the bob cycle, so a cluster of pickups does not pulse in unison. */
  readonly phase: number;
  /** See {@link Bag.objectId}. */
  readonly objectId: number | null;
}

/** The search for a better spot for one cart, spread over frames. */
interface Siting {
  /** None yet after a jump across town, where nobody should see it stand on a lawn meanwhile. */
  readonly bag: Bag | null;
  readonly x: number;
  readonly z: number;
  attempt: number;
  fallback: { readonly x: number; readonly z: number } | null;
}

/** A cart that is owed to the street. */
interface Owed {
  dueS: number;
  /** Never stood anywhere a player saw, so it needs no viewer to come back. */
  readonly unseen: boolean;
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
  /**
   * What the ground is at a point: see `createTileSurfaceProbe`. With it carts stand on the
   * pavement facing the road; without it they only avoid walls and roofs.
   */
  readonly surfaceAt?: SurfaceProbe;
  /** Where somebody will stand or a door opens. No cart of the scatter stands close to one. */
  readonly keepFree?: readonly { readonly x: number; readonly z: number }[];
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
const STRUCK: PunchOutcome = Object.freeze({ hit: true, broke: false, dropped: null });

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
  /** Every cart standing. Live: read it, do not keep it. */
  readonly carts: readonly TrashCartInfo[];
  /** Every item on the ground. Live: read it, do not keep it. */
  readonly pickups: readonly TrashPickupInfo[];
  /**
   * Called for every blow a cart takes, whoever threw it, and when a burst one hits the
   * ground. Synchronous, inside {@link punch} for the player's own.
   */
  onImpact: ((impact: TrashImpact) => void) | null;
  readonly bagsRemaining: number;
  readonly pickupsOnGround: number;
  /**
   * Throws a punch from `(x, z)` along `headingRad`, hitting at most one bag — the nearest
   * one in the arc. One punch, one bag: a swing that bursts three at once reads as an
   * explosion rather than a hit.
   */
  punch(x: number, z: number, headingRad: number): PunchOutcome;
  /**
   * Distance to the bag {@link punch} would hit from here, or `null` for a miss — without
   * hitting it. The runtime asks before every contact so a remote player standing closer
   * than the nearest bag takes the swing instead: one swing, one victim, nearest wins.
   */
  nearestBagDistanceM(x: number, z: number, headingRad: number): number | null;
  /**
   * Puts one more bag down, standing on `groundY`.
   *
   * `/trash` is what calls this, and it is a testing tool with a real use: the field is
   * scattered once, around the spawn, and a player who has walked half a kilometre or typed
   * `/sf` has nothing left to punch. It takes the same number of hits as any other bag.
   */
  spawnBag(x: number, z: number, groundY: number): void;
  /** Whether a bag is already standing about there, so another would be inside it. */
  bagStandsAt(x: number, z: number): boolean;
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
  /**
   * @param viewer Lets burst carts come back, out of the player's sight. Without it the
   *   street is only ever emptied, which is right for a test and wrong for a game.
   */
  update(deltaS: number, elapsedS: number, viewer?: TrashViewer): void;
  /**
   * Throws the scatter away and lays it out again around another point, for a teleport or a
   * change of map. Offline only: a shared street belongs to the server, and this returns
   * `false` without touching it.
   */
  rescatter(centreX: number, centreZ: number, groundY: number): boolean;
  /**
   * Shakes a few bits of rubbish loose at a point, along a unit direction. Purely visual;
   * it is what a fixed city can does when it is punched.
   */
  litter(x: number, groundY: number, z: number, directionX: number, directionZ: number): void;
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
  /** A server fact: the bag took a hit and survived. One more step of dents and lean. */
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

  const surfaceAt = options.surfaceAt ?? null;
  const keepFree = options.keepFree ?? [];
  const visuals = createTrashVisuals();
  // Its own stream, so that where a cart is moved to never changes what the next one drops.
  const placing = createRng(0x51f0);

  const bags: Bag[] = [];
  const pickups: Pickup[] = [];
  const sitings: Siting[] = [];
  const owed: Owed[] = [];
  let nextKind = 0;
  let clockS = 0;
  let nextTryS = 0;
  let tries = 0;

  /** Non-null while the relay's world arbiter owns the bookkeeping. */
  let remote: TrashRemotePort | null = null;
  /** The last {@link TrashField.settle} probe, so late remote spawns seat themselves. */
  let probe: HeightProbe | null = null;

  const stopSiting = (bag: Bag): void => {
    const index = sitings.findIndex((siting) => siting.bag === bag);
    if (index !== -1) {
      sitings.splice(index, 1);
    }
  };

  /** Forgets a bag without touching what is drawn: the caller bursts it or removes it. */
  const takeBagAt = (index: number): Bag | null => {
    const [bag] = bags.splice(index, 1);
    if (bag === undefined) return null;
    stopSiting(bag);
    return bag;
  };

  const removeBagAt = (index: number): void => {
    const bag = takeBagAt(index);
    if (bag !== null) {
      visuals.removeCart(bag.visual);
    }
  };

  const removePickupAt = (index: number): Pickup | null => {
    const [pickup] = pickups.splice(index, 1);
    if (pickup === undefined) return null;
    visuals.removePickup(pickup.visual);
    return pickup;
  };

  const clearScatter = (): void => {
    for (let index = bags.length - 1; index >= 0; index -= 1) {
      removeBagAt(index);
    }
    for (let index = pickups.length - 1; index >= 0; index -= 1) {
      if (pickups[index]?.kind !== 'building') {
        removePickupAt(index);
      }
    }
    sitings.length = 0;
    owed.length = 0;
  };

  const addBag = (
    x: number,
    z: number,
    bagGroundY: number,
    ambient: boolean,
    objectId: number | null = null,
    damage = 0,
  ): Bag => {
    // From the id when there is one, so everybody in a room punches the same blue cart.
    const kind = CART_KINDS[(objectId ?? nextKind) % CART_KINDS.length] ?? 'landfill';
    if (objectId === null) {
      nextKind += 1;
    }
    const yaw = spotAngle(x, z);
    const bag: Bag = {
      // A half-punched bag from the catch-up arrives as beaten as everyone else watched it
      // get. The visual, reconstructed; the hit count stays the server's secret.
      visual: visuals.addCart(x, z, bagGroundY, kind, yaw, damage),
      x,
      z,
      groundY: bagGroundY,
      yaw,
      kind,
      damage,
      // Randomised so breaking one does not feel like a metronome. Meaningless for a
      // shared bag (the server rolled its own) but rolled anyway, so offline and
      // online fields consume the injected rng identically.
      hitsLeft: MIN_HITS + Math.floor(rng() * (MAX_HITS - MIN_HITS + 1)),
      objectId,
      ambient,
      unanswered: 0,
      directionX: Math.sin(yaw + 2),
      directionZ: Math.cos(yaw + 2),
    };
    bags.push(bag);
    return bag;
  };

  /** Measured across the ring under a pickup. A step that steep is a kerb or a wall. */
  const slopeAt = (x: number, z: number): GroundSlope => {
    if (probe === null) return LEVEL;
    const rise = (dx: number, dz: number): number => {
      const by = (probe?.(x + dx, z + dz) ?? 0) - (probe?.(x - dx, z - dz) ?? 0);
      return Math.abs(by) > SLOPE_REACH_M ? 0 : by / (SLOPE_REACH_M * 2);
    };
    return { x: rise(SLOPE_REACH_M, 0), z: rise(0, SLOPE_REACH_M) };
  };

  const addPickup = (
    kind: ItemKind,
    x: number,
    z: number,
    pickupGroundY: number,
    objectId: number | null = null,
  ): void => {
    const pickup: Pickup = {
      visual: visuals.addPickup(kind),
      kind,
      x,
      z,
      y: pickupGroundY + PICKUP_HEIGHT_M,
      groundY: pickupGroundY,
      slope: slopeAt(x, z),
      phase: rng() * Math.PI * 2,
      objectId,
    };
    pickups.push(pickup);
  };

  const site = (bag: Bag): void => {
    sitings.push({ bag, x: bag.x, z: bag.z, attempt: 0, fallback: null });
  };

  const ringAround = (x: number, z: number): ReturnType<typeof scatterTrashRing> =>
    scatterTrashRing({
      count,
      centreX: x,
      centreZ: z,
      innerRadiusM,
      outerRadiusM,
      rng,
    });

  const scatter = (x: number, z: number, y: number): void => {
    // `y` is an option and not a probe, because at construction there is no ground yet: the
    // field is built before the first tile has finished streaming, so a probe would answer
    // zero and pretend it had asked.
    for (const spot of ringAround(x, z)) {
      addBag(spot.x, spot.z, y, true);
    }
  };
  scatter(centreX, centreZ, groundY);
  let homeX = centreX;
  let homeZ = centreZ;

  const isClear = (x: number, z: number, except: Bag | null): boolean => {
    for (const bag of bags) {
      if (bag !== except && Math.hypot(bag.x - x, bag.z - z) < CART_SPACING_M) {
        return false;
      }
    }
    if (isInDoorway(x, z)) return false;
    return keepFree.every((spot) => Math.hypot(spot.x - x, spot.z - z) >= KEEP_FREE_M);
  };

  let knownDoors = doorways();
  /** The offices arrive after the first carts do, so those already in a doorway move over. */
  const clearNewDoorways = (): void => {
    if (doorways() === knownDoors) return;
    knownDoors = doorways();
    for (const bag of bags) {
      const isWaiting = sitings.some((siting) => siting.bag === bag);
      if (bag.ambient && !isWaiting && isInDoorway(bag.x, bag.z)) site(bag);
    }
  };

  const place = (bag: Bag, x: number, z: number, heightAt: HeightProbe): void => {
    const yaw =
      surfaceAt === null || surfaceAt(x, z) === 'unknown'
        ? wallHeading(x, z, heightAt)
        : kerbHeading(x, z, surfaceAt);
    const moved = bag.x !== x || bag.z !== z;
    bag.x = x;
    bag.z = z;
    bag.groundY = heightAt(x, z);
    bag.yaw = yaw ?? bag.yaw;
    visuals.moveCart(bag.visual, x, z, bag.groundY, bag.yaw, moved);
  };

  /** Where walks start, kept until the player has moved: finding it costs 33 probes. */
  let street: { x: number; z: number; from: { x: number; z: number } } | null = null;

  const reachableFrom =
    (fromX: number, fromZ: number, heightAt: HeightProbe) =>
    (x: number, z: number): boolean => {
      if (
        street === null ||
        Math.hypot(street.from.x - fromX, street.from.z - fromZ) > STREET_STALE_M
      ) {
        street = { ...streetNear(fromX, fromZ, heightAt), from: { x: fromX, z: fromZ } };
      }
      return isWalkable(street.x, street.z, x, z, heightAt);
    };

  /** Looks at one more candidate for the cart at the head of the queue. */
  const stepSiting = (heightAt: HeightProbe, viewer: TrashViewer | null): void => {
    const siting = sitings[0];
    if (siting === undefined) {
      return;
    }
    const { bag } = siting;
    const settleAt = (x: number, z: number): void => {
      place(bag ?? addBag(x, z, heightAt(x, z), true), x, z, heightAt);
    };
    // From where the player really is, once known. The ring's own centre is the asked-for
    // spawn, and in the Mission that point is inside a building.
    const fromX = viewer?.x ?? homeX;
    const fromZ = viewer?.z ?? homeZ;
    const spot = siteCandidate(siting.x, siting.z, siting.attempt);
    siting.attempt += 1;
    // Not on top of whoever is standing in the middle of the ring.
    const roomy = Math.hypot(spot.x - fromX, spot.z - fromZ) >= innerRadiusM * 0.5;
    if (roomy && isClear(spot.x, spot.z, bag)) {
      const verdict = judgeSite(
        spot.x,
        spot.z,
        heightAt,
        surfaceAt,
        reachableFrom(fromX, fromZ, heightAt),
      );
      if (verdict === 'good') {
        sitings.shift();
        settleAt(spot.x, spot.z);
        return;
      }
      if (verdict === 'fallback') {
        siting.fallback ??= spot;
      }
    }
    if (siting.attempt < SITE_ATTEMPTS) {
      return;
    }
    sitings.shift();
    if (siting.fallback !== null) {
      settleAt(siting.fallback.x, siting.fallback.z);
      return;
    }
    // Nowhere within reach, usually because the next tile has not arrived. Better no cart
    // for a few seconds than one on a roof.
    if (bag !== null) removeBagAt(bags.indexOf(bag));
    owed.push({ dueS: clockS + RESITE_AFTER_S, unseen: true });
  };

  const recycleOneFarFrom = (viewer: TrashViewer): void => {
    for (let index = 0; index < bags.length; index += 1) {
      const bag = bags[index];
      if (
        bag !== undefined &&
        bag.ambient &&
        Math.hypot(bag.x - viewer.x, bag.z - viewer.z) > RECYCLE_DISTANCE_M
      ) {
        removeBagAt(index);
        owed.push({ dueS: clockS, unseen: false });
        return;
      }
    }
  };

  const stepRespawn = (heightAt: HeightProbe, viewer: TrashViewer | null): void => {
    if (viewer !== null) {
      recycleOneFarFrom(viewer);
    }
    const index = owed.findIndex((debt) => debt.dueS <= clockS && (viewer !== null || debt.unseen));
    if (index === -1) {
      return;
    }
    const aroundX = viewer?.x ?? homeX;
    const aroundZ = viewer?.z ?? homeZ;
    const angle = placing.range(0, Math.PI * 2);
    // Never inside the minimum, or a field with a small ring could not refill at all.
    const near = Math.max(innerRadiusM, viewer === null ? 0 : RESPAWN_MIN_DISTANCE_M);
    const distance = placing.range(near, Math.max(outerRadiusM, near + 1));
    if (viewer !== null && Math.cos(angle - viewer.headingRad) > RESPAWN_VIEW_COS) {
      return;
    }
    const x = aroundX + Math.sin(angle) * distance;
    const z = aroundZ + Math.cos(angle) * distance;
    if (!isClear(x, z, null)) {
      return;
    }
    const canReach = reachableFrom(aroundX, aroundZ, heightAt);
    const verdict = judgeSite(x, z, heightAt, surfaceAt, canReach);
    // Second best is accepted now and then, or a park would never get its bins back.
    tries += 1;
    if (verdict === 'refused' || (verdict === 'fallback' && tries % FALLBACK_EVERY !== 0)) {
      return;
    }
    owed.splice(index, 1);
    const bag = addBag(x, z, heightAt(x, z), true);
    place(bag, x, z, heightAt);
  };

  const report = (bag: Bag, phase: 'hit' | 'burst', local: boolean): void => {
    field.onImpact?.({
      phase,
      kind: bag.kind,
      x: bag.x,
      y: bag.groundY,
      z: bag.z,
      directionX: bag.directionX,
      directionZ: bag.directionZ,
      damage: bag.damage,
      local,
    });
  };

  visuals.onLanded = (landed): void => {
    field.onImpact?.({ ...landed, phase: 'landed' });
  };

  const burst = (bag: Bag, local: boolean): void => {
    visuals.burst(bag.visual, bag.directionX, bag.directionZ, probe, bag.damage, local);
    if (bag.ambient) {
      owed.push({ dueS: clockS + RESPAWN_AFTER_S, unseen: false });
    }
    report(bag, 'burst', local);
  };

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
    group: visuals.group,
    carts: bags,
    pickups,
    onImpact: null,

    get bagsRemaining(): number {
      return bags.length;
    },

    get pickupsOnGround(): number {
      return pickups.length;
    },

    punch(x: number, z: number, headingRad: number): PunchOutcome {
      // The shared reach-and-arc rule, nearest bag wins — see `melee.ts`.
      const found = nearestInArc({ x, z }, headingRad, bags.entries());
      if (found === null) {
        return MISSED;
      }
      const targetIndex = found.target;
      const target = bags[targetIndex];
      if (target === undefined) {
        return MISSED;
      }

      // A cart that has been hit is where it is: moving it now would be moving it in front
      // of the person hitting it.
      stopSiting(target);
      const awayX = target.x - x;
      const awayZ = target.z - z;
      const away = Math.hypot(awayX, awayZ);
      target.directionX = away > 1e-3 ? awayX / away : Math.sin(headingRad);
      target.directionZ = away > 1e-3 ? awayZ / away : Math.cos(headingRad);

      if (remote !== null && target.objectId !== null) {
        // A shared bag: claim the hit and change no fact. The dent or the burst arrives on
        // the relay's echo, which at friends-scale latency is inside the punch clip's own
        // contact-to-visible window. It rocks at once, because the fist really did land on
        // something and the impact belongs to this frame.
        remote.hit(target.objectId);
        target.unanswered += 1;
        visuals.hit(target.visual, target.directionX, target.directionZ);
        report(target, 'hit', true);
        return STRUCK;
      }

      target.hitsLeft -= 1;
      target.damage += 1;
      if (target.hitsLeft > 0) {
        visuals.hit(target.visual, target.directionX, target.directionZ);
        visuals.setStage(target.visual, target.damage);
        report(target, 'hit', true);
        return STRUCK;
      }

      takeBagAt(targetIndex);
      burst(target, true);
      return { hit: true, broke: true, dropped: drop(target) };
    },

    nearestBagDistanceM(x: number, z: number, headingRad: number): number | null {
      return nearestInArc({ x, z }, headingRad, bags.entries())?.distanceM ?? null;
    },

    spawnBag(x: number, z: number, y: number): void {
      if (remote !== null) {
        // Position stays client-authored; the id and the echo are the server's.
        remote.spawn('trash', x, y, z);
        return;
      }
      addBag(x, z, y, false);
    },

    bagStandsAt(x: number, z: number): boolean {
      return bags.some((bag) => Math.hypot(bag.x - x, bag.z - z) < 1);
    },

    spawnPickup(kind: ItemKind, x: number, z: number, y: number): void {
      if (remote !== null && (kind === 'food' || kind === 'drink')) {
        remote.spawn(kind, x, y, z);
        return;
      }
      // A `building` never goes on the wire: placed buildings are session-local by
      // contract (`docs/GAMEPLAY.md`), so its pickup is too.
      addPickup(kind, x, z, y);
    },

    settle(heightAt: (x: number, z: number) => number): void {
      const first = probe === null;
      probe = heightAt;
      street = null;
      for (const bag of bags) {
        bag.groundY = heightAt(bag.x, bag.z);
        visuals.moveCart(bag.visual, bag.x, bag.z, bag.groundY, bag.yaw, false);
        if (first && bag.ambient) {
          site(bag);
        }
      }
      for (const pickup of pickups) {
        pickup.groundY = heightAt(pickup.x, pickup.z);
        pickup.slope = slopeAt(pickup.x, pickup.z);
        pickup.y = pickup.groundY + PICKUP_HEIGHT_M;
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

    update(deltaS: number, elapsedS: number, viewer?: TrashViewer): void {
      clockS += deltaS;
      // Only the offline street is ours to tidy. The server decides where its carts stand
      // and when another one comes.
      if (probe !== null && remote === null) {
        clearNewDoorways();
        if (sitings.length > 0) {
          // One look a frame, but several while the street is still without any, and none where
          // whoever arrived stands on a pier or in the air, which want no carts.
          const isBare = sitings[0]?.bag === null;
          const looks = !isBare ? 1 : viewer === undefined ? 0 : BARE_STREET_LOOKS;
          for (let look = 0; look < looks; look += 1) stepSiting(probe, viewer ?? null);
        } else if (clockS >= nextTryS) {
          nextTryS = clockS + RESPAWN_TRY_EVERY_S;
          stepRespawn(probe, viewer ?? null);
        }
      }
      for (const pickup of pickups) {
        pickup.y = visuals.posePickup(
          pickup.visual,
          pickup.x,
          pickup.groundY + PICKUP_HEIGHT_M,
          pickup.z,
          pickup.phase,
          deltaS,
          elapsedS,
          pickup.groundY,
          pickup.slope,
        );
      }
      visuals.update(deltaS);
    },

    rescatter(x: number, z: number, y: number): boolean {
      if (remote !== null) {
        return false;
      }
      clearScatter();
      visuals.clear();
      homeX = x;
      homeZ = z;
      if (probe === null) {
        scatter(x, z, y);
        return true;
      }
      for (const spot of ringAround(x, z)) {
        sitings.push({ bag: null, x: spot.x, z: spot.z, attempt: 0, fallback: null });
      }
      return true;
    },

    litter(x, y, z, directionX, directionZ): void {
      visuals.scatter(x, y + 0.95, z, y, directionX, directionZ, 5);
    },

    attachRemote(port: TrashRemotePort): void {
      remote = port;
      // One street, one truth: everything the server did not name goes, which on a
      // reconnect also resets the shared field for the catch-up about to arrive. Local
      // `building` pickups stay: they were never the server's to arbitrate.
      clearScatter();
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
        addBag(x, z, seatedY, false, objectId, shrinks);
      } else {
        addPickup(kind, x, z, seatedY, objectId);
      }
    },

    remoteShrink(objectId: number): void {
      const bag = bags.find((candidate) => candidate.objectId === objectId);
      if (bag === undefined) {
        return;
      }
      bag.damage += 1;
      if (bag.unanswered > 0) {
        // Ours: it rocked when the fist landed, and rocking again would be a second punch.
        bag.unanswered -= 1;
      } else {
        visuals.hit(bag.visual, bag.directionX, bag.directionZ);
        report(bag, 'hit', false);
      }
      visuals.setStage(bag.visual, bag.damage);
    },

    remoteBurst(objectId: number): void {
      const index = bags.findIndex((candidate) => candidate.objectId === objectId);
      const bag = index === -1 ? null : takeBagAt(index);
      if (bag !== null) {
        bag.damage += 1;
        burst(bag, bag.unanswered > 0);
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
      visuals.dispose();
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

/** A heading that depends on the spot and on nothing else, so every tab turns a cart alike. */
function spotAngle(x: number, z: number): number {
  return createRng(Math.round(x * 100) * 17 + Math.round(z * 100)).range(0, Math.PI * 2);
}
