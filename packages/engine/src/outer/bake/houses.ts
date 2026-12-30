/**
 * Puts up the houses round the model: walls, a flat roof, and a colour that suits the street.
 *
 * Reads `content/osm/outer-houses.txt`, which `scripts/outer/houses.mjs` writes and explains.
 */
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';

import { heightAt, type Survey } from '../../world/sf-land.js';
import type { SfPlacement } from '../../world/sf-source.js';
import { ROOF_STEPS } from '../../world/sf-surface.js';
import { roofStepFor, type HouseUse } from '../districts.js';
import { squareAt, squareName } from '../ground.js';
import type { Place } from './frame.js';

export interface Footprint {
  readonly use: HouseUse;
  readonly heightM: number;
  /** The outline, then the yards inside it. Metres of the game. */
  readonly rings: readonly (readonly Place[])[];
  readonly centre: Place;
  /** The square it belongs to, all of it. */
  readonly square: string;
}

const USES: Readonly<Record<string, HouseUse>> = Object.freeze({ h: 'home', s: 'shop', w: 'shed' });
/** How far a wall goes down past the lowest ground beside it, so that no light shows under it. */
const FOOT_M = 0.5;
/** Along a wall the ground is looked at this often. The survey has a point every 2 m near a street. */
const LOOK_M = 2;
/** So much of a wall is over the ground wherever one stands beside it: a door with a roof on it. */
const LEAST_WALL_M = 2.4;
/** What stands this near a wall leans on it, and a wall so far down has its ground floor out of sight. */
const LEANS_M = 1.4;
const GROUND_FLOOR_M = 3.3;

export function readHouses(text: string): readonly Footprint[] {
  const houses: Footprint[] = [];
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const [letter = '', high = '', ...rest] = line.split(' ');
    const use = USES[letter];
    if (use === undefined || !(Number(high) > 0)) {
      throw new Error(`Not a line of the house file: ${line.slice(0, 60)}`);
    }
    const rings = rest
      .join(' ')
      .split(' / ')
      .map((outline) => {
        const steps = outline.split(' ').map(Number);
        const ring: Place[] = [];
        let [x, z] = [0, 0];
        for (let at = 0; at + 1 < steps.length; at += 2) {
          x += steps[at]!;
          z += steps[at + 1]!;
          ring.push({ x: x / 10, z: z / 10 });
        }
        return ring;
      });
    const outline = rings[0]!;
    const centre = {
      x: outline.reduce((sum, { x }) => sum + x, 0) / outline.length,
      z: outline.reduce((sum, { z }) => sum + z, 0) / outline.length,
    };
    const square = squareName(squareAt(centre.x, centre.z));
    houses.push({ use, heightM: Number(high) / 10, rings, centre, square });
  }
  return houses;
}

/** Whether a corner of the house is somewhere, such as over the edge of the ground it belongs to. */
export function reaches({ rings }: Footprint, isThere: (x: number, z: number) => boolean): boolean {
  return rings[0]!.some(({ x, z }) => isThere(x, z));
}

/** Walls run with the house on their left, seen on a map with north up. */
function turned(ring: readonly Vector2[], left: boolean): readonly Vector2[] {
  return ShapeUtils.area([...ring]) > 0 === left ? ring : [...ring].reverse();
}

/**
 * Corners for a mesh of the model's kind: `x` and `y` in its own units, `z` up.
 *
 * @param survey The ground they stand on, or null for the roofs alone, at the height they are given.
 */
