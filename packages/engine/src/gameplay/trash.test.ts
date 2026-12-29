import { BatchedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { createRng } from '../core/rng.js';
import { isInDoorway, setOfficeDoorways } from '../world/doorways.js';
import { createInventory, type ItemKind } from './inventory.js';
import {
  PICKUP_RADIUS_M,
  PUNCH_REACH_M,
  activeTrashField,
  createTrashField,
  type TrashField,
  type TrashImpact,
  type TrashRemotePort,
  type TrashViewer,
} from './trash.js';
import type { GroundSurface } from './trash-site.js';

/** Steps a field at 60 Hz, as the frame loop does. */
function run(field: TrashField, seconds: number, viewer?: TrashViewer): void {
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    field.update(1 / 60, frame / 60, viewer);
  }
}

/**
 * A fixed sequence standing in for `Math.random`, so bag placement, hit counts and drops are
 * all decided by the test rather than by luck. The field consumes two values per bag when
 * placing it and one more for its hit count, which is why the sequence is read cyclically
 * instead of being spelled out per call.
 */
function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

/** One bag, placed at a known distance due north of the origin. */
function oneBag(rng: () => number = sequence([0])) {
  return createTrashField({ count: 1, innerRadiusM: 4, outerRadiusM: 4, rng });
}

/**
 * Places the bag as `oneBag` does, then answers every later draw with `dropRoll`.
 *
 * A single bag spends three values being placed — angle jitter, radius, hit count — and
 * every draw after that belongs to the drop, so this pins which item bursts out without the
 * test having to know how many values the drop itself consumes.
 */
function placingThenRolling(dropRoll: number): () => number {
  let placementDraws = 3;
  return () => {
    if (placementDraws > 0) {
      placementDraws -= 1;
      // Angle 0 and the inner radius, so the bag is due north at 4 m and takes MIN_HITS.
      return 0;
    }
    return dropRoll;
  };
}

