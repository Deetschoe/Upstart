import { describe, expect, it } from 'vitest';

import { createInventory, type ItemKind } from './inventory.js';
import {
  PICKUP_RADIUS_M,
  PUNCH_REACH_M,
  activeTrashField,
  createTrashField,
  type TrashField,
  type TrashRemotePort,
} from './trash.js';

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
  it('places every bag inside the requested ring', () => {
    const field = createTrashField({ count: 20, innerRadiusM: 8, outerRadiusM: 20 });
    for (const bag of field.group.children) {
      const radius = Math.hypot(bag.position.x, bag.position.z);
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

    for (const bag of field.group.children) {
      expect(Math.hypot(bag.position.x + 300, bag.position.z - 900)).toBeLessThanOrEqual(34);
      expect(bag.position.y).toBeGreaterThan(11);
    }
  });

  it('re-seats everything once there is a street to probe', () => {
    // Built at zero, as the runtime builds it — before a tile has streamed in.
    const field = oneBag(placingThenRolling(0));
    const from = 4 - PUNCH_REACH_M * 0.5;
    const bag = field.group.children[0];
    expect(bag?.position.y).toBeLessThan(1);

    field.settle(() => 11.5);
    expect(bag?.position.y).toBeGreaterThan(11.5);

    // And the pickup the bag drops after settling inherits the height it was standing at,
    // rather than falling back through the road it burst on.
    while (field.bagsRemaining > 0) {
      field.punch(0, from, 0);
    }
    const pickup = field.group.children[0];
    expect(pickup?.position.y).toBeGreaterThan(11.5);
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
    expect(field.group.children[0]?.position.y).toBeGreaterThan(79);
  });

  it('spawns a bag on demand that behaves like any other', () => {
    const field = createTrashField({ count: 0 });
    expect(field.bagsRemaining).toBe(0);

    field.spawnBag(0, 4, 20);
    expect(field.bagsRemaining).toBe(1);
    expect(field.group.children[0]?.position.y).toBeGreaterThan(20);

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

  it('materialises remote objects once, shrunken bags at their shrunken size', () => {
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
    const intact = field.group.children[0];
    const shrunken = field.group.children[1];
    expect(intact?.scale.x).toBe(1);
    expect(shrunken?.scale.x).toBeCloseTo(0.88 ** 2, 6);
  });

  it('seats a remote spawn on the settled street, treating the wire height as advisory', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.settle(() => 11.5);

    // Seeded bags arrive at y 0, which would be inside the road.
    field.remoteSpawn(1, 'trash', 0, 0, 4);
    expect(field.group.children[0]?.position.y).toBeGreaterThan(11.5);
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
    expect(field.group.children[0]?.scale.x).toBe(1);

    // Out of reach still misses without asking the server anything.
    expect(field.punch(0, -10, 0).hit).toBe(false);
    expect(log.hits).toEqual([7]);
  });

  it('applies the echo: shrink steps the scale, burst removes without a local drop', () => {
    const field = createTrashField({ count: 0 });
    field.attachRemote(loggingPort().port);
    field.remoteSpawn(7, 'trash', 0, 0, 4);

    field.remoteShrink(7);
    expect(field.group.children[0]?.scale.x).toBeCloseTo(0.88, 6);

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

  it('registers the live field for the shell, and unregisters it on dispose', () => {
    const field = createTrashField({ count: 0 });
    expect(activeTrashField()).toBe(field);
    field.dispose();
    expect(activeTrashField()).toBeNull();
  });
});
