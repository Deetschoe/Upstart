/** What lies on the street at night, in the light of the street's lamps. */

import type { BufferAttribute, BufferGeometry } from 'three';

import { pictureLook } from '../ui/picture-look.js';

/** The pavement of the city is baked with its lamps; what is laid on it has to be told. */
const LAMPS = [3.1, 1.9, 0.9] as const;
/** Whatever stands up gets less of them than what lies under them. */
const UPRIGHT = 0.3;

/**
 * Warms a finished shape at night, but not in the photograph, whose night is grey and not blue.
 * The lamps of its own are painted over it by its `light`, so this has to be called first.
 */
export function underLamps(geometry: BufferGeometry): (isNight: boolean) => boolean {
  const colour = geometry.getAttribute('color') as BufferAttribute;
  const normal = geometry.getAttribute('normal');
  const day = Float32Array.from(colour.array);
  const look = pictureLook();
  let isWarm = false;
  return (isNight) => {
    const next = isNight && look.name !== 'real';
    if (next === isWarm) return false;
    isWarm = next;
    for (let i = 0; i < colour.count; i += 1) {
      const share = !next ? 0 : normal.getY(i) > 0.9 ? 1 : UPRIGHT;
      for (let c = 0; c < 3; c += 1)
        colour.array[i * 3 + c] = day[i * 3 + c]! * (1 + (LAMPS[c]! - 1) * share);
    }
    colour.needsUpdate = true;
    return true;
  };
}
