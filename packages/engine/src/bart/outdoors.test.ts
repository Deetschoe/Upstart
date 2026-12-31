import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';

import type { WorldFrame } from '../runtime/world-layer.js';
import { createOutdoors } from './outdoors.js';

const named = <T extends { name: string }>(thing: T, name: string): T => {
  thing.name = name;
  return thing;
};

describe('the city seen from below', () => {
  const scene = new Scene();
  const city = ['sf_m012_p003:lod0:merged', 'traffic', 'street-signs', 'highway-cars', 'district-3', 'sky-dome']; // prettier-ignore
  const others = ['bart-4', 'person', 'bart-people-4', 'people-kit'];
  for (const name of [...city, ...others]) scene.add(named(new Group(), name));
  scene.add(named(new DirectionalLight(), 'sun'), named(new HemisphereLight(), 'sky-fill'));
  const camera = new PerspectiveCamera(60, 1, 0.1, 4000);
  const frame = { camera, detached: false } as unknown as WorldFrame;
  const shown = (): string[] =>
    scene.children.filter((thing) => thing.layers.isEnabled(0)).map((thing) => thing.name);

  it('goes, and takes neither the people nor the lamps along, and comes back', () => {
    const outdoors = createOutdoors(scene);
    outdoors.step(frame, true);
    expect(shown()).toEqual([...others, 'sun', 'sky-fill']);
    expect(camera.far).toBeLessThan(400);
    outdoors.step(null, false);
    expect(shown()).toHaveLength(city.length + others.length + 2);
    expect(camera.far).toBe(4000);
  });
});
