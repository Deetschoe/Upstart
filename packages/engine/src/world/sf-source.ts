/**
 * The San Francisco export as it was delivered, made into the city the game draws.
 *
 * `scripts/optimise-sf.mjs` runs this once, offline, and writes the answer to `content/sf/`,
 * which is what a player downloads. The game itself comes here only when those files are missing
 * or were made for another calibration, and pays the 88 MB and three seconds of frozen page that
 * they exist to avoid. Both go through the same few functions, so they cannot disagree about
 * where a street is.
 */
import { Box3, BufferGeometry, Matrix4, Mesh, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { KNOWN_HOUSES } from '../squares/squares-plan.js';
import { clearDecks, onGround } from '../freeway/below.js';
import { inPark as inAlamoSquare } from '../alamo/trees.js';
import { buildStairs } from '../outer/bake/stairs.js';
import { SLIP_ROAD } from '../traffic/streets.js';
import { SF_CELL_M, bakeSfHeightfield, bakeSfRoads, type SfHeightfield } from './sf-heightfield.js';
import { FAR_SLACK, LAND_FLOOR_M, cutLand, groundWalls, sinkWalls } from './sf-cut.js';
import { isOnTerminal } from './landmarks/terminal-plan.js';
import { mapLand } from './sf-land-map.js';
import { readLandUse, type LandShape } from './sf-land-use.js';
import { settleParkHouses } from './sf-park-houses.js';
import { settleLand, surveyOf, type Survey } from './sf-land.js';
import { raiseLandmarks } from './sf-landmarks.js';
import { closeParkShops, isOffTheStreet } from './sf-park-walls.js';
import { layPlan, layRoads, turnOver } from './sf-roads.js';
import { clearStations } from './sf-stations.js';
import type { MapPoint, StreetPlan } from './sf-streets.js';
import { paintLayer } from './sf-surface.js';
import { clearHouses, tidyHouses } from './sf-tidy.js';
import { readWays, type Way } from './sf-ways.js';

/** What the fit in `content/georef/` says to do to the model. */
export interface SfPlacement {
  readonly horizontalScale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
}

export interface SfSource {
  readonly root: Object3D;
  readonly heightfield: SfHeightfield;
  readonly isRoad: (x: number, z: number) => boolean;
  /** Every street that was drawn, or null for a model that has none. */
  readonly plan: StreetPlan | null;
  /** The heights the land was cut from, in model units. What is baked round the model meets them. */
  readonly survey: Survey | null;
}

/** What the mesh of the houses the model lacks is called, see {@link RaiseHouses}. */
export const RIM_HOUSES = 'Buildings_rim';

/** Where the grid of heights has always begun, which places measured on it count from. */
const GRID_CORNER = Object.freeze({ x: -3042.104200662937, z: -2971.273245599937 });

/**
 * Puts up houses the model lacks, in its own units and on its land. Where the model was cut out of
 * the world most of the houses within a hundred metres of the cut are missing: those are its `rim`.
 * The ones `beside` it stand in the squares round it and are drawn there, but reach into it.
 * The `skirt` is the land there, a strip of it all round the edge.
 */
export type RaiseHouses = (
  survey: Survey,
  placement: SfPlacement,
) => {
  readonly rim: BufferGeometry;
  readonly beside: BufferGeometry;
  readonly skirt: BufferGeometry;
  readonly quarter?: SfQuarter;
};

/** A part of town that is built anew, see `quarter.ts`. */
export interface SfQuarter {
  /** Where nothing is left of what the model has, in the game's metres. */
  readonly isGone: (x: number, z: number) => boolean;
  /** The buildings as blocks, in the model's units, for the streets to be laid round. */
  readonly plots: BufferGeometry;
  /** Stands them up under the painted model. */
  readonly raise: (root: Object3D) => void;
}

/**
 * The way up from the airport, which no map has: it leaves the freeway where the model stops. Laid
 * like any back way, so only where there is no street already.
 */
function slipRoad({ offsetX, offsetZ }: SfPlacement): Way {
  return {
    kind: 'service',
    oneWay: false,
    lanes: SLIP_ROAD.lanesEachWay * 2,
    level: 0,
    points: SLIP_ROAD.points.map(({ x, z }) => ({ x: x - offsetX, y: offsetZ - z })),
  };
}

/** Beside the middle of a bridge, metres. Its approaches begin on the bank, which is as near. */
const BRIDGE_REACH_M = 20;

/** An old house goes when this much of it is where the quarter is. */
const GONE_SHARE = 0.3;

/**
 * The sea, less what a bridge crosses from one shore to another. One that goes out over the Bay
 * ends where the map does, in the water, and nobody can drive on it.
 */
export function openWater(
  ways: readonly Way[],
  isSea: (x: number, y: number) => boolean,
): (x: number, y: number) => boolean {
  const isByLand = ({ x, y }: MapPoint): boolean =>
    [0, 1, 2, 3, 4, 5, 6, 7].some((eighth) => {
      const angle = (eighth * Math.PI) / 4;
      return !isSea(x + Math.cos(angle) * BRIDGE_REACH_M, y + Math.sin(angle) * BRIDGE_REACH_M);
    });
  const bridges = ways.filter(
    ({ kind, level, points }) =>
      kind !== 'path' &&
      kind !== 'steps' &&
      level > 0 &&
      isByLand(points[0]!) &&
      isByLand(points.at(-1)!),
  );
  const isUnderBridge = (x: number, y: number): boolean =>
    bridges.some(({ points }) =>
      points.slice(1).some((to, index) => {
        const from = points[index]!;
        const [east, north] = [to.x - from.x, to.y - from.y];
        const along = ((x - from.x) * east + (y - from.y) * north) / (east ** 2 + north ** 2 || 1);
        const share = Math.min(1, Math.max(0, along));
        return Math.hypot(x - from.x - east * share, y - from.y - north * share) < BRIDGE_REACH_M;
      }),
    );
  return (x, y) => isSea(x, y) && !isUnderBridge(x, y);
}

/** One land of several that lie side by side, of which only the shape matters. */
function joinedLand(parts: readonly BufferGeometry[]): BufferGeometry {
  const corners = parts.map((part) => {
    const flat = part.getIndex() === null ? part : part.toNonIndexed();
    const bare = new BufferGeometry();
    bare.setAttribute('position', flat.getAttribute('position'));
    return bare;
  });
  return mergeGeometries(corners);
}

/**
 * Seven squares given over to walking (Portsmouth Square, Saint Mary's Square, the Peace Plaza, the
 * Children's Garden at Yerba Buena and three forecourts), each a few flat triangles from corner to
 * corner. Named like a street, they were tar, and stood up to sixteen metres out of the hill. What
 * is there is in the land use as well, which lies on the ground.
 *
 * The other mesh that goes is the shoreline of the bay side, drawn as the streets were: a bar ten
 * metres tall that walls off every road down to the water. The rest of the coast never had one.
 */
const SQUARES_OF_THE_MODEL = /^areas.*highway/i;

/**
 * Turns the land right way out, swaps the standing bars the model has for streets for ribbons on
 * the ground, and cuts the ground into what it is. See `layRoads` and `cutLand`.
 */
function flattenStreets(
  root: Object3D,
  ways: readonly Way[],
  shapes: readonly LandShape[],
  placement: SfPlacement,
  raise: RaiseHouses | null,
): Pick<SfSource, 'plan' | 'survey'> & {
  readonly beside: Mesh<BufferGeometry> | null;
  readonly quarter: SfQuarter | null;
} {
  const { horizontalScale } = placement;
  const bars: Mesh<BufferGeometry>[] = [];
  const buildings: BufferGeometry[] = [];
  const terrain: Mesh<BufferGeometry>[] = [];
  const spoilt: Mesh<BufferGeometry>[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    if (/^ways.*highway/i.test(node.name)) {
      bars.push(node);
    } else if (/building/i.test(node.name)) {
      buildings.push(node.geometry);
    } else if (/topo/i.test(node.name)) {
      terrain.push(node);
    } else if (/natural/i.test(node.name) || SQUARES_OF_THE_MODEL.test(node.name)) {
      spoilt.push(node);
    }
  });
  for (const mesh of spoilt) {
    mesh.geometry.dispose();
    mesh.removeFromParent();
  }
  terrain.forEach(({ geometry }) => turnOver(geometry));
  const [ground] = terrain;
  const [roads, paths, ...spare] = bars;
  if (ground === undefined || roads === undefined || paths === undefined) {
    return { plan: null, survey: null, beside: null, quarter: null };
  }
  clearStations(buildings, ways, horizontalScale);
  tidyHouses(buildings, horizontalScale);
  clearDecks(buildings, horizontalScale, placement);
  closeParkShops(buildings, horizontalScale, (x, y) =>
    isOffTheStreet(x + placement.offsetX, placement.offsetZ - y),
  );
  const land = ground.geometry;
  settleLand(land, buildings, LAND_FLOOR_M);
  const survey = surveyOf(land);
  if (survey === null) {
    throw new Error('The land of the model is not an even grid any more, and cannot be cut.');
  }
  const known = KNOWN_HOUSES.map(({ x, z, highM }) => ({
    ...{ x: x - placement.offsetX, y: placement.offsetZ - z },
    highM,
  }));
  settleParkHouses(buildings, survey, shapes, horizontalScale, known);
  const raised = raise?.(survey, placement) ?? null;
  const beside = raised === null ? null : new Mesh(raised.beside);
  if (raised !== null) {
    const rim = new Mesh(raised.rim);
    rim.name = RIM_HOUSES;
    ground.parent?.add(rim);
    buildings.push(rim.geometry);
  }
  const quarter = raised?.quarter ?? null;
  if (quarter !== null) {
    const { offsetX, offsetZ } = placement;
    const isGone = (x: number, y: number): boolean => quarter.isGone(x + offsetX, offsetZ - y);
    clearHouses(buildings, horizontalScale, isGone, GONE_SHARE);
    buildings.push(quarter.plots);
  }
  const map = mapLand(survey, shapes, horizontalScale);
  const { plan, ...ribbons } = layRoads(ways, land, buildings, horizontalScale, openWater(ways, map.isSea)); // prettier-ignore
  if (raised !== null) {
    // Streets that run along the edge hang over it, and have to fall or climb with the hill there.
    ribbons.roads.dispose();
    ribbons.paths.dispose();
    const wide = joinedLand([land, raised.skirt]);
    Object.assign(ribbons, layPlan(plan, wide, horizontalScale));
    wide.dispose();
    raised.skirt.dispose();
  }
  for (const { points, halfM, pavementM } of plan.streets) {
    map.bridge(points, halfM + pavementM);
  }
  groundWalls(buildings, survey, horizontalScale);
  sinkWalls(buildings, map, horizontalScale);
  ground.geometry = cutLand(land, survey, map, horizontalScale);
  // Beside the true one, as a landmark's is. `sf-chunks.ts` takes it from there.
  ground.userData['far'] = cutLand(land, survey, map, horizontalScale, FAR_SLACK);
  land.dispose();
  for (const bar of bars) {
    bar.geometry.dispose();
  }
  roads.geometry = ribbons.roads;
  paths.geometry = ribbons.paths;
  paths.name = 'Ways:footway';
  for (const bar of spare) {
    bar.removeFromParent();
  }
  // Turned as the model's own meshes are, wherever it is put.
  beside?.applyMatrix4(new Matrix4().copy(root.matrixWorld).invert().multiply(ground.matrixWorld));
  quarter?.plots.dispose();
  return { plan, survey, beside, quarter };
}

