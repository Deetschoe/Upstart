/**
 * Staying in a room of friends, or giving up on it.
 *
 * Nothing here ever stops the game: without a connection it is the same city with nobody else in
 * it. So the only questions are whether trying again can help, and how often. A relay that has
 * used up its day answers nothing for hours, which is why the waits grow to minutes.
 *
 * Free of the page, so that a test can drive it with a clock and no socket.
 */

import type { RelayClient } from '@upstart/net';
import { ROOM_CLOSE } from '@upstart/shared';

/** Why nobody is there. The first two mend themselves, the others do not. */
export type Apart = 'lost' | 'full' | 'closed' | 'elsewhere' | 'old';

const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 120_000;
const FULL_WAIT_MS = 30_000;

const FOR_GOOD: ReadonlyMap<number, Apart> = new Map([
  [ROOM_CLOSE.linkClosed, 'closed'],
  [ROOM_CLOSE.replaced, 'elsewhere'],
  [ROOM_CLOSE.badJoin, 'old'],
  [ROOM_CLOSE.outOfDate, 'old'],
  // The Mission's words for the same, from a relay that is older than rooms are.
  [4001, 'old'],
]);

export function whyApart(code: number | null): Apart {
  if (code === ROOM_CLOSE.full) return 'full';
  return (code === null ? undefined : FOR_GOOD.get(code)) ?? 'lost';
}

export interface FriendConnectionOptions {
  /** Opens one socket. Rejects with something that has a `code` where the room said no. */
  readonly connect: () => Promise<RelayClient>;
  readonly onClient: (client: RelayClient) => void;
  /** Once for every connection that was lost, and once for a first one that never came. */
  readonly onApart: (why: Apart) => void;
  /** 0..1. Eight friends whose relay restarted should not all come back in one moment. */
  readonly random?: () => number;
}

export interface FriendConnection {
  /** The network is back, or the player looks again: do not wait any longer. */
  hurry(): void;
  dispose(): void;
}

function codeOf(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  return typeof error.code === 'number' ? error.code : null;
}

export function openFriendConnection(options: FriendConnectionOptions): FriendConnection {
  const { connect, onClient, onApart, random = Math.random } = options;
  let client: RelayClient | null = null;
  let isDone = false;
  let waitMs = FIRST_WAIT_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** What was said last, so that an hour without a relay is one line and not thirty. */
  let said: Apart | null = null;

  function apart(code: number | null): void {
    client = null;
    const why = whyApart(code);
    if (why !== said) onApart(why);
    said = why;
    if (why !== 'lost' && why !== 'full') {
      isDone = true;
      return;
    }
    const nextMs = why === 'full' ? FULL_WAIT_MS : waitMs;
    if (why === 'lost') waitMs = Math.min(waitMs * 2, LONGEST_WAIT_MS);
    timer = setTimeout(attempt, nextMs * (0.75 + random() * 0.5));
  }

  function attempt(): void {
    timer = null;
    connect().then(
      (connected) => {
        if (isDone) {
          connected.close();
          return;
        }
        client = connected;
        waitMs = FIRST_WAIT_MS;
        said = null;
        connected.onError((_reason, code) => {
          if (!isDone && client === connected) apart(code);
        });
        onClient(connected);
      },
      (error: unknown) => {
        if (!isDone) apart(codeOf(error));
      },
    );
  }
  attempt();

  return {
    hurry(): void {
      if (timer === null) return;
      clearTimeout(timer);
      attempt();
    },
    dispose(): void {
      isDone = true;
      if (timer !== null) clearTimeout(timer);
      client?.close();
      client = null;
    },
  };
}
