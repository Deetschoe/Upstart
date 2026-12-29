/** A handful of petals that somebody's nose sets free. */

import type { Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { paint } from './parts.js';
import { createPuppets } from './puppets.js';

const LASTS_S = 2.2;
const COUNT = 9;

export interface Petals {
  readonly mesh: Mesh;
  puff(x: number, y: number, z: number): void;
  step(now: Readonly<Step>): void;
}

export function createPetals(host: WorldHost, name: string, colours: readonly number[]): Petals {
  const puppets = createPuppets(
    host,
    name,
    Array.from({ length: COUNT }, (_, i) => ({
      joints: [[0, 0, 0] as const],
      build(b, mark): void {
        const wears = paint(colours[i % colours.length] ?? 0xffffff);
        b.quad([-0.035, 0, 0.05], [0.035, 0, 0.05], [0.045, 0.015, -0.05], [-0.045, 0.015, -0.05], wears); // prettier-ignore
        b.quad([0.035, 0, 0.05], [-0.035, 0, 0.05], [-0.045, 0.015, -0.05], [0.045, 0.015, -0.05], wears); // prettier-ignore
        mark();
      },
    })),
  );
  const from = { x: 0, y: 0, z: 0 };
  let ageS = LASTS_S;
  return {
    mesh: puppets.mesh,
    puff(x, y, z): void {
      Object.assign(from, { x, y, z });
      ageS = 0;
    },
    step(now): void {
      if (ageS >= LASTS_S) return;
      ageS += now.deltaS;
      puppets.all.forEach((one, i) => {
        if (ageS >= LASTS_S) {
          puppets.hide(i);
          return;
        }
        const a = i * 2.4;
        const out = 0.12 + ageS * (0.25 + (i % 3) * 0.12);
        one.x = from.x + Math.sin(a + ageS) * out;
        one.z = from.z + Math.cos(a + ageS) * out;
        // Up on the breath of air, and down again rocking.
        one.y = from.y + Math.sin((ageS / LASTS_S) * Math.PI) * (0.4 + (i % 4) * 0.15) - ageS * 0.2;
        one.yaw = a + ageS * 2;
        one.lean = Math.sin(ageS * 5 + i) * 0.8;
        one.tilt = Math.cos(ageS * 4 + i) * 0.8;
        puppets.pose(i);
      });
      puppets.send();
    },
  };
}
