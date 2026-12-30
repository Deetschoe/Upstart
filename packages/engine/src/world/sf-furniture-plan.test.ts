import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DOORS } from '../places/doors.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import { isOnTar, planFurniture, type Doorway, type DrawnCity } from './sf-furniture-plan.js';
import { decodeFurniture, SF_FURNITURE, type FurnitureItem } from './sf-furniture.js';
import { decodeSfGround } from './sf-ground.js';
import { FLAG_CM, MOUTH_ZERO_M, ROAD_FLAG } from './sf-roads.js';

const HALF_M = 5;
const LONG_M = 300;
const PARK = { minX: 40, maxX: 240, minZ: -260, maxZ: -40 };

type Corner = readonly [x: number, y: number, z: number, marks?: readonly number[]];

/**
 * One street running north from the origin, homes on its left and shops on its right, with a park
 * behind the shops.
 */
function town(pavementM: number): DrawnCity {
  const corners: number[] = [];
  const marks: number[] = [];
  const kinds: number[] = [];
  const quad = (kind: number, a: Corner, b: Corner, c: Corner, d: Corner): void => {
    for (const corner of [a, b, c, a, c, d]) {
      corners.push(corner[0], corner[1], corner[2]);
      marks.push(...(corner[3] ?? [0, 0, 0, 0]));
    }
    kinds.push(kind, kind);
  };
  const strip = (kind: number, from: number, to: number, flags: number): void => {
    const corner = (across: number, along: number): Corner => [
      -across,
      0,
      -along,
      [
        (across + 100) * 100,
        (along + MOUTH_ZERO_M) * 100,
        (LONG_M - along + MOUTH_ZERO_M) * 100,
        flags * FLAG_CM + HALF_M * 100,
      ],
    ];
    quad(kind, corner(from, 0), corner(to, 0), corner(to, LONG_M), corner(from, LONG_M));
  };
  const wallM = HALF_M + pavementM;
  strip(SF_SURFACE.road, -HALF_M, HALF_M, 0);
  strip(SF_SURFACE.ground, HALF_M, wallM, ROAD_FLAG.kerbside);
  strip(SF_SURFACE.ground, -wallM, -HALF_M, ROAD_FLAG.kerbside);
  const block = (kind: number, x: number, outX: number): void => {
    quad(kind, [x, 0, 0], [x, 9, 0], [x, 9, -LONG_M], [x, 0, -LONG_M]);
    quad(SF_SURFACE.roof, [x, 9, 0], [outX, 9, 0], [outX, 9, -LONG_M], [x, 9, -LONG_M]);
  };
  block(SF_SURFACE.home, -wallM, -wallM - 12);
  block(SF_SURFACE.shop, wallM, wallM + 12);
  const { minX, maxX, minZ, maxZ } = PARK;
  quad(SF_SURFACE.grass, [minX, 2, minZ], [maxX, 2, minZ], [maxX, 2, maxZ], [minX, 2, maxZ]);
  return {
    count: kinds.length,
    corners: new Float32Array(corners),
    marks: new Uint16Array(marks),
    kinds: new Uint8Array(kinds),
  };
}

const isTree = ({ kind }: FurnitureItem): boolean => kind <= SF_FURNITURE.cypress;
const inPark = ({ x }: FurnitureItem): boolean => x > 30;
const plan = (pavementM: number, doors: readonly Doorway[] = []): readonly FurnitureItem[] =>
  planFurniture(town(pavementM), doors, []);

