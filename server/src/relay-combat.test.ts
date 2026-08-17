/**
 * The combat arbiter's authority rules, over real sockets — each bound a test that fails
 * when the rule is commented out of `combat.ts`: range against the last relayed
 * snapshots, the hit cooldown, dead parties, the creative pairings, and the respawn grace
 * window. Plus the scoreboard itself: ten hits kill exactly once, self-damage reports
 * land on the same number the victim computes, and a late joiner is handed real HP.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@grandfun/net';
import type { LocalPlayerSnapshot, RelayClient } from '@grandfun/net';
import {
  PVP_MAX_HP,
  PVP_PUNCH_DAMAGE,
  TILE_SIZE_M,
  WORLD_SENDER_ID,
  isCombatMessage,
  isDamageEvent,
  isDeathEvent,
  isHitRefusedEvent,
  isRespawnEvent,
  spawnPointFor,
  tileOriginLocal,
} from '@grandfun/shared';
import type {
  CombatMessage,
  DamageEvent,
  DeathEvent,
  GameEventEnvelope,
  GameModeEvent,
  HitEvent,
  HitRefusedEvent,
  RespawnEvent,
  SelfDamageEvent,
} from '@grandfun/shared';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import { createRelay } from './relay.js';
import { SPAWN_TILE_X, SPAWN_TILE_Z } from './world.js';

const TIMEOUT_MS = 3000;

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: RelayClient[] = [];

afterEach(async () => {
  for (const client of clients) client.close();
  clients.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
});

/** Fast clocks and a raised event limit: the tests exercise the *rules*, not real time —
 * except where a case overrides the cooldown back on to prove it. */
const FAST: RelayOptions = {
  eventRateLimitPerS: 1000,
  hitCooldownMs: 0,
  respawnDelayMs: 200,
  respawnGraceMs: 300,
};

async function start(options: RelayOptions = FAST): Promise<{ wsUrl: string }> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server, null, options);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  running.push({ server, relay });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wsUrl: `ws://127.0.0.1:${port}/ws` };
}

async function join(wsUrl: string, name: string): Promise<RelayClient> {
  const client = await connectRelay({ url: wsUrl, name });
  clients.push(client);
  return client;
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, ms).unref());
}

async function waitUntil(condition: () => boolean, what: string): Promise<void> {
  const deadline = performance.now() + TIMEOUT_MS;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await delay(5);
  }
}

/** Everything the arbiter can be spoken to (or impersonated) with, typed so a test cannot
 * misspell a field into a claim the guard would refuse for the wrong reason. */
type CombatWireEvent =
  | HitEvent
  | SelfDamageEvent
  | GameModeEvent
  | DamageEvent
  | DeathEvent
  | RespawnEvent
  | HitRefusedEvent;

function sendCombat(client: RelayClient, event: CombatWireEvent): void {
  client.sendEvent(event);
}

function collect(client: RelayClient): GameEventEnvelope[] {
  const received: GameEventEnvelope[] = [];
  client.onEvent((envelope) => received.push(envelope));
  return received;
}

function damages(seen: readonly GameEventEnvelope[]): DamageEvent[] {
  return seen.flatMap(({ event }) => (isDamageEvent(event) ? [event] : []));
}

function deaths(seen: readonly GameEventEnvelope[]): DeathEvent[] {
  return seen.flatMap(({ event }) => (isDeathEvent(event) ? [event] : []));
}

function respawns(seen: readonly GameEventEnvelope[]): RespawnEvent[] {
  return seen.flatMap(({ event }) => (isRespawnEvent(event) ? [event] : []));
}

function snapshotAt(x: number, z: number): LocalPlayerSnapshot {
  return {
    position: { x, y: 0, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    vehicleId: null,
  };
}

/** Stand two players somewhere and wait until the relay has both snapshots — proven by
 * each seeing the other, since the broadcast is built from the same stored snapshots the
 * range check reads. */
async function place(
  a: RelayClient,
  b: RelayClient,
  aAt: { x: number; z: number },
  bAt: { x: number; z: number },
): Promise<void> {
  a.send(snapshotAt(aAt.x, aAt.z));
  b.send(snapshotAt(bAt.x, bAt.z));
  await waitUntil(
    () =>
      a.sample(performance.now()).some((remote) => remote.playerId === b.playerId) &&
      b.sample(performance.now()).some((remote) => remote.playerId === a.playerId),
    'both snapshots to reach the relay',
  );
}

it('kills in exactly ten valid hits, with one death fact and one kill credit', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  for (let hit = 0; hit < 10; hit += 1) {
    sendCombat(a, { kind: 'hit', targetId: b.playerId });
  }

  await waitUntil(() => deaths(seenByB).length > 0, "Bob's death");
  const hpTrail = damages(seenByB).map((event) => event.hp);
  expect(hpTrail).toEqual([90, 80, 70, 60, 50, 40, 30, 20, 10, 0]);
  expect(damages(seenByB).every((event) => event.attackerId === a.playerId)).toBe(true);
  // Server-authored facts wear the reserved sender id, never a player's.
  const anyDamage = seenByB.find((envelope) => isDamageEvent(envelope.event));
  expect(anyDamage?.senderId).toBe(WORLD_SENDER_ID);
  expect(deaths(seenByB)).toEqual([
    { kind: 'death', targetId: b.playerId, attackerId: a.playerId },
  ]);

  // The dead-target bound: an 11th hit lands on nobody. Comment the `hp <= 0` check out
  // of combat.ts and the extra damage fact turns this red.
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(damages(seenByB)).toHaveLength(10);
});

