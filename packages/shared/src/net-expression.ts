/**
 * The expression frame: a face on the wire, in eleven bytes.
 *
 * Face tracking (goals/avatars/02) maps 52 local blendshape coefficients down to the
 * eight channels below; only those eight ever leave the machine. Emotion channels are
 * 0..1 scaled to a uint8; the two look axes are signed, centred on 128. Full budget math
 * is in the goal document: 30 players × 10 Hz × 11 bytes ≈ 3.3 KB/s per instance worst
 * case, against movement's 13.5 KB/s, and the change gate keeps the typical case far
 * below that.
 *
 * ## The framing decision, made in the open (goal 02 Step 8)
 *
 * Expression is a second binary frame type on the same socket, at its own rate — not a
 * field appended to `NET_SNAPSHOT_LAYOUT`, which would pay 15 Hz for a face that changes
 * at 2 Hz. The existing protocol carries no frame-type byte, so discrimination is by
 * **length plus a leading type byte**, chosen so no legal frame is ambiguous:
 *
 *   - client → server: a movement snapshot is exactly `NET_SNAPSHOT_BYTE_LENGTH` (30)
 *     bytes; an expression frame is exactly {@link NET_EXPRESSION_BYTE_LENGTH} (11).
 *   - server → client: an instance frame is `10 + 30 × playerCount` bytes (10, 40, 70…);
 *     an expression frame is 11, which that arithmetic can never produce.
 *
 * The type byte ({@link NET_EXPRESSION_FRAME_TYPE}) makes the frame self-describing for
 * any future frame type that happens to share a length. **`NET_SCHEMA_VERSION` stays 1**
 * (decided 2026-08-16): the addition is purely additive — a version-1 peer that predates
 * this file drops an 11-byte frame on the floor (`decodeInstanceFrame` returns `null`,
 * the relay ignores non-30-byte binary), and nothing existing changes meaning.
 */

import type { NetFieldSpec } from './net.js';
import type { PlayerId } from './net.js';

/**
 * The eight channels, in wire order. The five emotions and `blink` are 0..1; `lookX`
 * and `lookY` are -1..1 (left/down negative). Mouth is deliberately absent: a peer's
 * mouth is driven by that peer's incoming voice audio on the receiving client, which is
 * zero bytes and in sync with the sound by construction (goal 02 decision record).
 */
export const NET_EXPRESSION_CHANNELS = [
  'happy',
  'angry',
  'sad',
  'surprised',
  'relaxed',
  'blink',
  'lookX',
  'lookY',
] as const;
export type ExpressionChannel = (typeof NET_EXPRESSION_CHANNELS)[number];

/** Channel values keyed by name. The codec reads them in {@link NET_EXPRESSION_CHANNELS} order. */
export type ExpressionValues = Readonly<Record<ExpressionChannel, number>>;

/** Every channel at rest: neutral face, centred gaze. What a new arrival shows until a frame lands. */
export const NEUTRAL_EXPRESSION: ExpressionValues = Object.freeze({
  happy: 0,
  angry: 0,
  sad: 0,
  surprised: 0,
  relaxed: 1,
  blink: 0,
  lookX: 0,
  lookY: 0,
});

/** Leading byte of every expression frame. 0xE0 for "expression"; snapshots have no type byte. */
export const NET_EXPRESSION_FRAME_TYPE = 0xe0;

/**
 * The canonical expression frame layout, little-endian, no padding — the same derived
 * style as `NET_SNAPSHOT_LAYOUT`, and the codec in `@grandfun/net` must read this array
 * rather than hard-coding offsets.
 */
export const NET_EXPRESSION_LAYOUT: readonly NetFieldSpec[] = Object.freeze([
  { name: 'frameType', type: 'uint8', scale: 1 },
  { name: 'playerId', type: 'uint16', scale: 1 },
  ...NET_EXPRESSION_CHANNELS.map((name) => ({ name, type: 'uint8', scale: 1 }) as const),
] as const satisfies readonly NetFieldSpec[]);

const WIRE_TYPE_BYTES: Readonly<Record<NetFieldSpec['type'], number>> = Object.freeze({
  uint8: 1,
  uint16: 2,
  int16: 2,
  int32: 4,
});

/** Derived, never hand-maintained. Evaluates to 11. */
export const NET_EXPRESSION_BYTE_LENGTH: number = NET_EXPRESSION_LAYOUT.reduce(
  (total, field) => total + WIRE_TYPE_BYTES[field.type],
  0,
);

/** Sends per second when the face is actually moving. A face does not change at 15 Hz. */
export const NET_EXPRESSION_RATE_HZ = 10;

/**
 * A frame is sent only when some channel moved by more than this since the last send —
 * with a 1 Hz keepalive so a newly-arrived player is not looking at a blank face.
 * 8/255 ≈ 0.031: below the dead zone the tracker already applies, so a still face
 * transmits at the keepalive rate and nothing else.
 */
export const NET_EXPRESSION_CHANGE_THRESHOLD = 8 / 255;

export const NET_EXPRESSION_KEEPALIVE_MS = 1000;

/** One decoded expression frame, as handed to the renderer. */
export interface ExpressionFrame {
  readonly playerId: PlayerId;
  readonly values: ExpressionValues;
}
