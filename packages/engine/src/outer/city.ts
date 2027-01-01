/**
 * The city round the model, fetched as the player comes near.
 *
 * It keeps three things apart, because each is wanted at a different distance: the ground, which
 * has to be there before anybody stands on it; the squares as they are close up; and their simpler
 * copies, nine squares to a file, which are the skyline. Everything is fetched in the background,
 * and what has arrived is put up one piece a frame, so that no frame has to wait for it.
 */
import { BufferAttribute, Mesh, Object3D, type BufferGeometry, type Material } from 'three';

import { deviceProfile } from '../render/device-profile.js';
import { CitySquare } from '../world/sf-facing.js';
import { decodeSfGround, isSfGround, type SfGround } from '../world/sf-ground.js';
import {
  FAR_SLACK,
  awayOf,
  forgetSquare,
  isFarthest,
  levelOf,
  restyle,
  unpackCity,
} from '../world/sf-squares.js';
import { SkylineBlock } from '../world/sf-skyline.js';
import { SF_GRID_M } from '../world/sf-chunks.js';
import { seatWalls } from '../world/sf-seat.js';
import { FREEWAYS_FROM_Z, askFreeways, markFreeways, type Freeways } from './freeways.js';
import { SQUARE_M, boxOf, type Box, type Square } from './ground.js';
import {
  coarseHeight,
  createHeightTiles,
  type CoarseGround,
  type HeightTiles,
} from './height-tiles.js';
import { createHoops, hoopsOf, type Hoop } from './hoops.js';
import { createOuterMapLand, MAP_BYTES, type OuterMapLand } from './map-land.js';
import { paintTanks } from './tanks.js';
import { createVerge } from './verge.js';
import { measureWalls } from './walls.js';

const FOLDER = '/content/sf/outer/';
/** The ground this near is fetched, to the edge of a square: past the farthest car. */
const GROUND_M = 520;
/** A download that failed is not asked for again sooner than this. */
const AGAIN_MS = 15_000;
/** The map is one small file that a player may be looking at the place of. */
const MAP_AGAIN_MS = 3000;

/** Whose ground has to be there for somebody to stand somewhere. */
const UNDERFOOT_M = 60;
/**
 * Behind the loading screen only what the player will stand beside: everybody waits for that, and
 * the rest of the city can come while they look round.
 */
const FIRST_M = 160;

/** What `scripts/outer/bake.mjs` says it made. The first number of each is its size in bytes. */
export interface OuterIndex {
  readonly squares: Readonly<Record<string, readonly [near: number, ground: number]>>;
  readonly far: Readonly<Record<string, readonly [size: number, ...squares: string[]]>>;
  readonly coarse: Omit<CoarseGround, 'heights'>;
}

/** The squares that stand close by at full detail, for whoever has to know their triangles. */
export interface NearSquares {
  readonly meshes: ReadonlySet<Mesh>;
  /** Another number every time one has come or gone. */
  readonly version: number;
}

export interface OuterCity {
  /** Parent this into the scene. Squares come and go in it. */
  readonly root: Object3D;
  /** The height of the land, roughly, and all of it at any time. */
  readonly landAt: (x: number, z: number) => number;
  readonly ground: Pick<HeightTiles, 'field' | 'isRoad'>;
  readonly near: NearSquares;
  /** What a map shows of all of it, whether it has been fetched or not. It comes after the start. */
  readonly map: OuterMapLand | null;
  /** Whether there is anything to be gained by waiting for the map. */
  readonly isMapHere: boolean;
  /**
   * Fetches what is wanted here and puts up a piece of what has come. Once a frame. `isHeld` while
   * somebody waits for the world to open, who then does not wait for what is far off.
   */
  step(x: number, z: number, isHeld?: boolean): void;
  /** Whether the ground here is what it will stay. Asks for it if it is not. */
  isReady(x: number, z: number, roundM?: number): boolean;
  dispose(): void;
}

interface Place {
  readonly name: string;
  readonly square: Square;
  readonly box: Box;
  readonly midX: number;
  readonly midZ: number;
  lod: CitySquare | null;
  near: Mesh | null;
}

interface FarFile {
  readonly name: string;
  readonly places: readonly Place[];
  meshes: readonly Mesh[] | null;
  block: SkylineBlock | null;
}

/** Something that is fetched: when it may next be asked for, and whether it is on its way. */
interface Errand {
  readonly url: string;
  readonly awayM: number;
  /** Unpacks it. What is left to be done in a frame of its own comes back. */
  readonly land: (bytes: ArrayBuffer) => Promise<(() => void) | null>;
}

const squareNamed = (name: string): Square => {
  const [col = 0, row = 0] = name.split('_').map(Number);
  return { col, row };
};

