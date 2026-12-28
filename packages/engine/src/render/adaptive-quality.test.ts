import { describe, expect, it, vi } from 'vitest';

import { createPictureQuality } from '../ui/picture-quality.js';
import { createAdaptiveQuality } from './adaptive-quality.js';

function setUp() {
  let ratio = 2;
  const picture = {
    getPixelRatio: () => ratio,
    setPixelRatio: (next: number) => {
      ratio = next;
    },
  };
  const settings = createPictureQuality(null);
  const redraw = vi.fn();
  return { picture, settings, redraw };
}

const SLOW_S = 0.03;

describe('createAdaptiveQuality', () => {
  it('does not judge the frames drawn while the world loads', () => {
    const parts = setUp();
    const quality = createAdaptiveQuality(parts);
    for (let i = 0; i < 1000; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.picture.getPixelRatio()).toBe(2);

    quality.start();
    for (let i = 0; i < 1000 && parts.picture.getPixelRatio() === 2; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.picture.getPixelRatio()).toBeLessThan(2);
    expect(parts.redraw).not.toHaveBeenCalled();
  });

  it('obeys the menu with no frame running, and draws what it changed', () => {
    const parts = setUp();
    const quality = createAdaptiveQuality(parts);
    parts.settings.setMode('fast');
    expect(parts.picture.getPixelRatio()).toBe(1);
    expect(parts.redraw).toHaveBeenCalledTimes(1);
    parts.settings.setMode('sharp');
    quality.start();
    for (let i = 0; i < 1000; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.picture.getPixelRatio()).toBe(2);

    quality.dispose();
    parts.settings.setMode('fast');
    expect(parts.picture.getPixelRatio()).toBe(2);
  });

  it('turns the effects off last, and gives them back first', () => {
    const effects = { enabled: true };
    const parts = { ...setUp(), effects };
    const quality = createAdaptiveQuality(parts);
    quality.start();
    let softest = 2;
    for (let i = 0; i < 2000 && effects.enabled; i++) {
      softest = parts.picture.getPixelRatio();
      quality.frame(SLOW_S - i * 0.00001);
    }
    expect(effects.enabled).toBe(false);
    expect(softest).toBe(1);
    for (let i = 0; i < 1500 && !effects.enabled; i++) quality.frame(1 / 60);
    expect(effects.enabled).toBe(true);
    expect(parts.picture.getPixelRatio()).toBe(1);

    parts.settings.setMode('fast');
    expect(effects.enabled).toBe(false);
    parts.settings.setMode('sharp');
    expect(effects.enabled).toBe(true);
  });

  it('gives up the parts of a look one by one before the picture gets softer', () => {
    const look = { parts: 3, spared: 0 };
    const effects: { enabled: boolean; look: typeof look | null } = { enabled: true, look };
    const parts = { ...setUp(), effects };
    const quality = createAdaptiveQuality(parts);
    quality.start();
    const seen = new Set<number>([0]);
    for (let i = 0; i < 2000 && parts.picture.getPixelRatio() === 2; i++) {
      quality.frame(SLOW_S - i * 0.00001);
      seen.add(look.spared);
    }
    expect([...seen]).toEqual([0, 1, 2, 3]);
    expect(effects.enabled).toBe(true);

    // Back in the other look there is nothing to spare, and the judging starts afresh.
    effects.look = null;
    quality.frame(1 / 60);
    expect(parts.picture.getPixelRatio()).toBe(2);
  });

  it('starts at the stored choice', () => {
    const parts = setUp();
    parts.settings.setMode('fast');
    createAdaptiveQuality(parts);
    expect(parts.picture.getPixelRatio()).toBe(1);
  });
});
