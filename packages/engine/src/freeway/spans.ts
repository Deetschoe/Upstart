/**
 * Draws the freeways in two draws: every stretch as a silhouette, and those near somebody with all
 * there is to them, put up a little every frame and lit when the evening comes.
 */

import { BatchedMesh, Matrix4, type Material } from 'three';

import { Steel, type Point, type SteelWork } from '../bridge/steel.js';
import { SPANS, farSpan, nearSpan, type Span } from './deck.js';
import { underSpan } from './under.js';

/** The buffers count from here, or a float would not do for a line on the deck. */
export const ORIGIN: Point = Object.freeze([1650, 0, 300]);
/** Nearer than this a stretch is whole, and stays so until it is farther than the second. */
const WHOLE_M = 330;
const PLAIN_M = 400;
/** Those within this are built, the nearest first. */
const BUILT_M = 620;
/** The light is mixed again when it has changed by this much, one stretch a frame. */
const LIGHT_STEP = 0.04;
/** Corners and thirds of triangles that are set aside for everything near. */
const NEAR_CORNERS = 330_000;
const NEAR_INDEX = 500_000;

interface Piece {
  readonly span: Span;
  readonly far: number;
  near: number | null;
  work: SteelWork | null;
  first: number;
  litBy: number;
  isNear: boolean;
}

export interface Spans {
  readonly meshes: readonly [far: BatchedMesh, near: BatchedMesh];
  /** Builds on until then. Whether everything around is there. */
  work(x: number, z: number, untilMs: number): void;
  look(x: number, z: number): void;
  light(glow: number): void;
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
  const still = new Matrix4();
  const put = (mesh: BatchedMesh, work: SteelWork): number => {
    const geometry = mesh.addGeometry(work.geometry);
    const id = mesh.addInstance(geometry);
    mesh.setMatrixAt(id, still);
    work.geometry.dispose();
    return id;
  };
  const pieces: Piece[] = [];
  for (const [n, span] of SPANS.entries()) {
    const work = works[n];
    if (work === undefined) continue;
    pieces.push({ span, far: put(far, work), near: null, work: null, first: 0, litBy: 0, isNear: false }); // prettier-ignore
    if (n % 12 === 0) yield;
  }

  let job: Generator<void, SteelWork, void> | null = null;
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

  function* build(span: Span): Generator<void, SteelWork, void> {
    const steel = new Steel(ORIGIN);
    yield* nearSpan(steel, span);
    yield* underSpan(steel, span);
    return steel.build();
  }

  function relight(piece: Piece): void {
    const { work, first } = piece;
    if (work === null) return;
    piece.litBy = glowNow;
    work.light(glowNow);
    const from = work.geometry.getAttribute('color').array;
    const to = near.geometry.getAttribute('color');
    to.array.set(from, first * to.itemSize);
    if ('addUpdateRange' in to) to.addUpdateRange(first * to.itemSize, from.length);
    to.needsUpdate = true;
  }

  return {
    meshes: [far, near],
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
        piece.work = step.value;
        const id = put(near, step.value);
        piece.near = id;
        piece.first = near.getGeometryRangeAt(near.getGeometryIdAt(id))?.vertexStart ?? 0;
        near.setVisibleAt(id, false);
        relight(piece);
        // The buffers go to the card once for all that is new, so no more in this frame.
        return;
      }
    },
    look(x, z): void {
      for (const piece of pieces) {
        const away = awayFrom(piece.span, x, z);
        const isNear = piece.near !== null && away < (piece.isNear ? PLAIN_M : WHOLE_M);
        if (isNear === piece.isNear || piece.near === null) continue;
        piece.isNear = isNear;
        near.setVisibleAt(piece.near, isNear);
        far.setVisibleAt(piece.far, !isNear);
      }
    },
    light(glow): void {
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
  };
}
