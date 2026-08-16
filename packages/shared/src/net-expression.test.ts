import { describe, expect, it } from 'vitest';
import {
  NET_EXPRESSION_BYTE_LENGTH,
  NET_EXPRESSION_CHANNELS,
  NET_EXPRESSION_FRAME_TYPE,
  NET_EXPRESSION_LAYOUT,
  NEUTRAL_EXPRESSION,
} from './net-expression.js';
import { NET_SNAPSHOT_BYTE_LENGTH } from './net.js';

describe('NET_EXPRESSION_LAYOUT', () => {
  it('derives the documented 11 bytes rather than asserting them by hand', () => {
    expect(NET_EXPRESSION_BYTE_LENGTH).toBe(11);
  });

  it('starts with the frame type byte, then the player id, then the eight channels', () => {
    expect(NET_EXPRESSION_LAYOUT[0]).toEqual({ name: 'frameType', type: 'uint8', scale: 1 });
    expect(NET_EXPRESSION_LAYOUT[1]).toEqual({ name: 'playerId', type: 'uint16', scale: 1 });
    expect(NET_EXPRESSION_LAYOUT.slice(2).map((field) => field.name)).toEqual([
      ...NET_EXPRESSION_CHANNELS,
    ]);
  });

  it('can never be confused with a movement snapshot or an instance frame by length', () => {
    // Client → server: a snapshot is 30 bytes. Server → client: an instance frame is
    // 10 + 30n bytes. Eleven is neither, which is the whole framing decision.
    expect(NET_EXPRESSION_BYTE_LENGTH).not.toBe(NET_SNAPSHOT_BYTE_LENGTH);
    expect((NET_EXPRESSION_BYTE_LENGTH - 10) % NET_SNAPSHOT_BYTE_LENGTH).not.toBe(0);
  });

  it('keeps the frame type outside the uint8 range snapshots start with a playerId in', () => {
    expect(NET_EXPRESSION_FRAME_TYPE).toBeGreaterThan(0xdf);
    expect(NET_EXPRESSION_FRAME_TYPE).toBeLessThanOrEqual(0xff);
  });
});

describe('NEUTRAL_EXPRESSION', () => {
  it('is a resting face: relaxed dominant, gaze centred, eyes open', () => {
    expect(NEUTRAL_EXPRESSION.relaxed).toBe(1);
    expect(NEUTRAL_EXPRESSION.blink).toBe(0);
    expect(NEUTRAL_EXPRESSION.lookX).toBe(0);
    expect(NEUTRAL_EXPRESSION.lookY).toBe(0);
  });

  it('covers every channel in the layout', () => {
    for (const channel of NET_EXPRESSION_CHANNELS) {
      expect(NEUTRAL_EXPRESSION[channel]).toBeTypeOf('number');
    }
  });
});
