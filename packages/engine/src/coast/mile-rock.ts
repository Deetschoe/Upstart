/** Mile Rock: what is left of a lighthouse half a mile out, with a landing place for helicopters on top. */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import { MILE_ROCK } from './coast-plan.js';
import { boulder } from './masonry.js';

export function buildMileRock(steel: Steel): void {
  const { x, z } = MILE_ROCK;
  steel.of(coastCode(COAST_SURFACE.rock), () => {
    for (let n = 0; n < 6; n += 1) {
      const turn = (n / 6) * Math.PI * 2;
      boulder(steel, [x + Math.cos(turn) * 9, -1, z + Math.sin(turn) * 7], 7, 5 + (n % 3) * 1.4, 0x55493d, n * 17, 0.8); // prettier-ignore
    }
  });
  const ring = (r: number, y: number): Point[] =>
    Array.from({ length: 16 }, (_, n) => {
      const turn = (-n / 16) * Math.PI * 2;
      return [x + Math.cos(turn) * r, y, z + Math.sin(turn) * r];
    });
  const bands = [0xf1ede2, 0xc9572f, 0xf1ede2, 0xc9572f] as const;
  bands.forEach((hex, n) => {
    steel.walls(ring(6.2, 4 + n * 2.1), ring(6.2, 6.1 + n * 2.1), hex);
  });
  steel.walls(ring(6.2, 12.4), ring(8.4, 13), 0xd8d2c4);
  steel.walls(ring(8.4, 13), ring(8.4, 13.4), 0xf1ede2);
  steel.lid(ring(8.4, 13.4), 0xb9b3a6);
  steel.lid(ring(4, 13.45), 0xe3c14a);
  steel.lid(ring(3.4, 13.5), 0xb9b3a6);
  steel.bar([x + 5, 13.4, z], [x + 5, 16.4, z], 0.5, 0xf1ede2, 5);
  steel.bar([x + 5, 16.4, z], [x + 5, 17, z], 0.8, 0xffe9a8, 5, 0.8, 1.6);
}
