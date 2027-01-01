/**
 * The farthest copies of the city's squares, nine to a draw call.
 *
 * From a street the squares over a kilometre away are a third of what is drawn and two thirds of the
 * calls it is drawn with: some seventy of them, each a few hundred roofs. So the squares of a block
 * share one set of corners, and one list of triangles that is put together again whenever another of
 * them comes to be shown by its farthest copy, or is seen from another side (see `sf-facing.ts`).
 *
 * A square goes on picking its own copy. The one here is still hung in it, on no layer any camera
 * looks at, and whether three would have drawn it is what this asks.
 */
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Frustum,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  LOD,
  Matrix4,
  Mesh,
  Object3D,
  Sphere,
  Vector3,
  type Camera,
  type GeometryGroup,
  type Material,
} from 'three';

import { deviceProfile } from '../render/device-profile.js';
import { forgetOnceSent } from '../render/let-go.js';
import { isBehindHills, type LandAt, type Roofs } from './behind-hills.js';
import { facingList, madeIn, mayMake, viewOf, type FacingList } from './sf-facing.js';
import { isFarthest } from './sf-squares.js';
import { isAskedFor } from './sf-asked.js';

/** Three squares to a side, as `scripts/outer/bake.mjs` puts them in a file. */
const BLOCK_M = 1500;
/** Lists kept for each square, the last ones used. */
const KEPT = 6;
/** Instead of a view: nothing of the square, or all of it. */
const HIDDEN = -2;
const WHOLE = -1;

type Numbers = Int8Array | Uint8Array | Int16Array | Uint16Array | Float32Array;

interface Member {
  readonly mesh: Mesh;
  /** The block's corners with the square's own triangles. */
  readonly whole: BufferGeometry;
  readonly all: FacingList;
  readonly middle: Vector3;
  readonly sphere: Sphere;
  readonly made: Map<number, FacingList>;
  /** The square and a little round it. */
  readonly near: Box3;
  readonly roofs: Roofs;
  /** From where the hills were looked at last, and whether they hid it. */
  readonly from: Vector3;
  isBehind: boolean;
  view: number;
}

/** Shown this far outside the picture already, so that not every turn of the head makes a list. */
const BESIDE_M = 50;

/** The hills are looked at again after so many metres, by one square for every block, and a few. */
const AGAIN_M = 12;
const LOOKS = 6;
let looks = 0;

const eye = new Vector3();
const seen = new Frustum();
const lens = new Matrix4();

/** Lays the corners of all of them one after the other, counted from the middle of the first. */
function gathered(meshes: readonly Mesh[], origin: Vector3, step: Vector3): BufferGeometry {
  const together = new BufferGeometry();
  const count = meshes.reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count, 0); // prettier-ignore
  const [first] = meshes;
  for (const [name, like] of Object.entries(first?.geometry.attributes ?? {})) {
    const { itemSize, normalized } = like;
    const Kind = like.array.constructor as new (length: number) => Numbers;
    // The card wants every corner to begin on a multiple of four bytes.
    const bytes = new Kind(0).BYTES_PER_ELEMENT;
    const wide = Math.ceil((itemSize * bytes) / 4) * (4 / bytes);
    const array = new Kind(count * wide);
    let at = 0;
    for (const { geometry, matrixWorld } of meshes) {
      const from = geometry.getAttribute(name);
      const isPacked = from instanceof InterleavedBufferAttribute;
      const stride = isPacked ? from.data.stride : from.itemSize;
      const start = isPacked ? from.offset : 0;
      const away = [0, 0, 0];
      if (name === 'position') {
        [12, 13, 14].forEach((n, axis) => {
          const by = [origin.x, origin.y, origin.z][axis] ?? 0;
          const size = [step.x, step.y, step.z][axis] ?? 1;
          away[axis] = Math.round(((matrixWorld.elements[n] ?? 0) - by) / size);
        });
      }
      for (let corner = 0; corner < from.count; corner += 1) {
        for (let n = 0; n < itemSize; n += 1) {
          array[at + n] = (from.array[corner * stride + start + n] ?? 0) + (away[n] ?? 0);
        }
        at += wide;
      }
    }
    const packed = new InterleavedBuffer(array, wide);
    together.setAttribute(name, new InterleavedBufferAttribute(packed, itemSize, 0, normalized));
  }
  return together;
}