it('drops a hit claimed from 80 m away', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 80, z: 0 });

  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(damages(seenByB)).toHaveLength(0);

  // Walk into range and the same claim is believed — the drop was the bound, not a fault.
  // Waited on the *sampled position*, not mere visibility: the relay's range check reads
  // the newest stored snapshot, and Bob was already visible from 80 m away.
  b.send(snapshotAt(2, 0));
  await waitUntil(() => {
    const bob = a.sample(performance.now()).find((remote) => remote.playerId === b.playerId);
    return bob !== undefined && Math.abs(bob.position.x - 2) < 1;
  }, "Bob's walk into range");
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(() => damages(seenByB).length === 1, 'the in-range hit');
});

it('drops cooldown-violating spam without closing the socket', async () => {
  // The real cooldown, on purpose: this case is about the rate bound.
  const { wsUrl } = await start({ ...FAST, hitCooldownMs: 900 });
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  let aClosed = false;
  a.onError(() => {
    aClosed = true;
  });
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(() => damages(seenByB).length === 1, 'the first hit');
  // 0.3 s after the first: inside the 0.9 s cooldown, dropped. Spam a few for good measure.
  await delay(300);
  for (let spam = 0; spam < 5; spam += 1) {
    sendCombat(a, { kind: 'hit', targetId: b.playerId });
  }
  await delay(150);
  expect(damages(seenByB)).toHaveLength(1);
  expect(aClosed).toBe(false);

  // Past the cooldown the next hit lands — the attacker was throttled, not banned.
  await delay(600);
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(() => damages(seenByB).length === 2, 'the post-cooldown hit');
});

it('drops a hit thrown by a dead attacker', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByA = collect(a);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  for (let hit = 0; hit < 10; hit += 1) {
    sendCombat(b, { kind: 'hit', targetId: a.playerId });
  }
  await waitUntil(() => deaths(seenByA).length === 1, "Ada's death");

  // Ada is a corpse for the respawn delay; her claims are not claims.
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(damages(seenByA).filter((event) => event.targetId === b.playerId)).toHaveLength(0);
});

it('lands two attackers on one victim as one death and one kill credit', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const c = await join(wsUrl, 'Cid');
  const seenByC = collect(c);
  await place(a, c, { x: 0, z: 0 }, { x: 1, z: 0 });
  await place(b, c, { x: 2, z: 0 }, { x: 1, z: 0 });

  // Interleaved, more than enough to kill twice over if double-counting were possible.
  for (let hit = 0; hit < 7; hit += 1) {
    sendCombat(a, { kind: 'hit', targetId: c.playerId });
    sendCombat(b, { kind: 'hit', targetId: c.playerId });
  }

  await waitUntil(() => deaths(seenByC).length > 0, "Cid's death");
  await delay(150);
  expect(deaths(seenByC)).toHaveLength(1);
  const death = deaths(seenByC)[0];
  expect(death?.targetId).toBe(c.playerId);
  // The credit is whoever's hit arrived tenth — one of the two, and exactly one.
  expect([a.playerId, b.playerId]).toContain(death?.attackerId);
  // No damage fact ever reported negative or post-mortem HP.
  expect(damages(seenByC).every((event) => event.hp >= 0)).toBe(true);
  expect(damages(seenByC).filter((event) => event.hp === 0)).toHaveLength(1);
});

it('tracks self-damage onto the same number the victim computes locally', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  // What Bob's own mechanics did: a car hit and a batch of drunk drain...
  sendCombat(b, { kind: 'self_damage', amount: 18 });
  sendCombat(b, { kind: 'self_damage', amount: 3 });
  // ...plus one punch from Ada.
  sendCombat(a, { kind: 'hit', targetId: b.playerId });

  const locallyComputed = PVP_MAX_HP - 18 - 3 - PVP_PUNCH_DAMAGE;
  await waitUntil(() => damages(seenByB).length === 3, 'all three damage facts');
  const last = damages(seenByB)[2];
  expect(last?.hp).toBe(locallyComputed);
  // Self-damage names the victim as its own attacker, so clients can tell echo from hit.
  expect(damages(seenByB)[0]?.attackerId).toBe(b.playerId);
  // The guard: an over-cap report is dropped whole, not clamped into a legal one.
  sendCombat(b, { kind: 'self_damage', amount: 26 });
  await delay(150);
  expect(damages(seenByB)).toHaveLength(3);
});

