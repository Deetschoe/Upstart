/** What hangs over Grant Avenue, and the lamps with the dragons that stand along it. */

import type { Point } from '../places/place-builder.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { pillar, type Site } from '../squares/kit.js';

import { paint } from './page.js';
import { DRAGON_LAMPS, STRINGS, type Spot2 } from './plan.js';
import { GILT, JADE, roof } from './roofs.js';
import { lantern } from './shops.js';

/** Over the roof of a bus, and under the best balconies. */
const HIGH_M = 6.9;
const SAG_M = 0.75;

export function* strings(
  { b, ground }: Site,
  isOurs: (x: number, z: number) => boolean,
): Generator<undefined, void> {
  // prettier-ignore
  for (const [n, [x0, z0, x1, z1]] of STRINGS.entries()) {
    if (!isOurs((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    const y = Math.max(ground(x0, z0), ground(x1, z1), ground((x0 + x1) / 2, (z0 + z1) / 2));
    const at = (t: number): Point => [
      x0 + (x1 - x0) * t,
      y + HIGH_M - SAG_M * (1 - (2 * t - 1) ** 2),
      z0 + (z1 - z0) * t,
    ];
    const count = Math.max(4, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.1));
    for (let i = 0; i < count; i += 1) {
      strut(b, at(i / count), at((i + 1) / count), 0.05, paint(0x2a211d), 3);
      if (i === 0) continue;
      const [x, up, z] = at(i / count);
      lantern(b, x, up - 0.62, z, (i + n) % 2 === 0 ? 0.42 : 0.34);
      strut(b, [x, up, z], [x, up - 0.3, z], 0.04, paint(0x2a211d), 3);
      // Pennants between them.
      const [px, pUp, pz] = at((i + 0.5) / count);
      const hex = [0xe2a92c, 0x2f8a63, 0xc2241c][(i + n) % 3] ?? 0xe2a92c;
      const [dx, dz] = [(x1 - x0) / count / 5, (z1 - z0) / count / 5];
      b.triangle([px, pUp - 0.55, pz], [px + dx, pUp, pz + dz], [px - dx, pUp, pz - dz], paint(hex)); // prettier-ignore
      b.triangle([px, pUp - 0.55, pz], [px - dx, pUp, pz - dz], [px + dx, pUp, pz + dz], paint(hex)); // prettier-ignore
    }
    yield;
  }
}

export function* dragonLamps(
  site: Site,
  isOurs: (x: number, z: number) => boolean,
): Generator<undefined, void> {
  // prettier-ignore
  for (const spot of DRAGON_LAMPS) {
    if (!isOurs(...spot)) continue;
    dragonLamp(site, spot);
    yield;
  }
}

function dragonLamp(site: Site, [x, z]: Spot2): void {
  const { b, ground } = site;
  const green = paint(0x1f6b4b);
  const gold = paint(GILT);
  b.at(x, ground(x, z), z, 0.16, () => {
    b.tin(0, -0.3, 0, 0.3, 0.26, 0.55, green, { sides: 6 });
    b.tin(0, 0.25, 0, 0.22, 0.14, 0.35, gold, { sides: 6 });
    // Bamboo: the pole has knots.
    for (let i = 0; i < 5; i += 1) {
      b.tin(0, 0.6 + i * 0.68, 0, 0.075, 0.075, 0.64, green, { sides: 5, top: null });
      b.tin(0, 1.22 + i * 0.68, 0, 0.1, 0.1, 0.06, gold, { sides: 5 });
    }
    for (const side of [0, Math.PI]) {
      const at = (t: number): Point => {
        const turn = side + t * Math.PI * 2.4;
        const r = 0.17 + 0.12 * Math.sin(t * Math.PI);
        return [Math.sin(turn) * r, 1.9 + t * 1.95, Math.cos(turn) * r];
      };
      for (let i = 0; i < 11; i += 1)
        strut(b, at(i / 11), at((i + 1) / 11), 0.05 + 0.075 * (i / 11), i % 2 === 0 ? gold : paint(0xd98f1c), 3); // prettier-ignore
      const [hx, hy, hz] = at(1);
      ball(b, hx * 1.35, hy, hz * 1.35, [0.11, 0.1, 0.11], gold, 5, 3);
    }
    b.shining(() => {
      lathe(b, 0, 4.0, 0, [[0.2, 0], [0.34, 0.3], [0.3, 0.72]], paint(0xffd9a0), 6); // prettier-ignore
    });
    for (let i = 0; i < 6; i += 1) {
      const turn = (i / 6) * Math.PI * 2;
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      strut(b, [s * 0.35, 4.3, c * 0.35], [s * 0.31, 4.74, c * 0.31], 0.045, paint(0xb3261d), 3);
    }
    roof(b, 0, 4.72, 0, { eaves: [0.5, 0.5], top: [0.06, 0.06], high: 0.42, lift: 0.16, tiles: JADE, trim: GILT }); // prettier-ignore
  });
  pillar(site, [x, z], 0.2, 4);
}
