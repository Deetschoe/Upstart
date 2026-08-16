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
 * survives reconnection: a schema mismatch (4001) or a rejected name (4002) never retries,
 * because reloading or renaming is the fix and a retry loop against either is a busy-wait.
 * A full instance (4003) retries — patience is the fix there — and so do the transport
 * deaths (1001, 1006, 1011) a home connection produces for reasons nobody ever diagnoses.
 */

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';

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
      return 'This instance is full.';
    case 4029:
      return 'The relay asked us to slow down.';
    default:
      return 'Connection lost.';
  }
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

export interface RelayConnectionOptions {
  readonly url: string;
  readonly name: string;
  /**
   * Called with each successfully connected client — on first connect and after every
   * rejoin. The `playerId` may differ between calls (ids are reused), so wire every
   * listener fresh each time and never cache an id across calls.
   */
  readonly onClient: (client: RelayClient) => void;
  /**
   * Called whenever the connection is down: on a drop, on a refused handshake, and on
   * every countdown tick while waiting to retry. `text` is prose for the notice line;
   * `retrying` distinguishes "healing itself" from "playing solo until you act".
   */
  readonly onDown: (text: string, retrying: boolean) => void;
}

export interface RelayConnection {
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

  const scheduleRetry = (notice: string): void => {
    if (disposed || retryTimer !== null) return;
    const delayMs = retryDelayMs;
    retryDelayMs = Math.min(retryDelayMs * 2, RETRY_MAX_MS);
    const retryAtMs = Date.now() + delayMs;
    retryTimer = setTimeout(() => {
      clearTimers();
      options.onDown(`${notice} Reconnecting…`, true);
      connect();
    }, delayMs);
    // The banner counts down, so a 30-second wait reads as a plan rather than a hang.
    const tick = (): void => {
      const secondsLeft = Math.max(1, Math.round((retryAtMs - Date.now()) / 1000));
      options.onDown(`${notice} Reconnecting in ${String(secondsLeft)} s…`, true);
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  };

  const connect = (): void => {
    connectRelay({ url: options.url, name: options.name })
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
          const notice = closeNotice(reason, code);
          if (isRetryableClose(code)) {
            scheduleRetry(notice);
          } else {
            options.onDown(notice, false);
          }
        });

        options.onClient(connected);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        const reason = error instanceof Error ? error.message : 'the relay is unreachable';
        if (UNRETRYABLE_REFUSAL.test(reason)) {
          // A handshake rejection is an answer, not an outage — retrying would only re-ask.
          options.onDown(reason, false);
          return;
        }
        scheduleRetry(reason);
      });
  };
  connect();

  return {
    dispose(): void {
      disposed = true;
      clearTimers();
      client?.close();
      client = null;
    },
  };
}