const outside = ({ minX, maxX, minZ, maxZ }: Box, x: number, z: number): number =>
  Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));

/** The painter's measurements of the walls, which are not in the file. */
function withWalls(
  geometry: BufferGeometry,
  box: Box,
  { position: at, scale }: Object3D,
  freeways: Freeways | null,
): readonly Hoop[] {
  const facade = geometry.getAttribute('facade');
  const surface = geometry.getAttribute('surface');
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (index === null || !geometry.hasAttribute('facade')) return [];
  const measured = new Uint16Array(facade.count * 4);
  const kinds = new Uint8Array(facade.count * 4);
  const points = new Int16Array(facade.count * 3);
  for (let vertex = 0; vertex < facade.count; vertex += 1) {
    measured[vertex * 4] = facade.getX(vertex);
    measured[vertex * 4 + 1] = facade.getY(vertex);
    measured[vertex * 4 + 2] = facade.getZ(vertex);
    measured[vertex * 4 + 3] = facade.getW(vertex);
    kinds[vertex * 4] = surface.getX(vertex);
    kinds[vertex * 4 + 1] = surface.getY(vertex);
    points[vertex * 3] = position.getX(vertex);
    points[vertex * 3 + 1] = position.getY(vertex);
    points[vertex * 3 + 2] = position.getZ(vertex);
  }
  const mesh = { indices: index.array, positions: points, stepM: SF_GRID_M, surface: kinds };
  measureWalls({ ...mesh, facade: measured });
  seatWalls(mesh, measured);
  const placeOf = (corner: number): readonly [number, number] => [
    at.x + position.getX(corner) * scale.x,
    at.z + position.getZ(corner) * scale.z,
  ];
  if (freeways !== null) markFreeways(freeways, kinds, measured, placeOf);
  const colour = geometry.getAttribute('color');
  paintTanks(box, surface as BufferAttribute, colour as BufferAttribute, measured, placeOf);
  geometry.setAttribute('facade', new BufferAttribute(measured, 4));
  return hoopsOf({
    indices: index.array,
    surface: kinds,
    facade: measured,
    placeOf: (corner) => {
      const [x, z] = placeOf(corner);
      return [x, at.y + position.getY(corner) * scale.y, z];
    },
  });
}

/** Only where there are any does a square wait for the map. */
const freewaysOf = async (...places: readonly Place[]): Promise<Freeways | null> =>
  places.some(({ box }) => box.maxZ > FREEWAYS_FROM_Z) ? askFreeways() : null;

const unpacked = async ({ body }: Response): Promise<ArrayBuffer> =>
  body === null
    ? new ArrayBuffer(0)
    : new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** @returns Null when there is nothing to fetch: the model then stands in the water, as it did. */
export async function openOuterCity(
  model: SfGround,
  materials: Material[],
  signal?: AbortSignal,
): Promise<OuterCity | null> {
  const get = (name: string, by?: AbortSignal): Promise<Response> =>
    // These files fit each other and this code, and keep their names from one release to the next.
    // A browser's copy from before one of them is not to be used unasked.
    fetch(FOLDER + name, { cache: 'no-cache', ...(by === undefined ? {} : { signal: by }) });
  const [listed, survey] = await Promise.all([
    get('index.json', signal),
    get('coarse.bin', signal),
  ]);
  const isThere = listed.headers.get('content-type')?.includes('json') === true;
  if (!listed.ok || !survey.ok || !isThere) return null;
  const index = (await listed.json()) as OuterIndex;
  const coarse = { ...index.coarse, heights: new Int16Array(await unpacked(survey)) };
  return createOuterCity(index, createHeightTiles(model, coarse), coarse, materials, get);
}

