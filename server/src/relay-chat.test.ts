/**
 * The chat channel's trust boundary, each case a rule from
 * `goals/multiplayer-gameplay/06-polish-and-scale.md` Step 1 that fails when the rule is
 * commented out of `relay.ts`: markup survives as literal text (bounding is not escaping),
 * over-length lines die, the chat rate limit drops with a targeted refusal, and the
 * broadcast text is the *sanitised* text, not what arrived.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@upstart/net';
import type { RelayClient } from '@upstart/net';
import {
  NET_CHAT_RATE_LIMIT,
  isChatEvent,
  isChatRefusedEvent,
  isDirectEvent,
  isDirectLostEvent,
} from '@upstart/shared';
import type { ChatEvent, DirectEvent, GameEvent, GameEventEnvelope } from '@upstart/shared';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import { createRelay } from './relay.js';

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

async function start(options: RelayOptions = {}): Promise<{ wsUrl: string }> {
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

function collect(client: RelayClient): GameEventEnvelope[] {
  const received: GameEventEnvelope[] = [];
  client.onEvent((envelope) => received.push(envelope));
  return received;
}

/** Typed rather than inline, because `sendEvent` takes the base `GameEvent` and a fresh
 * literal with a `text` field trips the excess-property check. */
function chat(text: string): ChatEvent {
  return { kind: 'chat', text };
}

it('delivers a markup payload as that literal text, stamped with the sender', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);

  const attack = '<img src=x onerror=alert(1)>';
  a.sendEvent(chat(attack));

  await waitUntil(
    () => seenByB.some((seen) => isChatEvent(seen.event)),
    'the chat line to reach B',
  );
  const line = seenByB.find((seen) => isChatEvent(seen.event));
  // Bounded, never escaped: the exact string, on its way to a `textContent` sink.
  expect(line !== undefined && isChatEvent(line.event) ? line.event.text : null).toBe(attack);
  expect(line?.senderId).toBe(a.playerId);
});

it('rebuilds the broadcast around the sanitised text and drops the unsalvageable', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);

  // A 300-code-point message: rejected outright rather than truncated into a misquote.
  a.sendEvent(chat('x'.repeat(300)));
  // Only invisibles: sanitises to empty, dropped.
  a.sendEvent(chat('​​'));
  // A bidi override and a run of whitespace: delivered, but bounded.
  a.sendEvent(chat('  hello‮   world  '));

  await waitUntil(() => seenByB.some((seen) => isChatEvent(seen.event)), 'the one survivable line');
  await delay(100);
  const chats = seenByB.filter((seen) => isChatEvent(seen.event));
  expect(chats).toHaveLength(1);
  const only = chats[0];
  expect(only !== undefined && isChatEvent(only.event) ? only.event.text : null).toBe(
    'hello world',
  );
});

it(`drops the ${String(NET_CHAT_RATE_LIMIT + 1)}th line in 5 s with a targeted refusal`, async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByA = collect(a);
  const seenByB = collect(b);

  for (let index = 0; index <= NET_CHAT_RATE_LIMIT; index += 1) {
    a.sendEvent(chat(`line ${String(index)}`));
  }

  // The sender hears the "slow down"; nobody else does — a refusal is not room news.
  await waitUntil(
    () => seenByA.some((seen) => isChatRefusedEvent(seen.event)),
    'the targeted refusal',
  );
  await delay(100);
  expect(seenByB.filter((seen) => isChatEvent(seen.event))).toHaveLength(NET_CHAT_RATE_LIMIT);
  expect(seenByB.some((seen) => isChatRefusedEvent(seen.event))).toBe(false);
  const overflowed = seenByB.some(
    (seen) => isChatEvent(seen.event) && seen.event.text === `line ${String(NET_CHAT_RATE_LIMIT)}`,
  );
  expect(overflowed).toBe(false);
});

function direct(to: RelayClient, name: string, text: string): DirectEvent {
  return { kind: 'direct', to: to.playerId, name, text };
}

it('carries a line for one player to that player and back, and never to the room', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const c = await join(wsUrl, 'Cat');
  const [seenByA, seenByB, seenByC] = [collect(a), collect(b), collect(c)];
  const garbled: GameEvent & { readonly text: string } = { kind: 'direct', text: 'to whom?' };
  a.sendEvent(garbled);
  a.sendEvent(direct(b, 'Bob', '  psst\u202e  Bob '));
  // To an id that somebody else has by now, as far as the server knows.
  a.sendEvent(direct(b, 'Bea', 'not for Bob'));
  await waitUntil(() => seenByA.some(({ event }) => isDirectLostEvent(event)), 'the answer');
  // Behind all of them, so that whatever C was going to get is there.
  a.sendEvent(chat('everybody'));
  await waitUntil(() => seenByC.some(({ event }) => isChatEvent(event)), 'the line for all');
  await waitUntil(() => seenByB.some(({ event }) => isChatEvent(event)), 'the line for all');

  const got = seenByB.filter(({ event }) => isDirectEvent(event));
  expect(got).toMatchObject([
    { senderId: a.playerId, event: { to: b.playerId, name: 'Bob', text: 'psst Bob' } },
  ]);
  expect(seenByA.filter(({ event }) => isDirectEvent(event))).toEqual(got);
  expect(JSON.stringify(seenByC)).not.toMatch(/direct|psst|whom/u);
  expect(JSON.stringify(seenByB)).not.toMatch(/whom|not for Bob/u);
});

it('counts a line for one player against the chat limit', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const [seenByA, seenByB] = [collect(a), collect(b)];
  for (let index = 0; index <= NET_CHAT_RATE_LIMIT; index += 1) {
    a.sendEvent(direct(b, 'Bob', `line ${String(index)}`));
  }
  await waitUntil(() => seenByA.some(({ event }) => isChatRefusedEvent(event)), 'the refusal');
  await delay(50);
  expect(seenByB.filter(({ event }) => isDirectEvent(event))).toHaveLength(NET_CHAT_RATE_LIMIT);
});