export function buildHouses(
  houses: readonly Footprint[],
  survey: Survey | null,
  { horizontalScale, offsetX, offsetZ }: SfPlacement,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const face = (corners: readonly (readonly number[])[], normal: readonly number[]): void => {
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...normal);
    }
  };
  const isHouse = survey === null ? null : occupied(houses);
  for (const { use, heightM, rings, centre } of houses) {
    const local = rings.map((ring, n) =>
      turned(
        ring.map(
          ({ x, z }) =>
            new Vector2((x - offsetX) / horizontalScale, (offsetZ - z) / horizontalScale),
        ),
        n === 0,
      ),
    );
    const outline = local[0]!;
    const groundAt = ({ x, y }: Vector2): number => (survey === null ? 0 : heightAt(survey, x, y));
    const grounds = outline.map(groundAt);
    const mean = grounds.reduce((sum, y) => sum + y, 0) / grounds.length;
    // A long house on a slope still has to clear the uphill end of its own ground.
    const highest = Math.max(...looks(outline, horizontalScale).map(groundAt));
    const wanted = Math.max(mean + heightM, highest + LEAST_WALL_M);
    const pick = Math.abs(Math.round(centre.x * 7 + centre.z * 13));
    const topFor = (roof: number): number =>
      roofStepFor(Math.round(roof * ROOF_STEPS), roof - Math.min(...grounds), use, centre.x, centre.z, pick) / ROOF_STEPS; // prettier-ignore
    const first = topFor(wanted);
    // The roof that wears the right colour may lie lower than was asked for.
    const short = highest + LEAST_WALL_M - first;
    const top = short > 0.3 ? topFor(wanted + short) : first;

    const holes = local.slice(1);
    const corners = local.flat();
    for (const triangle of ShapeUtils.triangulateShape(
      [...outline],
      holes.map((hole) => [...hole]),
    )) {
      const three = triangle.map((at) => corners[at]!);
      const up = ShapeUtils.area(three) > 0 ? three : [...three].reverse();
      face(
        up.map(({ x, y }) => [x, y, top]),
        [0, 0, 1],
      );
    }
    if (survey === null) {
      continue;
    }
    const mapped = (at: Vector2): Place => ({
      x: at.x * horizontalScale + offsetX,
      z: offsetZ - at.y * horizontalScale,
    });
    for (const ring of local) {
      ring.forEach((from, n) => {
        const to = ring[(n + 1) % ring.length]!;
        const run = to.clone().sub(from);
        const long = run.length();
        if (long === 0) {
          return;
        }
        const count = Math.max(1, Math.ceil((long * horizontalScale) / LOOK_M));
        const [start, end] = [groundAt(from), groundAt(to)];
        let gap = 0;
        for (let look = 1; look < count; look += 1) {
          const share = look / count;
          const ground = groundAt(from.clone().addScaledVector(run, share));
          gap = Math.max(gap, start + (end - start) * share - ground);
        }
        const normal = [run.y / long, -run.x / long, 0] as const;
        const beside = (share: number): boolean => {
          const { x, z } = mapped(from.clone().addScaledVector(run, share));
          return isHouse!(x + normal[0] * LEANS_M, z - normal[1] * LEANS_M);
        };
        // The painter puts a door in every wall. Uphill of a neighbour it would open on their roof.
        const hidden = ring === outline && [0.2, 0.5, 0.8].filter(beside).length > 1;
        const down = gap + FOOT_M + (hidden ? GROUND_FLOOR_M : 0);
        const low = Math.min(top - 0.1, start - down);
        const lower = Math.min(top - 0.1, end - down);
        // The painter knows a wall's foot by the corners its two triangles share.
        face([[from.x, from.y, low], [to.x, to.y, lower], [to.x, to.y, top]], normal); // prettier-ignore
        face([[from.x, from.y, low], [to.x, to.y, top], [from.x, from.y, top]], normal); // prettier-ignore
      });
    }
  }
  return welded(positions, normals);
}

/** Says whether a house stands somewhere. */
function occupied(houses: readonly Footprint[]): (x: number, z: number) => boolean {
  const CELL_M = 16;
  const cells = new Map<string, (readonly Place[])[]>();
  for (const { rings } of houses) {
    const outline = rings[0]!;
    const cellOf = (values: readonly number[]): readonly number[] =>
      [Math.min(...values), Math.max(...values)].map((value) => Math.floor(value / CELL_M));
    const [west, east] = cellOf(outline.map(({ x }) => x));
    const [north, south] = cellOf(outline.map(({ z }) => z));
    for (let col = west!; col <= east!; col += 1) {
      for (let row = north!; row <= south!; row += 1) {
        const key = `${col},${row}`;
        cells.set(key, [...(cells.get(key) ?? []), outline]);
      }
    }
  }
  return (x, z) =>
    (cells.get(`${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`) ?? []).some((outline) =>
      outline.reduce((within, from, n) => {
        const to = outline[(n + 1) % outline.length]!;
        const crosses =
          from.z > z !== to.z > z &&
          x < from.x + ((z - from.z) / (to.z - from.z)) * (to.x - from.x);
        return crosses ? !within : within;
      }, false),
    );
}

/** Places all along the walls, near enough together that no rise of the ground is missed. */
function looks(ring: readonly Vector2[], scale: number): readonly Vector2[] {
  return ring.flatMap((from, n) => {
    const run = ring[(n + 1) % ring.length]!.clone().sub(from);
    const count = Math.max(1, Math.ceil((run.length() * scale) / LOOK_M));
    return Array.from({ length: count }, (_, at) => from.clone().addScaledVector(run, at / count));
  });
}

/** Shares the corners that are alike, which is what the painter and the cutter look for. */
function welded(positions: readonly number[], normals: readonly number[]): BufferGeometry {
  const known = new Map<string, number>();
  const [place, light, indices]: [number[], number[], number[]] = [[], [], []];
  for (let at = 0; at < positions.length; at += 3) {
    const corner = positions.slice(at, at + 3);
    const normal = normals.slice(at, at + 3);
    const key = [...corner, ...normal].join();
    let index = known.get(key);
    if (index === undefined) {
      index = place.length / 3;
      known.set(key, index);
      place.push(...corner);
      light.push(...normal);
    }
    indices.push(index);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(light), 3));
  geometry.setIndex(indices);
  return geometry;
}