describe('planFurniture', () => {
  const wide = plan(4.4);
  const street = wide.filter((item) => !inPark(item));

  it('puts nothing in the road, in a building or within three metres of a shopfront', () => {
    expect(street.length).toBeGreaterThan(20);
    for (const { x } of street) {
      expect(Math.abs(x)).toBeGreaterThan(HALF_M);
      expect(x).toBeGreaterThan(-HALF_M - 4.4 + 1);
      expect(x).toBeLessThanOrEqual(HALF_M + 4.4 - 3);
    }
  });

  it('plants wide pavements every ten to fourteen metres, away from the corners', () => {
    for (const side of [-1, 1]) {
      const along = street
        .filter((item) => isTree(item) && Math.sign(item.x) === side)
        .map(({ z }) => -z)
        .sort((a, b) => a - b);
      expect(along.length).toBeGreaterThan(5);
      expect(along[0]).toBeGreaterThan(8);
      expect(along.at(-1)).toBeLessThan(LONG_M - 8);
      const gaps = along.slice(1).map((at, i) => at - along[i]!);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(9.9);
      // Where one is missing there are two gaps in one, and so most are what was asked for.
      const regular = gaps.filter((gap) => gap <= 14);
      expect(regular.length).toBeGreaterThan(gaps.length / 2);
    }
  });

  it('leaves a narrow pavement to those who walk on it', () => {
    expect(plan(2).filter((item) => !inPark(item) && isTree(item))).toEqual([]);
  });

  it('stands lamps at the kerb where the road is lit, with their arms over it', () => {
    const lamps = street.filter(({ kind }) => kind === SF_FURNITURE.lamp);
    expect(lamps.length).toBeGreaterThanOrEqual(8);
    for (const { x, z, headingRad } of lamps) {
      expect(Math.abs(x)).toBeCloseTo(HALF_M + 0.5, 1);
      // Facing north, the left is west.
      expect(-z % 60).toBeCloseTo(x < 0 ? 15 : 45, 1);
      expect(Math.sin(headingRad)).toBeCloseTo(-Math.sign(x), 2);
    }
  });

  it('keeps the way out of a door clear, and where somebody arrives', () => {
    const [tree] = street.filter((item) => isTree(item) && item.x < 0);
    const door = { x: -HALF_M - 4.4, z: tree!.z, headingRad: Math.PI / 2 };
    const isNear = ({ x, z }: FurnitureItem): boolean => x < 0 && Math.abs(z - door.z) < 2.5;
    expect(street.some(isNear)).toBe(true);
    expect(plan(4.4, [door]).some(isNear)).toBe(false);

    const start = { x: tree!.x, z: tree!.z };
    const arrived = planFurniture(town(4.4), [], [start]);
    expect(arrived.every(({ x, z }) => Math.hypot(x - start.x, z - start.z) >= 9)).toBe(true);
  });

  it('sets what stands beside a path down on the lawn there, which may slope away from it', () => {
    const heightAt = (x: number): number => x * 0.4;
    const corners: number[] = [];
    const marks: number[] = [];
    const kinds: number[] = [];
    const strip = (kind: number, from: number, to: number, ribbon: boolean): void => {
      const corner = (across: number, along: number): void => {
        corners.push(across, ribbon ? 0.05 : heightAt(across), -along);
        const mark = [(100 - across) * 100, (along + MOUTH_ZERO_M) * 100, (LONG_M - along + MOUTH_ZERO_M) * 100, 100]; // prettier-ignore
        marks.push(...(ribbon ? mark : [0, 0, 0, 0]));
      };
      for (const [x, z] of [[from, 0], [to, 0], [to, LONG_M], [from, 0], [to, LONG_M], [from, LONG_M]] as const) corner(x, z); // prettier-ignore
      kinds.push(kind, kind);
    };
    strip(SF_SURFACE.grass, -20, 20, false);
    strip(SF_SURFACE.ground, -1, 1, true);
    const set = planFurniture(
      {
        count: kinds.length,
        corners: new Float32Array(corners),
        marks: new Uint16Array(marks),
        kinds: new Uint8Array(kinds),
      },
      [],
      [],
    ).filter(({ x, kind }) => Math.abs(x) < 2.5 && !isTree({ kind } as FurnitureItem));
    expect(set.length).toBeGreaterThan(5);
    for (const { x, y } of set) expect(y).toBeCloseTo(heightAt(x), 1);
  });

  it('fills a park with groves and leaves lawns between them', () => {
    const trees = wide.filter((item) => inPark(item) && isTree(item));
    for (const { x, y, z } of trees) {
      expect(y).toBeCloseTo(2, 1);
      expect(x > PARK.minX && x < PARK.maxX && z > PARK.minZ && z < PARK.maxZ).toBe(true);
    }
    const squares = new Map<string, number>();
    for (const { x, z } of trees) {
      const key = `${String(Math.floor(x / 25))} ${String(Math.floor(z / 25))}`;
      squares.set(key, (squares.get(key) ?? 0) + 1);
    }
    const counts = [...squares.values()].sort((a, b) => b - a);
    // Spread evenly, no square would hold twice its share.
    expect(counts[0]).toBeGreaterThan((2 * trees.length) / ((200 / 25) * (220 / 25)));
    trees.forEach((tree, i) => {
      for (const other of trees.slice(i + 1)) {
        expect(Math.hypot(tree.x - other.x, tree.z - other.z)).toBeGreaterThanOrEqual(4.6);
      }
    });
  });

  it('hangs nothing on a pavement that falls over the edge of a quay', () => {
    const quay = town(4.4);
    // The outer edge of every pavement nine metres down, with what stood on it left in the air.
    for (let i = 0; i < quay.corners.length; i += 3) {
      const isEdge = Math.abs(Math.abs(quay.corners[i]!) - HALF_M - 4.4) < 0.01;
      if (isEdge && quay.kinds[Math.floor(i / 9)] === SF_SURFACE.ground) quay.corners[i + 1] = -9;
    }
    expect(planFurniture(quay, [], []).filter((item) => !inPark(item))).toEqual([]);
  });

  it('leaves out what stands well in the road, and not what stands at its kerb', () => {
    const isRoad = (x: number): boolean => Math.abs(x) < HALF_M;
    expect(isOnTar(isRoad, 0, 0)).toBe(true);
    expect(isOnTar(isRoad, HALF_M - 0.5, 0)).toBe(false);
    expect(isOnTar(isRoad, HALF_M + 0.5, 0)).toBe(false);
  });

  it('comes to the same every time', () => {
    expect(plan(4.4)).toEqual(wide);
  });
});

