import { describe, expect, it, vi } from 'vitest';

import { createPictureQuality } from '../ui/picture-quality.js';
import { createAdaptiveQuality } from './adaptive-quality.js';

function setUp() {
  let ratio = 2;
  const renderer = {
    getPixelRatio: () => ratio,
    setPixelRatio: (next: number) => {
      ratio = next;
    },
  };
  const settings = createPictureQuality(null);
  const redraw = vi.fn();
  return { renderer, settings, redraw };
}

const SLOW_S = 0.03;

describe('createAdaptiveQuality', () => {
  it('does not judge the frames drawn while the world loads', () => {
    const parts = setUp();
    const quality = createAdaptiveQuality(parts);
    for (let i = 0; i < 1000; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.renderer.getPixelRatio()).toBe(2);

    quality.start();
    for (let i = 0; i < 1000 && parts.renderer.getPixelRatio() === 2; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.renderer.getPixelRatio()).toBeLessThan(2);
    expect(parts.redraw).not.toHaveBeenCalled();
  });

  it('obeys the menu with no frame running, and draws over the canvas it cleared', () => {
    const parts = setUp();
    const quality = createAdaptiveQuality(parts);
    parts.settings.setMode('fast');
    expect(parts.renderer.getPixelRatio()).toBe(1);
    expect(parts.redraw).toHaveBeenCalledTimes(1);
    parts.settings.setMode('sharp');
    quality.start();
    for (let i = 0; i < 1000; i++) {
      quality.frame(SLOW_S);
    }
    expect(parts.renderer.getPixelRatio()).toBe(2);

    quality.dispose();
    parts.settings.setMode('fast');
    expect(parts.renderer.getPixelRatio()).toBe(2);
  });

  it('starts at the stored choice', () => {
    const parts = setUp();
    parts.settings.setMode('fast');
    createAdaptiveQuality(parts);
    expect(parts.renderer.getPixelRatio()).toBe(1);
  });
});