describe('trash field', () => {
  it('moves a cart out of a doorway that turns up after it, and puts none back', () => {
    const field = createTrashField({ count: 30, outerRadiusM: 16 });
    field.settle(() => 0);
    run(field, 40);
    const [cart] = field.carts;
    const inTheWay = (): boolean => field.carts.some(({ x, z }) => isInDoorway(x, z));
    try {
      setOfficeDoorways([{ x: cart!.x, z: cart!.z - 1, headingRad: 0 }]);
      expect(inTheWay()).toBe(true);
      run(field, 40);
      expect(inTheWay()).toBe(false);
      expect(field.carts.length).toBe(30);
    } finally {
      setOfficeDoorways([]);
    }
  });

  it('keeps the scatter away from where somebody is going to stand', () => {
    const post = { x: 12, z: 0 };
    const field = createTrashField({ count: 30, outerRadiusM: 16, keepFree: [post] });
    const near = (): number =>
      Math.min(...field.carts.map((cart) => Math.hypot(cart.x - post.x, cart.z - post.z)));
    field.settle(() => 0);
    for (let frame = 0; frame < 2000; frame += 1) field.update(0.05, frame * 0.05);
    expect(near()).toBeGreaterThan(2.5);
  });

  it('places every bag inside the requested ring', () => {
    const field = createTrashField({ count: 20, innerRadiusM: 8, outerRadiusM: 20 });
    for (const bag of field.carts) {
      const radius = Math.hypot(bag.x, bag.z);
      expect(radius).toBeGreaterThanOrEqual(8);
      expect(radius).toBeLessThanOrEqual(20);
    }
    expect(field.bagsRemaining).toBe(20);
  });

  it('misses a bag that is out of reach, and one that is behind the player', () => {
    // rng 0 puts the single bag at angle 0, which is straight along +z.
    const field = oneBag();

    // Standing well short of it, facing it: too far.
    expect(field.punch(0, 0, 0).hit).toBe(false);

    // In range but facing the other way. Turning to face what you are hitting is the whole
    // interaction; a punch that lands behind you is a punch you did not aim.
    const closeZ = 4 - PUNCH_REACH_M * 0.5;
    expect(field.punch(0, closeZ, Math.PI).hit).toBe(false);

    // In range and facing it.
    expect(field.punch(0, closeZ, 0).hit).toBe(true);
  });

  it('takes several hits to break, then drops exactly one pickup', () => {
    // rng 0.99 maximises the hit count, so this asserts the top of the 2-4 band.
    const field = oneBag(sequence([0.99]));
    const z = 4 - PUNCH_REACH_M * 0.5;

    let punches = 0;
    let broke = false;
    while (!broke && punches < 10) {
      const outcome = field.punch(0, z, 0);
      expect(outcome.hit).toBe(true);
      broke = outcome.broke;
      punches += 1;
    }

    expect(punches).toBeGreaterThanOrEqual(2);
    expect(punches).toBeLessThanOrEqual(4);
    expect(field.bagsRemaining).toBe(0);
    expect(field.pickupsOnGround).toBe(1);

    // The bag is gone, so further swings find nothing rather than dropping a second item.
    expect(field.punch(0, z, 0)).toEqual({ hit: false, broke: false, dropped: null });
    expect(field.pickupsOnGround).toBe(1);
  });

  it('hits only the nearest bag, so one swing never bursts two', () => {
    // Two bags on the same bearing, one behind the other, both inside reach.
    const field = createTrashField({
      count: 2,
      innerRadiusM: 1.2,
      outerRadiusM: 1.8,
      rng: sequence([0, 0.5]),
    });
    const before = field.bagsRemaining;
    let bursts = 0;
    for (let swing = 0; swing < 4; swing += 1) {
      if (field.punch(0, 0, 0).broke) {
        bursts += 1;
      }
    }
    expect(before).toBe(2);
    expect(bursts).toBeLessThanOrEqual(1);
  });

  it('hands a dropped pickup to whoever walks over it, once', () => {
    const field = oneBag(sequence([0]));
    const z = 4 - PUNCH_REACH_M * 0.5;
    let dropped: string | null = null;
    while (dropped === null) {
      dropped = field.punch(0, z, 0).dropped;
    }

    // Standing away from it collects nothing.
    expect(field.collect(0, 0)).toBeNull();

    expect(field.collect(0, 4 - PICKUP_RADIUS_M * 0.5)).toBe(dropped);
    expect(field.pickupsOnGround).toBe(0);
    // Gone means gone: a second pass over the same spot must not duplicate the item.
    expect(field.collect(0, 4)).toBeNull();
  });

  /**
   * Both kinds survive the whole journey: dropped by the burst, handed over by `collect`,
   * and accepted by the inventory.
   *
   * Stated for each kind separately even though nothing between the drop and the slot reads
   * one, because that is exactly the invariant worth pinning: the moment anything on this
   * path grows a per-kind branch — a registry, an accept rule, a per-kind pickup radius —
   * one of the two goes missing *silently*, since `collect` removes the pickup from the
   * world with the same call that offers it. There is then nothing on the ground to retry
   * and nothing in the strip to see.
   */
  it.each(['food', 'drink'] as const)('carries a dropped %s into the inventory', (kind) => {
    const field = oneBag(placingThenRolling(kind === 'food' ? 0.1 : 0.9));
    const z = 4 - PUNCH_REACH_M * 0.5;

    let dropped: ItemKind | null = null;
    while (dropped === null) {
      dropped = field.punch(0, z, 0).dropped;
    }
    expect(dropped).toBe(kind);

    const inventory = createInventory();
    const found = field.collect(0, 4 - PICKUP_RADIUS_M * 0.5);
    expect(found).toBe(kind);
    expect(found !== null && inventory.add(found)).toBe(true);
    expect(inventory.slots[0]).toBe(kind);
    expect(inventory.count).toBe(1);
  });
});

