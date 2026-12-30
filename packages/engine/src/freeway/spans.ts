/**
 * Draws the freeways in three draws: every stretch as a silhouette, those near somebody with all
 * there is to them, and their signs, fences and murals. Put up a little every frame and lit when the
 * evening comes.
 */

import { BatchedMesh, Matrix4, Vector3, type BufferGeometry, type Material } from 'three';

import { pictureLook } from '../ui/picture-look.js';
import { Steel, type Point, type SteelWork } from '../bridge/steel.js';
import { SPANS, farSpan, nearSpan, type Span } from './deck.js';
import { signsOf } from './signs.js';
import { Paper, createSheet } from './sheet.js';
import { underSpan } from './under.js';

/** The buffers count from here, or a float would not do for a line on the deck. */
export const ORIGIN: Point = Object.freeze([1650, 0, 300]);
/** Nearer than this a stretch is whole, and stays so until it is farther than the second. */
const WHOLE_M = 280;
const PLAIN_M = 330;
/** Over the ground, and so over the highest lamps. */
const HIGH_M = 45;
/** Those within this are built, the nearest first. */
const BUILT_M = 620;
/** And those farther than this make room when there is none left. */
const KEPT_M = 700;
/** The light is mixed again when it has changed by this much, one stretch a frame. */
const LIGHT_STEP = 0.04;
/** Corners and thirds of triangles that are set aside for everything near. */
const NEAR_CORNERS = 330_000;
const NEAR_INDEX = 500_000;
const PAPER_CORNERS = 40_000;

/**
 * The printed look has only the violet of the shade for a ceiling, and nothing of the light that the
 * ground throws up at it. So there the paint of one is greener than it should look, as in the parks.
 */
const FROM_BELOW = Object.freeze([1.2, 2.2, 0.95] as const);

/** Corners of faces that look down, each with how much it does, `0`–`1`. No two faces share one. */
type Ceilings = ReadonlyMap<number, number>;

function ceilingsOf(geometry: BufferGeometry): Ceilings {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const found = new Map<number, number>();
  const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; index !== null && i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    p.fromBufferAttribute(at, corners[0]);
    q.fromBufferAttribute(at, corners[1]).sub(p);
    r.fromBufferAttribute(at, corners[2]).sub(p);
    const down = -q.cross(r).normalize().y;
    if (down > 0.1) for (const corner of corners) found.set(corner, down);
  }
  return found;
}

function paintCeilings(
  colours: ReturnType<BufferGeometry['getAttribute']>,
  first: number,
  corners: Ceilings,
  sign: 1 | -1,
): void {
  const [r, g, b] = FROM_BELOW;
  for (const [corner, down] of corners) {
    const i = first + corner;
    const by = down * sign;
    colours.setXYZ(i, colours.getX(i) * r ** by, colours.getY(i) * g ** by, colours.getZ(i) * b ** by); // prettier-ignore
  }
}

interface Piece {
  readonly span: Span;
  readonly far: number;
  near: number | null;
  paper: number | null;
  work: SteelWork | null;
  ceilings: Ceilings;
  litBy: number;
  isNear: boolean;
}

interface Made {
  readonly work: SteelWork;
  readonly paper: BufferGeometry | null;
}

export interface Spans {
  readonly meshes: readonly [far: BatchedMesh, near: BatchedMesh, paper: BatchedMesh];
  /** Builds on until then. Whether everything around is there. */
  work(x: number, z: number, untilMs: number): void;
  look(eye: { readonly x: number; readonly y: number; readonly z: number }): void;
  light(glow: number, night: number): void;
  dispose(): void;
}

const awayFrom = ({ x, z, radiusM }: Span, px: number, pz: number): number =>
  Math.max(0, Math.hypot(x - px, z - pz) - radiusM);

