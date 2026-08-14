/**
 * The identity every edit is stamped with.
 *
 * An `EditDelta` carries four fields the command itself has no opinion about — `deltaId`,
 * `author`, `ts` and `baseBakeRevision`. They are facts about *the session*, not about the
 * operation, so they live here and are applied once, when a command is executed.
 *
 * ## Why the clock is monotonic
 *
 * Composition orders deltas by `(ts, deltaId)` via `sortDeltas`. If the wall clock stepped
 * backwards mid-session — an NTP correction is enough — a later edit would sort *before*
 * the edit it was meant to override, and the composed tile would show the older state.
 * `now()` therefore never returns less than the previous call. The cost is a few
 * milliseconds of skew after a clock correction; the alternative is silently reordered
 * edits, which nothing downstream can detect.
 *
 * ## Why sequence numbers are zero padded
 *
 * `compareDeltas` breaks a timestamp tie with a *string* comparison on `deltaId`. Two
 * edits inside one millisecond is normal for a drag that ends on a keypress, so the
 * tiebreak has to agree with mint order: `...0000010` must sort after `...0000009`, which
 * an unpadded `10` and `9` do not.
 */

import type { AuthorId, SourceFeatureId } from '@grandfun/shared';
import { isAuthorId, sourceFeatureId } from '@grandfun/shared';

/** 8 digits is 100 million edits in one session — far past any plausible sitting. */
const SEQUENCE_DIGITS = 8;

/** Colons separate the namespace, so a session id may not contain one. */
const SESSION_ID_PATTERN = /^[A-Za-z0-9._-]+$/;

export interface EditSessionOptions {
  /**
   * Distinguishes two editors working the same tile in the same millisecond. Use
   * {@link randomSessionId} unless you need determinism, which tests do.
   */
  readonly sessionId: string;
  readonly author: AuthorId;
  /** The tile bake revision every delta from this session is authored against. */
  readonly baseBakeRevision: number;
  /** Injected so tests do not depend on the wall clock. Defaults to `Date.now`. */
  readonly clock?: () => number;
}

export interface EditSession {
  readonly sessionId: string;
  readonly author: AuthorId;
  readonly baseBakeRevision: number;
  /** Epoch milliseconds, integral and non-decreasing across calls. */
  now(): number;
  /** Unique within the tile, and lexicographically ordered by mint order. */
  nextDeltaId(): string;
  /** A `grandfun:` id for an object that has no upstream counterpart. */
  nextFeatureId(): SourceFeatureId;
}

/**
 * 8 random bytes as hex.
 *
 * `crypto.getRandomValues` rather than `crypto.randomUUID`, because the latter is
 * unavailable in an insecure context and the editor has to survive being opened over
 * plain HTTP on a LAN address during a playtest.
 */
export function randomSessionId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

export function createEditSession(options: EditSessionOptions): EditSession {
  const { sessionId, author, baseBakeRevision } = options;
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    throw new RangeError(
      `Session id must match ${String(SESSION_ID_PATTERN)}, received "${sessionId}"`,
    );
  }
  if (!isAuthorId(author)) {
    throw new RangeError(`Malformed author id: "${author}"`);
  }
  if (!Number.isInteger(baseBakeRevision) || baseBakeRevision < 0) {
    throw new RangeError(
      `Base bake revision must be a non-negative integer, received ${baseBakeRevision}`,
    );
  }

  const clock = options.clock ?? Date.now;
  let lastTs = 0;
  let deltaSequence = 0;
  let featureSequence = 0;

  const pad = (value: number): string => String(value).padStart(SEQUENCE_DIGITS, '0');

  return {
    sessionId,
    author,
    baseBakeRevision,

    now(): number {
      // Floored because `isEditDelta` requires an integral `ts`, and an injected clock is
      // under no obligation to supply one.
      const reading = Math.floor(clock());
      lastTs = reading > lastTs ? reading : lastTs;
      return lastTs;
    },

    nextDeltaId(): string {
      deltaSequence += 1;
      return `${sessionId}.${pad(deltaSequence)}`;
    },

    nextFeatureId(): SourceFeatureId {
      featureSequence += 1;
      return sourceFeatureId('grandfun', `${sessionId}/${pad(featureSequence)}`);
    },
  };
}
