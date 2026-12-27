import { describe, expect, it } from 'vitest';

import { createVehicleState, NEUTRAL_INPUT, stepVehicle } from '../vehicle/vehicle-math.js';
import { createDrive } from './driving.js';
import { rideOf } from './handling.js';
import { LANES } from './lanes-mission.js';
import { createLaneGraph } from './lanes.js';
import { decodeStreets } from './streets.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

const graph = createLaneGraph(decodeStreets(LANES));
const lane = graph.lanes.find(({ lengthM }) => lengthM > 60);
if (lane === undefined) throw new Error('no street long enough');

const hooks = { isOpen: false, follow: () => undefined, giveBack: () => undefined };
const lent = (kind: VehicleKind) =>
  rideOf(createDrive(graph, () => 0.5).add(kind, lane, 30, 0), hooks);

/** Metres a second after ten seconds of everything it has. */
function speedOf(kind: VehicleKind): number {
  const ride = lent(kind);
  if (ride === null) throw new Error(`${kind} is not for driving`);
  let state = createVehicleState();
  for (let i = 0; i < 600; i += 1) {
    state = stepVehicle(state, { ...NEUTRAL_INPUT, throttle: 1 }, ride.tuning, 1 / 60);
  }
  return state.speedMps;
}

describe('what somebody else drives', () => {
  it('is as big as it was in traffic', () => {
    for (const kind of ['sedan', 'pickup', 'bus', 'cyclist'] as const) {
      const spec = VEHICLES[kind];
      expect(lent(kind)).toMatchObject({
        halfWidthM: spec.widthM / 2,
        halfLengthM: spec.lengthM / 2,
        wheelRadiusM: spec.wheelRadiusM,
      });
    }
  });

  it('drives like what it is', () => {
    const [hatch, van, bus, bike] = (['hatch', 'van', 'bus', 'cyclist'] as const).map(speedOf);
    expect(hatch).toBeGreaterThan(van ?? 0);
    expect(van).toBeGreaterThan(bus ?? 0);
    expect(bus).toBeGreaterThan(bike ?? 0);
    expect(bike).toBeGreaterThan(4);
  });

  it('is never a robotaxi', () => {
    expect(lent('waymore')).toBeNull();
  });
});
