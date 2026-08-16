/**
 * The expression frame codec — the second binary frame type on the relay socket.
 *
 * Derived from `NET_EXPRESSION_LAYOUT` the same way `codec.ts` derives from
 * `NET_SNAPSHOT_LAYOUT`: no offset written down twice, little-endian, never JSON. The
 * frame is 11 bytes — a length the snapshot path can never produce — plus a leading type
 * byte so it stays self-describing if a future frame type shares the length. The full
 * framing decision is documented in `@grandfun/shared/src/net-expression.ts`.
 */

import type { ExpressionFrame, ExpressionValues } from '@grandfun/shared';
import {
  NET_EXPRESSION_BYTE_LENGTH,
  NET_EXPRESSION_CHANGE_THRESHOLD,
  NET_EXPRESSION_CHANNELS,
  NET_EXPRESSION_FRAME_TYPE,
} from '@grandfun/shared';

/** After the type byte and the uint16 player id. Derived offsets, same as the layout. */
const CHANNELS_OFFSET = 3;
const PLAYER_ID_OFFSET = 1;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Emotion channels are 0..1 scaled onto 0..255. The two look axes are -1..1 centred on
 * 128, so a straight-ahead gaze survives the round trip as exactly 0.
 */
function toWire(channel: (typeof NET_EXPRESSION_CHANNELS)[number], value: number): number {
  if (channel === 'lookX' || channel === 'lookY') {
    return Math.round(Math.min(1, Math.max(-1, value)) * 127 + 128);
  }
  return Math.round(clamp01(value) * 255);
}

function fromWire(channel: (typeof NET_EXPRESSION_CHANNELS)[number], wire: number): number {
  if (channel === 'lookX' || channel === 'lookY') {
    return Math.min(1, Math.max(-1, (wire - 128) / 127));
  }
  return wire / 255;
}

/** Encodes one frame into a fresh buffer of exactly `NET_EXPRESSION_BYTE_LENGTH` bytes. */
export function encodeExpressionFrame(playerId: number, values: ExpressionValues): ArrayBuffer {
  const buffer = new ArrayBuffer(NET_EXPRESSION_BYTE_LENGTH);
  const view = new DataView(buffer);
  view.setUint8(0, NET_EXPRESSION_FRAME_TYPE);
  view.setUint16(PLAYER_ID_OFFSET, Math.min(0xffff, Math.max(0, Math.round(playerId))), true);
  NET_EXPRESSION_CHANNELS.forEach((channel, index) => {
    view.setUint8(CHANNELS_OFFSET + index, toWire(channel, values[channel]));
  });
  return buffer;
}

/**
 * Returns `null` for anything that is not exactly one well-formed expression frame.
 * Runs on socket bytes before anything has vetted them, so it never throws.
 */
export function decodeExpressionFrame(buffer: ArrayBuffer): ExpressionFrame | null {
  if (buffer.byteLength !== NET_EXPRESSION_BYTE_LENGTH) return null;
  const view = new DataView(buffer);
  if (view.getUint8(0) !== NET_EXPRESSION_FRAME_TYPE) return null;

  const values: Record<string, number> = {};
  NET_EXPRESSION_CHANNELS.forEach((channel, index) => {
    values[channel] = fromWire(channel, view.getUint8(CHANNELS_OFFSET + index));
  });
  return {
    playerId: view.getUint16(PLAYER_ID_OFFSET, true),
    values: values as ExpressionValues,
  };
}

/**
 * The change gate: send only when some channel moved by more than the threshold since
 * the last send. Pure, so the 1 Hz keepalive stays the caller's decision — the caller
 * owns the clock, exactly as `RelayClient.maybeSend` leaves cadence to the frame loop.
 */
export function expressionChanged(
  previous: ExpressionValues | null,
  next: ExpressionValues,
): boolean {
  if (previous === null) return true;
  return NET_EXPRESSION_CHANNELS.some(
    (channel) => Math.abs(next[channel] - previous[channel]) > NET_EXPRESSION_CHANGE_THRESHOLD,
  );
}
