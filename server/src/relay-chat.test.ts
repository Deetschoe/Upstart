/**
 * The chat channel's trust boundary, each case a rule from
 * `goals/multiplayer-gameplay/06-polish-and-scale.md` Step 1 that fails when the rule is
 * commented out of `relay.ts`: markup survives as literal text (bounding is not escaping),
 * over-length lines die, the chat rate limit drops with a targeted refusal, and the
 * broadcast text is the *sanitised* text, not what arrived.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { NET_CHAT_RATE_LIMIT, isChatEvent, isChatRefusedEvent } from '@grandfun/shared';
import type { ChatEvent, GameEventEnvelope } from '@grandfun/shared';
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