const content = (name: string): URL => new URL(`../../../../content/sf/${name}`, import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(content(name))).buffer;

describe.skipIf(!existsSync(content('furniture.bin')) || !existsSync(content('ground.bin')))(
  'the furniture that is shipped',
  () => {
    it('is small, stands off the roads and is in front of no door', async () => {
      const file = read('furniture.bin');
      expect(file.byteLength).toBeLessThan(400_000);
      const furniture = await decodeFurniture(file);
      const { isRoad } = await decodeSfGround(read('ground.bin'));
      const { x, z } = furniture;
      expect(x.length).toBeGreaterThan(50_000);
      // The mask is in cells of two metres, so a kerb may be in one. The carriageway is in many.
      const isInRoad = (at: number): boolean =>
        [-2, 0, 2].every((dx) => [-2, 0, 2].every((dz) => isRoad(x[at]! + dx, z[at]! + dz)));
      const inRoad = Array.from(x.keys()).filter(isInRoad);
      expect(inRoad.length / x.length).toBeLessThan(0.002);

      for (const door of DOORS.filter(({ world }) => world === 'city')) {
        for (const outM of [0.5, 1.5, 3]) {
          const px = door.x + Math.sin(door.headingRad) * outM;
          const pz = door.z + Math.cos(door.headingRad) * outM;
          let nearest = Infinity;
          for (let i = 0; i < x.length; i += 1) {
            nearest = Math.min(nearest, Math.hypot(x[i]! - px, z[i]! - pz));
          }
          expect(nearest).toBeGreaterThan(1.5);
        }
      }
    });
  },
);

describe.skipIf(!existsSync(content('outer/furniture.bin')))('the lamps round the model', () => {
  it('stand clear of those of the model, which go on along the same streets', async () => {
    const lamps = async (name: string): Promise<readonly (readonly [number, number])[]> => {
      const { cols, rows, first, x, z } = await decodeFurniture(read(name));
      const from = first[SF_FURNITURE.lamp * cols * rows]!;
      const to = first[(SF_FURNITURE.lamp + 1) * cols * rows]!;
      return Array.from({ length: to - from }, (_, at) => [x[from + at]!, z[from + at]!] as const);
    };
    const [model, outer] = [await lamps('furniture.bin'), await lamps('outer/furniture.bin')];
    expect(model.length).toBeGreaterThan(1000);
    expect(outer.length).toBeGreaterThan(5000);
    // Only those in the same 14 m strip or in one beside it can be under 14 m away.
    const strips = new Map<number, (readonly [number, number])[]>();
    for (const lamp of model) {
      const strip = Math.floor(lamp[0] / 14);
      strips.set(strip, [...(strips.get(strip) ?? []), lamp]);
    }
    const tooClose = outer.filter(([ax, az]) =>
      [-1, 0, 1].some((side) =>
        strips
          .get(Math.floor(ax / 14) + side)
          ?.some(([bx, bz]) => Math.hypot(bx - ax, bz - az) < 13.9),
      ),
    );
    expect(tooClose).toEqual([]);
  });
});
