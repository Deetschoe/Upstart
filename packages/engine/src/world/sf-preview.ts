/**
 * The whole of San Francisco, loaded on demand: the world free roam, the story's city chapters
 * and the airport stand in.
 *
 * ## What is downloaded
 *
 * Not the model as it was bought. That is 88 MB and 1.59 million triangles in one piece, always
 * on screen and never in a hurry, and it used to be laid out, painted and measured here, in the
 * player's browser, every time. `scripts/optimise-sf.mjs` now does all of it once and writes
 *
 *   content/sf/city.bin     500 m squares, each with two simpler copies for the distance
 *   content/sf/ground.bin   how high the ground is and where the roads are
 *
 * which come to 28 MB and need only unpacking. What is behind the camera is not drawn, and what
 * is further off than `AWAY_M` is drawn from a copy.
 *
 * A phone begins with 6 MB in place of the first: the city as it looks from afar. The squares round
 * the player come one at a time. See `sf-close.ts`.
 *
 * If either is missing, or was made for another calibration than the one in `content/georef/`,
 * the development server has the original, and `sf-source.ts` prepares it on the spot: slow, but
 * always right. No published game carries the original, so none carries what would prepare it.
 *
 * ## It never ships in the bundle
 *
 * Everything is fetched by URL at the moment it is asked for, so no bundler ever sees it and
 * `dist/` stays under the 8 MB budget that CI enforces.
 *
 * ## Georeference
 *
 * The asset's horizontal units are Web Mercator metres — 26.5% too long at this latitude —
 * and its vertical units are true metres. The correction is a uniform horizontal scale and
 * an offset, fitted offline by `scripts/fit-sf-georef.mjs` and read from
 * `content/georef/`. No geodetic coordinate appears in this file, and none may: the
 * conversion happens once, in tooling, and reaches the browser as three numbers.
 */

import { Box3, LOD, Mesh, Vector3, type Object3D } from 'three';

import { raiseVictorians } from '../alamo/victorians.js';
import { openOuterCity, type OuterCity } from '../outer/city.js';
import { OUTER_BOX } from '../outer/ground.js';
import { deviceProfile } from '../render/device-profile.js';
import { openCloseSquares, type CloseSquares } from './sf-close.js';
import { CitySquare } from './sf-facing.js';
import { CITY_URL, GROUND_URL, LAND_USE_URL, WAYS_URL, cityUrl, fetchBytes } from './sf-files.js';
import { decodeSfGround, isSfGround } from './sf-ground.js';
import type { SfHeightfield } from './sf-heightfield.js';
import { raiseSkyline } from './sf-skyline.js';
import type * as SfSource from './sf-source.js';
import {
  cityMaterials,
  disposeOf,
  forgetSquare,
  inSquares,
  isFarthest,
  levelOf,
  restyle,
  unpackCity,
} from './sf-squares.js';

/**
 * What `scripts/fit-sf-georef.mjs` writes, reduced to the part the runtime applies.
 *
 * The stored document carries provenance too — the landmarks, the fit residual, the licence
 * — and none of that is read here. It is recorded for the human who has to re-fit this when
 * the asset is re-exported, which is the whole reason §2.3 of the import plan insists the
 * calibration be a file rather than a constant in a function.
 */
export interface SfGeoref {
  readonly horizontalScale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
}

export interface SfPreviewBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Highest point in the model, engine metres. Buena Vista Park, at about 167 m. */
  readonly maxY: number;
}

export interface SfPreview {
  /** Parent this into the scene. Already in engine metres, already in the right place. */
  readonly root: Object3D;
  readonly bounds: SfPreviewBounds;
  readonly triangles: number;
  /** The ground, sampled in O(1) — and the only thing here that knows where a wall is. */
  readonly heightfield: SfHeightfield;
  /** Whether the surface under a point is a road. See `bakeSfRoads`. */
  readonly isRoad: (x: number, z: number) => boolean;
  /** The city round the model, which comes a square at a time, or null when it is not there. */
  readonly outer: OuterCity | null;
  /** What is still to come of the model itself on a phone, or null when all of it is here. */
  readonly close: CloseSquares | null;
  /** Removes it from the scene and frees every buffer it owns. */
  dispose(): void;
}

export interface LoadSfPreviewOptions {
  /** Where the original GLB is, for when the prepared city is not. */
  readonly modelUrl: string;
  /** Where the fitted calibration is served from. */
  readonly georefUrl: string;
  /** Where the player will stand, for a phone to have that part complete when the game opens. */
  readonly startAt?: { readonly x: number; readonly z: number };
  /** Called with 0..1 as the model downloads, or with `null` when the length is unknown. */
  readonly onProgress?: (fraction: number | null) => void;
  readonly signal?: AbortSignal;
}

/** Thrown for every failure mode a caller can usefully tell the player apart. */
export class SfPreviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SfPreviewError';
  }
}

