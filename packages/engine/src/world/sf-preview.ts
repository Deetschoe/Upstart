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
 * which come to 24 MB and need only unpacking. What is behind the camera is not drawn, and what
 * is further off than {@link AWAY_M} is drawn from a copy.
 *
 * If either is missing, or was made for another calibration than the one in `content/georef/`,
 * the original is fetched and prepared on the spot by `sf-source.ts`: slow, but always right.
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

import { Box3, LOD, Mesh, MeshLambertMaterial, Object3D, Vector3, type Material } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { raiseVictorians } from '../alamo/victorians.js';
import { withSfDetail } from '../render/sf-shader.js';
import { SF_PARTS, sortByPart } from './sf-parts.js';
import { CitySquare } from './sf-facing.js';
import { CITY_URL, GROUND_URL, LAND_USE_URL, WAYS_URL, fetchBytes } from './sf-files.js';
import { decodeSfGround, isSfGround } from './sf-ground.js';
import type { SfHeightfield } from './sf-heightfield.js';

/**
 * How far off the middle of a square is when each of its copies takes over, engine metres: the
 * true one, then those of `SF_LODS`. The nearest house in it is then 430 m away, or 1150 m, and
 * what the copy leaves out is about two pixels wide.
 */
const AWAY_M: readonly number[] = Object.freeze([0, 780, 1500]);
/** How much closer it must come before the true one is back, so that pacing does not flicker. */
const FAR_SLACK = 0.06;
/** Which copy a mesh is, which its name ends in. See `scripts/optimise-sf.mjs`. */
const levelOf = (name: string): number => Number(/-(\d+)$/.exec(name)?.[1] ?? 0);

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
  /** Removes it from the scene and frees every buffer it owns. */
  dispose(): void;
}

export interface LoadSfPreviewOptions {
  /** Where the original GLB is, for when the prepared city is not. */
  readonly modelUrl: string;
  /** Where the fitted calibration is served from. */
  readonly georefUrl: string;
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
  const [georef, packed, ground] = await Promise.all([
    georefLoad,
    fetchBytes(CITY_URL, signal, report(0)),
    fetchBytes(GROUND_URL, signal, report(1)),
  ]);
  if (packed === null || ground === null || !isGzip(packed) || !isSfGround(ground)) {
    return null;
  }

  const unpacked = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const [gltf, { heightfield, isRoad }] = await Promise.all([
    new Response(unpacked).arrayBuffer().then((bytes) => loader.parseAsync(bytes, '')),
    decodeSfGround(ground),
  ]);
  if (!sameGeoref(gltf.scene.userData['transform'], georef)) {
    disposeOf(gltf.scene);
    return null;
  }
  return { root: inSquares(gltf.scene), heightfield, isRoad };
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

/** Each square of the file as one object that picks its own copy by how far off the camera is. */
function inSquares(file: Object3D): Object3D {
  const root = new Object3D();
  for (const square of [...file.children]) {
    const lod = new CitySquare();
    lod.name = square.name;
    lod.position.copy(square.position);
    lod.scale.copy(square.scale);
    for (const mesh of [...square.children]) {
      if (mesh instanceof Mesh) {
        // glTF writes what is not its own with an underscore, and three keeps it.
        for (const name of ['surface', 'facade']) {
          const attribute = mesh.geometry.getAttribute(`_${name}`);
          if (attribute !== undefined) {
            mesh.geometry.setAttribute(name, attribute);
            mesh.geometry.deleteAttribute(`_${name}`);
          }
        }
        lod.addLevel(mesh, AWAY_M[levelOf(mesh.name)] ?? 0, FAR_SLACK);
      }
    }
    root.add(lod);
  }
  return root;
}

/** The original, prepared here and now. See `sf-source.ts`. */
async function loadOriginal(georef: SfGeoref, options: LoadSfPreviewOptions): Promise<City> {
  const { modelUrl, onProgress, signal } = options;
  const [bytes, ways, landUse, { prepareSfSource }] = await Promise.all([
    fetchBytes(modelUrl, signal, (received, total) => {
      onProgress?.(total === null ? null : Math.min(1, received / total));
    }),
    fetchBytes(WAYS_URL, signal, () => undefined),
    fetchBytes(LAND_USE_URL, signal, () => undefined),
    import('./sf-source.js'),
  ]);
  if (bytes === null || ways === null || landUse === null) {
    throw new SfPreviewError(
      `No city at ${CITY_URL} and no model at ${modelUrl}, or no map at ${WAYS_URL} ` +
        `and ${LAND_USE_URL}. ` +
        'Run: node scripts/optimise-sf.mjs. The original model is only served by the dev ' +
        'server; a production build does not carry it.',
    );
  }
  assertBinaryGltf(bytes, modelUrl);
  const text = new TextDecoder();
  return prepareSfSource(bytes, text.decode(ways), text.decode(landUse), georef);
}

function disposeOf(root: Object3D): void {
  root.removeFromParent();
  root.traverse((node) => {
    if (node instanceof CitySquare) {
      node.dispose();
    } else if (node instanceof Mesh) {
      node.geometry.dispose();
    }
  });
}

/**
 * Gives every square the materials the city is drawn with.
 *
 * One Lambert material for each of the {@link SF_PARTS}, with the colours in the vertices:
 * `CLAUDE.md` rules out PBR, and the windows and lane markings are drawn inside it. See `paintLayer` and {@link withSfDetail}.
 * They are owned by the city and disposed with it, and deliberately *not* taken from the shared
 * `MaterialRegistry`, whose few keys are budgeted for the streamed Mission.
 */
function restyle(root: Object3D): readonly Material[] {
  const flat = SF_PARTS.map((part) =>
    withSfDetail(new MeshLambertMaterial({ vertexColors: true }), part),
  );
  const spent = new Set<Material>();
  root.traverse((node) => {
    // Nothing here ever moves.
    node.updateMatrix();
    node.matrixAutoUpdate = false;
    if (!(node instanceof Mesh)) {
      return;
    }
    for (const material of [node.material].flat()) {
      spent.add(material);
    }
    node.material = flat;
    sortByPart(node.geometry, levelOf(node.name) === AWAY_M.length - 1);
    // Exactly one realtime shadow caster is budgeted for the whole game and it is the player.
    node.castShadow = false;
    node.receiveShadow = true;
  });
  for (const material of spent) {
    material.dispose();
  }
  return flat;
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

  const materials = restyle(root);
  root.updateMatrixWorld(true);
  const victorians = raiseVictorians(root);
  for (const square of root.children) {
    if (square instanceof CitySquare) {
      square.settle(square.children.filter((copy) => copy instanceof Mesh));
    }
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

  return {
    root,
    bounds: {
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z,
      maxY: box.max.y,
    },
    heightfield,
    isRoad,
    triangles: Math.round(triangles),
    dispose(): void {
      victorians?.dispose();
      disposeOf(root);
      for (const material of materials) material.dispose();
    },
  };
}
