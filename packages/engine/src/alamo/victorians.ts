/**
 * Puts the houses round Alamo Square where the city's model has boxes.
 *
 * The model's own walls and roofs go, and in their place there is one {@link BatchedMesh} with
 * three copies of every house in it. That is one more draw call for the whole neighbourhood. From
 * further off than the model shows its own houses in full, its simpler copies stand in for these.
 */

import {
  BatchedMesh,
  BufferAttribute,
  type BufferGeometry,
  type Camera,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Vector3,
} from 'three';

import { forgetBatch } from '../render/let-go.js';
import { withSfDetail } from '../render/sf-shader.js';
import { CitySquare } from '../world/sf-facing.js';
import { markParts } from '../world/sf-parts.js';
import { isFarthest } from '../world/sf-squares.js';
import { buildCopy, COPIES } from './houses.js';
import { type Plot, PLOTS } from './plots.js';
import { ParkGround } from './park-ground.js';
import { buildPark } from './park.js';

/** Up to which distance the nearer two copies are shown, engine metres. */
const NEAR_M = 62;
const MIDDLE_M = 210;
/** The ones people come for keep their detail across half the park. */
const KNOWN_NEAR_M = 135;
/** How much closer a house must come before the better copy is back. */
const SLACK = 0.93;
/** How far the camera moves before the copies are looked at again. */
const STEP_M = 1.5;

/** The model's kinds that a house is made of: walls, homes, shops, roofs. */
const LAST_HOUSE_KIND = 4;

export interface Victorians {
  readonly mesh: Mesh;
  readonly triangles: number;
  dispose(): void;
}

interface House {
  readonly instance: number;
  /** The three copies, nearest first. */
  readonly copies: readonly [number, number, number];
  readonly x: number;
  readonly z: number;
  readonly nearM: number;
  readonly square: CitySquare | null;
  shown: number;
}

/** Which plot a spot belongs to, if any. Asked for every triangle of a square, so it is a grid. */
export function plotFinder(plots: readonly Plot[]): (x: number, z: number) => Plot | null {
  const CELL_M = 12;
  const key = (cx: number, cz: number): number => cx * 4096 + cz;
  const cells = new Map<number, Plot[]>();
  const rings = new Map<Plot, readonly (readonly [number, number])[]>();
  for (const plot of plots) {
    const [nx, nz] = [Math.sin(plot.headingRad), Math.cos(plot.headingRad)];
    const ring = plot.ring.map(
      ([u, w]) => [plot.x + nz * u + nx * w, plot.z - nx * u + nz * w] as const,
    );
    rings.set(plot, ring);
    const xs = ring.map(([x]) => Math.floor(x / CELL_M));
    const zs = ring.map(([, z]) => Math.floor(z / CELL_M));
    for (let cx = Math.min(...xs); cx <= Math.max(...xs); cx += 1) {
      for (let cz = Math.min(...zs); cz <= Math.max(...zs); cz += 1) {
        const at = key(cx, cz);
        const list = cells.get(at);
        if (list === undefined) cells.set(at, [plot]);
        else list.push(plot);
      }
    }
  }
  return (x, z) => {
    const near = cells.get(key(Math.floor(x / CELL_M), Math.floor(z / CELL_M)));
    return near?.find((plot) => isInside(rings.get(plot) ?? [], x, z)) ?? null;
  };
}

function isInside(ring: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let inside = false;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length] ?? [ax, az];
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside;
  });
  return inside;
}

