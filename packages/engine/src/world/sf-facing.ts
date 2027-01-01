/**
 * Which walls of a distant square can be seen at all from the side the camera is on.
 *
 * Nearly half of a city seen from the air is the far sides of its houses. The graphics card throws
 * those triangles away, but only after every one has been sent and counted. From more than a few
 * hundred metres off, the side a square is seen from hardly changes, so they can be left out
 * beforehand: one list of triangles for each of {@link SIDES} directions and {@link RINGS_M}
 * distances, made the first time the square is seen from there. It leaves out only what faces away
 * from *everywhere* on that side, so the picture is the same to the pixel. The copy for close by has
 * a list that follows the camera instead, see `sf-near.ts`.
 */

import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBufferAttribute,
  LOD,
  MathUtils,
  Matrix3,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  type Camera,
  type GeometryGroup,
  type Mesh,
} from 'three';

import { letGo, NearList } from './sf-near.js';
import { openPacked, shutPacked } from './sf-packed.js';

/** Directions a square is seen from. More would leave out a little more and keep more lists. */
export const SIDES = 24;
/**
 * How far off the lists begin to hold, engine metres, nearest first. The further, the more alike
 * the whole square is seen, and the more can go. Nearer than the first it is drawn whole.
 */
export const RINGS_M: readonly number[] = Object.freeze([350, 600, 1100, 2000]);
/**
 * Edges of the camera heights each list holds for, against the middle of the square, engine metres.
 * From a street no roof can be seen but those lower down the hill, and there is a roof to a house.
 */
export const LEVELS_M: readonly number[] = Object.freeze([-250, -30, 0, 30, 60, 100, 200, 900]);
/** Time for making lists in one go, and how long until the next. Squares that wait are whole. */
const MAKING_MS = 1;
const REST_MS = 8;
/** Lists each copy keeps, the last ones used. Turning back is common, going round is not. */
export const KEPT = 6;

const SIDE_RAD = (2 * Math.PI) / SIDES;

/**
 * From a hill one looks down on roofs, and on all of them at once: there the simpler copies do from
 * {@link FURTHER} times closer by. From a street, or one floor up, nothing changes.
 */
const FURTHER = 2;
const OVER_ROOFS_M = Object.freeze({ from: 35, to: 80 });
/**
 * But never from nearer than this to the middle. A square is 500 m wide, its corners are 354 m off,
 * and the true copy is back a little later than it went: whoever stood on a slope inside would see
 * the rough ground of the simple copy lie over the street.
 */
const INSIDE_M = 390;

/**
 * How many times farther off a square is taken to be by an eye this high above the middle of it.
 *
 * @param takesOverM From how far off the first of its simpler copies is drawn.
 */
export function furtherFrom(aboveM: number, takesOverM = Infinity): number {
  const most = MathUtils.clamp(takesOverM / INSIDE_M, 1, FURTHER);
  return 1 + (most - 1) * MathUtils.smoothstep(aboveM, OVER_ROOFS_M.from, OVER_ROOFS_M.to);
}

/** Which list `eye` needs, counted ring by ring, or `null` where only the whole square will do. */
export function viewOf(middle: Vector3, eye: Vector3): number | null {
  const x = eye.x - middle.x;
  const y = eye.y - middle.y;
  const z = eye.z - middle.z;
  const metresSq = x * x + z * z;
  let ring = RINGS_M.length - 1;
  while (ring >= 0 && metresSq < (RINGS_M[ring] ?? 0) ** 2) {
    ring -= 1;
  }
  const level = LEVELS_M.findIndex((edge) => y < edge) - 1;
  if (ring < 0 || level < 0) {
    return null;
  }
  const turn = Math.atan2(x, z);
  const side = Math.floor((turn < 0 ? turn + 2 * Math.PI : turn) / SIDE_RAD) % SIDES;
  return (level * RINGS_M.length + ring) * SIDES + side;
}

/** Corners as they lie in memory. Asking three for each of them is most of the work otherwise. */
interface Corners {
  readonly array: ArrayLike<number>;
  readonly stride: number;
  readonly offset: number;
  /** What one of its numbers is worth: whole numbers may stand for a share of the longest. */
  readonly worth: number;
}

