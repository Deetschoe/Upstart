import { describe, expect, it } from 'vitest';

import type { Blocker } from '../world/blockers.js';
import { FOCUS_REACH_M, isHidden, pickFocus } from './focus.js';

const view = { x: 0, y: 0, z: 0, headingRad: 0 };
const at = (x: number, z: number, y = 0) => ({ x, y, z });

describe('pickFocus', () => {
  it('takes the nearest person ahead and nobody behind or out of reach', () => {
    const near = at(0.4, 3);
    expect(pickFocus(view, [at(0, 6), near, at(0, -1)], null)).toBe(near);
    expect(pickFocus(view, [at(0, -2), at(0, FOCUS_REACH_M + 1), at(0, 3, 6)], null)).toBeNull();
  });

  it('prefers the one looked at over one slightly nearer at the edge', () => {
    const looked = at(0, 5);
    expect(pickFocus(view, [at(3, 2.6), looked], null)).toBe(looked);
  });

  it('keeps whoever it has, until they are well out of it', () => {
    const kept = at(4, 3);
    expect(pickFocus(view, [at(0, 2), kept], kept)).toBe(kept);
    const lost = at(0, 14);
    const other = at(0, 4);
    expect(pickFocus(view, [other, lost], lost)).toBe(other);
  });

  it('works across the seam at due north', () => {
    const north = { ...view, headingRad: Math.PI - 0.05 };
    const who = at(-0.2, -4);
    expect(pickFocus(north, [who], null)).toBe(who);
  });
});

describe('isHidden', () => {
  const box: Blocker = { minX: -2, maxX: 2, minZ: 2, maxZ: 4, maxY: 9 };

  it('is hidden by a wall between, and not by one beside, behind or low', () => {
    expect(isHidden(view, at(0, 6), [box])).toBe(true);
    expect(isHidden(view, at(0, 1.5), [box])).toBe(false);
    expect(isHidden(view, at(6, 3), [box])).toBe(false);
    expect(isHidden(view, at(0, 6), [{ ...box, maxY: 0.6 }])).toBe(false);
  });

  it('goes by the walls and not by the box round a slanted building', () => {
    // A triangle that fills the far half of its box, away from the line of sight.
    const outline = new Float64Array([2, 2, 2, 4, 2, 4, 1, 4, 1, 4, 2, 2]);
    expect(isHidden(view, at(0, 6), [{ ...box, outline }])).toBe(false);
    expect(isHidden(view, at(3.4, 7), [{ ...box, outline }])).toBe(true);
  });
});
