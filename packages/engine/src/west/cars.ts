import { parkedCar } from '../northshore/kit.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { slab, type Site } from '../squares/kit.js';

const PAINTS = [0xc9ced1, 0x2f3b47, 0xf1efe8, 0x8c2f2a, 0x36597a, 0x5d6b55, 0xb08d57] as const;

/** Cars left standing side by side from one place to another, with gaps where some have gone. */
export function carsAlong(site: Site, [x0, z0]: Spot2, [x1, z1]: Spot2, full = 0.6): void {
  const { b, ground, roll } = site;
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
  for (let s = 1.35; s < long; s += 2.7) {
    if (roll() > full) continue;
    const [x, z] = [x0 + dx * s, z0 + dz * s];
    const yaw = Math.atan2(-dz, dx) + (roll() < 0.3 ? Math.PI : 0);
    const hex = PAINTS[Math.floor(roll() * PAINTS.length)]!;
    parkedCar(b, x, z, yaw, hex, roll() < 0.45, ground(x, z) + 0.02);
    slab(site, [x, z], yaw, 1.9, 4.6, 1.5);
  }
}