function cornersOf(whole: BufferGeometry): Corners {
  const position = whole.getAttribute('position');
  const { array } = position;
  const isWhole =
    array instanceof Int16Array ||
    array instanceof Uint16Array ||
    array instanceof Int8Array ||
    array instanceof Uint8Array;
  const worth = position.normalized && isWhole ? MathUtils.denormalize(1, array) : 1;
  if (position instanceof InterleavedBufferAttribute) {
    return { array, stride: position.data.stride, offset: position.offset, worth };
  }
  return { array, stride: position.itemSize, offset: 0, worth };
}

export interface FacingList {
  /** Of the whole list's own width: a copy in 32 bits would be twice the download on the card. */
  readonly corners: Uint16Array | Uint32Array;
  readonly groups: readonly GeometryGroup[];
}

const toLocal = new Matrix4();
const turned = new Matrix3();
const local = new Vector3();
/** Where a list is written before its length is known. Grows to the largest square. */
let draft = new Uint32Array(0);

/**
 * The triangles that face some camera in that view, in their old order and their old groups.
 *
 * `n · (camera - corner)` is linear, so over the whole view it is greatest in one of its
 * two near corners, at its highest or lowest, and nowhere if it grows with distance. The view is
 * brought to the square rather than the square to the view: that is four points against thousands.
 */
export function facingList(
  whole: BufferGeometry,
  toWorld: Matrix4,
  middle: Vector3,
  view: number,
): FacingList {
  const side = view % SIDES;
  const nearest = RINGS_M[Math.floor(view / SIDES) % RINGS_M.length] ?? 0;
  const level = Math.floor(view / SIDES / RINGS_M.length);
  const lowest = LEVELS_M[level] ?? 0;
  const highest = LEVELS_M[level + 1] ?? 0;
  const { array, stride, offset, worth } = cornersOf(whole);

  // A normal is as good in the square's own measure as in the world's, as long as what it is held
  // against is measured the same way. A mirrored square has its normals the other way round.
  toLocal.copy(toWorld).invert();
  turned.setFromMatrix4(toLocal);
  const mirrored = toWorld.determinant() < 0 ? -1 : 1;
  const direction = (x: number, y: number, z: number): readonly [number, number, number] => {
    local
      .set(x, y, z)
      .applyMatrix3(turned)
      .multiplyScalar(mirrored / worth);
    return [local.x, local.y, local.z];
  };
  const [fromX, fromY, fromZ] = direction(Math.sin(side * SIDE_RAD), 0, Math.cos(side * SIDE_RAD));
  const [toX, toY, toZ] = direction(
    Math.sin((side + 1) * SIDE_RAD),
    0,
    Math.cos((side + 1) * SIDE_RAD),
  );
  const [upX, upY, upZ] = direction(0, 1, 0);
  local.copy(middle).applyMatrix4(toLocal).divideScalar(worth);
  const { x: midX, y: midY, z: midZ } = local;

  const index = whole.getIndex()?.array;
  const count = index?.length ?? whole.getAttribute('position').count;
  if (draft.length < count) draft = new Uint32Array(count);
  const stretches: readonly GeometryGroup[] =
    whole.groups.length > 0 ? whole.groups : [{ start: 0, count, materialIndex: 0 }];
  const groups: GeometryGroup[] = [];
  let kept = 0;
  for (const { start, count: long, materialIndex } of stretches) {
    const first = kept;
    const end = Math.min(count, start + long);
    for (let i = start; i + 2 < end; i += 3) {
      const ia = index === undefined ? i : (index[i] ?? 0);
      const ib = index === undefined ? i + 1 : (index[i + 1] ?? 0);
      const ic = index === undefined ? i + 2 : (index[i + 2] ?? 0);
      const a = ia * stride + offset;
      const b = ib * stride + offset;
      const c = ic * stride + offset;
      const ax = array[a] ?? 0;
      const ay = array[a + 1] ?? 0;
      const az = array[a + 2] ?? 0;
      const abX = (array[b] ?? 0) - ax;
      const abY = (array[b + 1] ?? 0) - ay;
      const abZ = (array[b + 2] ?? 0) - az;
      const acX = (array[c] ?? 0) - ax;
      const acY = (array[c + 1] ?? 0) - ay;
      const acZ = (array[c + 2] ?? 0) - az;
      const nx = abY * acZ - abZ * acY;
      const ny = abZ * acX - abX * acZ;
      const nz = abX * acY - abY * acX;
      const outward = Math.max(
        nx * fromX + ny * fromY + nz * fromZ,
        nx * toX + ny * toY + nz * toZ,
      );
      if (outward <= 0) {
        const up = nx * upX + ny * upY + nz * upZ;
        const upward = up * (up > 0 ? highest : lowest);
        const depth = mirrored * (nx * (ax - midX) + ny * (ay - midY) + nz * (az - midZ));
        if (!(outward * nearest + upward - depth > 0)) continue;
      }
      draft[kept] = ia;
      draft[kept + 1] = ib;
      draft[kept + 2] = ic;
      kept += 3;
    }
    if (kept > first) groups.push({ start: first, count: kept - first, materialIndex });
  }
  const corners =
    index instanceof Uint16Array ? Uint16Array.from(draft.subarray(0, kept)) : draft.slice(0, kept);
  return { corners, groups };
}

