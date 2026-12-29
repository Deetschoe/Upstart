/** Who is out along the northern shore, and what flies over it. */

import type { Flight } from '../sights/gulls.js';
import type { Role } from '../wharf/crowd.js';
import type { Flag } from '../wharf/lively.js';
import { FLAG_POLES } from './port.js';
import { QUAY_Y } from './shore-plan.js';
import type { Laid } from '../sights/shapes.js';

/** At Fort Mason, on the axes of the port: at the trucks, along the quay, and on the piers. */
export const PORT_ROLES: readonly Role[] = Object.freeze([
  { doing: 'watch', path: [[-25.6, 25.4]], yaw: -1.57 },
  { doing: 'watch', path: [[-25.4, 27.2]], yaw: -1.4 },
  { doing: 'watch', path: [[-25.7, 35.5]], yaw: -1.6 },
  { doing: 'watch', path: [[-18.6, 44.5]], yaw: 0.1 },
  { doing: 'watch', path: [[-17, 44.2]], yaw: -0.3 },
  { doing: 'watch', path: [[-8, 44.6]], yaw: 0 },
  { doing: 'watch', path: [[-16.2, 28.4]], yaw: 1.9 },
  { doing: 'watch', path: [[-14.4, 28.9]], yaw: -1.9, isChild: true },
  { doing: 'watch', path: [[4, 11]], yaw: 2.2 },
  { doing: 'watch', path: [[2.6, 10.2]], yaw: 1.1 },
  { doing: 'rail', path: [[14, 84.7]], yaw: 0 },
  { doing: 'rail', path: [[17, 84.7]], yaw: 0.2 },
  { doing: 'rail', path: [[-58, 84.7]], yaw: -0.1 },
  { doing: 'stroll', path: [[-88, 80], [60, 80]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[58, 78], [-80, 78]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[4, -8], [4, 60], [2.8, 84], [2.8, 180]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[-3, 14], [-3, -28], [34, -34], [34, 60]], yaw: 0 }, // prettier-ignore
] as const);

export const flagsOverPort = (
  laid: Laid,
  rise: (x: number, z: number) => number,
): readonly Flag[] =>
  FLAG_POLES.map(([px, pz, high], i) => {
    const [x, z] = laid.out(px, pz);
    return {
      x,
      z,
      y: QUAY_Y + rise(px, pz) + high - 0.1,
      wide: 2.4,
      high: 1.3,
      hexes: i === 1 ? ([0xc4392c, 0xf6f1e4, 0xc4392c] as const) : ([0x2a5a92, 0xf6f1e4, 0xe0a52c] as const), // prettier-ignore
    };
  });

/** Over the piers. The last few sit on the rail and on a roof. */
export const PORT_GULLS: readonly Flight[] = Object.freeze([
  { x: 20, y: 24, z: -120, r: 34, mps: 7, turn: 0 },
  { x: 60, y: 19, z: -160, r: 22, mps: 6, turn: 2 },
  { x: -40, y: 28, z: -210, r: 40, mps: 8, turn: 4 },
  { x: -12, y: 0.98, z: -84, r: 0, mps: 0, turn: 3 },
  { x: -46, y: 0.98, z: -79, r: 0, mps: 0, turn: 2.8 },
]);
