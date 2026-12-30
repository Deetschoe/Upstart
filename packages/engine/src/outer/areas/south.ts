/** The inner Mission, Potrero Hill and Dogpatch, and the two bare heights beyond them. */
import { BERNAL, RESERVOIR } from '../../hills/hills-plan.js';
import { NOTHING, type OuterArea } from './area.js';

const { north, south, roofY } = RESERVOIR;

export const SOUTH: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  houses: [BERNAL.pad],
  furniture: [north, south, BERNAL.pad],
  treeless: [BERNAL.top],
  level: [
    { within: north, y: roofY, fadeM: 6 },
    { within: south, y: roofY, fadeM: 6 },
    { within: BERNAL.pad, y: BERNAL.padY, fadeM: 10 },
  ],
  ground: [
    { within: north, kind: 'paving', over: 'all' },
    { within: south, kind: 'paving', over: 'all' },
    { within: BERNAL.pad, kind: 'dirt', over: 'all' },
  ],
});
