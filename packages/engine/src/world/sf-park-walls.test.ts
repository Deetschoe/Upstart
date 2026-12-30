import { BoxGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';

import { closeParkShops, isOffTheStreet, plainRoof } from './sf-park-walls.js';
import { ROOF_STEPS, paintOf } from './sf-surface.js';

/** Heights whose roofs come out as shops. */
const SHOPS = Array.from({ length: 200 }, (_, i) => 8 + i / ROOF_STEPS).filter(
  (top) => paintOf(Math.round(top * ROOF_STEPS), 8).isShop,
);

const house = (x: number, top: number): BufferGeometry =>
  new BoxGeometry(10, 10, 8).translate(x, 0, top - 4);

const topsAt = (geometry: BufferGeometry, x: number): number => {
  const position = geometry.getAttribute('position');
  let top = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(position.getX(i) - x) < 6) top = Math.max(top, position.getZ(i));
  }
  return top;
};

describe('the houses in a park', () => {
  it('get a height that is no shop, a hand from the one they had', () => {
    expect(SHOPS.length).toBeGreaterThan(10);
    for (const top of SHOPS) {
      const to = plainRoof(top);
      expect(Math.abs(to - top)).toBeLessThan(0.21);
      expect(paintOf(Math.round(to * ROOF_STEPS), 8).isShop).toBe(false);
    }
  });

  it('lose their shop fronts, and the ones in the street keep theirs', () => {
    const [top = 0] = SHOPS;
    const both = mergeGeometries([house(0, top), house(40, top)]);
    expect(closeParkShops([both], 1, (x) => x < 20)).toBe(1);
    expect(topsAt(both, 0)).not.toBeCloseTo(top, 3);
    expect(topsAt(both, 40)).toBeCloseTo(top, 3);
  });

  it('are moved with their walls where those are in another mesh', () => {
    const [top = 0] = SHOPS;
    const whole = house(0, top);
    const all = Array.from(whole.getIndex()?.array ?? []);
    // Of its six sides the last two are the level ones.
    const [walls, roof] = [whole.clone(), whole.clone()];
    walls.setIndex(all.slice(0, 24));
    roof.setIndex(all.slice(24));
    closeParkShops([walls, roof], 1, () => true);
    expect(topsAt(walls, 0)).toBeCloseTo(topsAt(roof, 0), 5);
    expect(topsAt(walls, 0)).not.toBeCloseTo(top, 3);
  });

  it('are the ones on a lawn and the museum on its hill, not those across the street', () => {
    expect(isOffTheStreet(-1690, 1600)).toBe(true);
    expect(isOffTheStreet(-3480, -2300)).toBe(true);
    expect(isOffTheStreet(-1540, 1700)).toBe(false);
  });
});