function isGeoref(value: unknown): value is SfGeoref {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  for (const key of ['horizontalScale', 'offsetX', 'offsetY', 'offsetZ']) {
    const field = record[key];
    if (typeof field !== 'number' || !Number.isFinite(field)) {
      return false;
    }
  }
  // A zero or negative scale collapses or mirrors the city, and both look like a load
  // failure rather than a bad number. Refusing here makes the cause readable.
  return (record['horizontalScale'] as number) > 0;
}

/**
 * Reads the fitted calibration.
 *
 * Hand-written validation, per house style — a runtime schema library is payload this
 * budget has spent elsewhere. The `transform` block is the only part the runtime consumes.
 */
export async function fetchSfGeoref(url: string, signal?: AbortSignal): Promise<SfGeoref> {
  const response = await fetch(url, signal === undefined ? {} : { signal });
  if (!response.ok) {
    throw new SfPreviewError(
      `No georeference at ${url} (${String(response.status)}). Run: node scripts/fit-sf-georef.mjs --write`,
    );
  }
  const document: unknown = await response.json();
  const transform =
    typeof document === 'object' && document !== null
      ? (document as Record<string, unknown>)['transform']
      : undefined;
  if (!isGeoref(transform)) {
    throw new SfPreviewError(`Georeference at ${url} has no usable transform block`);
  }
  return {
    horizontalScale: transform.horizontalScale,
    offsetX: transform.offsetX,
    offsetY: transform.offsetY,
    offsetZ: transform.offsetZ,
  };
}

/** The first two bytes of anything gzipped, and never of a page of HTML served in its place. */
const GZIP_MAGIC = 0x8b1f;

function isGzip(bytes: ArrayBuffer): boolean {
  return bytes.byteLength >= 2 && new DataView(bytes).getUint16(0, true) === GZIP_MAGIC;
}

/**
 * `glTF` in ASCII — the first four bytes of every binary glTF file.
 *
 * Checked because of the one failure a fresh clone actually hits. The asset is stored in
 * git-lfs (see `.gitattributes`), and a clone made without `git lfs install` gets a 130-byte
 * text pointer with the same filename. Three.js parses that as far as "Unsupported glTF
 * versions", which sends whoever reads it looking for an exporter bug that is not there.
 */
const GLB_MAGIC = 0x46546c67;

function assertBinaryGltf(bytes: ArrayBuffer, modelUrl: string): void {
  if (bytes.byteLength >= 4 && new DataView(bytes).getUint32(0, true) === GLB_MAGIC) {
    return;
  }
  throw new SfPreviewError(
    `${modelUrl} is not a binary glTF. If this is a fresh clone, it is a git-lfs pointer: ` +
      'run `git lfs install` then `git lfs pull`.',
  );
}

interface City {
  readonly root: Object3D;
  readonly heightfield: SfHeightfield;
  readonly isRoad: (x: number, z: number) => boolean;
}

/** What this device begins with, or the whole city from a server that has not cut it up. */
async function fetchCity(
  signal: AbortSignal | undefined,
  onProgress: (received: number, total: number | null) => void,
): Promise<ArrayBuffer | null> {
  for (const url of new Set([cityUrl(), CITY_URL])) {
    const bytes = await fetchBytes(url, signal, onProgress);
    if (bytes !== null && isGzip(bytes)) return bytes;
  }
  return null;
}

/** The prepared city, or null when there is none for this calibration. */
async function loadPrepared(
  georefLoad: Promise<SfGeoref>,
  options: LoadSfPreviewOptions,
): Promise<City | null> {
  const { onProgress, signal } = options;
  // One bar for both files, once both have said how long they are.
  const files: { received: number; total: number | null }[] = [
    { received: 0, total: null },
    { received: 0, total: null },
  ];
  const report = (slot: number) => (received: number, total: number | null) => {
    files[slot] = { received, total };
    let had = 0;
    let all = 0;
    for (const file of files) {
      if (file.total === null) {
        onProgress?.(null);
        return;
      }
      had += file.received;
      all += file.total;
    }
    onProgress?.(Math.min(1, had / all));
  };
  // Each unpacked as it comes, and nothing here holds on to the packed one: that is 26 MB.
  const [georef, file, ground] = await Promise.all([
    georefLoad,
    fetchCity(signal, report(0)).then((bytes) =>
      bytes !== null ? unpackCity(bytes, deviceProfile().forgets) : null,
    ),
    fetchBytes(GROUND_URL, signal, report(1)).then((bytes) =>
      bytes !== null && isSfGround(bytes) ? decodeSfGround(bytes) : null,
    ),
  ]);
  if (file === null || ground === null || !sameGeoref(file.userData['transform'], georef)) {
    if (file !== null) disposeOf(file);
    return null;
  }
  const { heightfield, isRoad } = ground;
  return { root: inSquares(file), heightfield, isRoad };
}