it('respawns the dead at their ring slot and enforces the grace window', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  for (let hit = 0; hit < 10; hit += 1) {
    sendCombat(a, { kind: 'hit', targetId: b.playerId });
  }
  await waitUntil(() => deaths(seenByB).length === 1, "Bob's death");
  const diedAtMs = performance.now();

  await waitUntil(() => respawns(seenByB).length === 1, "Bob's respawn");
  // The doc's timing, scaled by the test override: ~200 ms down (within tick slack).
  expect(performance.now() - diedAtMs).toBeGreaterThanOrEqual(150);
  const respawn = respawns(seenByB)[0];
  const origin = tileOriginLocal({ x: SPAWN_TILE_X, z: SPAWN_TILE_Z });
  const offset = spawnPointFor(b.playerId);
  expect(respawn?.playerId).toBe(b.playerId);
  expect(respawn?.x).toBeCloseTo(origin.x + TILE_SIZE_M / 2 + offset.x);
  expect(respawn?.z).toBeCloseTo(origin.z + TILE_SIZE_M / 2 + offset.z);

  // Inside the 300 ms grace: dropped, silently — re-entry is not a spawn-camp.
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(damages(seenByB)).toHaveLength(10);

  // Past it: the returner is a target again, from full health.
  await delay(300);
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(() => damages(seenByB).length === 11, 'the post-grace hit');
  expect(damages(seenByB)[10]?.hp).toBe(PVP_MAX_HP - PVP_PUNCH_DAMAGE);
});

it('refuses hits to or from a creative player; only survival→survival lands', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByA = collect(a);
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  // creative → survival: nothing lands, silently.
  sendCombat(a, { kind: 'gamemode', mode: 'creative' });
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  // creative → creative: same.
  sendCombat(b, { kind: 'gamemode', mode: 'creative' });
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(damages(seenByB)).toHaveLength(0);
  expect(seenByA.filter(({ event }) => isHitRefusedEvent(event))).toHaveLength(0);

  // survival → creative: refused, and the attacker is told exactly once per target.
  sendCombat(a, { kind: 'gamemode', mode: 'survival' });
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(
    () => seenByA.some(({ event }) => isHitRefusedEvent(event)),
    'the creative refusal',
  );
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await delay(150);
  expect(seenByA.filter(({ event }) => isHitRefusedEvent(event))).toHaveLength(1);
  // The refusal is the attacker's business only — Bob never saw it.
  expect(seenByB.filter(({ event }) => isHitRefusedEvent(event))).toHaveLength(0);
  expect(damages(seenByB)).toHaveLength(0);

  // survival → survival: the one pairing that lands.
  sendCombat(b, { kind: 'gamemode', mode: 'survival' });
  sendCombat(a, { kind: 'hit', targetId: b.playerId });
  await waitUntil(() => damages(seenByB).length === 1, 'the survival-on-survival hit');
});

it('forges of server facts die at the relay', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  // A hostile client speaking in the server's voice: consumed, never relayed.
  sendCombat(a, { kind: 'damage', targetId: b.playerId, attackerId: a.playerId, hp: 1 });
  sendCombat(a, { kind: 'death', targetId: b.playerId, attackerId: a.playerId });
  sendCombat(a, { kind: 'respawn', playerId: b.playerId, x: 0, y: 0, z: 0 });
  sendCombat(a, { kind: 'hit_refused', targetId: b.playerId });
  await delay(150);
  expect(
    seenByB.filter(
      ({ event }) =>
        isDamageEvent(event) ||
        isDeathEvent(event) ||
        isRespawnEvent(event) ||
        isHitRefusedEvent(event),
    ),
  ).toHaveLength(0);
});

it('hands a late joiner every member’s real HP in the combat catch-up', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);
  await place(a, b, { x: 0, z: 0 }, { x: 1, z: 0 });

  for (let hit = 0; hit < 3; hit += 1) {
    sendCombat(a, { kind: 'hit', targetId: b.playerId });
  }
  await waitUntil(() => damages(seenByB).length === 3, "Bob's three hits");

  const c = await join(wsUrl, 'Cid');
  const caughtUp: CombatMessage[] = [];
  c.onCombat((message) => caughtUp.push(message));
  await waitUntil(() => caughtUp.length > 0, "Cid's combat catch-up");
  const first = caughtUp[0];
  expect(first !== undefined && isCombatMessage(first)).toBe(true);
  const bobRow = first?.players.find((player) => player.playerId === b.playerId);
  expect(bobRow?.hp).toBe(PVP_MAX_HP - 3 * PVP_PUNCH_DAMAGE);
  const cidRow = first?.players.find((player) => player.playerId === c.playerId);
  expect(cidRow?.hp).toBe(PVP_MAX_HP);
});
