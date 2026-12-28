/**
 * How high the drawn ground of the park is, asked of the city's own triangles.
 *
 * Lamps and walls are built before the grid of heights that feet go by is there, and the drawn
 * ground is what a seam would show against anyway.
 */

import { type BufferGeometry, type Mesh, Vector3 } from 'three';

import { PARK_RING } from './trees.js';

const CELL_M = 8;
const MARGIN_M = 6;
/** The model's kinds for what can be stood on: roads, pavements, and lawns and paths. */
const isGround = (kind: number): boolean => kind === 5 || kind === 9 || (kind >= 20 && kind < 30);

const keyOf = (x: number, z: number): number =>
  Math.floor(x / CELL_M) * 65_536 + Math.floor(z / CELL_M);

export type HeightAt = (x: number, z: number) => number;

export class ParkGround {
  private readonly cells = new Map<number, number[][]>();
  private last = 0;
  private readonly minX = Math.min(...PARK_RING.map(([x]) => x)) - MARGIN_M;
  private readonly maxX = Math.max(...PARK_RING.map(([x]) => x)) + MARGIN_M;
  private readonly minZ = Math.min(...PARK_RING.map(([, z]) => z)) - MARGIN_M;
  private readonly maxZ = Math.max(...PARK_RING.map(([, z]) => z)) + MARGIN_M;

  get isKnown(): boolean {
    return this.cells.size > 0;
  }

  /** Takes in whatever part of a square of the model lies in the park. */
  add(mesh: Mesh<BufferGeometry>): void {
    const index = mesh.geometry.getIndex();
    if (index === null) return;
    const surface = mesh.geometry.getAttribute('surface');
    const position = mesh.geometry.getAttribute('position');
    const corner = new Vector3();
    for (let i = 0; i + 2 < index.count; i += 3) {
      if (!isGround(surface.getX(index.getX(i)))) continue;
      const at: number[] = [];
      for (let k = 0; k < 3; k += 1) {
        corner.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld);
        at.push(corner.x, corner.y, corner.z);
      }
      const [ax = 0, , az = 0, bx = 0, , bz = 0, cx = 0, , cz = 0] = at;
      const [x0, x1] = [Math.min(ax, bx, cx), Math.max(ax, bx, cx)];
      const [z0, z1] = [Math.min(az, bz, cz), Math.max(az, bz, cz)];
      if (x1 < this.minX || x0 > this.maxX || z1 < this.minZ || z0 > this.maxZ) continue;
      for (let x = Math.floor(x0 / CELL_M); x <= Math.floor(x1 / CELL_M); x += 1) {
        for (let z = Math.floor(z0 / CELL_M); z <= Math.floor(z1 / CELL_M); z += 1) {
          const key = x * 65_536 + z;
          const list = this.cells.get(key);
          if (list === undefined) this.cells.set(key, [at]);
          else list.push(at);
        }
      }
    }
  }

  /** Where nothing is drawn, as high as the last place that was asked for. */
  readonly heightAt: HeightAt = (x, z) => {
    let best = -Infinity;
    for (const at of this.cells.get(keyOf(x, z)) ?? []) {
      const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0] = at;
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-6) continue;
      const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (b < -1e-6 || c < -1e-6 || b + c > 1 + 1e-6) continue;
      best = Math.max(best, ay + (by - ay) * b + (cy - ay) * c);
    }
    if (best > -Infinity) this.last = best;
    return this.last;
  };
}
