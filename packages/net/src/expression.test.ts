import { describe, expect, it } from 'vitest';
import type { ExpressionValues } from '@grandfun/shared';
import {
  NET_EXPRESSION_BYTE_LENGTH,
  NET_EXPRESSION_CHANGE_THRESHOLD,
  NET_EXPRESSION_CHANNELS,
  NEUTRAL_EXPRESSION,
} from '@grandfun/shared';
import {
  decodeExpressionFrame,
  encodeExpressionFrame,
  expressionChanged,
} from './expression.js';

function values(overrides: Partial<ExpressionValues>): ExpressionValues {
  return { ...NEUTRAL_EXPRESSION, ...overrides };
}

describe('expression codec', () => {
  it('round-trips every channel within 1/255', () => {
    const input = values({
      happy: 0.8,
      angry: 0.1,
      sad: 0.02,
      surprised: 0.55,
      relaxed: 0.3,
      blink: 1,
      lookX: -0.6,
      lookY: 0.25,
    });
    const frame = encodeExpressionFrame(7, input);
    expect(frame.byteLength).toBe(NET_EXPRESSION_BYTE_LENGTH);

    const decoded = decodeExpressionFrame(frame);
    expect(decoded).not.toBeNull();
    expect(decoded?.playerId).toBe(7);
    for (const channel of NET_EXPRESSION_CHANNELS) {
      expect(Math.abs((decoded?.values[channel] ?? 99) - input[channel])).toBeLessThanOrEqual(
        1 / 127,
      );
    }
  });

  it('keeps a centred gaze exactly centred through the round trip', () => {
    const decoded = decodeExpressionFrame(encodeExpressionFrame(1, NEUTRAL_EXPRESSION));
    expect(decoded?.values.lookX).toBe(0);
    expect(decoded?.values.lookY).toBe(0);
  });

  it('clamps out-of-range inputs rather than wrapping them', () => {
    const decoded = decodeExpressionFrame(
      encodeExpressionFrame(1, values({ happy: 7, lookX: -42 })),
    );
    expect(decoded?.values.happy).toBe(1);
    expect(decoded?.values.lookX).toBe(-1);
  });

  it('rejects the wrong length and the wrong type byte, and never throws on garbage', () => {
    expect(decodeExpressionFrame(new ArrayBuffer(NET_EXPRESSION_BYTE_LENGTH - 1))).toBeNull();
    expect(decodeExpressionFrame(new ArrayBuffer(30))).toBeNull();

    const wrongType = encodeExpressionFrame(1, NEUTRAL_EXPRESSION);
    new DataView(wrongType).setUint8(0, 0x00);
    expect(decodeExpressionFrame(wrongType)).toBeNull();
  });
});

describe('expressionChanged', () => {
  it('always sends the first frame', () => {
    expect(expressionChanged(null, NEUTRAL_EXPRESSION)).toBe(true);
  });

  it('suppresses an identical second frame', () => {
    expect(expressionChanged(NEUTRAL_EXPRESSION, { ...NEUTRAL_EXPRESSION })).toBe(false);
  });

  it('suppresses a sub-threshold wiggle and passes a real change', () => {
    const below = values({ happy: NET_EXPRESSION_CHANGE_THRESHOLD * 0.9 });
    const above = values({ happy: 10 / 255 });
    expect(expressionChanged(NEUTRAL_EXPRESSION, below)).toBe(false);
    expect(expressionChanged(NEUTRAL_EXPRESSION, above)).toBe(true);
  });
});