/** The corners of every triangle that faces some camera in that view, in their old order. */
export function facingIndex(
  whole: BufferGeometry,
  toWorld: Matrix4,
  middle: Vector3,
  view: number,
): Uint16Array | Uint32Array {
  return facingList(whole, toWorld, middle, view).corners;
}

interface Copy {
  readonly mesh: Mesh;
  whole: BufferGeometry;
  readonly middle: Vector3;
  /** The lists made so far by view, the one used longest ago first. */
  readonly made: Map<number, BufferGeometry>;
  /** What the mesh is drawn from now: a view, or `null` for the whole copy. */
  view: number | null;
  /** The copy for close by, and its list as long as it is the one that is shown. */
  readonly isClose: boolean;
  near: NearList | null;
}

/** Tells how long a list took that {@link mayMake} allowed. */
export function madeIn(ms: number): void {
  spentMs += ms;
}

const eye = new Vector3();
let begunMs = 0;
let spentMs = 0;

/** Whether there is time for one more list, so that a leap across the city costs no frame. */
export function mayMake(nowMs: number): boolean {
  if (nowMs - begunMs > REST_MS) {
    begunMs = nowMs;
    spentMs = 0;
  }
  return spentMs < MAKING_MS;
}

let replacedCount = 0;
/** Another number every time a square is drawn from something else, for whoever has measured it. */
export function squaresReplaced(): number {
  return replacedCount;
}

/** One square of the city: its copies by distance, each without the walls behind it. */
export class CitySquare extends LOD {
  private readonly copies: Copy[] = [];