describe('placement in a world with terrain', () => {
  it('scatters around the player rather than around the frame origin', () => {
    // The bug this closes: the default centre is (0, 0), which is City Hall, and the player
    // spawns in the Mission. Every bag was a kilometre and a half from anybody.
    const field = createTrashField({ count: 12, centreX: -300, centreZ: 900, groundY: 11 });

    for (const bag of field.carts) {
      expect(Math.hypot(bag.x + 300, bag.z - 900)).toBeLessThanOrEqual(34);
      expect(bag.groundY).toBe(11);
    }
  });

  it('re-seats everything once there is a street to probe', () => {
    // Built at zero, as the runtime builds it — before a tile has streamed in.
    const field = oneBag(placingThenRolling(0));
    const from = 4 - PUNCH_REACH_M * 0.5;
    const bag = field.carts[0];
    expect(bag?.groundY).toBe(0);

    field.settle(() => 11.5);
    expect(bag?.groundY).toBe(11.5);

    // And the pickup the bag drops after settling inherits the height it was standing at,
    // rather than falling back through the road it burst on.
    while (field.bagsRemaining > 0) {
      field.punch(0, from, 0);
    }
    expect(field.pickups[0]?.y).toBeGreaterThan(11.5);
  });

  it('keeps a settled pickup at its own height while it bobs', () => {
    const field = oneBag(placingThenRolling(0));
    while (field.bagsRemaining > 0) {
      field.punch(0, 4 - PUNCH_REACH_M * 0.5, 0);
    }
    field.settle(() => 80);

    // A quarter of a second of bob must not drag it back toward zero, which is what a
    // hard-coded base height did: the pickup snapped to knee height above the origin.
    for (let step = 0; step < 15; step += 1) {
      field.update(1 / 60, step / 60);
    }
    expect(field.pickups[0]?.y).toBeGreaterThan(79);
  });

  it('spawns a bag on demand that behaves like any other', () => {
    const field = createTrashField({ count: 0 });
    expect(field.bagsRemaining).toBe(0);

    field.spawnBag(0, 4, 20);
    expect(field.bagsRemaining).toBe(1);
    expect(field.carts[0]?.groundY).toBe(20);

    // Punchable, and it bursts into something collectable — the whole reason `/trash` exists.
    const from = 4 - PUNCH_REACH_M * 0.5;
    let broke = false;
    for (let swing = 0; swing < 10 && !broke; swing += 1) {
      broke = field.punch(0, from, 0).broke;
    }
    expect(broke).toBe(true);
    expect(field.pickupsOnGround).toBe(1);
  });

  it('spawns a loose pickup that can be walked over', () => {
    const field = createTrashField({ count: 0 });

    field.spawnPickup('drink', 0, 4, 20);

    expect(field.pickupsOnGround).toBe(1);
    expect(field.pickupAt(0, 4)).toBe('drink');
    expect(field.collect(0, 4)).toBe('drink');
  });
});

describe('pickupAt', () => {
  /** Bursts the single bag due north at 4 m, leaving its pickup at exactly (0, 4). */
  function burstOneBag(dropRoll: number): TrashField {
    const field = oneBag(placingThenRolling(dropRoll));
    // Standing half a punch-reach short of the bag and facing it, the same way the other
    // tests here do — the origin is 4 m away and out of reach.
    const from = 4 - PUNCH_REACH_M * 0.5;
    for (let swing = 0; swing < 10 && field.bagsRemaining > 0; swing += 1) {
      field.punch(0, from, 0);
    }
    expect(field.pickupsOnGround).toBe(1);
    return field;
  }

  it('reports what is underfoot without taking it', () => {
    // 0 rolls under 0.6, so the drop is food — the kind the player reported never arriving.
    const field = burstOneBag(0);

    expect(field.pickupAt(0, 4)).toBe('food');
    // The whole point: the HUD asks every frame and must change nothing by asking.
    expect(field.pickupAt(0, 4)).toBe('food');
    expect(field.pickupsOnGround).toBe(1);

    // And it agrees with what walking over it actually yields.
    expect(field.collect(0, 4)).toBe('food');
    expect(field.pickupsOnGround).toBe(0);
    expect(field.pickupAt(0, 4)).toBeNull();
  });

  it('answers for drink too, so the prompt is not food-only', () => {
    // 0.9 rolls above 0.6.
    expect(burstOneBag(0.9).pickupAt(0, 4)).toBe('drink');
  });

  it('agrees with collect about reach, on both sides of the radius', () => {
    const inside = burstOneBag(0);
    const justInside = 4 + PICKUP_RADIUS_M - 0.01;
    expect(inside.pickupAt(0, justInside)).toBe('food');

    const outside = burstOneBag(0);
    const justOutside = 4 + PICKUP_RADIUS_M + 0.01;
    expect(outside.pickupAt(0, justOutside)).toBeNull();
    // `collect` must draw the boundary in the same place, or the HUD promises a pickup the
    // player cannot take — which is the bug this whole prompt exists to remove.
    expect(outside.collect(0, justOutside)).toBeNull();
    expect(outside.pickupsOnGround).toBe(1);
  });
});

