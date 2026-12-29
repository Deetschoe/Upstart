/**
 * What of a square close by can be in the picture at all.
 *
 * A street view stands in the middle of its nearest squares, and each of those is one draw of some
 * ten or thirty thousand triangles: half of them behind the camera, and half of the rest the backs
 * of houses. So the triangles of a square are sorted once by where in it they lie and by which way
 * they look, and those that are drawn are put together again whenever the camera has turned or
 * gone far enough for another bundle to come into view. The picture is the same to the pixel.
 *
 * Farther off, where all of a square is seen from one side, `sf-facing.ts` does it with lists that
 * are made once and kept.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Frustum,
  LOD,
  Matrix4,
  Sphere,
  Vector3,
  type Camera,
} from 'three';

/** Cells to a side. More would leave out a little more and be put together more often. */
const CELLS = 5;
/** Walls are told apart by the way they look, this many round the compass. */
const WAYS = 8;
/** After the walls: roofs, which are not seen from below, and everything that is neither. */
const FLAT = WAYS;
const OTHER = WAYS + 1;
const BUNDLES = WAYS + 2;
const WAY_RAD = (2 * Math.PI) / WAYS;
/** The most a wall's normal may point up or down, and the least a roof's has to point up. */
const UPRIGHT = 0.001;
const LEVEL = 0.9999999;
/** A bundle this far outside the picture is drawn, so that not every turn of the head is work. */
const BESIDE_M = 12;
/** What those two and rounding come to at the far edge of a square, engine metres. */
const SPARE_M = 0.6;

interface Bundle {
  readonly way: number;
  /** Round the corners of all its triangles. */
  readonly round: Sphere;
  /** The lowest of its corners, for the roofs. */
  readonly lowestM: number;
  readonly start: number;
  readonly count: number;
}

interface Part {
  readonly materialIndex: number | undefined;
  readonly bundles: readonly Bundle[];
}

const eye = new Vector3();
const seen = new Frustum();
const lens = new Matrix4();
const round = new Sphere();
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const across = new Vector3();
const normal = new Vector3();

/** Which bundle of its cell the triangle `a b c` belongs to, by the way it looks. */
function wayOf(mirrored: number): number {
  normal.subVectors(b, a).cross(across.subVectors(c, a)).normalize().multiplyScalar(mirrored);
  if (normal.y > LEVEL) return FLAT;
  // A sliver has no direction to speak of.
  if (Math.abs(normal.y) > UPRIGHT || normal.lengthSq() < 0.5) return OTHER;
  const turn = Math.atan2(normal.x, normal.z);
  return Math.floor((turn < 0 ? turn + 2 * Math.PI : turn) / WAY_RAD) % WAYS;
}

/** Whether any triangle of a bundle can face the camera. */
function canFace({ way, round: { center, radius }, lowestM }: Bundle): boolean {
  if (way === OTHER) return true;
  if (way === FLAT) return eye.y > lowestM - SPARE_M;
  const x = eye.x - center.x;
  const z = eye.z - center.z;
  const away = Math.hypot(x, z);
  if (away <= radius + SPARE_M) return true;
  // By the wall of the bundle that is turned towards the camera most.
  const off = Math.atan2(x, z) - (way + 0.5) * WAY_RAD;
  const turned = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) - WAY_RAD / 2;
  return away * Math.cos(Math.max(0, turned)) > -radius - SPARE_M;
}

/** Frees a list of triangles without the corners it shares with others. */
export function letGo(geometry: BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) {
    geometry.deleteAttribute(name);
  }
  geometry.dispose();
}

/**
 * Is told of the camera when it stands where the picture is taken from, and before what comes after
 * it in the scene is looked at. Whatever runs with the world's layers is a frame too early for that.
 */
export class Onlooker extends LOD {
  constructor(private readonly look: (camera: Camera) => void) {
    super();
    this.name = 'onlooker';
  }

  override update(camera: Camera): void {
    this.look(camera);
  }
}

/** One close copy of a square, drawn without what cannot be seen of it. */
export class NearList {
  /** To be drawn in place of the whole: the same corners, and a list of its own. */
  readonly geometry = new BufferGeometry();
  private readonly parts: readonly Part[];
  private readonly sorted: Uint16Array | Uint32Array;
  private readonly list: Uint16Array | Uint32Array;
  /** Which bundles are in the list now. */
  private readonly shown: Uint8Array;
  private isPut = false;

