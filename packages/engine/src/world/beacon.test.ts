import { PerspectiveCamera, Scene, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { SceneBudget } from '../render/scene-budget.js';
import { BEACON_HEIGHT_M, BEACON_ID, beaconOpacity, createBeacon } from './beacon.js';

const WIDTH = 1280;
const HEIGHT = 720;

/** Two metres up, looking north, with east on the right. */
function camera(): PerspectiveCamera {
  const made = new PerspectiveCamera(60, WIDTH / HEIGHT, 0.1, 1000);
  made.position.set(0, 2, 0);
  made.updateMatrixWorld();
  return made;
}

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
