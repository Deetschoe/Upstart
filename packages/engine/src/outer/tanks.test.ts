import { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { paintTanks } from './tanks.js';

describe('the tanks', () => {
  it('lose their windows and doors, and the house next to one does not', () => {
    // A wall and a roof of a silo on the pier, a wall two streets on, and the ground between.
    const places = [[3382, 3690], [3382, 3683], [3420, 3683], [3382, 3683]] as const; // prettier-ignore
    const surface = new BufferAttribute(
      Uint8Array.from([2, 9, 0, 0, 4, 9, 0, 0, 2, 9, 0, 0, 9, 9, 0, 0]),
      4,
    );
    const colour = new BufferAttribute(new Float32Array(12), 3);
    const facade = Uint16Array.from({ length: 16 }, () => 520);
    const box = { minX: 3000, maxX: 3500, minZ: 3500, maxZ: 4000 };
    paintTanks(box, surface, colour, facade, (corner) => places[corner] ?? [0, 0]);
    expect(places.map((_, corner) => surface.getX(corner))).toEqual([1, 4, 2, 9]);
    expect(places.map((_, corner) => facade[corner * 4 + 1])).toEqual([100, 520, 520, 520]);
    expect(places.map((_, corner) => colour.getX(corner) > 0)).toEqual([true, true, false, false]);
  });
});