  /**
   * @param firsts Where a part begins that {@link look} may leave out, for a mesh of one material.
   */
  constructor(whole: BufferGeometry, toWorld: Matrix4, firsts: readonly number[] = [0]) {
    const position = whole.getAttribute('position');
    const index = whole.getIndex();
    const count = index?.count ?? position.count;
    const mirrored = toWorld.determinant() < 0 ? -1 : 1;
    // Of the whole list's own width: a copy in 32 bits would be twice the download on the card.
    const Kind = position.count > 65_535 ? Uint32Array : Uint16Array;
    this.sorted = new Kind(count);
    this.list = new Kind(count);

    const world = new Float32Array(position.count * 3);
    const least = new Vector3(Infinity, Infinity, Infinity);
    const most = new Vector3(-Infinity, -Infinity, -Infinity);
    for (let at = 0; at < position.count; at += 1) {
      a.fromBufferAttribute(position, at)
        .applyMatrix4(toWorld)
        .toArray(world, at * 3);
      least.min(a);
      most.max(a);
    }
    const cellX = Math.max(1, (most.x - least.x) / CELLS);
    const cellZ = Math.max(1, (most.z - least.z) / CELLS);
    const cellOf = (): number => {
      const col = Math.floor(((a.x + b.x + c.x) / 3 - least.x) / cellX);
      const row = Math.floor(((a.z + b.z + c.z) / 3 - least.z) / cellZ);
      return Math.min(CELLS - 1, col) * CELLS + Math.min(CELLS - 1, row);
    };

    const stretches =
      whole.groups.length > 0
        ? whole.groups
        : firsts.map((start, n) => ({
            start,
            count: (firsts[n + 1] ?? count) - start,
            materialIndex: undefined,
          }));
    const parts: Part[] = [];
    const keys = new Uint8Array(Math.ceil(count / 3));
    let at = 0;
    for (const { start, count: long, materialIndex } of stretches) {
      const end = Math.min(count, start + long);
      const sizes = new Uint32Array(CELLS * CELLS * BUNDLES);
      const boxes = new Map<number, { readonly least: Vector3; readonly most: Vector3 }>();
      for (let i = start; i + 2 < end; i += 3) {
        a.fromArray(world, (index?.getX(i) ?? i) * 3);
        b.fromArray(world, (index?.getX(i + 1) ?? i + 1) * 3);
        c.fromArray(world, (index?.getX(i + 2) ?? i + 2) * 3);
        const key = cellOf() * BUNDLES + wayOf(mirrored);
        keys[(i - start) / 3] = key;
        sizes[key] = (sizes[key] ?? 0) + 3;
        let box = boxes.get(key);
        if (box === undefined) {
          box = { least: a.clone(), most: a.clone() };
          boxes.set(key, box);
        }
        box.least.min(a).min(b).min(c);
        box.most.max(a).max(b).max(c);
      }
      const bundles: Bundle[] = [];
      const next = new Uint32Array(sizes.length);
      sizes.forEach((size, key) => {
        const box = boxes.get(key);
        if (box === undefined) return;
        const center = box.least.clone().add(box.most).multiplyScalar(0.5);
        next[key] = at;
        bundles.push({
          way: key % BUNDLES,
          round: new Sphere(center, center.distanceTo(box.most)),
          lowestM: box.least.y,
          start: at,
          count: size,
        });
        at += size;
      });
      for (let i = start; i + 2 < end; i += 3) {
        const key = keys[(i - start) / 3] ?? 0;
        const to = next[key] ?? 0;
        for (let n = 0; n < 3; n += 1) this.sorted[to + n] = index?.getX(i + n) ?? i + n;
        next[key] = to + 3;
      }
      parts.push({ materialIndex, bundles });
    }
    this.parts = parts;
    this.shown = new Uint8Array(parts.reduce((sum, { bundles }) => sum + bundles.length, 0));

    for (const [name, attribute] of Object.entries(whole.attributes)) {
      this.geometry.setAttribute(name, attribute);
    }
    this.geometry.setIndex(new BufferAttribute(this.list, 1).setUsage(DynamicDrawUsage));
    this.geometry.boundingSphere = whole.boundingSphere;
    this.geometry.boundingBox = whole.boundingBox;
  }

  /** Puts together what this camera sees of the first `most` parts, if that is not there already. */
  look(camera: Camera, most = Infinity): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    seen.setFromProjectionMatrix(
      lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    let isSame = this.isPut;
    let n = 0;
    for (const [part, { bundles }] of this.parts.entries()) {
      for (const bundle of bundles) {
        round.copy(bundle.round).radius += BESIDE_M;
        const isShown = part < most && canFace(bundle) && seen.intersectsSphere(round) ? 1 : 0;
        isSame &&= this.shown[n] === isShown;
        this.shown[n] = isShown;
        n += 1;
      }
    }
    if (!isSame) this.put();
  }

  /** Lets go of the list, and leaves the corners on the graphics card to the whole they are of. */
  dispose(): void {
    letGo(this.geometry);
  }

  private put(): void {
    const { geometry, sorted, list, shown } = this;
    geometry.clearGroups();
    let at = 0;
    let n = 0;
    for (const { materialIndex, bundles } of this.parts) {
      const first = at;
      for (const { start, count } of bundles) {
        if (shown[n] === 1) {
          list.set(sorted.subarray(start, start + count), at);
          at += count;
        }
        n += 1;
      }
      if (materialIndex !== undefined && at > first) {
        geometry.addGroup(first, at - first, materialIndex);
      }
    }
    geometry.setDrawRange(0, at);
    const index = geometry.getIndex();
    if (index !== null) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, at);
      index.needsUpdate = true;
    }
    this.isPut = true;
  }
}
