/**
 * The small houses on lawns, playgrounds and squares, at the height they have.
 *
 * The model makes everything it knows no height of twenty metres tall. In a row of houses that is
 * near enough. But a park's lavatory, kiosk or pavilion stood as a tower of six floors in the
 * middle of the grass, and Union Square alone had seven of them.
 */
import type { BufferGeometry } from 'three';

import { heightAt, type Survey } from './sf-land.js';
import type { LandKind, LandShape } from './sf-land-use.js';
import { eachFace, isInRow, isOver, remove, roofsOf, type Roof } from './sf-tidy.js';

/** As tall as a house the model knew nothing about, over the lowest of its walls. */
const UNKNOWN_M = 20;
const NEAR_M = 1.5;
/** Nothing bigger is a kiosk. */
const KIOSK_M2 = 260;
/** Over the highest of the ground round it. */
const ONE_FLOOR_M = 3.4;
const OPEN: ReadonlySet<LandKind> = new Set<LandKind>([
  'grass',
  'wood',
  'sand',
  'paving',
  'play',
  'pitch',
]);

/** A house somebody has looked up. */
export interface KnownHouse {
  /** Anywhere under its roof, in metres of the plan. */
  readonly x: number;
  readonly y: number;
  /** Over the ground, or 0 for one that is not there any more. */
  readonly highM: number;
}

/** Changes the geometry it is given, and says how many houses it took away and how many it cut. */
export function settleParkHouses(
  buildings: readonly BufferGeometry[],
  survey: Survey,
  shapes: readonly LandShape[],
  horizontalScale: number,
  known: readonly KnownHouse[] = [],
): { readonly gone: number; readonly lowered: number } {
  const roofs = roofsOf(buildings, horizontalScale);
  const open = shapes.filter(({ kind }) => OPEN.has(kind));
  const gone = new Set<Roof>();
  const low = new Map<Roof, number>();
  const over = (x: number, y: number): readonly Roof[] =>
    roofs.filter((roof) => roof.faces.some((face) => isOver(face, x, y)));
  for (const { x, y, highM } of known) {
    for (const roof of over(x, y)) {
      if (highM === 0) gone.add(roof);
      else low.set(roof, highM);
    }
  }
  for (const roof of roofs) {
    if (gone.has(roof) || low.has(roof) || roof.area > KIOSK_M2) continue;
    if (Math.abs(roof.top - roof.foot - UNKNOWN_M) > NEAR_M) continue;
    const [x, y] = middleOf(roof);
    if (!open.some((shape) => isIn(shape, x, y))) continue;
    if (isInRow(roof, (atX, atY) => near(roofs, atX, atY))) continue;
    low.set(roof, ONE_FLOOR_M);
  }
  lower(buildings, survey, horizontalScale, low);
  remove(buildings, horizontalScale, roofs, gone);
  return { gone: gone.size, lowered: low.size };
}

const REACH_M = 60;
const near = (roofs: readonly Roof[], x: number, y: number): readonly Roof[] =>
  roofs.filter(({ faces: [first] }) =>
    first === undefined ? false : Math.hypot(first[0] - x, first[1] - y) < REACH_M,
  );

function middleOf({ faces }: Roof): readonly [number, number] {
  let [x, y] = [0, 0];
  for (const [ax, ay, bx, by, cx, cy] of faces) {
    x += (ax + bx + cx) / (3 * faces.length);
    y += (ay + by + cy) / (3 * faces.length);
  }
  return [x, y];
}

function isIn({ rings }: LandShape, x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length] ?? from;
      if (from.y > y === to.y > y) return;
      if (x < ((to.x - from.x) * (y - from.y)) / (to.y - from.y) + from.x) inside = !inside;
    });
  }
  return inside;
}

function lower(
  buildings: readonly BufferGeometry[],
  survey: Survey,
  scale: number,
  low: ReadonlyMap<Roof, number>,
): void {
  const tops = new Map<string, number>();
  for (const [roof, highM] of low) {
    const corners = roof.faces.flatMap(([ax, ay, bx, by, cx, cy]) => [
      [ax, ay],
      [bx, by],
      [cx, cy],
    ]);
    const ground = Math.max(
      ...corners.map(([x = 0, y = 0]) => heightAt(survey, x / scale, y / scale)),
    );
    for (const [x = 0, y = 0] of corners) tops.set(cornerOf(x, y, roof.top), ground + highM);
  }
  for (const building of buildings) {
    const position = building.getAttribute('position');
    const index = building.getIndex();
    const to = new Map<number, number>();
    let at = 0;
    eachFace(building, scale, () => {
      for (let i = at; index !== null && i < at + 3; i += 1) {
        const vertex = index.getX(i);
        const x = position.getX(vertex) * scale;
        const y = position.getY(vertex) * scale;
        const top = tops.get(cornerOf(x, y, position.getZ(vertex)));
        if (top !== undefined) to.set(vertex, top);
      }
      at += 3;
    });
    for (const [vertex, z] of to) position.setZ(vertex, z);
  }
}

const cornerOf = (x: number, y: number, z: number): string =>
  `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