describe('server-arbitrated mode', () => {
  interface PortLog {
    readonly hits: number[];
    readonly pickups: number[];
    readonly spawns: { kind: string; x: number; y: number; z: number }[];
    readonly port: TrashRemotePort;
  }

  function loggingPort(): PortLog {
    const hits: number[] = [];
    const pickups: number[] = [];
    const spawns: { kind: string; x: number; y: number; z: number }[] = [];
    return {
      hits,
      pickups,
      spawns,
      port: {
        hit: (objectId) => hits.push(objectId),
        pickup: (objectId) => pickups.push(objectId),
        spawn: (kind, x, y, z) => spawns.push({ kind, x, y, z }),
      },
    };
  }

  it('clears the self-scattered field on attach, keeping local building pickups', () => {
    const field = createTrashField({ count: 5 });
    field.spawnPickup('building', 1, 1, 0);
    field.spawnPickup('food', 2, 2, 0);
    expect(field.bagsRemaining).toBe(5);
    expect(field.pickupsOnGround).toBe(2);

    field.attachRemote(loggingPort().port);

    expect(field.bagsRemaining).toBe(0);
    expect(field.pickupsOnGround).toBe(1);
    expect(field.pickupAt(1, 1)).toBe('building');
  });

  it('materialises remote objects once, half-punched ones already dented', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);

    field.remoteSpawn(1, 'trash', 0, 4, 0);
    field.remoteSpawn(2, 'trash', 3, 0, 3, 2);
    field.remoteSpawn(3, 'food', 0, 0, 4);
    // The catch-up replay: already-known ids apply once.
    field.remoteSpawn(1, 'trash', 0, 4, 0);
    field.remoteSpawn(3, 'food', 0, 0, 4);

    expect(field.bagsRemaining).toBe(2);
    expect(field.pickupsOnGround).toBe(1);
    expect(field.carts.map((cart) => cart.damage)).toEqual([0, 2]);
  });

  it('seats a remote spawn on the settled street, treating the wire height as advisory', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.settle(() => 11.5);

    // Seeded bags arrive at y 0, which would be inside the road.
    field.remoteSpawn(1, 'trash', 0, 0, 4);
    expect(field.carts[0]).toMatchObject({ x: 0, z: 4, groundY: 11.5 });
  });

  it('routes a punch on a shared bag to the port and changes nothing locally', () => {
    const field = createTrashField({ count: 0 });
    const log = loggingPort();
    field.attachRemote(log.port);
    field.remoteSpawn(7, 'trash', 0, 0, 4);

    const from = 4 - PUNCH_REACH_M * 0.5;
    const outcome = field.punch(0, from, 0);

    // The fist landed — the impact sound belongs to this frame — but the shrink is the
    // server's to grant, so the bag is untouched until the echo.
    expect(outcome).toEqual({ hit: true, broke: false, dropped: null });
    expect(log.hits).toEqual([7]);
    expect(field.bagsRemaining).toBe(1);
    expect(field.carts[0]?.damage).toBe(0);

    // Out of reach still misses without asking the server anything.
    expect(field.punch(0, -10, 0).hit).toBe(false);
    expect(log.hits).toEqual([7]);
  });

  it('applies the echo: shrink adds a dent, burst removes without a local drop', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.remoteSpawn(7, 'trash', 0, 0, 4);

    field.remoteShrink(7);
    expect(field.carts[0]?.damage).toBe(1);

    field.remoteBurst(7);
    expect(field.bagsRemaining).toBe(0);
    // The drop is the server's own spawn, never a local roll.
    expect(field.pickupsOnGround).toBe(0);
  });

  it('asks for a shared pickup instead of taking it, and hands it over on the grant', () => {
    const field = createTrashField({ count: 0 });
    const log = loggingPort();
    field.attachRemote(log.port);
    field.remoteSpawn(9, 'drink', 0, 0, 4);

    expect(field.collect(0, 4)).toBeNull();
    expect(log.pickups).toEqual([9]);
    expect(field.pickupsOnGround).toBe(1);

    // The grant: `object_removed` names a taker; whoever it names banks the return value.
    expect(field.remoteRemove(9)).toBe('drink');
    expect(field.pickupsOnGround).toBe(0);
    expect(field.remoteRemove(9)).toBeNull();
  });

  it('removes an expired bag through remoteRemove without yielding anything to bank', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.remoteSpawn(3, 'trash', 0, 0, 4);

    expect(field.remoteRemove(3)).toBeNull();
    expect(field.bagsRemaining).toBe(0);
  });

  it('sends spawn commands to the server, except buildings, which stay local', () => {
    const field = createTrashField({ count: 0 });
    const log = loggingPort();
    field.attachRemote(log.port);

    field.spawnBag(1, 2, 10);
    field.spawnPickup('food', 3, 4, 11);
    field.spawnPickup('building', 5, 6, 12);

    expect(log.spawns).toEqual([
      { kind: 'trash', x: 1, y: 10, z: 2 },
      { kind: 'food', x: 3, y: 11, z: 4 },
    ]);
    // Nothing shared materialised locally — the echo does that — but the building did.
    expect(field.bagsRemaining).toBe(0);
    expect(field.pickupsOnGround).toBe(1);
    expect(field.pickupAt(5, 6)).toBe('building');
  });

  it('never moves a shared cart, however bad its spot, and never adds one of its own', () => {
    const field = createTrashField({ count: 3, surfaceAt: () => 'building' });
    field.attachRemote(loggingPort().port);
    field.settle(() => 5);
    field.remoteSpawn(1, 'trash', 2, 0, 4);
    run(field, 120, { x: 0, z: 0, headingRad: 0 });
    // The server checks a hit against the position it knows. A tidier one would be a cart
    // that cannot be punched.
    expect(field.carts).toHaveLength(1);
    expect(field.carts[0]).toMatchObject({ x: 2, z: 4 });
    expect(field.rescatter(50, 50, 0)).toBe(false);
    expect(field.carts).toHaveLength(1);
  });

  it('gives a shared cart the same colour in every tab', () => {
    const kinds = [0, 1].map((spawnedBefore) => {
      const field = createTrashField({ count: spawnedBefore });
      field.attachRemote(loggingPort().port);
      field.remoteSpawn(8, 'trash', 0, 0, 4);
      return field.carts[0]?.kind;
    });
    expect(kinds).toEqual(['compost', 'compost']);
  });

  it("reports our own hit once, at the fist, and a rival's on the echo", () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.remoteSpawn(7, 'trash', 0, 0, 4);
    const seen: string[] = [];
    field.onImpact = ({ phase, local }) => seen.push(`${phase} ${String(local)}`);

    field.punch(0, 3, 0);
    field.remoteShrink(7);
    expect(seen).toEqual(['hit true']);
    field.remoteShrink(7);
    expect(seen).toEqual(['hit true', 'hit false']);
    field.remoteBurst(7);
    expect(seen.at(-1)).toBe('burst false');
  });

  it('registers the live field for the shell, and unregisters it on dispose', () => {
    const field = createTrashField({ count: 0 });
    expect(activeTrashField()).toBe(field);
    field.dispose();
    expect(activeTrashField()).toBeNull();
  });
});

