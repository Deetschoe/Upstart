import { existsSync, readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { decodeFurniture, SF_FURNITURE, type SfFurniture } from '../world/sf-furniture.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { decodeStreets } from '../traffic/streets.js';
import { ALL_PARKS } from './parks.js';
import { wholeGround } from './whole-ground.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

/** The parks of the south that lie outside the model, whose ground is the survey's. */
const SOUTH = [
  'bernal-heights', 'holly-park', 'glen-canyon', 'mount-davidson', 'twin-peaks', 'potrero-hill',
  'potrero-del-sol', 'billy-goat-hill', 'starr-king',
]; // prettier-ignore
/** The streets and the houses round a park belong to how it looks. */
const ROUND_M = 150;
/** Two of the steps the game keeps its heights in: beside a house the first is the roof's. */
const ROUND = [-5, -2.5, 0, 2.5, 5];
const SLACK_M = 0.25;
/** From the middle of a street, where a car would run into it. */
const IN_THE_WAY_M = 2;
const FITTINGS: ReadonlySet<number> = new Set([
  SF_FURNITURE.lamp, SF_FURNITURE.bench, SF_FURNITURE.bin,
]); // prettier-ignore

interface Thing {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

describe.skipIf(!existsSync(new URL('outer/furniture.bin', SF)))('what stands in the parks', () => {
  let ground: Awaited<ReturnType<typeof wholeGround>>;
  let things: readonly Thing[] = [];

  beforeAll(async () => {
    const model = await decodeSfGround(read('ground.bin'));
    ground = await wholeGround(model, (name) => read(`outer/${name}`));
    const { x, y, z, first, cols, rows }: SfFurniture = await decodeFurniture(
      read('outer/furniture.bin'),
    );
    const boxes = SOUTH.map((id) => {
      const flat = ALL_PARKS.find((park) => park.id === id)!.outlines.flat();
      const [xs, zs] = [0, 1].map((side) => flat.filter((_, at) => at % 2 === side));
      return [Math.min(...xs!), Math.max(...xs!), Math.min(...zs!), Math.max(...zs!)] as const;
    });
    const all: Thing[] = [];
    for (let slot = 0; slot + 1 < first.length; slot += 1) {
      const kind = Math.floor(slot / (cols * rows));
      for (let at = first[slot]!; at < first[slot + 1]!; at += 1) {
        const one = { kind, x: x[at]!, y: y[at]!, z: z[at]! };
        const isRound = boxes.some(
          ([minX, maxX, minZ, maxZ]) =>
            one.x > minX - ROUND_M && one.x < maxX + ROUND_M && one.z > minZ - ROUND_M && one.z < maxZ + ROUND_M,
        ); // prettier-ignore
        if (isRound) all.push(one);
      }
    }
    things = all;
  }, 60_000);

  it('stands on the ground, neither over it nor in it', () => {
    const fittings = things.filter(({ kind }) => FITTINGS.has(kind));
    expect(fittings.length).toBeGreaterThan(500);
    const off = fittings.filter(({ x, y, z }) => {
      // The game's heights are a step every few metres, so on a slope it is one of those round it.
      const round = ROUND.flatMap((dx) => ROUND.map((dz) => ground.field.heightAt(x + dx, z + dz)));
      return y < Math.min(...round) - SLACK_M || y > Math.max(...round) + SLACK_M;
    });
    expect(off).toEqual([]);
  });

  it('stands beside the road and not in the middle of it', () => {
    const { streets } = decodeStreets(new TextDecoder().decode(read('outer/lanes.txt')));
    const near = new Map<string, Thing[]>();
    const keyOf = (x: number, z: number): string => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    for (const thing of things) {
      const key = keyOf(thing.x, thing.z);
      near.set(key, [...(near.get(key) ?? []), thing]);
    }
    const run = new Set<Thing>();
    for (const { points } of streets) {
      points.slice(1).forEach((to, n) => {
        const from = points[n]!;
        const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)));
        for (let at = 0; at <= count; at += 1) {
          const x = from.x + ((to.x - from.x) * at) / count;
          const z = from.z + ((to.z - from.z) * at) / count;
          for (const dx of [-8, 0, 8])
            for (const dz of [-8, 0, 8])
              for (const thing of near.get(keyOf(x + dx, z + dz)) ?? [])
                if (Math.hypot(thing.x - x, thing.z - z) < IN_THE_WAY_M) run.add(thing);
        }
      });
    }
    expect([...run]).toEqual([]);
  });
});