function batchOf(name: string, corners: number, index: number, paint: Material): BatchedMesh {
  const mesh = new BatchedMesh(SPANS.length, corners, index, paint);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.perObjectFrustumCulled = true;
  mesh.sortObjects = false;
  mesh.receiveShadow = true;
  mesh.position.set(...ORIGIN);
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export function* layFreeways(paint: Material): Generator<void, Spans, void> {
  const works: SteelWork[] = [];
  for (const span of SPANS) {
    const steel = new Steel(ORIGIN);
    farSpan(steel, span);
    works.push(steel.build());
    yield;
  }
  const count = (of: (work: SteelWork) => number): number => works.reduce((sum, work) => sum + of(work), 0); // prettier-ignore
  const corners = count(({ geometry }) => geometry.getAttribute('position').count);
  const far = batchOf(
    'freeway-far',
    corners,
    count(({ triangles }) => triangles * 3),
    paint,
  );
  const near = batchOf('freeway-near', NEAR_CORNERS, NEAR_INDEX, paint);
  near.castShadow = true;
  const sheet = yield* createSheet();
  const paper = batchOf('freeway-sheet', PAPER_CORNERS, (PAPER_CORNERS / 4) * 6, sheet.material);
  const still = new Matrix4();
  const put = (mesh: BatchedMesh, made: BufferGeometry): number => {
    const id = mesh.addInstance(mesh.addGeometry(made));
    mesh.setMatrixAt(id, still);
    made.dispose();
    return id;
  };
  const pieces: Piece[] = [];
  for (const [n, span] of SPANS.entries()) {
    const work = works[n];
    if (work === undefined) continue;
    pieces.push({ span, far: put(far, work.geometry), near: null, paper: null, work: null, ceilings: new Map(), litBy: 0, isNear: false }); // prettier-ignore
    if (n % 12 === 0) yield;
  }

  const look = pictureLook();
  const above = ceilingsOf(far.geometry);
  let isPrinted = false;
  const obey = (): void => {
    if (isPrinted === (look.name === 'print')) return;
    isPrinted = !isPrinted;
    const colours = far.geometry.getAttribute('color');
    paintCeilings(colours, 0, above, isPrinted ? 1 : -1);
    colours.needsUpdate = true;
    for (const piece of pieces) piece.litBy = -1;
  };
  obey();
  const forget = look.onChange(obey);

  let job: Generator<void, Made, void> | null = null;
  let mine: Piece | null = null;
  let glowNow = 0;
  let turn = 0;

  function nextToBuild(x: number, z: number): Piece | null {
    let least = BUILT_M;
    let next: Piece | null = null;
    for (const piece of pieces) {
      if (piece.work !== null) continue;
      const away = awayFrom(piece.span, x, z);
      if (away < least) [least, next] = [away, piece];
    }
    return next;
  }

  function* build(span: Span): Generator<void, Made, void> {
    const steel = new Steel(ORIGIN);
    const cuts = new Paper(ORIGIN);
    yield* nearSpan(steel, span);
    signsOf(steel, cuts, span);
    yield* underSpan(steel, cuts, span);
    return { work: steel.build(), paper: cuts.build() };
  }

  /** What is far away goes when the buffers are full, and is built again when somebody comes back. */
  function makeRoom(geometry: BufferGeometry, x: number, z: number): boolean {
    const corners = geometry.getAttribute('position').count;
    const index = geometry.getIndex()?.count ?? 0;
    const fits = (): boolean => near.unusedVertexCount >= corners && near.unusedIndexCount >= index;
    if (fits()) return true;
    for (const piece of pieces) {
      if (piece.near === null || piece.isNear || awayFrom(piece.span, x, z) < KEPT_M) continue;
      near.deleteGeometry(near.getGeometryIdAt(piece.near));
      piece.near = null;
      piece.work = null;
    }
    near.optimize();
    return fits();
  }

  function relight(piece: Piece): void {
    const { work } = piece;
    if (work === null || piece.near === null) return;
    const first = near.getGeometryRangeAt(near.getGeometryIdAt(piece.near))?.vertexStart ?? 0;
    piece.litBy = glowNow;
    work.light(glowNow);
    const from = work.geometry.getAttribute('color').array;
    const to = near.geometry.getAttribute('color');
    to.array.set(from, first * to.itemSize);
    if (isPrinted) paintCeilings(to, first, piece.ceilings, 1);
    if ('addUpdateRange' in to) to.addUpdateRange(first * to.itemSize, from.length);
    to.needsUpdate = true;
  }

  return {
    meshes: [far, near, paper],
    work(x, z, untilMs): void {
      while (performance.now() < untilMs) {
        if (job === null) {
          mine = nextToBuild(x, z);
          if (mine === null) return;
          job = build(mine.span);
        }
        const step = job.next();
        if (step.done !== true) continue;
        job = null;
        const piece = mine;
        if (piece === null) return;
        const { work, paper: cuts } = step.value;
        if (!makeRoom(work.geometry, x, z)) return;
        piece.work = work;
        piece.ceilings = ceilingsOf(work.geometry);
        if (cuts !== null && piece.paper === null) {
          piece.paper = put(paper, cuts);
          paper.setVisibleAt(piece.paper, false);
        }
        const id = put(near, work.geometry);
        piece.near = id;
        near.setVisibleAt(id, false);
        relight(piece);
        // The buffers go to the card once for all that is new, so no more in this frame.
        return;
      }
    },
    look({ x, y, z }): void {
      // From high above, joints and bolts are lost sooner than from beside them.
      const highM = Math.max(0, y - HIGH_M) * 2;
      for (const piece of pieces) {
        const away = Math.hypot(awayFrom(piece.span, x, z), highM);
        const isNear = piece.near !== null && away < (piece.isNear ? PLAIN_M : WHOLE_M);
        if (isNear === piece.isNear || piece.near === null) continue;
        piece.isNear = isNear;
        near.setVisibleAt(piece.near, isNear);
        far.setVisibleAt(piece.far, !isNear);
        if (piece.paper !== null) paper.setVisibleAt(piece.paper, isNear);
      }
    },
    light(glow, night): void {
      sheet.night(night);
      if (Math.abs(glow - glowNow) > LIGHT_STEP || (glow === 0) !== (glowNow === 0)) glowNow = glow;
      for (const wanted of [true, false]) {
        for (let n = 0; n < pieces.length; n += 1) {
          const piece = pieces[(turn + n) % pieces.length];
          if (piece === undefined || piece.work === null || piece.isNear !== wanted) continue;
          if (piece.litBy === glowNow) continue;
          turn += n + 1;
          relight(piece);
          return;
        }
      }
    },
    dispose(): void {
      forget();
      sheet.dispose();
    },
  };
}