/**
 * Steps on the ways that are stairs. Only drawn, and so put there once the ground is measured: feet
 * go by the ribbon under them, which is a slope. Those of Alamo Square are `alamo/park-steps.ts`'s.
 */
function layStairs(
  root: Object3D,
  plan: StreetPlan | null,
  survey: Survey | null,
  { horizontalScale, offsetX, offsetZ }: SfPlacement,
): void {
  const paths = root.getObjectByName('Ways:footway');
  if (plan === null || survey === null || paths === undefined) return;
  const flights = plan.streets.filter(
    ({ points }) => !points.some(({ x, y }) => inAlamoSquare(x + offsetX, offsetZ - y, 3)),
  );
  const steps = buildStairs(flights, survey, horizontalScale);
  if (steps === null) return;
  const stairs = new Mesh(steps);
  stairs.name = 'Ways:footway:stairs';
  paintLayer(stairs.name, steps, horizontalScale);
  paths.parent?.add(stairs);
}

/**
 * What the grid of heights covers: all of the city, in whole cells from where the grid of the model
 * as it was bought begins. A house on the rim that hangs over the edge would otherwise move every
 * cell of the city by a part of itself, and with them the ground at each doorstep and kerb that was
 * measured on the grid.
 */
export function gridFrame(root: Object3D): Box3 {
  const box = new Box3().setFromObject(root);
  for (const axis of ['x', 'z'] as const) {
    const cells = Math.ceil((GRID_CORNER[axis] - box.min[axis]) / SF_CELL_M);
    box.min[axis] = GRID_CORNER[axis] - cells * SF_CELL_M;
  }
  return box;
}

