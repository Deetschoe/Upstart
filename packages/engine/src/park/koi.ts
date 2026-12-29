/** Koi: a dozen of them in the pond of the tea garden, who come when there is something to eat. */

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { dice } from '../places/sheet.js';
import { ball } from '../sights/shapes.js';
import { holds, type Ring } from './park-plan.js';
import { paint, turnBetween } from './parts.js';
import { createPuppets, type Puppets } from './puppets.js';

const COUNT = 14;
const SKINS = [0xe8622c, 0xf3eee2, 0xf0a030, 0xe4e0d4, 0xd8442a, 0x3a3a40] as const;

interface Koi {
  x: number;
  z: number;
  yaw: number;
  mps: number;
  toX: number;
  toZ: number;
  readonly beat: number;
}

export interface Shoal {
  readonly puppets: Puppets;
  step(now: Readonly<Step>): void;
  feed(x: number, z: number): void;
}

export function createShoal(host: WorldHost, pond: Ring, waterY: number): Shoal {
  const roll = dice(77);
  const xs = pond.map(([x]) => x);
  const zs = pond.map(([, z]) => z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const somewhere = (): readonly [number, number] => {
    for (let i = 0; i < 30; i += 1) {
      const [x, z] = [x0 + roll() * (x1 - x0), z0 + roll() * (z1 - z0)];
      const isIn = [0.7, -0.7].every((d) => holds(pond, x + d, z) && holds(pond, x, z + d));
      if (isIn) return [x, z];
    }
    return pond[0]!;
  };
  const puppets = createPuppets(
    host,
    'koi',
    Array.from({ length: COUNT }, (_, i) => ({
      joints: [
        [0, 0, 0],
        [0, 0, -0.2],
      ] as const,
      build(b, mark): void {
        const skin = paint(SKINS[i % SKINS.length]!);
        const spot = paint(SKINS[(i * 5 + 4) % SKINS.length]!);
        ball(b, 0, 0, 0.05, [0.085, 0.05, 0.3], skin, 6, 4);
        ball(b, 0.01, 0.03, 0.1, [0.06, 0.03, 0.12], spot, 5, 3);
        for (const s of [1, -1]) b.triangle([s * 0.07, 0.01, 0.16], [s * 0.2, 0.01, 0.05], [s * 0.07, 0.01, 0.06], skin); // prettier-ignore
        mark();
        b.quad([-0.05, 0.02, -0.18], [0.05, 0.02, -0.18], [0.02, 0.02, -0.3], [-0.02, 0.02, -0.3], skin); // prettier-ignore
        b.triangle([0, 0.02, -0.26], [0.1, 0.02, -0.46], [-0.1, 0.02, -0.46], spot);
        mark();
      },
    })),
  );
  puppets.mesh.castShadow = false;
  const all = Array.from({ length: COUNT }, (): Koi => {
    const [x, z] = somewhere();
    return { x, z, yaw: roll() * 6, mps: 0.4, toX: x, toZ: z, beat: roll() * 9 };
  });
  let hungryS = 0;
  return {
    puppets,
    feed(x, z): void {
      hungryS = 9;
      all.forEach((one, i) => {
        const a = (i / COUNT) * Math.PI * 2;
        one.toX = x + Math.sin(a) * (0.3 + (i % 3) * 0.24);
        one.toZ = z + Math.cos(a) * (0.3 + (i % 3) * 0.24);
      });
    },
    step(now): void {
      hungryS = Math.max(0, hungryS - now.deltaS);
      all.forEach((one, i) => {
        const away = Math.hypot(one.toX - one.x, one.toZ - one.z);
        if (away < 0.3 && hungryS === 0) [one.toX, one.toZ] = somewhere();
        const want = hungryS > 0 ? (away > 0.35 ? 2.1 : 0.12) : 0.34 + 0.2 * Math.sin(one.beat + now.elapsedS * 0.4); // prettier-ignore
        one.mps += (want - one.mps) * Math.min(1, now.deltaS * 3);
        const turn = turnBetween(one.yaw, Math.atan2(one.toX - one.x, one.toZ - one.z));
        one.yaw += turn * Math.min(1, now.deltaS * (1 + one.mps * 2));
        const [nx, nz] = [one.x + Math.sin(one.yaw) * one.mps * now.deltaS, one.z + Math.cos(one.yaw) * one.mps * now.deltaS]; // prettier-ignore
        if (holds(pond, nx, nz)) [one.x, one.z] = [nx, nz];
        else [one.toX, one.toZ] = somewhere();
        const puppet = puppets.all[i]!;
        puppet.x = one.x;
        puppet.z = one.z;
        // They are drawn on the water, whose sheet cannot be looked through.
        puppet.y = waterY + 0.03 + (hungryS > 0 ? Math.max(0, Math.sin(now.elapsedS * 9 + one.beat)) * 0.05 : 0); // prettier-ignore
        puppet.yaw = one.yaw;
        puppet.tilt = 0;
        const p = now.elapsedS * (3 + one.mps * 7) + one.beat;
        puppet.yaw += Math.sin(p) * 0.12;
        puppets.pose(i);
      });
      puppets.send();
    },
  };
}
