import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { edgeHint, HINT_MARGIN_PX } from './edge-hint.js';

const WIDTH = 1280;
const HEIGHT = 720;

/** Two metres up, looking north, with east on the right. */
function camera(): PerspectiveCamera {
  const made = new PerspectiveCamera(60, WIDTH / HEIGHT, 0.1, 1000);
  made.position.set(0, 2, 0);
  made.updateMatrixWorld();
  return made;
}

const hintTo = (x: number, z: number, y = 2): ReturnType<typeof edgeHint> =>
  edgeHint(camera(), { x, y, z }, WIDTH, HEIGHT);

describe('the arrow at the edge of the screen', () => {
  it('stays away while the spot is in view', () => {
    expect(hintTo(0, -50)).toBeNull();
    expect(hintTo(20, -50)).toBeNull();
  });

  it('waits at the side to turn towards', () => {
    expect(hintTo(100, -10)).toMatchObject({ x: WIDTH - HINT_MARGIN_PX.side, angleRad: 0 });
    expect(hintTo(-100, -10)).toMatchObject({ x: HINT_MARGIN_PX.side, angleRad: Math.PI });
  });

  it('points down when the spot is behind', () => {
    const hint = hintTo(0, 50);
    expect(hint?.x).toBeCloseTo(WIDTH / 2);
    expect(hint?.y).toBe(HEIGHT - HINT_MARGIN_PX.bottom);
    expect(hint?.angleRad).toBeCloseTo(Math.PI / 2);
  });

  it('points down at a spot below somebody flying', () => {
    expect(hintTo(0, -20, -200)?.angleRad).toBeCloseTo(Math.PI / 2);
  });

  it('never jumps while turning right round', () => {
    let last: ReturnType<typeof edgeHint> = null;
    for (let degrees = 60; degrees <= 180; degrees += 1) {
      const angle = (degrees * Math.PI) / 180;
      const hint = hintTo(Math.sin(angle) * 80, -Math.cos(angle) * 80);
      expect(hint).not.toBeNull();
      if (hint !== null && last !== null) {
        expect(Math.hypot(hint.x - last.x, hint.y - last.y)).toBeLessThan(25);
      }
      last = hint;
    }
  });

  it('has nothing to say about a window with no size', () => {
    expect(edgeHint(camera(), { x: 0, y: 0, z: 50 }, 0, 0)).toBeNull();
  });
});