describe('reactions', () => {
  it('says which way a cart was knocked and how far gone it is', () => {
    const field = createTrashField({ count: 0, rng: () => 0.99 });
    field.spawnBag(1.5, 0, 3);
    const seen: TrashImpact[] = [];
    field.onImpact = (impact) => seen.push(impact);

    for (let swing = 0; swing < 4; swing += 1) {
      field.punch(0, 0, Math.PI / 2);
    }
    expect(seen.map((impact) => impact.phase)).toEqual(['hit', 'hit', 'hit', 'burst']);
    expect(seen.map((impact) => impact.damage)).toEqual([1, 2, 3, 4]);
    expect(seen[0]).toMatchObject({ x: 1.5, y: 3, directionX: 1, directionZ: 0, local: true });

    run(field, 2);
    expect(seen.at(-1)).toMatchObject({ phase: 'landed', damage: 4, local: true });
    expect(seen).toHaveLength(5);
  });

  it('draws everything in two objects and two materials, however much there is', () => {
    const field = createTrashField({ count: 60 });
    for (let index = 0; index < 60; index += 1) {
      field.spawnPickup('food', index, 0, 0);
    }
    run(field, 1);
    expect(field.group.children).toHaveLength(2);
    expect(field.group.children.every((child) => child instanceof BatchedMesh)).toBe(true);
  });
});

