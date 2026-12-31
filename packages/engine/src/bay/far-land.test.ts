import { describe, expect, it } from 'vitest';

import { FOOT_Z } from '../outer/ground.js';
import { drawFarLand } from './far-land.js';
import { END_M, fogRoundAt, SOUTH_BANK, SUNSET_BANK } from './fog.js';
import { readRelief } from './relief.js';

const { corners, triangles, lamps } = readRelief();

/** The highest corner within so far of a place. */
function topNear(x: number, z: number, reachM: number): number {
  let top = 0;
  for (let i = 0; i < corners.length; i += 3) {
    if (Math.hypot((corners[i] ?? 0) - x, (corners[i + 2] ?? 0) - z) > reachM) continue;
    top = Math.max(top, corners[i + 1] ?? 0);
  }
  return top;
}

describe('the hills round the bay', () => {
  it('come out of the packing whole', () => {
    expect(triangles.length % 3).toBe(0);
    expect(triangles.length / 3).toBeGreaterThan(5000);
    for (const n of triangles) expect(n * 3).toBeLessThan(corners.length);
    expect(corners.every(Number.isFinite)).toBe(true);
    expect(lamps.length / 3).toBeGreaterThan(500);
  });

  it('stand where they do, about as high as they are', () => {
    // Tamalpais is 785 m and Diablo 1,173, drawn at the scale of the map across and not up.
    expect(topNear(-15_608, -16_122, 1200)).toBeGreaterThan(560);
    expect(topNear(44_419, -11_440, 2500)).toBeGreaterThan(800);
    expect(topNear(-1182, -9133, 900)).toBeGreaterThan(120);
    // The middle of the bay is water, and so is the ocean.
    expect(topNear(8600, 5200, 900)).toBe(0);
    expect(topNear(-14_000, 4000, 1500)).toBe(0);
  });

  it('are no more triangles than there is room for', () => {
    const { behind, fog, near } = drawFarLand();
    expect(behind.triangles + fog.triangles + near.triangles).toBeLessThan(15_000);
    expect(near.triangles).toBeGreaterThan(100);
  });

  it('lay nothing out on the water before the piers', () => {
    // Where it was seen from above: a pale triangle between the city and Oakland.
    const { index, attributes } = drawFarLand().behind.geometry(true);
    const at = attributes['position'];
    const kind = attributes['far'];
    let least = Infinity;
    for (let n = 0; n < (index?.count ?? 0); n += 3) {
      const three = [0, 1, 2].map((k) => index?.getX(n + k) ?? 0);
      if (three.some((i) => kind?.getX(i) !== 0)) continue;
      const x = three.reduce((sum, i) => sum + (at?.getX(i) ?? 0), 0) / 3;
      const z = three.reduce((sum, i) => sum + (at?.getZ(i) ?? 0), 0) / 3;
      if (z > -2700 && z < 2500 && x > 3100) least = Math.min(least, x);
    }
    expect(least).toBeGreaterThan(7000);
  });
});

describe('the fog round a camera', () => {
  it('is none in the city, thick in the south and gone again by the airport', () => {
    expect(fogRoundAt(1950, 40, -900)).toBe(0);
    expect(fogRoundAt(-735, 48, 2200)).toBe(0);
    expect(fogRoundAt(1010, 30, (SOUTH_BANK.thick + SOUTH_BANK.thins) / 2)).toBe(1);
    expect(fogRoundAt(2300, 10, SOUTH_BANK.to + 100)).toBe(0);
  });

  it('is none over the streets of the south, from the lake to the shipyard', () => {
    for (const [x, z] of [[-6671, 6650], [-4999, 6106], [-4032, 7300], [-689, 6217], [40, 6640], [1158, 7218], [2654, 7551], [4149, 5661], [700, FOOT_Z - 20]] as const) {
      expect(fogRoundAt(x, 20, z), `${String(x)} ${String(z)}`).toBe(0);
    } // prettier-ignore
  });

  it('closes behind the Sunset and nowhere else in the west, and lies under whoever flies up to it', () => {
    const behind = SOUTH_BANK.thick - SUNSET_BANK.northM + 10;
    expect(fogRoundAt(-5200, 60, behind)).toBe(1);
    expect(fogRoundAt(-5200, 420, FOOT_Z - END_M - 25)).toBe(0);
    for (const z of [-4000, -200, 1100, 1800]) expect(fogRoundAt(-5200, 20, z)).toBe(0);
    expect(fogRoundAt(1010, 300, 4500)).toBe(0);
  });
});