function sameGeoref(made: unknown, georef: SfGeoref): boolean {
  return (
    isGeoref(made) &&
    made.horizontalScale === georef.horizontalScale &&
    made.offsetX === georef.offsetX &&
    made.offsetY === georef.offsetY &&
    made.offsetZ === georef.offsetZ
  );
}

let builder: (() => Promise<typeof SfSource>) | null = null;

/** Said once by whoever is served by a server that has the original: the development build. */
export function useOriginalCity(): void {
  builder = () => import('./sf-source.js');
}

/** The original, prepared here and now. See `sf-source.ts`. */
async function loadOriginal(georef: SfGeoref, options: LoadSfPreviewOptions): Promise<City> {
  const { modelUrl, onProgress, signal } = options;
  const missing = (): SfPreviewError =>
    new SfPreviewError(
      `No city at ${CITY_URL} and no model at ${modelUrl}, or no map at ${WAYS_URL} ` +
        `and ${LAND_USE_URL}. ` +
        'Run: node scripts/optimise-sf.mjs. The original model is only served by the dev ' +
        'server; a production build does not carry it.',
    );
  if (builder === null) throw missing();
  const [bytes, ways, landUse, { prepareSfSource }] = await Promise.all([
    fetchBytes(modelUrl, signal, (received, total) => {
      onProgress?.(total === null ? null : Math.min(1, received / total));
    }),
    fetchBytes(WAYS_URL, signal, () => undefined),
    fetchBytes(LAND_USE_URL, signal, () => undefined),
    builder(),
  ]);
  if (bytes === null || ways === null || landUse === null) throw missing();
  assertBinaryGltf(bytes, modelUrl);
  const text = new TextDecoder();
  return prepareSfSource(bytes, text.decode(ways), text.decode(landUse), georef);
}

/** The meshes at full detail: what the city *is*, whichever copies happen to be drawn. */
function trueMeshes(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const square = node.parent;
    if (!(square instanceof LOD) || square.levels[0]?.object === node) {
      meshes.push(node);
    }
  });
  return meshes;
}

/** Downloads the whole city and returns it as one object. */
export async function loadSfPreview(options: LoadSfPreviewOptions): Promise<SfPreview> {
  const georefLoad = fetchSfGeoref(options.georefUrl, options.signal);
  const { root, heightfield, isRoad } =
    (await loadPrepared(georefLoad, options)) ?? (await loadOriginal(await georefLoad, options));

  const materials = cityMaterials();
  const outer = await openOuterCity({ heightfield, isRoad }, materials, options.signal).catch(
    (error: unknown) => {
      options.signal?.throwIfAborted();
      console.warn('[upstart] the city round the model did not come:', error);
      return null;
    },
  );
  restyle(root, materials);
  root.updateMatrixWorld(true);
  const victorians = raiseVictorians(root);
  const squares = root.children.filter((square) => square instanceof CitySquare);
  for (const square of squares) {
    const copies = square.children.filter(
      (copy) => copy instanceof Mesh && !isFarthest(copy),
    ) as Mesh[];
    square.settle(copies, copies.find(({ name }) => levelOf(name) === 0) ?? null);
    for (const copy of copies) forgetSquare(copy);
  }
  const box = new Box3();
  let triangles = 0;
  for (const mesh of trueMeshes(root)) {
    box.expandByObject(mesh);
    const count = mesh.geometry.getIndex()?.count ?? mesh.geometry.getAttribute('position').count;
    triangles += count / 3;
  }
  // An empty or degenerate box means the parse produced no geometry, which otherwise shows
  // up as a camera placed at infinity looking at nothing.
  const size = box.getSize(new Vector3());
  if (!Number.isFinite(size.x) || size.x <= 0) {
    throw new SfPreviewError('Model parsed but contains no geometry');
  }
  if (victorians !== null) root.add(victorians.mesh);
  // After the squares: it asks which of them would have been drawn from afar.
  root.add(raiseSkyline(squares, materials, outer?.landAt ?? null));
  for (const square of squares) square.rest();
  const close = openCloseSquares(squares, materials);
  if (options.startAt !== undefined) await close?.arrive(options.startAt.x, options.startAt.z);

  return {
    root,
    bounds: {
      minX: outer === null ? box.min.x : Math.min(box.min.x, OUTER_BOX.minX),
      maxX: outer === null ? box.max.x : Math.max(box.max.x, OUTER_BOX.maxX),
      minZ: outer === null ? box.min.z : Math.min(box.min.z, OUTER_BOX.minZ),
      maxZ: outer === null ? box.max.z : Math.max(box.max.z, OUTER_BOX.maxZ),
      maxY: box.max.y,
    },
    heightfield: outer?.ground.field ?? heightfield,
    isRoad: outer?.ground.isRoad ?? isRoad,
    outer,
    close,
    triangles: Math.round(triangles),
    dispose(): void {
      victorians?.dispose();
      close?.dispose();
      outer?.dispose();
      disposeOf(root);
      for (const material of materials) material.dispose();
    },
  };
}