/** What is left of a copy that its block draws from now on: how large it is. */
function husk({ boundingBox, boundingSphere }: BufferGeometry): BufferGeometry {
  const empty = new BufferGeometry();
  empty.boundingBox = boundingBox;
  empty.boundingSphere = boundingSphere;
  return empty;
}

/** Up to nine squares that are drawn together once they are far enough away. */
export class SkylineBlock extends LOD {
  private readonly members: Member[] = [];
  private readonly drawn: Mesh;
  private readonly list: Uint16Array | Uint32Array;

  /** @param meshes Farthest copies whose squares already stand where they will stay. */
  constructor(
    meshes: readonly Mesh[],
    materials: Material[],
    private readonly landAt: LandAt | null = null,
  ) {
    super();
    const [first] = meshes;
    const step = new Vector3();
    const origin = new Vector3();
    if (first !== undefined) {
      step.setFromMatrixScale(first.matrixWorld);
      // A position is a whole number of steps in 16 bits, which reach a kilometre from the middle.
      for (const { matrixWorld } of meshes) {
        origin.add(eye.setFromMatrixPosition(matrixWorld).divideScalar(meshes.length));
      }
      const own = new Vector3().setFromMatrixPosition(first.matrixWorld);
      origin.sub(own).divide(step).round().multiply(step).add(own);
    }
    this.position.copy(origin);
    this.scale.copy(step);
    this.updateMatrix();
    this.matrixAutoUpdate = false;

    const corners = gathered(meshes, origin, step);
    const total = meshes.reduce((sum, { geometry }) => sum + (geometry.getIndex()?.count ?? 0), 0);
    const vertices = corners.getAttribute('position').count;
    const Kind = vertices > 65_535 ? Uint32Array : Uint16Array;
    this.list = new Kind(total);
    let base = 0;
    for (const mesh of meshes) {
      const { geometry } = mesh;
      const index = geometry.getIndex();
      const own = new Kind(index?.count ?? 0);
      for (let i = 0; i < own.length; i += 1) own[i] = (index?.array[i] ?? 0) + base;
      base += geometry.getAttribute('position').count;
      const whole = new BufferGeometry();
      whole.setAttribute('position', corners.getAttribute('position'));
      whole.setIndex(new BufferAttribute(own, 1));
      for (const { start, count, materialIndex } of geometry.groups) {
        whole.addGroup(start, count, materialIndex);
      }
      geometry.computeBoundingSphere();
      const sphere = new Sphere();
      if (geometry.boundingSphere !== null) {
        sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
      }
      geometry.computeBoundingBox();
      const box = new Box3()
        .copy(geometry.boundingBox ?? new Box3())
        .applyMatrix4(mesh.matrixWorld);
      this.members.push({
        roofs: {
          minX: box.min.x,
          maxX: box.max.x,
          minZ: box.min.z,
          maxZ: box.max.z,
          maxY: box.max.y,
        },
        near: box.clone().expandByScalar(BESIDE_M),
        from: new Vector3(Infinity, 0, 0),
        isBehind: false,
        mesh,
        whole,
        all: { corners: own, groups: whole.groups },
        middle: sphere.center,
        sphere,
        made: new Map(),
        view: HIDDEN,
      });
      mesh.layers.disableAll();
      if (deviceProfile().forgets && !isAskedFor(box)) {
        mesh.geometry = husk(geometry);
        // Or three links every material once more, for a shape without corners.
        mesh.material = [];
      }
    }
    forgetOnceSent(corners);
    corners.setIndex(new BufferAttribute(this.list, 1).setUsage(DynamicDrawUsage));
    corners.boundingSphere = new Sphere();
    this.drawn = new Mesh(corners, materials);
    this.drawn.name = 'sf-skyline';
    this.drawn.matrixAutoUpdate = false;
    this.drawn.receiveShadow = true;
    this.drawn.visible = false;
    this.add(this.drawn);
    this.updateMatrixWorld(true);
  }

