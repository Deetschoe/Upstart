import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FRAME_SPARE_M } from '../render/sf-ground-shader.js';
import { createHoops, hoopsOf, type Hoop } from './hoops.js';

const TURN = 0.6;
/** A court round (100, 200), as `world/sf-cut.ts` writes its corners down. */
function court(longM: number, wideM: number, sport = 2): Hoop[] {
  const [ux, uy] = [Math.cos(TURN), Math.sin(TURN)];
  const along = [0, longM, longM, 0];
  const across = [0, 0, wideM, wideM];
  const size = longM * 2 * 256 + wideM * 2;
  return hoopsOf({
    indices: [0, 1, 2, 0, 2, 3],
    surface: along.flatMap(() => [24, sport, 0, 0]),
    facade: along.flatMap((u, i) => [
      Math.round((u + FRAME_SPARE_M) * 100),
      Math.round((across[i]! + FRAME_SPARE_M) * 100),
      size,
      0,
    ]),
    placeOf: (corner) => {
      const [u, v] = [along[corner]! - longM / 2, across[corner]! - wideM / 2];
      return [100 + u * ux - v * uy, 7, 200 - (u * uy + v * ux)];
    },
  });
}

describe('the baskets of a court', () => {
  it('stand at both ends of it, in the middle, and look at each other', () => {
    const hoops = court(26, 15);
    expect(hoops).toHaveLength(2);
    for (const { x, y, z, toX, toZ } of hoops) {
      expect(y).toBe(7);
      const awayM = Math.hypot(x - 100, z - 200);
      expect(awayM).toBeCloseTo(26 / 2 - 0.6 + 0.25, 1);
      expect(x + toX * awayM).toBeCloseTo(100, 1);
      expect(z + toZ * awayM).toBeCloseTo(200, 1);
    }
  });

  it('are one on a short court, and none on a narrow strip or on a tennis court', () => {
    expect(court(12, 10)).toHaveLength(1);
    expect(court(21, 5)).toHaveLength(0);
    expect(court(26, 15, 1)).toHaveLength(0);
  });

  it('are drawn once where two squares share a court, and go with their square', () => {
    const { mesh, put } = createHoops([new MeshBasicMaterial()]);
    // A shader is linked for every material of a mesh, whether or not it has a corner.
    expect(mesh.material).toHaveLength(0);
    put('a', court(26, 15));
    const corners = mesh.geometry.getAttribute('position').count;
    expect(mesh.visible).toBe(true);
    expect(mesh.material).toHaveLength(1);
    put('b', court(26, 15));
    expect(mesh.geometry.getAttribute('position').count).toBe(corners);
    expect(mesh.geometry.groups).toHaveLength(1);
    put('a', []);
    put('b', []);
    expect(mesh.visible).toBe(false);
  });
});
