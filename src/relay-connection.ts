/**
 * The reconnect loop: one relay connection that heals itself.
 *
 * `RelayClient` is deliberately a single-connection object — its docblock says so, and
 * that is what keeps its tests simple — so the policy of *when to open another one* lives
 * here, in the shell. This module is DOM-free on purpose: `server/src/relay-reconnect.test.ts`
 * drives it headlessly against a real relay that gets killed and restarted, the same
 * inversion `relay-client.test.ts` already uses.
 *
 * The old client comment "a closed socket is an error, not a retry" was written to avoid
 * hiding schema mismatches behind a spinner. {@link isRetryableClose} is how that intent
 * survives reconnection: a schema mismatch (4001), a rejected name (4002) or an AFK close
 * (4008) never retries — reloading, renaming or *being there* is the fix, and
 * auto-reconnecting an AFK player would defeat the timeout's whole point. A full instance
 * (4003) retries — patience is the fix there, on a slow fixed cadence rather than the
 * doubling backoff, because a seat opens when a human leaves, not when a socket recovers —
 * and so do the transport deaths (1001, 1006, 1011) a home connection produces for
 * reasons nobody ever diagnoses.
 */

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { NET_INSTANCE_CAP } from '@grandfun/shared';
import type { AvatarAppearance } from '@grandfun/shared';

/** Close codes worth another attempt. Everything else is an answer, not an outage. */
const RETRYABLE_CLOSE_CODES: readonly number[] = Object.freeze([1001, 1006, 1011, 4003]);

export function isRetryableClose(code: number): boolean {
  return RETRYABLE_CLOSE_CODES.includes(code);
}

/**
 * One honest sentence per way the relay can drop a player. The relay's own `error` prose
 * always wins when present — it sends it immediately before closing, and it is more
 * specific than anything a code can reconstruct.
 */
export function closeNotice(reason: string, code: number): string {
  if (reason.length > 0) return reason;
  switch (code) {
    case 4001:
      return 'A new version is live — reload the page.';
    case 4002:
      return 'That name was rejected — pick another one.';
    case 4003:
      return instanceFullNotice();
    case 4008:
      return 'Disconnected for inactivity — reload to rejoin.';
    case 4029:
      return 'The relay asked us to slow down.';
    default:
      return 'Connection lost.';
  }
}

/** The Step 7 banner: the door, with the house number on it. */
export function instanceFullNotice(): string {
  return `This instance is full (${String(NET_INSTANCE_CAP)}/${String(NET_INSTANCE_CAP)}).`;
}

/** Doubling backoff: 1, 2, 4, 8… seconds, capped at 30. */
const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 30_000;

/**
 * Handshake refusals arrive as rejected promises carrying prose, not codes. These are the
 * unretryable ones — the same intent as {@link isRetryableClose}, matched on the relay's
 * own wording because that is all a failed handshake carries. "Full" is deliberately
 * absent: 4003 is retryable, and so is a relay that simply is not there.
 */
const UNRETRYABLE_REFUSAL = /out of date|name/i;

/** A full instance also refuses the handshake as prose; it gets the slow fixed cadence. */
const FULL_REFUSAL = /instance is full/i;

export interface RelayConnectionOptions {
  readonly url: string;
  readonly name: string;
  /** Sent once per join and echoed to everyone in the roster. Omitted → relay default. */
  readonly appearance?: AvatarAppearance;
  /**
   * Called with each successfully connected client — on first connect and after every
   * rejoin. The `playerId` may differ between calls (ids are reused), so wire every
   * listener fresh each time and never cache an id across calls.
   */
  readonly onClient: (client: RelayClient) => void;
  /**
   * Called whenever the connection is down: on a drop, on a refused handshake, and on
   * every countdown tick while waiting to retry. `text` is prose for the notice line;
   * `retrying` distinguishes "healing itself" from "playing solo until you act"; `code`
   * is the close code when there was one (`null` for a refused handshake), so the shell
   * can offer the right affordance — a reload for 4008, patience for 4003.
   */
  readonly onDown: (text: string, retrying: boolean, code: number | null) => void;
}

export interface RelayConnection {
  /**
   * Collapse a pending retry countdown into an attempt right now — the "try now"
   * affordance on the instance-full banner. A no-op while connected, disposed, or
   * already mid-attempt: there is nothing to hurry in any of those states.
   */
  retryNow(): void;
  /** Cancels any pending retry and closes the live client, if there is one. */
  dispose(): void;
}

export function openRelayConnection(options: RelayConnectionOptions): RelayConnection {
  let client: RelayClient | null = null;
  let disposed = false;
  let retryDelayMs = RETRY_BASE_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;

  const clearTimers = (): void => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  };

  /**
   * @param fixedDelayMs A cadence that replaces the doubling backoff for this wait —
   * the full-instance 30 s — without advancing it: transport trouble after a full spell
   * still starts its backoff from the bottom.
   */
  const scheduleRetry = (notice: string, code: number | null, fixedDelayMs?: number): void => {
    if (disposed || retryTimer !== null) return;
    const delayMs = fixedDelayMs ?? retryDelayMs;
    if (fixedDelayMs === undefined) {
      retryDelayMs = Math.min(retryDelayMs * 2, RETRY_MAX_MS);
    }
    const retryAtMs = Date.now() + delayMs;
    retryTimer = setTimeout(() => {
      clearTimers();
      options.onDown(`${notice} Reconnecting…`, true, code);
      connect();
    }, delayMs);
    // The banner counts down, so a 30-second wait reads as a plan rather than a hang.
    const tick = (): void => {
      const secondsLeft = Math.max(1, Math.round((retryAtMs - Date.now()) / 1000));
      options.onDown(`${notice} Reconnecting in ${String(secondsLeft)} s…`, true, code);
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  };

  const connect = (): void => {
    connectRelay({
      url: options.url,
      name: options.name,
      ...(options.appearance === undefined ? {} : { appearance: options.appearance }),
    })
      .then((connected) => {
        if (disposed) {
          connected.close();
          return;
        }
        client = connected;
        retryDelayMs = RETRY_BASE_MS;

        connected.onError((reason, code) => {
          // Never throws: the client calls this from a socket event, and an exception
          // there would take the frame loop's tab down with it.
          client = null;
          if (code === 4003) {
            // The one retry with a fixed cadence: 30/30 seats free up on human time.
            scheduleRetry(instanceFullNotice(), code, RETRY_MAX_MS);
            return;
          }
          const notice = closeNotice(reason, code);
          if (isRetryableClose(code)) {
            scheduleRetry(notice, code);
          } else {
            options.onDown(notice, false, code);
          }
        });

        options.onClient(connected);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        const reason = error instanceof Error ? error.message : 'the relay is unreachable';
        if (FULL_REFUSAL.test(reason)) {
          // A full instance closes before the ack, so it lands here as prose, not a code.
          scheduleRetry(instanceFullNotice(), 4003, RETRY_MAX_MS);
          return;
        }
        if (UNRETRYABLE_REFUSAL.test(reason)) {
          // A handshake rejection is an answer, not an outage — retrying would only re-ask.
          options.onDown(reason, false, null);
          return;
        }
        scheduleRetry(reason, null);
      });
  };
  connect();

  return {
    retryNow(): void {
      if (disposed || retryTimer === null) return;
      clearTimers();
      options.onDown('Reconnecting…', true, null);
      connect();
    },
    dispose(): void {
      disposed = true;
      clearTimers();
      client?.close();
      client = null;
    },
  };
}