export function createOuterCity(
  index: OuterIndex,
  tiles: HeightTiles,
  coarse: CoarseGround,
  materials: Material[],
  get: (name: string, signal: AbortSignal) => Promise<Response>,
): OuterCity {
  /**
   * The middle of a square nearer than the first is fetched, and one farther than the second let go.
   * The same for the skyline, which ends where the fog closes.
   */
  const { nearM, farM, downloads } = deviceProfile();
  const root = new Object3D();
  root.name = 'outer-city';
  const standing = new Object3D();
  // After the squares: it asks which of them would have been drawn from afar.
  const skyline = new Object3D();
  const hoops = createHoops(materials);
  /** They stay: there are a handful, of one draw call each. */
  const verges = new Map<string, Mesh | null>();
  root.add(standing, skyline, hoops.mesh);
  const landAt = (x: number, z: number): number => coarseHeight(coarse, x, z);
  const near = { meshes: new Set<Mesh>(), version: 0 };
  const closing = new AbortController();
  const places = new Map<string, Place>();
  for (const name of Object.keys(index.squares)) {
    const square = squareNamed(name);
    const box = boxOf(square);
    places.set(name, {
      name,
      square,
      box,
      midX: (box.minX + box.maxX) / 2,
      midZ: (box.minZ + box.maxZ) / 2,
      lod: null,
      near: null,
    });
  }
  const farFiles: FarFile[] = Object.entries(index.far).map(([name, [, ...names]]) => ({
    name,
    places: names.flatMap((at) => places.get(at) ?? []),
    meshes: null,
    block: null,
  }));

  const underway = new Set<string>();
  const failedMs = new Map<string, number>();
  let map: OuterMapLand | null = null;
  /** What has come and waits for its frame. */
  const landed: (() => void)[] = [];

  const run = async ({ url, land }: Errand): Promise<void> => {
    underway.add(url);
    try {
      const response = await get(url, closing.signal);
      if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
      const put = await land(await response.arrayBuffer());
      if (closing.signal.aborted) return;
      if (put === null) {
        underway.delete(url);
        return;
      }
      landed.push(() => {
        underway.delete(url);
        put();
      });
    } catch (error) {
      underway.delete(url);
      if (closing.signal.aborted) return;
      failedMs.set(url, performance.now());
      console.warn('[upstart] a square of the city did not come:', error);
    }
  };

  /** Hangs one copy of a square into it, and the square into the city. */
  const hang = (place: Place, mesh: Mesh, file: Object3D): void => {
    place.lod ??= new CitySquare();
    const { lod } = place;
    if (lod.parent === null) {
      lod.name = `sf-${place.name}`;
      lod.position.copy(file.position);
      lod.scale.copy(file.scale);
      lod.updateMatrix();
      lod.matrixAutoUpdate = false;
      standing.add(lod);
      lod.updateMatrixWorld(true);
    }
    const level = levelOf(mesh.name);
    lod.addLevel(mesh, awayOf(mesh.name), FAR_SLACK);
    mesh.updateMatrixWorld(true);
    // Its block draws it, as soon as all nine are here. The other simple copy goes into that block as
    // well, so the square must not thin it out for whoever looks at it first: what faced away from
    // them would be missing from every other side, and one saw the bay through the ground.
    if (isFarthest(mesh)) mesh.layers.disableAll();
    else if (level === 0) {
      lod.settle([mesh], mesh);
      forgetSquare(mesh);
    }
    // Two copies on screen for a frame would flicker through each other.
    for (const { object } of lod.levels) object.visible = object === lod.levels[0]?.object;
  };

  const unhang = (place: Place, mesh: Mesh): void => {
    const { lod } = place;
    if (lod === null) return;
    lod.forget(mesh);
    lod.remove(mesh);
    lod.levels.splice(0, lod.levels.length, ...lod.levels.filter(({ object }) => object !== mesh));
    mesh.geometry.dispose();
    if (lod.levels.length === 0) {
      lod.removeFromParent();
      place.lod = null;
    } else {
      lod.levels[0]!.object.visible = true;
    }
  };

  const meshesOf = (file: Object3D): { place: Place; mesh: Mesh; node: Object3D }[] => {
    const found: { place: Place; mesh: Mesh; node: Object3D }[] = [];
    for (const node of file.children) {
      const place = places.get(node.name.replace(/^sf-/, ''));
      if (place === undefined) continue;
      for (const mesh of node.children) {
        if (mesh instanceof Mesh) found.push({ place, mesh, node });
      }
    }
    return found;
  };

  const groundErrand = (place: Place, awayM: number): Errand => ({
    url: `${place.name}.ground`,
    awayM,
    async land(bytes) {
      if (!isSfGround(bytes)) throw new Error('That is no ground.');
      tiles.put(place.name, await decodeSfGround(bytes));
      if (verges.has(place.name) || closing.signal.aborted) return null;
      const verge = createVerge(place.box, tiles, materials);
      verges.set(place.name, verge);
      if (verge !== null) root.add(verge);
      return null;
    },
  });

  const nearErrand = (place: Place, awayM: number): Errand => ({
    url: `${place.name}.bin`,
    awayM,
    async land(bytes) {
      const file = await unpackCity(bytes);
      const freeways = await freewaysOf(place);
      return () => {
        for (const { mesh, node } of meshesOf(file)) {
          hoops.put(
            place.name,
            withWalls(mesh.geometry as BufferGeometry, place.box, node, freeways),
          );
          restyle(mesh, materials);
          hang(place, mesh, node);
          place.near = mesh;
          near.meshes.add(mesh);
          near.version += 1;
        }
      };
    },
  });

  const farErrand = (far: FarFile, awayM: number): Errand => ({
    url: `far_${far.name}.bin`,
    awayM,
    async land(bytes) {
      const parts = meshesOf(await unpackCity(bytes));
      const freeways = await freewaysOf(...far.places);
      return () => {
        far.meshes = parts.map(({ mesh }) => mesh);
        // Nine of them, and a few in each frame is soon enough for what is on the horizon.
        for (const { place, mesh, node } of parts) {
          landed.push(() => {
            if (far.meshes === null) return;
            withWalls(mesh.geometry as BufferGeometry, place.box, node, freeways);
            restyle(mesh, materials);
            hang(place, mesh, node);
          });
        }
        landed.push(() => {
          if (far.meshes === null || far.meshes.length === 0) return;
          far.block = new SkylineBlock(far.meshes, materials, landAt);
          skyline.add(far.block);
        });
      };
    },
  });

  const mapErrand: Errand = {
    url: 'map.bin',
    // Before the skyline: a small map is on the screen all the time.
    awayM: 0,
    async land(bytes) {
      const cells = new Uint8Array(await unpacked(new Response(bytes)));
      // Read with the wrong width it would be stripes of sea, and sea below where it ends.
      if (cells.length !== MAP_BYTES) throw new Error('map.bin is of another release');
      map = createOuterMapLand(cells, coarse);
      return null;
    },
  };

  /** Everything that ought to be here and is not, the most pressing first. */
  const missing = (x: number, z: number): Errand[] => {
    const errands: Errand[] = map === null ? [mapErrand] : [];
    for (const place of places.values()) {
      const edgeM = outside(place.box, x, z);
      if (edgeM < GROUND_M && !tiles.use(place.name)) {
        errands.push(groundErrand(place, edgeM - 2 * SQUARE_M));
      }
      const midM = Math.hypot(place.midX - x, place.midZ - z);
      if (place.near === null) {
        if (midM < nearM[0]) errands.push(nearErrand(place, edgeM));
      } else if (midM > nearM[1]) {
        near.meshes.delete(place.near);
        near.version += 1;
        unhang(place, place.near);
        hoops.put(place.name, []);
        place.near = null;
      }
    }
    for (const far of farFiles) {
      const awayM = Math.min(...far.places.map((place) => outside(place.box, x, z)));
      if (far.meshes === null) {
        if (awayM < farM[0]) errands.push(farErrand(far, awayM + 300));
      } else if (awayM > farM[1]) {
        const gone = new Set(far.meshes);
        far.meshes = null;
        far.block?.dispose();
        far.block = null;
        for (const place of far.places) {
          for (const { object } of [...(place.lod?.levels ?? [])]) {
            if (object instanceof Mesh && gone.has(object)) unhang(place, object);
          }
        }
      }
    }
    return errands.sort((one, other) => one.awayM - other.awayM);
  };

  let lookedMs = -Infinity;
  const look = (x: number, z: number, isHeld: boolean): void => {
    lookedMs = performance.now();
    for (const errand of missing(x, z)) {
      if (isHeld && (errand === mapErrand || errand.awayM > FIRST_M)) continue;
      if (underway.size >= downloads) break;
      if (underway.has(errand.url)) continue;
      const againMs = errand === mapErrand ? MAP_AGAIN_MS : AGAIN_MS;
      if (lookedMs - (failedMs.get(errand.url) ?? -Infinity) < againMs) continue;
      void run(errand);
    }
  };

  return {
    root,
    landAt,
    ground: tiles,
    near,
    get map() {
      return map;
    },
    get isMapHere() {
      return map !== null;
    },
    step(x, z, isHeld = false): void {
      landed.shift()?.();
      if (performance.now() - lookedMs > 100) look(x, z, isHeld);
    },
    isReady(x, z, roundM = UNDERFOOT_M): boolean {
      let isReady = true;
      for (const place of places.values()) {
        if (outside(place.box, x, z) > roundM || tiles.use(place.name)) continue;
        const url = `${place.name}.ground`;
        if (performance.now() - (failedMs.get(url) ?? -Infinity) < AGAIN_MS) continue;
        isReady = false;
        if (!underway.has(url)) void run(groundErrand(place, 0));
      }
      return isReady;
    },
    dispose(): void {
      closing.abort();
      landed.length = 0;
      for (const far of farFiles) far.block?.dispose();
      for (const place of places.values()) {
        for (const { object } of [...(place.lod?.levels ?? [])]) {
          if (object instanceof Mesh) unhang(place, object);
        }
      }
      near.meshes.clear();
      near.version += 1;
      hoops.mesh.geometry.dispose();
      for (const verge of verges.values()) verge?.geometry.dispose();
      root.removeFromParent();
    },
  };
}