  /** Three asks every {@link LOD} it comes by, after the squares before it have made up their mind. */
  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    seen.setFromProjectionMatrix(
      lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    let isSame = true;
    looks = Math.min(LOOKS, looks + 1);
    for (const member of this.members) {
      const view = this.viewFrom(member);
      isSame &&= view === member.view;
      member.view = view;
    }
    if (!isSame) this.put();
  }

  private viewFrom(member: Member): number {
    const { mesh, made } = member;
    if (!mesh.visible || mesh.parent === null) return HIDDEN;
    if (!seen.intersectsBox(member.near) || this.isBehindHills(member)) return HIDDEN;
    const view = viewOf(member.middle, eye);
    if (view === null) return WHOLE;
    const known = made.get(view);
    if (known !== undefined) {
      made.delete(view);
      made.set(view, known);
      return view;
    }
    const nowMs = performance.now();
    if (!mayMake(nowMs)) return WHOLE;
    made.set(view, facingList(member.whole, this.matrixWorld, member.middle, view));
    if (made.size > KEPT) {
      for (const oldest of made.keys()) {
        made.delete(oldest);
        break;
      }
    }
    madeIn(performance.now() - nowMs);
    return view;
  }

  private isBehindHills(member: Member): boolean {
    if (this.landAt === null) return false;
    const offM = member.from.distanceTo(eye);
    if (offM > AGAIN_M && looks >= 1) {
      looks -= 1;
      member.from.copy(eye);
      member.isBehind = isBehindHills(this.landAt, eye, member.roofs);
      return member.isBehind;
    }
    // Somebody who was carried off has not been asked yet what is hidden there.
    return member.isBehind && offM < 2 * AGAIN_M;
  }

  /** Writes what is shown now into the one list, material by material. */
  private put(): void {
    const { geometry } = this.drawn;
    const shown: { readonly corners: FacingList['corners']; readonly group: GeometryGroup }[] = [];
    const { boundingSphere } = geometry;
    boundingSphere?.makeEmpty();
    for (const { view, made, all, sphere } of this.members) {
      if (view === HIDDEN) continue;
      const { corners, groups } = made.get(view) ?? all;
      for (const group of groups) shown.push({ corners, group });
      boundingSphere?.union(sphere);
    }
    boundingSphere?.applyMatrix4(this.matrixWorld.clone().invert());
    shown.sort((one, other) => (one.group.materialIndex ?? 0) - (other.group.materialIndex ?? 0));
    geometry.clearGroups();
    let at = 0;
    for (const { corners, group } of shown) {
      this.list.set(corners.subarray(group.start, group.start + group.count), at);
      const last = geometry.groups.at(-1);
      if (last !== undefined && last.materialIndex === group.materialIndex) {
        last.count += group.count;
      } else {
        geometry.addGroup(at, group.count, group.materialIndex);
      }
      at += group.count;
    }
    const index = geometry.getIndex();
    if (index !== null) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, at);
      index.needsUpdate = true;
    }
    this.drawn.visible = at > 0;
  }

  /** Frees it, and gives the copies back to their squares. */
  dispose(): void {
    this.removeFromParent();
    this.drawn.geometry.dispose();
    for (const { mesh } of this.members) mesh.layers.enable(0);
  }
}

/** The farthest copies under `root` in their blocks. Hang it in the scene after the squares. */
export function raiseSkyline(
  squares: readonly LOD[],
  materials: Material[],
  landAt: LandAt | null = null,
): Object3D {
  const blocks = new Map<string, Mesh[]>();
  for (const { levels, matrixWorld } of squares) {
    const farthest = levels.at(-1)?.object;
    if (!(farthest instanceof Mesh) || !isFarthest(farthest)) continue;
    const { x, z } = eye.setFromMatrixPosition(matrixWorld);
    const key = `${String(Math.floor(x / BLOCK_M))}_${String(Math.floor(z / BLOCK_M))}`;
    blocks.set(key, [...(blocks.get(key) ?? []), farthest]);
  }
  const root = new Object3D();
  root.name = 'skyline';
  for (const meshes of blocks.values()) root.add(new SkylineBlock(meshes, materials, landAt));
  return root;
}
