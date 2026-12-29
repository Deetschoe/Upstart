import { MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';

import type { WorldHost } from '../runtime/world-layer.js';
import { pushOut } from '../world/blockers.js';
import { GLASSHOUSE } from './glasshouse.js';
import { CONSERVATORY, outOf } from './park-plan.js';

const STEP_M = 0.3;
const SHOULDERS_M = 0.35;

/** Where somebody can get to on foot from the lawn before the door, in steps of {@link STEP_M}. */
function reachable(): (x: number, z: number) => boolean {
  const paint = new MeshBasicMaterial();
  const host = { groundAt: () => 75, materials: { get: () => paint }, mixer: {} } as unknown as WorldHost; // prettier-ignore
  const tools = { toss: () => undefined, moveTo: () => undefined, isMusic: () => false };
  const building = GLASSHOUSE.build(host, tools);
  let made = building.next();
  while (made.done !== true) made = building.next();
  const solids = made.value.solids ?? [];
  const seen = new Set<string>();
  const next: (readonly [number, number])[] = [[0, Math.round(17 / STEP_M)]];
  for (let at = next.pop(); at !== undefined; at = next.pop()) {
    const [i, k] = at;
    const key = `${i} ${k}`;
    if (seen.has(key) || Math.abs(i * STEP_M) > 45 || Math.abs(k * STEP_M) > 20) continue;
    const [x, z] = outOf(CONSERVATORY, i * STEP_M, k * STEP_M);
    if (solids.some((one) => pushOut(x, z, SHOULDERS_M, one) !== null)) continue;
    seen.add(key);
    next.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  return (x, z) => seen.has(`${Math.round(x / STEP_M)} ${Math.round(z / STEP_M)}`);
}

it('lets one walk from the door of the Conservatory to the end of either wing, and not through the beds', () => {
  const isReached = reachable();
  expect(isReached(0, 11)).toBe(true);
  expect(isReached(30, 0)).toBe(true);
  expect(isReached(-32, 0)).toBe(true);
  expect(isReached(0, -7.4)).toBe(true);
  expect(isReached(0, 0)).toBe(false);
  expect(isReached(32, 7)).toBe(false);
});
