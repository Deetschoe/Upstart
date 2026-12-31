/**
 * Bakes nine squares at a time out of the plan, the houses, the land use and the survey.
 *
 * The same steps as `world/sf-source.ts` takes for the model: the land is cut along its uses, the
 * streets are laid on it, the houses are painted, and all of it is measured. Then what lies on
 * someone else's ground is cut away.
 */
import { Mesh, Object3D, type BufferGeometry } from 'three';

import { SF_LODS, type SfClose, type SfLod } from '../../world/sf-chunks.js';
import { raiseQuarter, type QuarterBuilding } from '../../world/quarter.js';
import { cutLand, FAR_SLACK, sinkWalls } from '../../world/sf-cut.js';
import { mapLand } from '../../world/sf-land-map.js';
import { heightAt, type Survey } from '../../world/sf-land.js';
import type { LandShape } from '../../world/sf-land-use.js';
import { layPlan } from '../../world/sf-roads.js';
import type { SfPlacement } from '../../world/sf-source.js';
import type { MapPoint, Street } from '../../world/sf-streets.js';
import { paintLayer } from '../../world/sf-surface.js';
import { DISTRICT_BOX, MODEL_BOX, isInBox, type Box } from '../ground.js';
import { districtAt } from '../districts.js';
import { clipped, type Outline } from './clip.js';
import { frameOf, grown, type Frame } from './frame.js';
import { buildHouses, type Footprint } from './houses.js';
import { outlineOf, type OuterPlan } from './plan.js';
import { sheetOf } from './sheet.js';
import { buildStairs } from './stairs.js';
import { partOf } from './survey.js';
import { layYards, type Wild } from './yards.js';

/**
 * What the copies for the distance leave out, a little more than those of the model: there is four
 * times as much of this city to download, and from anywhere in it most is on the horizon.
 */
export const OUTER_LODS: readonly SfLod[] = Object.freeze([
  {
    ...SF_LODS[0]!,
    errorM: 4,
    leastAreaM2: 60,
    roadErrorM: 1,
    landErrorM: 1.6,
    stepM: 0.5,
    facadeCm: 100,
  },
  {
    ...SF_LODS[1]!,
    errorM: 9,
    leastAreaM2: 130,
    gapM: 14,
    shortM: 5,
    roadErrorM: 3,
    landErrorM: 5,
    liftM: 5,
    stepM: 1,
  },
]);

/**
 * Surveyed one by one, two houses in a row are a hand apart, and no eye gets in there. Nor were
 * they measured to the centimetre.
 */
export const OUTER_CLOSE: SfClose = Object.freeze({
  touching: { gapM: 0.25, shortM: 0.1 },
  houseStepM: 1 / 8,
});
/** Land past the block that is worked out with it: the longest run of houses, or its yards would
 * be parted one way on this side of the cut and another way on the other. */
const MARGIN_M = 200;
/** Where our ribbon lies on a bit of the model's, it is the one on top. */
const APRON_LIFT_M = 0.03;
/** Metres up for a metre along: from here on open land is a hillside, and nobody parks on it. */
const STEEP = 0.09;

export interface OuterSource {
  readonly plan: OuterPlan;
  readonly houses: readonly Footprint[];
  /** Houses of the model that hang over its edge, and are drawn with it. */
  readonly rim: readonly Footprint[];
  /** What is built by the piece, and as blocks, for the yards to be parted round. */
  readonly quarter: {
    readonly buildings: readonly QuarterBuilding[];
    readonly plots: readonly Footprint[];
  };
  readonly shapes: readonly LandShape[];
  readonly survey: Survey;
  readonly placement: SfPlacement;
}

export interface OuterBlock {
  /** What is drawn. */
  readonly root: Object3D;
  /** What is walked on: the same, with the land under other people's streets still there. */
  readonly measured: Object3D;
}

function meets(
  points: readonly MapPoint[],
  { minX, maxX, minY, maxY }: Outline,
  by: number,
): boolean {
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return left < maxX + by && right > minX - by && low < maxY + by && high > minY - by;
}

/** What a bit of open land is that the map says nothing of. */
function wildAt(survey: Survey, place: MapPoint, frame: Frame, horizontalScale: number): Wild {
  const { x, z } = frame.toWorld(place);
  if (districtAt(x, z) === 'presidio') {
    return 'grass';
  }
  const high = (east: number, north: number): number =>
    heightAt(survey, (place.x + east) / horizontalScale, (place.y + north) / horizontalScale);
  const slope = Math.hypot(high(15, 0) - high(-15, 0), high(0, 15) - high(0, -15)) / 30;
  return slope > STEEP ? 'grass' : 'lots';
}

