import { PerspectiveCamera, Scene, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { SceneBudget } from '../render/scene-budget.js';
import {
  BEACON_HEIGHT_M,
  BEACON_ID,
  beaconOpacity,
  createBeacon,
  edgeHint,
  HINT_MARGIN_PX,
} from './beacon.js';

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

describe('the beacon', () => {
  it('is one cheap mesh that comes and goes', () => {
    const scene = new Scene();
    const budget = new SceneBudget(scene);
    const beacon = createBeacon(budget);
    const element = budget.list().find((entry) => entry.id === BEACON_ID);
    expect(element?.drawCalls).toBe(1);
    expect(element?.triangles).toBeLessThan(400);

    const mesh = element?.object as Mesh;
    expect(mesh.visible).toBe(false);
    beacon.update({ x: 10, z: -300 }, 12, camera());
    expect(mesh.visible).toBe(true);
    expect(mesh.position.toArray()).toEqual([10, 12, -300]);
    expect(mesh.scale.x).toBeGreaterThan(1);
    expect(mesh.scale.y).toBe(1);
    expect(BEACON_HEIGHT_M).toBeGreaterThan(40);
    beacon.update(null, 0, camera());
    expect(mesh.visible).toBe(false);

    beacon.dispose();
    expect(budget.list()).toHaveLength(0);
    expect(scene.children).toHaveLength(0);
  });
});

describe('the marker close up', () => {
  it('is solid from across the street and only a trace once you are there', () => {
    expect(beaconOpacity(60)).toBe(1);
    expect(beaconOpacity(13)).toBeLessThan(1);
    expect(beaconOpacity(4)).toBeGreaterThan(0);
    expect(beaconOpacity(4)).toBeLessThan(0.3);
  });
});
