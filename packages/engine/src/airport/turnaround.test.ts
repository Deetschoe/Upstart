import { describe, expect, it } from 'vitest';

import { SERVICES } from './flights.js';
import { groundMin, wayOf, type Turn } from './movements.js';
import { workAt, type Rig, type RigKind } from './turnaround.js';

const HALF: Partial<Record<RigKind, readonly [number, number]>> = {
  tug: [1.3, 2.4], loader: [0.8, 2.7], tractor: [0.7, 1.3], cart: [0.7, 1.15], caterer: [1.2, 3.7], bowser: [1.15, 4],
}; // prettier-ignore

/** Corners on the ground. */
function corners({ kind, x, z, headingRad }: Rig): readonly (readonly [number, number])[] {
  const [w, d] = HALF[kind] ?? [0, 0];
  const [s, c] = [Math.sin(headingRad), Math.cos(headingRad)];
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]); // prettier-ignore
}

function touch(one: Rig, other: Rig): boolean {
  const [p, q] = [corners(one), corners(other)];
  return [one.headingRad, other.headingRad].every((at) =>
    [at, at + Math.PI / 2].every((angle) => {
      const on = ([x, z]: readonly [number, number]): number => x * Math.sin(angle) + z * Math.cos(angle);
      const [a, b] = [p.map(on), q.map(on)];
      return Math.min(...a) < Math.max(...b) && Math.min(...b) < Math.max(...a);
    }),
  ); // prettier-ignore
}

const STEP_MIN = 0.4 / 60;

/** The whole of a stand's day, from the plane in sight to the tug back at the wall. */
function* dayAt(service: Turn['service']): Generator<Turn> {
  const { inS, outS } = wayOf(service.gate);
  const long = groundMin(service);
  for (let s = 0; s < inS / 60; s += STEP_MIN) yield { service, stage: 'in', sinceMin: s, toGoMin: inS / 60 - s };
  for (let s = 0; s < long; s += STEP_MIN) yield { service, stage: 'stand', sinceMin: s, toGoMin: long - s };
  for (let s = 0; s < outS / 60; s += STEP_MIN) yield { service, stage: 'out', sinceMin: s, toGoMin: outS / 60 - s };
} // prettier-ignore

describe('the work on a stand', () => {
  const some = SERVICES.filter(({ gate }) => ['D3', 'B4', 'A3', 'F1'].includes(gate));

  it('is driven, with no truck that jumps, spins or runs into another', () => {
    expect(some).toHaveLength(4);
    for (const service of some) {
      let last = new Map<string, Rig>();
      for (const turn of dayAt(service)) {
        const { rigs } = workAt(turn);
        const now = new Map<string, Rig>();
        let carts = 0;
        for (const rig of rigs)
          now.set(rig.kind === 'cart' ? `cart ${String((carts += 1))}` : rig.kind, rig);
        const when = `${service.gate} ${turn.stage} ${turn.sinceMin.toFixed(2)}`;
        for (const [name, rig] of now) {
          const was = last.get(name);
          if (was === undefined) continue;
          const word = `${name} at ${when}`;
          // `expect` costs more than all the rest here, so it is only asked for what is wrong.
          if (Math.hypot(rig.x - was.x, rig.z - was.z) >= 4.6) expect.fail(`${word} jumps`);
          if (Math.cos(rig.headingRad - was.headingRad) <= 0.6) expect.fail(`${word} spins`);
        }
        const solid = [...now.values()].filter(({ kind }) => HALF[kind] !== undefined);
        solid.forEach((one, n) => {
          for (const other of solid.slice(n + 1)) {
            // A train is coupled, and leans into its corners.
            if ([one.kind, other.kind].every((kind) => kind === 'cart' || kind === 'tractor'))
              continue;
            // Far apart is far apart, whichever way they face.
            if (Math.hypot(one.x - other.x, one.z - other.z) > 8.1) continue;
            if (touch(one, other)) expect.fail(`${one.kind} meets ${other.kind} at ${when}`);
          }
        });
        last = now;
      }
    }
  }, 60_000);

  it('is all put away before the plane moves', () => {
    for (const service of SERVICES) {
      const { rigs, cases } = workAt({ service, stage: 'stand', sinceMin: groundMin(service) - 0.5, toGoMin: 0.5 });
      expect(rigs.map(({ kind }) => kind).sort()).toEqual(['loader', 'tug']);
      expect(cases).toHaveLength(0);
    }
  }); // prettier-ignore

  it('has bags on the belt while they come off and while they go on', () => {
    const [service] = some;
    if (service === undefined) return;
    const long = groundMin(service);
    for (const at of [6, long - 10]) {
      const { cases, hands } = workAt({
        service,
        stage: 'stand',
        sinceMin: at,
        toGoMin: long - at,
      });
      expect(cases.length).toBeGreaterThan(2);
      expect(hands.length).toBeGreaterThan(1);
    }
  });
});