  /**
   * Takes the copies in hand, once the square stands where it will stay.
   *
   * @param close Which of them is the one for close by.
   */
  settle(meshes: readonly Mesh[], close: Mesh | null = null): void {
    for (const mesh of meshes) {
      const whole = mesh.geometry;
      whole.computeBoundingSphere();
      const middle = new Vector3();
      if (whole.boundingSphere !== null) {
        middle.copy(whole.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      }
      const isClose = mesh === close;
      this.copies.push({ mesh, whole, middle, made: new Map(), view: null, isClose, near: null });
    }
  }

  /** Forgets a copy that is about to be freed, and frees the lists made of it. */
  forget(mesh: Mesh): void {
    const at = this.copies.findIndex((copy) => copy.mesh === mesh);
    const [copy] = at < 0 ? [] : this.copies.splice(at, 1);
    if (copy !== undefined) freeLists(copy);
  }

  /** Packs the copy for close by until the camera is, on a device that keeps it packed. */
  rest(): void {
    for (const { isClose, whole } of this.copies) if (isClose) shutPacked(whole);
  }

  /**
   * All of a copy, whatever part of it is being drawn right now. Who reads its corners, or draws
   * it, calls `openPacked` first.
   */
  wholeOf(mesh: Mesh): BufferGeometry {
    return this.copies.find((copy) => copy.mesh === mesh)?.whole ?? mesh.geometry;
  }

  /**
   * Draws a copy from another list of corners from here on, such as one with a hole in it.
   *
   * @returns What it was drawn from until now. It is the caller's to put back or to free.
   */
  replace(mesh: Mesh, geometry: BufferGeometry): BufferGeometry {
    const copy = this.copies.find((one) => one.mesh === mesh);
    const old = copy?.whole ?? mesh.geometry;
    if (copy !== undefined) {
      freeLists(copy);
      copy.whole = geometry;
    }
    mesh.geometry = geometry;
    replacedCount += 1;
    return old;
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    this.pick(camera);
    for (const copy of this.copies) {
      if (copy.isClose) {
        follow(copy, camera);
      } else if (copy.mesh.visible) {
        const view = viewOf(copy.middle, eye);
        if (view !== copy.view) {
          draw(copy, view);
        }
      }
    }
  }

  /** Picks a copy by the distance, which three takes to be shorter through a longer lens. */
  private pick(camera: Camera): void {
    if (!(camera instanceof PerspectiveCamera)) {
      super.update(camera);
      return;
    }
    const { zoom } = camera;
    camera.zoom = zoom / furtherFrom(eye.y - this.groundY(), this.levels[1]?.distance);
    super.update(camera);
    camera.zoom = zoom;
  }

  /** The middle of the simplest copy, which is there for as long as the square is. */
  private groundY(): number {
    return this.copies[this.copies.length - 1]?.middle.y ?? 0;
  }

  /** Frees the lists. The copies themselves belong to whoever made them. */
  dispose(): void {
    for (const copy of this.copies) {
      freeLists(copy);
    }
  }
}

/** Draws the close copy without what is behind the camera, and lets the list go with the square. */
function follow(copy: Copy, camera: Camera): void {
  const { mesh, whole } = copy;
  if (!mesh.visible) {
    if (shutPacked(whole, copy.near?.geometry)) dropNear(copy);
    return;
  }
  openPacked(whole);
  if (copy.near === null) {
    const nowMs = performance.now();
    if (!mayMake(nowMs)) return;
    copy.near = new NearList(whole, mesh.matrixWorld);
    mesh.geometry = copy.near.geometry;
    madeIn(performance.now() - nowMs);
  }
  copy.near.look(camera);
}

function dropNear(copy: Copy): void {
  if (copy.near === null) return;
  copy.mesh.geometry = copy.whole;
  copy.near.dispose();
  copy.near = null;
}

function freeLists(copy: Copy): void {
  dropNear(copy);
  draw(copy, null);
  for (const geometry of copy.made.values()) {
    letGo(geometry);
  }
  copy.made.clear();
}

function draw(copy: Copy, view: number | null): void {
  const { mesh, whole, made } = copy;
  let geometry = view === null ? undefined : made.get(view);
  if (view !== null && geometry === undefined) {
    const nowMs = performance.now();
    if (mayMake(nowMs)) {
      geometry = seenFrom(copy, view);
      madeIn(performance.now() - nowMs);
    }
  }
  if (view === null || geometry === undefined) {
    copy.view = null;
    mesh.geometry = whole;
    return;
  }
  copy.view = view;
  mesh.geometry = geometry;
  made.delete(view);
  made.set(view, geometry);
  if (made.size > KEPT) {
    for (const [oldest, unused] of made) {
      letGo(unused);
      made.delete(oldest);
      break;
    }
  }
}

/** The same corners as the whole copy, which stay on the graphics card once, and a shorter list. */
function seenFrom({ mesh, whole, middle }: Copy, view: number): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) {
    geometry.setAttribute(name, attribute);
  }
  const { corners, groups } = facingList(whole, mesh.matrixWorld, middle, view);
  geometry.setIndex(new BufferAttribute(corners, 1));
  if (whole.groups.length > 0) {
    for (const { start, count, materialIndex } of groups) {
      geometry.addGroup(start, count, materialIndex);
    }
  }
  geometry.boundingSphere = whole.boundingSphere;
  geometry.boundingBox = whole.boundingBox;
  return geometry;
}
