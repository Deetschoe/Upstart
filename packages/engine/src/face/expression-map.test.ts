import { describe, expect, it } from 'vitest';
import { NET_EXPRESSION_CHANNELS, NEUTRAL_EXPRESSION } from '@grandfun/shared';
import { mapBlendshapes, smoothExpression } from './expression-map.js';

const scores = (entries: Record<string, number>): ReadonlyMap<string, number> =>
  new Map(Object.entries(entries));

describe('mapBlendshapes', () => {
  it('maps an all-zero input to a neutral face with relaxed dominant', () => {
    const face = mapBlendshapes(scores({}));
    expect(face.relaxed).toBe(1);
    expect(face.happy).toBe(0);
    expect(face.sad).toBe(0);
    expect(face.angry).toBe(0);
    expect(face.surprised).toBe(0);
    expect(face.blink).toBe(0);
    expect(face.lookX).toBe(0);
    expect(face.lookY).toBe(0);
  });

  it('maps a full smile to happy near 1 and sad near 0', () => {
    const face = mapBlendshapes(
      scores({ mouthSmileLeft: 0.9, mouthSmileRight: 0.9, cheekSquintLeft: 0.5 }),
    );
    expect(face.happy).toBeGreaterThan(0.9);
    expect(face.sad).toBe(0);
    expect(face.relaxed).toBeLessThan(0.1);
  });

  it('maps a full blink to blink near 1, unshaped', () => {
    const face = mapBlendshapes(scores({ eyeBlinkLeft: 1, eyeBlinkRight: 1 }));
    expect(face.blink).toBe(1);
  });

  it('suppresses sub-dead-zone jitter entirely, so a still face is still', () => {
    const face = mapBlendshapes(
      scores({ mouthSmileLeft: 0.1, mouthSmileRight: 0.1, browDownLeft: 0.12 }),
    );
    expect(face.happy).toBe(0);
    expect(face.angry).toBe(0);
  });

  it('keeps a centred gaze at the centre value', () => {
    const face = mapBlendshapes(scores({ eyeLookOutLeft: 0.3, eyeLookInLeft: 0.3 }));
    expect(face.lookX).toBe(0);
    expect(face.lookY).toBe(0);
  });

  it('signs the look axes', () => {
    expect(mapBlendshapes(scores({ eyeLookOutLeft: 0.8 })).lookX).toBeGreaterThan(0);
    expect(mapBlendshapes(scores({ eyeLookInLeft: 0.8 })).lookX).toBeLessThan(0);
    expect(mapBlendshapes(scores({ eyeLookDownLeft: 0.8 })).lookY).toBeLessThan(0);
  });

  it('emits only finite, in-range values whatever arrives', () => {
    const face = mapBlendshapes(
      scores({ mouthSmileLeft: 99, browInnerUp: -5, eyeLookUpLeft: 1000 }),
    );
    for (const channel of NET_EXPRESSION_CHANNELS) {
      expect(Number.isFinite(face[channel])).toBe(true);
      expect(face[channel]).toBeGreaterThanOrEqual(-1);
      expect(face[channel]).toBeLessThanOrEqual(1);
    }
  });
});

describe('smoothExpression', () => {
  it('moves toward the target without overshooting', () => {
    const target = { ...NEUTRAL_EXPRESSION, happy: 1, relaxed: 0 };
    const step = smoothExpression(NEUTRAL_EXPRESSION, target, 1 / 60);
    expect(step.happy).toBeGreaterThan(0);
    expect(step.happy).toBeLessThan(1);
    let current = NEUTRAL_EXPRESSION;
    for (let index = 0; index < 120; index += 1) {
      current = smoothExpression(current, target, 1 / 60);
    }
    expect(current.happy).toBeGreaterThan(0.95);
    expect(current.happy).toBeLessThanOrEqual(1);
  });

  it('is inert at zero delta', () => {
    const target = { ...NEUTRAL_EXPRESSION, happy: 1 };
    expect(smoothExpression(NEUTRAL_EXPRESSION, target, 0).happy).toBe(0);
  });
});
