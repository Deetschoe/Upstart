/**
 * Takes the underground stations off the top of Market Street.
 *
 * The model stands a block on the outline of every building on the map, and the map has outlines
 * for stations that are wholly under the ground. So five towers up to seventy metres tall stand in
 * the middle of Market Street and its neighbours, with the street going in at one end and out at
 * the other. No real building is like that: a street may pass under one, but only across it.
 */
import type { BufferGeometry } from 'three';

import type { Way } from './sf-ways.js';

const SAMPLE_M = 2;
/**
 * Metres of street under a roof, for a roof as long as it is wide being 1. The stations come to
 * five and more, and the next after them, a warehouse a freeway goes through, to 1.3.
 */
const MOST_STREET = 3;
/** Faces with less than this to them, seen from above, are walls. In square metres. */
const WALL_M2 = 1e-3;
const CELL_M = 20;

/** A run of triangles that all reach the same height: the roof of one building, or its walls. */
export interface Block {
  readonly top: number;
  /** One of its corners, in metres. */
  readonly x: number;
  readonly y: number;
  /** What of it faces up, six numbers a triangle, in metres. */
  readonly roof: (readonly number[])[];
  area: number;
  streetM: number;
  readonly building: BufferGeometry;
  readonly from: number;
  to: number;
}

/** Removes them from the geometry it is given, and says how many there were. */
export function clearStations(
  buildings: readonly BufferGeometry[],
  ways: readonly Way[],
  horizontalScale: number,
): number {
  const blocks = buildings.flatMap((building) => blocksOf(building, horizontalScale));
  const table = new Map<string, Set<Block>>();
  for (const block of blocks) {
    for (const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0] of block.roof) {
      const toX = Math.floor(Math.max(ax, bx, cx) / CELL_M);
      const toY = Math.floor(Math.max(ay, by, cy) / CELL_M);
      for (let col = Math.floor(Math.min(ax, bx, cx) / CELL_M); col <= toX; col += 1) {
        for (let row = Math.floor(Math.min(ay, by, cy) / CELL_M); row <= toY; row += 1) {
          const key = `${String(col)},${String(row)}`;
          const here = table.get(key);
          if (here === undefined) {
            table.set(key, new Set([block]));
          } else {
            here.add(block);
          }
        }
      }
    }
  }

  for (const { kind, level, points } of ways) {
    if (['path', 'steps', 'mall', 'service'].includes(kind) || level < 0) {
      continue;
    }
    points.slice(1).forEach((to, index) => {
      const from = points[index]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.round(length / SAMPLE_M));
      for (let step = 0; step < steps; step += 1) {
        const x = from.x + ((to.x - from.x) * (step + 0.5)) / steps;
        const y = from.y + ((to.y - from.y) * (step + 0.5)) / steps;
        const key = `${String(Math.floor(x / CELL_M))},${String(Math.floor(y / CELL_M))}`;
        for (const block of table.get(key) ?? []) {
          if (block.roof.some((face) => isOver(face, x, y))) {
            block.streetM += length / steps;
          }
        }
      }
    });
  }

  const stations = blocks.filter(({ area, streetM }) => streetM > MOST_STREET * Math.sqrt(area));
  removeBlocks(blocks, stations);
  return stations.length;
}

/** Takes buildings out of their geometry, given all blocks there are and the ones that are to go. */
export function removeBlocks(blocks: readonly Block[], gone: readonly Block[]): void {
  // The walls are kept apart from their roof, so they are known by their height and their place.
  const spent = blocks.filter((block) =>
    gone.some((one) => block.top === one.top && isWithin(one, block)),
  );
  for (const building of new Set(spent.map((block) => block.building))) {
    const index = building.getIndex()!;
    const mine = spent.filter((block) => block.building === building);
    building.setIndex(
      Array.from(index.array).filter(
        (_, at) => !mine.some(({ from, to }) => at >= from && at < to),
      ),
    );
  }
}

function isWithin({ roof }: Block, { x, y }: Block): boolean {
  const xs = roof.flatMap((face) => face.filter((_, at) => at % 2 === 0));
  const ys = roof.flatMap((face) => face.filter((_, at) => at % 2 === 1));
  return (
    x > Math.min(...xs) - SAMPLE_M &&
    x < Math.max(...xs) + SAMPLE_M &&
    y > Math.min(...ys) - SAMPLE_M &&
    y < Math.max(...ys) + SAMPLE_M
  );
}

/** Every building of a geometry, in metres of the map and with its `top` as the model has it. */
export function blocksOf(building: BufferGeometry, scale: number): readonly Block[] {
  const position = building.getAttribute('position');
  const index = building.getIndex();
  const blocks: Block[] = [];
  for (let at = 0; index !== null && at + 2 < index.count; at += 3) {
    const corners = [index.getX(at), index.getX(at + 1), index.getX(at + 2)];
    const height = Math.max(...corners.map((corner) => position.getZ(corner)));
    const face = corners.flatMap((corner) => [
      position.getX(corner) * scale,
      position.getY(corner) * scale,
    ]);
    let block = blocks[blocks.length - 1];
    if (block?.top !== height) {
      const [x = 0, y = 0] = face;
      block = { top: height, x, y, roof: [], area: 0, streetM: 0, building, from: at, to: at };
      blocks.push(block);
    }
    block.to = at + 3;
    const area = Math.abs(twiceArea(face)) / 2;
    if (area > WALL_M2) {
      block.roof.push(face);
      block.area += area;
    }
  }
  return blocks;
}

function twiceArea([ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0]: readonly number[]): number {
  return (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
}

function isOver(face: readonly number[], x: number, y: number): boolean {
  const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0] = face;
  const area = twiceArea(face);
  const wb = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
  const wc = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
  return wb >= 0 && wc >= 0 && wb + wc <= 1;
}
