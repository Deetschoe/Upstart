/** The inner Mission, Potrero Hill and Dogpatch, and the bare heights beyond them. */
import {
  BOWLS,
  DAVIDSON,
  KITE_HILL,
  roundAt,
  TANK_HILL,
  TWIN_PEAKS,
} from '../../hills/heights-plan.js';
import { BERNAL, RESERVOIR } from '../../hills/hills-plan.js';
import { NOTHING, type OuterArea } from './area.js';

const { north, south, roofY } = RESERVOIR;
const tank = roundAt(TANK_HILL.tank.x, TANK_HILL.tank.z, TANK_HILL.tank.radius);
const cross = roundAt(DAVIDSON.x, DAVIDSON.z, 5);

export const SOUTH: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  houses: [BERNAL.pad, TWIN_PEAKS.radio.site],
  furniture: [
    ...[north, south, BERNAL.pad, BOWLS.pad, TWIN_PEAKS.radio.site, cross],
    roundAt(TANK_HILL.tank.x, TANK_HILL.tank.z, TANK_HILL.tank.radius + 1),
  ],
  treeless: [
    ...[BERNAL.top, TWIN_PEAKS.open, TANK_HILL.open, KITE_HILL.open],
    ...[DAVIDSON.open, DAVIDSON.clearing],
  ],
  level: [
    { within: north, y: roofY, fadeM: 6 },
    { within: south, y: roofY, fadeM: 6 },
    { within: BERNAL.pad, y: BERNAL.padY, fadeM: 10 },
  ],
  ground: [
    { within: north, kind: 'paving', over: 'all' },
    { within: south, kind: 'paving', over: 'all' },
    { within: BERNAL.pad, kind: 'dirt', over: 'all' },
    { within: TWIN_PEAKS.open, kind: 'grass', over: 'growth' },
    { within: tank, kind: 'paving', over: 'all' },
    { within: BOWLS.pad, kind: 'paving', over: 'all' },
  ],
});
