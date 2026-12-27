/**
 * Which walls of a distant square can be seen at all from the side the camera is on.
 *
 * Nearly half of a city seen from the air is the far sides of its houses. The graphics card throws
 * those triangles away, but only after every one has been sent and counted. From more than a few
 * hundred metres off, the side a square is seen from hardly changes, so they can be left out
 * beforehand: one list of triangles for each of {@link SIDES} directions and {@link RINGS_M}
 * distances, made the first time the square is seen from there. It leaves out only what faces away
 * from *everywhere* on that side, so the picture is the same to the pixel.
 */

import { BufferGeometry, LOD, Vector3, type Camera, type Matrix4, type Mesh } from 'three';

import { isDistant, markParts } from './sf-parts.js';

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
/** Lists made at one go, and how long until the next: squares still waiting are drawn whole. */
const MADE_AT_ONCE = 4;
const REST_MS = 8;
/** Lists each copy keeps, the last ones used. Turning back is common, going round is not. */
export const KEPT = 6;

const SIDE_RAD = (2 * Math.PI) / SIDES;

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

/**
 * The corners of every triangle that faces some camera in that view, in their old order.
 *
 * `n · (camera - corner)` is linear, so over the whole view it is greatest in one of its
 * two near corners, at its highest or lowest, and nowhere if it grows with distance.
 */
export function facingIndex(
  whole: BufferGeometry,
  toWorld: Matrix4,
  middle: Vector3,
  view: number,
): number[] {
  const kept: number[] = [];
  const side = view % SIDES;
  const nearest = RINGS_M[Math.floor(view / SIDES) % RINGS_M.length] ?? 0;
  const level = Math.floor(view / SIDES / RINGS_M.length);
  const lowest = LEVELS_M[level] ?? 0;
  const highest = LEVELS_M[level + 1] ?? 0;
  const index = whole.getIndex();
  const position = whole.getAttribute('position');
  const fromX = Math.sin(side * SIDE_RAD);
  const fromZ = Math.cos(side * SIDE_RAD);
  const toX = Math.sin((side + 1) * SIDE_RAD);
  const toZ = Math.cos((side + 1) * SIDE_RAD);
  const a = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const count = index?.count ?? position.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const ia = index?.getX(i) ?? i;
    const ib = index?.getX(i + 1) ?? i + 1;
    const ic = index?.getX(i + 2) ?? i + 2;
    a.fromBufferAttribute(position, ia).applyMatrix4(toWorld).sub(middle);
    ab.fromBufferAttribute(position, ib).applyMatrix4(toWorld).sub(middle).sub(a);
    ac.fromBufferAttribute(position, ic).applyMatrix4(toWorld).sub(middle).sub(a);
    const normal = ab.cross(ac);
    const outward = Math.max(normal.x * fromX + normal.z * fromZ, normal.x * toX + normal.z * toZ);
    const upward = normal.y * (normal.y > 0 ? highest : lowest);
    if (outward > 0 || outward * nearest + upward - normal.dot(a) > 0) {
      kept.push(ia, ib, ic);
    }
  }
  return kept;
}

interface Copy {
  readonly mesh: Mesh;
  readonly whole: BufferGeometry;
  readonly middle: Vector3;
  /** The lists made so far by view, the one used longest ago first. */
  readonly made: Map<number, BufferGeometry>;
  /** What the mesh is drawn from now: a view, or `null` for the whole copy. */
  view: number | null;
}

const eye = new Vector3();
let restedMs = 0;
let madeSince = 0;

/** Whether there is time for one more list, so that a leap across the city costs no frame. */
function mayMake(): boolean {
  const now = performance.now();
  if (now - restedMs > REST_MS) {
    restedMs = now;
    madeSince = 0;
  }
  madeSince += 1;
  return madeSince <= MADE_AT_ONCE;
}

/** One square of the city: its copies by distance, each without the walls behind it. */
export class CitySquare extends LOD {
  private readonly copies: Copy[] = [];

  /** Takes the copies in hand, once the square stands where it will stay. */
  settle(meshes: readonly Mesh[]): void {
    for (const mesh of meshes) {
      const whole = mesh.geometry;
      whole.computeBoundingSphere();
      const middle = new Vector3();
      if (whole.boundingSphere !== null) {
        middle.copy(whole.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      }
      this.copies.push({ mesh, whole, middle, made: new Map(), view: null });
    }
  }

  /** All of a copy, whatever part of it is being drawn right now. */
  wholeOf(mesh: Mesh): BufferGeometry {
    return this.copies.find((copy) => copy.mesh === mesh)?.whole ?? mesh.geometry;
  }

  override update(camera: Camera): void {
    super.update(camera);
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const copy of this.copies) {
      if (copy.mesh.visible) {
        const view = viewOf(copy.middle, eye);
        if (view !== copy.view) {
          draw(copy, view);
        }
      }
    }
  }

  /** Frees the lists. The copies themselves belong to whoever made them. */
  dispose(): void {
    for (const copy of this.copies) {
      draw(copy, null);
      for (const geometry of copy.made.values()) {
        letGo(geometry);
      }
      copy.made.clear();
    }
  }
}

function draw(copy: Copy, view: number | null): void {
  const { mesh, whole, made } = copy;
  let geometry = view === null ? undefined : made.get(view);
  if (view !== null && geometry === undefined && mayMake()) {
    geometry = seenFrom(copy, view);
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

/** Frees a list and only the list: three frees whatever the geometry still has in hand. */
function letGo(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) {
    geometry.deleteAttribute(name);
  }
  geometry.dispose();
}

/** The same corners as the whole copy, which stay on the graphics card once, and a shorter list. */
function seenFrom({ mesh, whole, middle }: Copy, view: number): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) {
    geometry.setAttribute(name, attribute);
  }
  geometry.setIndex(facingIndex(whole, mesh.matrixWorld, middle, view));
  if (whole.groups.length > 0) markParts(geometry, isDistant(whole));
  geometry.boundingSphere = whole.boundingSphere;
  geometry.boundingBox = whole.boundingBox;
  return geometry;
}