/** The map has the park on top of the bus terminal with its lawns and paths, and streets go through below. */
const isOnRoof = (points: readonly MapPoint[], { offsetX, offsetZ }: SfPlacement): boolean =>
  isOnTerminal(points.map(({ x, y }) => [x + offsetX, offsetZ - y]));
const ON_FOOT: ReadonlySet<Way['kind']> = new Set(['path', 'steps', 'mall']);

/**
 * Parses, places, relays the streets, paints, and measures the ground. Materials are the caller's.
 *
 * @param ways What is in `content/osm/`, see `sf-ways.ts`.
 * @param landUse The other file there, see `sf-land-use.ts`.
 * @param raise What stands on the model's rim and beside it, and is not in it. The game does without.
 */
export async function prepareSfSource(
  bytes: ArrayBuffer,
  ways: string,
  landUse: string,
  placement: SfPlacement,
  raise: RaiseHouses | null = null,
): Promise<SfSource> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const root = gltf.scene;
  root.scale.set(placement.horizontalScale, 1, placement.horizontalScale);
  root.position.set(placement.offsetX, placement.offsetY, placement.offsetZ);
  root.updateMatrixWorld(true);

  const { horizontalScale } = placement;
  const lines = [
    ...onGround(readWays(ways, horizontalScale), placement).filter(
      ({ kind, points }) => !ON_FOOT.has(kind) || !isOnRoof(points, placement),
    ),
    slipRoad(placement),
  ];
  const shapes = readLandUse(landUse, horizontalScale).filter(
    ({ rings: [ring = []] }) => !isOnRoof(ring, placement),
  );
  const { plan, survey, beside, quarter } = flattenStreets(root, lines, shapes, placement, raise);
  const spent = new Set<Material>();
  root.traverse((node) => {
    if (node instanceof Mesh) {
      // The export has texture coordinates on one layer and no textures at all.
      node.geometry.deleteAttribute('uv');
      node.geometry.deleteAttribute('uv1');
      paintLayer(node.name, node.geometry, placement.horizontalScale);
      for (const material of [node.material].flat()) {
        spent.add(material);
      }
    }
  });
  for (const material of spent) {
    material.dispose();
  }

  raiseLandmarks(root);
  quarter?.raise(root);
  // Walls that nobody sees from in here are walked into all the same.
  if (beside !== null) {
    root.add(beside);
  }
  const heightfield = bakeSfHeightfield(root, SF_CELL_M, gridFrame(root));
  const isRoad = bakeSfRoads(root, heightfield);
  beside?.removeFromParent();
  beside?.geometry.dispose();
  layStairs(root, plan, survey, placement);
  return { root, heightfield, isRoad, plan, survey };
}
