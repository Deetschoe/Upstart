import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { Blocker } from '../world/blockers.js';

import { buildPart } from './near-chinatown.js';
import type { Post } from './people.js';
import { PARTS } from './plan.js';

const built = PARTS.map((part, n) => {
  const b = parkBuilder();
  const solids: Blocker[] = [];
  const sellers: Post[] = [];
  const steps = buildPart(
    { b, ground: () => 20, solids, roll: dice(n * 131 + 1906) },
    part,
    sellers,
  );
  let longest = 0;
  for (let from = b.triangles; steps.next().done !== true; from = b.triangles)
    longest = Math.max(longest, b.triangles - from);
  return { part, solids, triangles: b.triangles, longest };
});

describe('a stretch of Chinatown', () => {
  it.each(built)('$part.name stays small', ({ triangles, longest }) => {
    expect(triangles).toBeLessThan(32_000);
    expect(longest).toBeLessThan(4_000);
  });
});
