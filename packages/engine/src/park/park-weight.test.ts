import { MeshBasicMaterial, PerspectiveCamera, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { createCritters } from './critters.js';
import { createFolk } from './folk.js';
import { PARK_POSTS, PARK_SITES, PARK_TRAILS } from './places.js';

/** What an area may add to the picture at its densest spot. */
const MOST_DRAWS = 25;
const MOST_TRIANGLES = 80_000;
/** The ferns, the mist, the people, the animals and what is thrown go with whoever is in the park. */
const FERNS = 170 * 36;
const MIST = 25 * 6;
const ALWAYS_DRAWS = 5;

function run<T>(building: Building<T>): T {
  for (;;) {
    const { done, value } = building.next();
    if (done === true) return value;
  }
}
const voice = { stop: () => undefined, place: () => undefined, fade: () => undefined };
const camera = new PerspectiveCamera();
const paint = new MeshBasicMaterial();
/** As much of a world as it takes to put something up in: level, and with nobody in it. */
const host = {
  groundAt: () => 75,
  streetAt: () => 75,
  isRoad: () => false,
  materials: { get: () => paint },
  haptics: { play: () => undefined },
  note: () => undefined,
  mixer: { cueLoop: () => voice, speech: () => voice, cue: () => null },
} as unknown as WorldHost;
const tools = { toss: () => undefined, moveTo: () => undefined, isMusic: () => false };
const trianglesOf = ({ geometry }: Mesh): number =>
  (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
const total = (of: readonly number[]): number => of.reduce((sum, one) => sum + one, 0);

describe('the weight of the park', () => {
  it('stays within what an area may add, wherever one stands', () => {
    const places = PARK_SITES.map((site) => ({ site, ...run(site.build(host, tools)) }));
    const folk = run(createFolk(host, PARK_POSTS, PARK_TRAILS, () => false));
    const animals = run(createCritters(host, folk, tools));
    const always = total([folk.puppets.mesh, animals.puppets.mesh].map(trianglesOf)) + FERNS + MIST;
    for (const { site } of places) {
      const seen: Mesh[] = [];
      for (const { site: other, meshes, step } of places) {
        const away = Math.hypot(other.x - site.x, other.z - site.z);
        if (away >= other.seenM) continue;
        // A place may put its small things away for somebody far off.
        step?.({ deltaS: 0.1, elapsedS: 1, x: site.x, y: 75, z: site.z, headingRad: 0, speedMps: 0, onFoot: true, night: 0, boost: 1, skyMs: 0, camera } as never); // prettier-ignore
        seen.push(...meshes.filter(({ visible }) => visible));
      }
      const triangles = total(seen.map(trianglesOf)) + always;
      expect.soft(seen.length + ALWAYS_DRAWS, `draws at ${site.name}`).toBeLessThanOrEqual(MOST_DRAWS); // prettier-ignore
      expect.soft(triangles, `triangles at ${site.name}`).toBeLessThanOrEqual(MOST_TRIANGLES);
    }
  });
});
