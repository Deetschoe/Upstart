import type { RelayClient, RelayErrorListener } from '@upstart/net';
import { ROOM_CLOSE } from '@upstart/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openFriendConnection, type Apart } from './friend-connection.js';

/** Only what the connection touches. */
function fakeClient() {
  const listeners: RelayErrorListener[] = [];
  const client = {
    close: vi.fn(),
    onError: (listener: RelayErrorListener) => void listeners.push(listener),
  };
  return {
    client: client as unknown as RelayClient,
    close: client.close,
    drop(code: number): void {
      for (const listener of listeners) listener('gone', code);
    },
  };
}

const refusal = (code: number): Error => Object.assign(new Error('no'), { code });

function harness(connect: () => Promise<RelayClient>) {
  const said: Apart[] = [];
  const clients: RelayClient[] = [];
  const asked = vi.fn(connect);
  const connection = openFriendConnection({
    connect: asked,
    onClient: (client) => clients.push(client),
    onApart: (why) => said.push(why),
    random: () => 0.5,
  });
  return { connection, said, clients, asked };
}

const minutes = (count: number): Promise<unknown> => vi.advanceTimersByTimeAsync(count * 60_000);

describe('a connection to friends', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('says once that nobody answers, and asks ever less often', async () => {
    const { said, asked } = harness(() => Promise.reject(new Error('unreachable')));
    await minutes(60);
    expect(said).toEqual(['lost']);
    expect(asked.mock.calls.length).toBeGreaterThan(20);
    expect(asked.mock.calls.length).toBeLessThan(40);
  });

  it('comes back by itself, and says so again if it is lost again', async () => {
    const first = fakeClient();
    const second = fakeClient();
    const answers = [first.client, second.client];
    const { said, clients } = harness(() => {
      const next = answers.shift();
      return next === undefined ? Promise.reject(new Error('no')) : Promise.resolve(next);
    });
    await vi.advanceTimersByTimeAsync(0);
    first.drop(1006);
    await vi.advanceTimersByTimeAsync(1100);
    expect(clients).toEqual([first.client, second.client]);
    second.drop(1006);
    expect(said).toEqual(['lost', 'lost']);
  });

  it('waits for a place in a full room', async () => {
    const { said, asked } = harness(() => Promise.reject(refusal(ROOM_CLOSE.full)));
    await minutes(2);
    expect(said).toEqual(['full']);
    expect(asked).toHaveBeenCalledTimes(5);
  });

  it.each([
    [ROOM_CLOSE.linkClosed, 'closed'],
    [ROOM_CLOSE.replaced, 'elsewhere'],
    [ROOM_CLOSE.outOfDate, 'old'],
    [ROOM_CLOSE.badJoin, 'old'],
  ] as const)('does not ask twice after %i', async (code, why) => {
    const { said, asked } = harness(() => Promise.reject(refusal(code)));
    await minutes(10);
    expect(said).toEqual([why]);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('does not wait once somebody asks for it', async () => {
    const { connection, asked } = harness(() => Promise.reject(new Error('no')));
    await minutes(20);
    const before = asked.mock.calls.length;
    connection.hurry();
    expect(asked).toHaveBeenCalledTimes(before + 1);
    // Already on its way.
    connection.hurry();
    expect(asked).toHaveBeenCalledTimes(before + 1);
  });

  it('closes a socket that opened after everybody went home', async () => {
    const late = fakeClient();
    const { connection, clients } = harness(() => Promise.resolve(late.client));
    connection.dispose();
    await vi.advanceTimersByTimeAsync(0);
    expect(late.close).toHaveBeenCalled();
    expect(clients).toEqual([]);
  });
});
