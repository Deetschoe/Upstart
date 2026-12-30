import { describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { landOf, seatWalls, type SeatMesh } from './sf-seat.js';

type Point = readonly [x: number, y: number, z: number];

const STEP_M = 1 / 32;

/** A square of streets and houses, put together in metres. */
function square() {
  const indices: number[] = [];
  const positions: number[] = [];
  const surface: number[] = [];
  const facade: number[] = [];
  const quad = (kind: number, wallM: number, ...points: readonly Point[]): number => {
    const first = positions.length / 3;
    for (const point of points) {
      positions.push(...point.map((metres) => Math.round(metres / STEP_M)));
      surface.push(kind, 0, 0, 0);
      facade.push(0, 0, 0, Math.round(wallM * 100));
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    return first;
  };
  return {
    /** Pavement from x 0 to 40, `at` metres high at each. */
    ground(at: (x: number) => number): void {
      quad(SF_SURFACE.ground, 0, [0, at(0), 0], [40, at(40), 0], [40, at(40), 40], [0, at(0), 40]);
    },
    /** @returns The first corner of each wall: north, south, west and east. */
    house(x0: number, x1: number, foot: number, top: number): readonly number[] {
      const wall = (ax: number, az: number, bx: number, bz: number): number =>
        quad(
          SF_SURFACE.home,
          top - foot,
          [ax, foot, az],
          [bx, foot, bz],
          [bx, top, bz],
          [ax, top, az],
        );
      return [
        wall(x0, 10, x1, 10),
        wall(x0, 30, x1, 30),
        wall(x0, 10, x0, 30),
        wall(x1, 10, x1, 30),
      ];
    },
    built(): { mesh: SeatMesh; facade: Uint16Array } {
      return {
        mesh: { indices, positions, stepM: STEP_M, surface },
        facade: Uint16Array.from(facade),
      };
    },
  };
}

const floorOf = (facade: Uint16Array, corner: number, top: number): number =>
  top - facade[corner * 4 + 3]! / 100;

describe('landOf', () => {
  it('knows how high the pavement is, and nothing past its end', () => {
    const plan = square();
    plan.ground((x) => x / 10);
    const land = landOf(plan.built().mesh);
    expect(land.heightAt(20, 20)).toBeCloseTo(2, 1);
    expect(land.heightAt(60, 20)).toBeNaN();
  });

  it('does not take a roof or a wall for the ground', () => {
    const plan = square();
    plan.house(10, 30, 0, 9);
    expect(landOf(plan.built().mesh).heightAt(10, 20)).toBeNaN();
  });
});

describe('seatWalls', () => {
  it('lifts a sunken ground floor to the pavement, and all round the house alike', () => {
    const plan = square();
    plan.ground((x) => x / 40);
    const walls = plan.house(10, 30, -1, 9);
    const { mesh, facade } = plan.built();
    seatWalls(mesh, facade);
    const floors = walls.map((corner) => floorOf(facade, corner, 9));
    expect(new Set(floors).size).toBe(1);
    expect(floors[0]).toBeGreaterThan(0.4);
    expect(floors[0]).toBeLessThan(0.9);
  });

  it('writes the same on every corner of a wall', () => {
    const plan = square();
    plan.ground(() => 2);
    const [north = 0] = plan.house(10, 30, 0, 9);
    const { mesh, facade } = plan.built();
    seatWalls(mesh, facade);
    const heights = [0, 1, 2, 3].map((corner) => facade[(north + corner) * 4 + 3]);
    expect(heights).toEqual([695, 695, 695, 695]);
  });

  it('builds a house on a hill in steps', () => {
    const plan = square();
    plan.ground((x) => x / 5);
    const [, , west = 0, east = 0] = plan.house(10, 30, 1, 14);
    const { mesh, facade } = plan.built();
    seatWalls(mesh, facade);
    const [low, high] = [floorOf(facade, west, 14), floorOf(facade, east, 14)];
    expect(low).toBeGreaterThan(1.4);
    expect(low).toBeLessThan(2.6);
    expect(high).toBeGreaterThan(5.4);
    expect(high).toBeLessThan(6.6);
  });

  it('keeps the shop windows of a wall up a steep street above the pavement', () => {
    const plan = square();
    plan.ground((x) => x / 5);
    const [north = 0] = plan.house(10, 30, 1, 14);
    const { mesh, facade } = plan.built();
    seatWalls(mesh, facade);
    // The street climbs from 2 to 6 m along it.
    expect(floorOf(facade, north, 14)).toBeGreaterThan(4.8);
  });

  it('leaves a house alone where no ground is known', () => {
    const plan = square();
    plan.house(10, 30, 0, 9);
    const { mesh, facade } = plan.built();
    const before = [...facade];
    seatWalls(mesh, facade);
    expect([...facade]).toEqual(before);
  });

  it('rounds to the steps of a simple copy', () => {
    const plan = square();
    plan.ground(() => 1.3);
    const [north = 0] = plan.house(10, 30, 0, 9);
    const { mesh, facade } = plan.built();
    seatWalls(mesh, facade, landOf(mesh), 50);
    expect(facade[north * 4 + 3]! % 50).toBe(0);
  });
});