/** @param box The nine squares, or as many as are wanted, in the game's metres. */
export function bakeOuterBlock(source: OuterSource, box: Box): OuterBlock {
  const { plan, houses, rim, quarter, shapes, survey, placement } = source;
  const { horizontalScale, offsetX, offsetY, offsetZ } = placement;
  const frame = frameOf(placement);
  const unit = 1 / horizontalScale;
  const around = outlineOf(grown(box, MARGIN_M), frame);
  const part = partOf(survey, outlineOf(grown(box, MARGIN_M), frame, unit), 1);
  const sheet = sheetOf(part, false);
  const slab = sheetOf(part, true);

  const map = mapLand(
    part,
    // Any ring of it: one lake of the map can be three waters, and the first of them is far away.
    shapes.filter(({ rings }) => rings.some((ring) => meets(ring, around, 0))),
    horizontalScale,
  );
  const isNear = (street: Street): boolean =>
    meets(street.points, around, street.halfM + street.pavementM);
  for (const street of plan.streets.filter(isNear)) {
    map.bridge(street.points, street.halfM + street.pavementM);
  }
  const plots = [...houses, ...rim, ...quarter.plots]
    .map(({ use, rings }) => ({ use, rings: rings.map((ring) => ring.map(frame.toMap)) }))
    .filter(({ rings }) => meets(rings[0]!, around, 0));
  const fences = layYards(map, plan.streets.filter(isNear), plots, (place) =>
    wildAt(part, place, frame, horizontalScale),
  );
  const fenced = { ...map, fences };
  const ribbons = layPlan(
    {
      streets: plan.streets,
      corners: plan.corners.filter(({ corner }) => meets([corner], around, 0)),
    },
    sheet,
    horizontalScale,
    isNear,
  );

  const others = [MODEL_BOX, DISTRICT_BOX].map((other) => outlineOf(other, frame, unit));
  const within = outlineOf(box, frame, unit);

  const drawn = placed(placement);
  const measured = placed(placement);
  const add = (root: Object3D, name: string, geometry: BufferGeometry): Mesh => {
    paintLayer(name, geometry, horizontalScale);
    const mesh = new Mesh(geometry);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };

  const land = add(drawn, 'Topography', clipped(cutLand(slab, part, fenced, horizontalScale), others, within)); // prettier-ignore
  land.userData['far'] = clipped(
    cutLand(slab, part, map, horizontalScale, FAR_SLACK),
    others,
    within,
  );
  add(measured, 'Topography', clipped(cutLand(slab, part, fenced, horizontalScale, undefined, true), [], outlineOf(grown(box, 8), frame, unit))); // prettier-ignore

  // Those that start here, all of each: what is past the box is the model's, and nobody else's.
  const aprons = plan.aprons
    .filter(({ from: { x, z } }) => x >= box.minX && x < box.maxX && z >= box.minZ && z < box.maxZ)
    .map(({ street, within: strip }) => {
      const laid = layPlan({ streets: [street], corners: [] }, sheet, horizontalScale);
      const scaled = {
        minX: strip.minX * unit,
        maxX: strip.maxX * unit,
        minY: strip.minY * unit,
        maxY: strip.maxY * unit,
      };
      return {
        roads: clipped(laid.roads, [], scaled).translate(0, 0, APRON_LIFT_M),
        paths: clipped(laid.paths, [], scaled).translate(0, 0, APRON_LIFT_M),
      };
    });
  for (const [name, ribbon, bits] of [
    ['Ways:highway', ribbons.roads, aprons.map(({ roads }) => roads)],
    ['Ways:footway', ribbons.paths, aprons.map(({ paths }) => paths)],
  ] as const) {
    const cut = clipped(ribbon, others, within);
    add(drawn, name, cut);
    add(measured, name, cut.clone());
    bits
      .filter((bit) => bit.getAttribute('position').count > 0)
      .forEach((bit, n) => {
        add(drawn, `${name}:${String(n)}`, bit);
        add(measured, `${name}:${String(n)}`, bit.clone());
      });
  }

  // Only drawn: the grid that feet are measured by takes the ribbon under them for a slope.
  const stairs = buildStairs(plan.streets.filter(isNear), part, horizontalScale);
  if (stairs !== null) {
    const cut = clipped(stairs, others, within);
    if (cut.getAttribute('position').count > 0) add(drawn, 'Ways:footway:stairs', cut);
  }

  const squares = new Map<string, Footprint[]>();
  for (const house of houses) {
    const { x, z } = house.centre;
    if (x >= box.minX && x < box.maxX && z >= box.minZ && z < box.maxZ) {
      squares.set(house.square, [...(squares.get(house.square) ?? []), house]);
    }
  }
  for (const [square, group] of squares) {
    const geometry = buildHouses(group, part, placement);
    sinkWalls([geometry], map, horizontalScale);
    for (const root of [drawn, measured]) {
      add(root, `Buildings_${square}`, geometry).userData['square'] = square;
    }
  }
  const built = quarter.buildings.filter(({ centre }) => isInBox(box, centre.x, centre.z));
  for (const root of built.length === 0 ? [] : [drawn, measured]) {
    root.updateMatrixWorld(true);
    raiseQuarter(root.children[0]!, built, (x, z) => {
      const { x: east, y: north } = frame.toMap({ x, z });
      return heightAt(part, east / horizontalScale, north / horizontalScale);
    });
  }
  const hanging = rim.filter(({ rings }) => meets(rings[0]!.map(frame.toMap), around, 0));
  if (hanging.length > 0) {
    add(measured, 'Buildings_rim', buildHouses(hanging, part, placement));
  }
  for (const root of [drawn, measured]) {
    root.updateMatrixWorld(true);
  }
  sheet.dispose();
  slab.dispose();
  return { root: drawn, measured };

  function placed(at: SfPlacement): Object3D {
    const root = new Object3D();
    root.scale.set(at.horizontalScale, 1, at.horizontalScale);
    root.position.set(offsetX, offsetY, offsetZ);
    // The model's own space has north for `y` and up for `z`; its export turns every mesh.
    const inner = new Object3D();
    inner.rotation.x = -Math.PI / 2;
    root.add(inner);
    root.add = (...objects) => {
      inner.add(...objects);
      return root;
    };
    return root;
  }
}
