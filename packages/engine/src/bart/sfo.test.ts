import { expect, it } from 'vitest';

import { BART_SPOT } from '../airport/hall-plan.js';
import { FLOOR_Y } from '../airport/site.js';
import { terminalOf, worldX, worldZ } from '../airport/terminals.js';
import { AIRPORT } from './line.js';
import { STATIONS } from './stations.js';

it('has its door at the airport where the box with the sign is', () => {
  const t = terminalOf('t2');
  const spot = { x: worldX(t, BART_SPOT.a, BART_SPOT.b), z: worldZ(t, BART_SPOT.a, BART_SPOT.b), y: FLOOR_Y };
  const house = STATIONS[AIRPORT]?.house;
  expect(house?.x).toBeCloseTo(spot.x, 1);
  expect(house?.z).toBeCloseTo(spot.z, 1);
  expect(house?.y).toBeCloseTo(spot.y, 2);
}); // prettier-ignore