/** Takes the houses of the plan out of a mesh of the model. Returns the plots it held. */
export function clearPlots(
  mesh: Mesh<BufferGeometry>,
  find: (x: number, z: number) => Plot | null,
): ReadonlySet<Plot> {
  const { geometry } = mesh;
  const index = geometry.getIndex();
  const surface = geometry.getAttribute('surface');
  const position = geometry.getAttribute('position');
  const cleared = new Set<Plot>();
  if (index === null || (surface as BufferAttribute | undefined) === undefined) return cleared;
  const kept = index.array.slice();
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const side = new Vector3();
  let at = 0;
  for (let i = 0; i + 2 < index.count; i += 3) {
    const [ia, ib, ic] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const kind = surface.getX(ia);
    let plot: Plot | null = null;
    if (kind > 0 && kind <= LAST_HOUSE_KIND) {
      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
      const [x, z] = [(a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3];
      // A wall is on the very edge of its house, and two houses may share it: a step inwards tells.
      b.sub(a);
      side.crossVectors(b, c.sub(a)).normalize();
      plot = find(x - side.x * 0.25, z - side.z * 0.25);
    }
    if (plot === null) {
      kept[at] = ia;
      kept[at + 1] = ib;
      kept[at + 2] = ic;
      at += 3;
    } else {
      cleared.add(plot);
    }
  }
  if (cleared.size > 0) {
    geometry.setIndex(new BufferAttribute(kept.slice(0, at), 1));
    markParts(geometry);
  }
  return cleared;
}

class Row extends BatchedMesh {
  readonly houses: House[] = [];
  private readonly eye = new Vector3(Infinity, 0, 0);
  private levels = -1;
  private readonly squares: CitySquare[] = [];

  settle(): void {
    for (const { square } of this.houses) {
      if (square !== null && !this.squares.includes(square)) this.squares.push(square);
    }
  }

  override onBeforeRender(
    ...args: Parameters<BatchedMesh['onBeforeRender']>
  ): ReturnType<BatchedMesh['onBeforeRender']> {
    this.choose(args[2]);
    super.onBeforeRender(...args);
  }

  override raycast(): void {
    // What stands in the way is up to the blockers of `alamo/stoops.ts` and to the ground.
  }

  private choose(camera: Camera): void {
    let levels = 0;
    for (const square of this.squares) levels = levels * 4 + square.getCurrentLevel();
    const at = camera.matrixWorld.elements;
    const [x, y, z] = [at[12], at[13], at[14]];
    if (levels === this.levels && (this.eye.x - x) ** 2 + (this.eye.z - z) ** 2 < STEP_M ** 2) {
      return;
    }
    this.levels = levels;
    this.eye.set(x, y, z);
    for (const house of this.houses) {
      const away = Math.hypot(house.x - x, house.z - z);
      const { nearM, shown } = house;
      const next =
        house.square !== null && house.square.getCurrentLevel() > 0
          ? -1
          : away < nearM * (shown === 0 ? 1 : SLACK)
            ? 0
            : away < Math.max(MIDDLE_M, nearM * 1.6) * (shown >= 0 && shown <= 1 ? 1 : SLACK)
              ? 1
              : 2;
      if (next === shown) continue;
      house.shown = next;
      this.setVisibleAt(house.instance, next >= 0);
      if (next >= 0) this.setGeometryIdAt(house.instance, house.copies[next as 0 | 1 | 2]);
    }
  }
}

/** Builds them all. Meant for the time behind the loading screen: it takes a third of a second. */
export function raiseVictorians(root: Object3D): Victorians | null {
  const find = plotFinder(PLOTS);
  const owners = new Map<Plot, CitySquare>();
  const ground = new ParkGround();
  const squares: CitySquare[] = [];
  for (const square of root.children) {
    if (!(square instanceof CitySquare)) continue;
    const whole = square.levels[0]?.object;
    // On a phone the squares round these may have only their simple copy so far. See `sf-close.ts`.
    if (!(whole instanceof Mesh) || isFarthest(whole) || !isNear(square)) continue;
    squares.push(square);
    ground.add(whole as Mesh<BufferGeometry>);
    for (const plot of clearPlots(whole as Mesh<BufferGeometry>, find)) owners.set(plot, square);
  }
  const plots = PLOTS.filter((plot) => owners.has(plot));
  if (plots.length === 0) return null;

  const built = [
    ...plots.map((plot) => ({
      plot,
      kits: COPIES.map((copy) => buildCopy(plot, copy).geometry()),
      nearM: plot.id.startsWith('house') ? NEAR_M : KNOWN_NEAR_M,
      square: owners.get(plot) ?? null,
    })),
    ...(ground.isKnown ? buildPark(ground.heightAt) : []).map(({ x, z, copies, nearM }) => ({
      plot: { x, z },
      kits: copies,
      nearM,
      square: nearestOf(squares, x, z),
    })),
  ];
  let corners = 0;
  let listed = 0;
  let triangles = 0;
  for (const { kits } of built) {
    for (const kit of new Set(kits)) {
      corners += kit.getAttribute('position').count;
      listed += kit.getIndex()?.count ?? 0;
    }
    triangles += (kits[0]?.getIndex()?.count ?? 0) / 3;
  }
  const material = withSfDetail(new MeshLambertMaterial({ vertexColors: true }), 'victorian');
  const row = new Row(built.length, corners, listed, material);
  row.name = 'victorians';
  row.receiveShadow = true;
  for (const { plot, kits, nearM, square } of built) {
    const stored = new Map<BufferGeometry, number>();
    const ids = kits.map((kit) => {
      const id = stored.get(kit) ?? row.addGeometry(kit);
      stored.set(kit, id);
      return id;
    });
    for (const kit of stored.keys()) kit.dispose();
    const [near = 0, middle = near, far = middle] = ids;
    const spot = 'ring' in plot ? middleOf(plot) : plot;
    row.houses.push({
      instance: row.addInstance(far),
      copies: [near, middle, far],
      x: spot.x,
      z: spot.z,
      nearM,
      square,
      shown: 2,
    });
  }
  row.settle();
  row.computeBoundingSphere();
  forgetBatch(row);
  row.matrixAutoUpdate = false;
  return {
    mesh: row,
    triangles: Math.round(triangles),
    dispose(): void {
      row.removeFromParent();
      row.dispose();
      material.dispose();
    },
  };
}

function middleOf(plot: Plot): { x: number; z: number } {
  const [nx, nz] = [Math.sin(plot.headingRad), Math.cos(plot.headingRad)];
  return {
    x: plot.x + (nz * plot.widthM) / 2 - nx * 2,
    z: plot.z - (nx * plot.widthM) / 2 - nz * 2,
  };
}

function nearestOf(squares: readonly CitySquare[], x: number, z: number): CitySquare | null {
  const away = ({ position }: CitySquare): number =>
    Math.max(Math.abs(position.x - x), Math.abs(position.z - z));
  return squares.reduce<CitySquare | null>(
    (best, square) => (best === null || away(square) < away(best) ? square : best),
    null,
  );
}

/** Whether a square can hold one of the plots at all: they are 500 m, and most are elsewhere. */
function isNear(square: CitySquare): boolean {
  const { x, z } = square.position;
  return PLOTS.some((plot) => Math.abs(plot.x - x) < 700 && Math.abs(plot.z - z) < 700);
}