describe('where carts stand', () => {
  /** A street along z: carriageway in the middle, pavements beside it, houses beyond. */
  const surfaceAt = (x: number): GroundSurface =>
    Math.abs(x) < 5 ? 'road' : Math.abs(x) < 9 ? 'pavement' : 'building';
  const heightAt = (x: number): number => (Math.abs(x) < 9 ? 10 : 24);

  it('moves the scatter off roofs and out of the road, turned to face the traffic', () => {
    const field = createTrashField({ count: 14, surfaceAt, rng: createRng(4).next });
    field.settle(heightAt);
    run(field, 30);

    expect(field.carts).toHaveLength(14);
    for (const cart of field.carts) {
      expect(cart.groundY).toBe(10);
    }
    const onPavement = field.carts.filter((cart) => surfaceAt(cart.x) === 'pavement');
    expect(onPavement.length).toBeGreaterThanOrEqual(12);
  });

  it('needs only heights to stay off roofs', () => {
    const field = createTrashField({ count: 14, rng: createRng(4).next });
    field.settle(heightAt);
    run(field, 30);
    expect(field.carts.length).toBeGreaterThan(8);
    expect(field.carts.every((cart) => cart.groundY === 10)).toBe(true);
  });

  it('leaves a cart where it is once somebody has punched it', () => {
    const field = createTrashField({ count: 1, surfaceAt, rng: () => 0.99 });
    const cart = field.carts[0];
    if (cart === undefined) throw new Error('no cart');
    const { x, z } = cart;
    field.settle(() => 10);
    field.punch(x, z - 1, 0);
    run(field, 5);
    expect(field.carts[0]).toMatchObject({ x, z, damage: 1 });
  });
});

describe('respawn', () => {
  const viewer = { x: 0, z: 0, headingRad: 0 };

  function emptied(): TrashField {
    const field = createTrashField({ count: 6, rng: createRng(9).next });
    field.settle(() => 0);
    run(field, 1);
    while (field.carts.length > 0) {
      const cart = field.carts[0];
      if (cart === undefined) break;
      field.punch(cart.x, cart.z - 0.5, 0);
    }
    return field;
  }

  it('brings every cart back after a while, never near or in front of the player', () => {
    const field = emptied();
    run(field, 40, viewer);
    expect(field.carts).toHaveLength(0);
    run(field, 30, viewer);
    expect(field.carts).toHaveLength(6);
    for (const cart of field.carts) {
      const distance = Math.hypot(cart.x, cart.z);
      expect(distance).toBeGreaterThanOrEqual(10);
      expect(cart.z / distance).toBeLessThanOrEqual(0.25);
    }
  });

  it('stays empty when nobody says where the player is looking', () => {
    const field = emptied();
    run(field, 120);
    expect(field.carts).toHaveLength(0);
  });

  it('follows a player who has left the block', () => {
    const field = createTrashField({ count: 6, rng: createRng(9).next });
    field.settle(() => 0);
    run(field, 1);
    run(field, 20, { x: 900, z: 0, headingRad: 0 });
    expect(field.carts).toHaveLength(6);
    expect(field.carts.every((cart) => Math.hypot(cart.x - 900, cart.z) < 40)).toBe(true);
  });

  it('lays the scatter out again around another point', () => {
    const field = createTrashField({ count: 6 });
    field.spawnPickup('food', 0, 0, 0);
    field.spawnPickup('building', 1, 0, 0);
    expect(field.rescatter(500, 0, 7)).toBe(true);
    expect(field.carts).toHaveLength(6);
    expect(field.carts.every((cart) => Math.hypot(cart.x - 500, cart.z) <= 34)).toBe(true);
    expect(field.pickups.map((pickup) => pickup.kind)).toEqual(['building']);
  });

  it('shows none on a lawn after a jump, only where one may stay', () => {
    const field = createTrashField({
      count: 6,
      rng: createRng(4).next,
      surfaceAt: (x) => (Math.abs(x - 510) < 2 ? 'pavement' : 'yard'),
    });
    field.settle(() => 0);
    field.rescatter(500, 0, 0);
    for (let frame = 0; frame < 600; frame += 1) {
      field.update(1 / 60, frame / 60, { x: 500, z: 0, headingRad: 0 });
      expect(field.carts.every((cart) => Math.abs(cart.x - 510) < 2)).toBe(true);
    }
    expect(field.carts.length).toBeGreaterThan(0);
  });
});
