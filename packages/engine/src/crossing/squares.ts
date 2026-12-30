/**
 * Opens the city's squares where the cutting is laid, and closes them again behind the player.
 *
 * A square may come or go at any time, as whatever is far off is let go. So it is looked again
 * every now and then what hangs there, and the hole is there only once it is in all of them.
 */

import { Mesh, Matrix4, type Box3, type BufferGeometry, type Object3D } from 'three';

import type { Building } from '../sights/scene.js';
import { isLabSurface } from '../render/sf-lab-shader.js';
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../render/sf-shader.js';
import { CitySquare } from '../world/sf-facing.js';
import { isFarthest } from '../world/sf-squares.js';
import { cutting, type Hole } from './cut.js';

interface Opened {
  readonly square: CitySquare;
  /** What it was drawn from. */
  readonly old: BufferGeometry;
  /** `null` where nothing of it lay in the way. */
  readonly cut: BufferGeometry | null;
  /** Whether that is what is drawn now. */
  isIn: boolean;
}

export interface Squares {
  /** Looks what hangs there now. Not for every frame. */
  look(): void;
  /** Works on what is not open yet, until a moment. */
  work(untilMs: number): void;
  /** All of the ground in the way hangs there, open or not. */
  readonly isThere: boolean;
  /** Every square there is open. */
  readonly isOpen: boolean;
  /** Puts all of it back as it was. */
  close(): void;
}

/** Houses stay, and so does whatever has been built by hand. Lawns and paving are ground. */
export const isKeptKind = (kind: number): boolean =>
  kind < SF_SURFACE.road ||
  (kind >= SF_LANDMARK_SURFACE.plain && kind <= SF_LANDMARK_SURFACE.seats) ||
  isLabSurface(kind);

export function createSquares(scene: Object3D, holes: readonly Hole[]): Squares {
  const xs = holes.flatMap((hole) => hole.filter((_, i) => i % 2 === 0));
  const zs = holes.flatMap((hole) => hole.filter((_, i) => i % 2 === 1));
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minZ, maxZ] = [Math.min(...zs), Math.max(...zs)];
  const opened = new Map<Mesh, Opened>();
  let waiting: { readonly mesh: Mesh; readonly square: CitySquare }[] = [];
  let job: { readonly mesh: Mesh; readonly square: CitySquare; readonly old: BufferGeometry; readonly run: Building<BufferGeometry | null> } | null = null; // prettier-ignore
  const known = new WeakMap<BufferGeometry, boolean>();
  const toWorld = new Matrix4();
  const middles = holes.map((hole): readonly [number, number] => {
    const sum = (from: number): number =>
      hole.reduce((all, value, i) => (i % 2 === from ? all + value : all), 0) / (hole.length / 2);
    return [sum(0), sum(1)];
  });
  let isThere = false;

  function isOver(mesh: Mesh, whole: BufferGeometry): boolean {
    const before = known.get(whole);
    if (before !== undefined) return before;
    if (whole.boundingBox === null) whole.computeBoundingBox();
    const box = whole.boundingBox?.clone().applyMatrix4(mesh.matrixWorld);
    const is =
      box !== undefined && box.max.x > minX && box.min.x < maxX && box.max.z > minZ && box.min.z < maxZ; // prettier-ignore
    known.set(whole, is);
    return is;
  }

  function start({ mesh, square }: { readonly mesh: Mesh; readonly square: CitySquare }): void {
    const old = square.wholeOf(mesh);
    const surface = old.getAttribute('surface');
    toWorld.copy(mesh.matrixWorld);
    job = {
      mesh,
      square,
      old,
      run: cutting(old, toWorld, holes, (corner) => isKeptKind(surface.getX(corner))),
    };
  }

  return {
    look(): void {
      const here = new Map<Mesh, CitySquare>();
      const boxes: Box3[] = [];
      scene.traverse((square) => {
        if (!(square instanceof CitySquare)) return;
        for (const { object } of square.levels) {
          if (!(object instanceof Mesh) || isFarthest(object)) continue;
          const mesh = object as Mesh;
          const whole = opened.get(mesh)?.old ?? square.wholeOf(mesh);
          if (!isOver(mesh, whole)) continue;
          here.set(mesh, square);
          if (whole.boundingBox !== null) {
            boxes.push(whole.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
          }
        }
      });
      for (const [mesh, { old, cut, isIn }] of opened) {
        if (here.has(mesh)) continue;
        // It has been let go, with what it was drawn from at the time.
        opened.delete(mesh);
        if (cut !== null) (isIn ? old : cut).dispose();
      }
      if (job !== null && !here.has(job.mesh)) job = null;
      waiting = [...here]
        .filter(([mesh]) => !opened.has(mesh) && mesh !== job?.mesh)
        .map(([mesh, square]) => ({ mesh, square }));
      isThere = middles.every(([x, z]) =>
        boxes.some(({ min, max }) => x > min.x && x < max.x && z > min.z && z < max.z),
      );
    },
    work(untilMs): void {
      while (performance.now() < untilMs) {
        if (job === null) {
          const next = waiting.pop();
          if (next === undefined) break;
          start(next);
        }
        if (job === null) break;
        const piece = job.run.next();
        if (piece.done !== true) continue;
        const { mesh, square, old } = job;
        job = null;
        opened.set(mesh, { square, old, cut: piece.value, isIn: false });
      }
      if (job !== null || waiting.length > 0) return;
      // All in one frame, or for a moment there would be half a hole.
      for (const [mesh, one] of opened) {
        if (one.isIn || one.cut === null) continue;
        one.square.replace(mesh, one.cut);
        one.isIn = true;
      }
    },
    get isThere(): boolean {
      return isThere;
    },
    get isOpen(): boolean {
      return isThere && job === null && waiting.length === 0 && opened.size > 0;
    },
    close(): void {
      job = null;
      waiting = [];
      for (const [mesh, { square, old, cut, isIn }] of opened) {
        if (cut === null) continue;
        if (isIn && mesh.parent === null) {
          old.dispose();
          continue;
        }
        if (isIn) square.replace(mesh, old);
        cut.dispose();
      }
      opened.clear();
    },
  };
}
