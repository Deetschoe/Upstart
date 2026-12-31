/**
 * The land under the pins, on a 2D canvas.
 *
 * ## Why a canvas and not a second camera
 *
 * The obvious map is an orthographic camera pointed down. It is also the expensive one: a second
 * pass draws the scene again, and the draw-call budget is for the *whole frame*. A canvas costs one
 * composited layer and no draw calls, and the data is already in memory: the grid of heights the
 * character walks on is a bitmap waiting to be looked at, and the tiled city's footprints are
 * rectangles. So the map reads the numbers collision reads, and cannot disagree with the world
 * about where a building is.
 *
 * ## Sampled a little at a time
 *
 * A picture is sampled a few milliseconds a frame into a bitmap that is kept: a coarse one of the
 * whole world, one of the city, and a sharp one of whatever is being looked at. Moving and zooming
 * only draw those bitmaps somewhere else, so the map can be thrown about at 60 fps while the sharp
 * one catches up, and a map left open costs nothing.
 */

import { mapArt, type MapArt } from '../airport/map-art.js';
import { insideReach, paintRound, paintRoundFog } from '../bay/round-map.js';
import { paintNames, ROUND_NAMES } from '../bay/round-names.js';
import { paintTransit, stopNames } from '../bay/transit.js';
import { DECK, placeAt, ROAD_S, SPAN } from '../bridge/bridge-plan.js';
import { BAKE_SHIFT } from '../district/plan.js';
import { currentStreet, streetBook } from '../names/load.js';
import { paintCurrentStreet, paintStreetNames, type MapBox } from '../names/map-names.js';
import { FOOT_Z } from '../outer/ground.js';
import { deviceProfile } from '../render/device-profile.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import { ALL_PARKS } from '../outer/parks.js';
import { LAND } from './map-look.js';
import { INK_SOFT } from './paper.js';
import {
  mapScreenX,
  mapScreenY,
  mapWorldX,
  mapWorldZ,
  windowOf,
  type MapBounds,
  type MapLook,
  type MapView,
} from './map-view.js';

/**
 * Where a world's numbers come from. Every field is required and nullable rather than optional: a
 * world either has a heightfield or has footprints, and spelling out which one is absent is clearer
 * at the call site than an object whose shape you have to infer.
 */
export interface MapSource {
  /** Identity. A change forces a redraw: this is how `/sf` repaints the map under you. */
  readonly key: string;
  /** Said to a screen reader, so two worlds cannot be confused for one another. */
  readonly label: string;
  /**
   * The height that reads as the top of the colour ramp. Not the tallest thing in the world: see
   * {@link mapHeightColour}.
   */
  readonly rampM: number;
  /** The whole world, or `null` to window {@link followM} metres around the player. */
  readonly bounds: MapBounds | null;
  /**
   * How far the map goes on round that world, with land to look at and not to go to. `null` for a
   * world that ends where it ends.
   */
  readonly around: MapBounds | null;
  /** Window width in metres, used only when {@link bounds} is `null`. */
  readonly followM: number;
  /** Ground height, sampled per pixel. `null` for a world made of footprints instead. */
  readonly heightAt: ((x: number, z: number) => number) | null;
  /** What the ground is. `null` to colour it by its height alone. */
  readonly surfaceAt: ((x: number, z: number) => LandSurface) | null;
  /**
   * Whether those two know all of the world yet. What is sampled is kept, so nothing is until they
   * do. `null` where there is nothing to wait for.
   */
  readonly isHere: (() => boolean) | null;
  /** Building footprints, drawn as rectangles. `null` for a world with a heightfield. */
  readonly boxes: (() => Iterable<Blocker>) | null;
  /** Grid spacing in metres, the tile lattice, or `0` for none. */
  readonly gridM: number;
}

interface RampStop {
  readonly at: number;
  readonly colour: number;
}

/** Hilltops, and the towers that saturate past them. Named so the fallback below can use it. */
const RAMP_TOP: RampStop = Object.freeze({ at: 1, colour: 0xfcf8ec });

const RAMP: readonly RampStop[] = Object.freeze([
  { at: 0, colour: LAND.sea }, // The bay, and everything the model reads as flat zero.
  { at: 0.05, colour: 0xd9cdb0 }, // Waterfront and the flats behind it.
  { at: 0.3, colour: 0xe6dcc2 }, // Most of the city.
  { at: 0.65, colour: 0xf1e9d4 }, // Upper slopes.
  RAMP_TOP,
]);

/**
 * The colour of a height, packed `0xRRGGBB`.
 *
 * `rampM` is deliberately not the tallest thing in the world. In San Francisco that would be a
 * 326 m tower, and ramping to it would flatten every hill into the bottom third of the scale to
 * keep two skyscrapers distinguishable. Ramping to the hills instead lets downtown saturate, which
 * is fine: a pale patch where the towers are is a landmark too.
 */
export function mapHeightColour(heightM: number, rampM: number): number {
  const t = Math.min(Math.max(heightM / Math.max(rampM, 1), 0), 1);
  for (let index = 1; index < RAMP.length; index += 1) {
    const low = RAMP[index - 1];
    const high = RAMP[index];
    if (low === undefined || high === undefined) continue;
    if (t <= high.at) {
      const span = high.at - low.at;
      return mix(low.colour, high.colour, span === 0 ? 0 : (t - low.at) / span);
    }
  }
  // Unreachable: `t` is clamped into the ramp and the last stop is at 1. The compiler cannot see
  // that a frozen array is non-empty, and this is the honest answer if it ever were.
  return RAMP_TOP.colour;
}

function mix(from: number, to: number, t: number): number {
  const r = Math.round((from >> 16) + ((to >> 16) - (from >> 16)) * t);
  const g = Math.round(((from >> 8) & 0xff) + (((to >> 8) & 0xff) - ((from >> 8) & 0xff)) * t);
  const b = Math.round((from & 0xff) + ((to & 0xff) - (from & 0xff)) * t);
  return (r << 16) | (g << 8) | b;
}

function cssColour(packed: number): string {
  return `#${packed.toString(16).padStart(6, '0')}`;
}

/** While nobody is looking: a crumb of every frame, until the whole city is ready to be opened. */
const AHEAD_MS = 0.6;
/** And out of the time left over in each, where the browser says how much that is. */
const SPARE_MS = 5;
/** The same with the map open, when there is somebody waiting for it. */
const WAITED_FOR_MS = 11;
/** Kept back from it, for the frame that comes after. */
const SPARE_KEPT_MS = 2;
/** The coarse picture of a whole world, in samples along its longer side. */
const COARSE = 420;
/** The city on its own, which is where everybody is most of the time. */
const cityM = (): number => deviceProfile().mapM;
/** Seen from this far up there is no more to see in a picture made for the purpose. */
const CITY_WILL_DO_M = 4;
/** The first look at a new place is this much rougher than the one that follows. */
const ROUGH = 5;
/** Samples across the sharp picture. More would be finer than the city's own grid of heights. */
const SHARP_MAX = 1500;
/** How long the map has to hold still before a sharp picture of it is worth starting. */
const SETTLE_MS = 90;

/** Samples this far apart hit one street of Daly City in three, which draws bars and no streets. */
const STREETS_M = 12;

/** Samples between two looks at the clock, which take a fifth of a millisecond or so. */
const CRUMB = 160;

/** The sun of every printed map is in the north-west. How much a slope of one in one shows. */
const SHADE = 26;
const SHADE_MAX = 18;

const PARK_FILL = 'rgba(92,160,98,.5)';
const PARK_EDGE = 'rgba(29,106,71,.55)';
const ROAD_FILL = '#f6cf7d';
const GRID_COLOUR = 'rgba(23,35,58,.08)';
const BOX_EDGE = 'rgba(23,35,58,.35)';

/** A picture of part of the world, sampled a little at a time and kept. */
interface Picture {
  readonly bounds: MapBounds;
  readonly canvas: HTMLCanvasElement;
  readonly wide: number;
  readonly high: number;
  /** The heights of the row before, which the sun is blocked by. */
  readonly above: Float32Array;
  row: number;
  /** How far along the row, and the height of the last sample in it. */
  col: number;
  west: number;
  line: ImageData | null;
}

function picture(bounds: MapBounds, perM: number): Picture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((bounds.maxX - bounds.minX) / perM));
  canvas.height = Math.max(1, Math.round((bounds.maxZ - bounds.minZ) / perM));
  const above = new Float32Array(canvas.width);
  return {
    bounds,
    canvas,
    wide: canvas.width,
    high: canvas.height,
    above,
    row: 0,
    col: 0,
    west: Number.NaN,
    line: null,
  };
}

function same(a: MapBounds, b: MapBounds): boolean {
  return a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;
}

/** Samples until the time is up. True once the picture is whole. */
function sample(target: Picture, source: MapSource, untilMs: number): boolean {
  const { heightAt, surfaceAt } = source;
  const ctx = target.canvas.getContext('2d');
  if (heightAt === null || ctx === null) return true;
  const { bounds, wide, high, above } = target;
  const stepX = (bounds.maxX - bounds.minX) / wide;
  const stepZ = (bounds.maxZ - bounds.minZ) / high;
  const world = source.bounds;
  // Far out a sample is tens of metres from the next, and every roof would be a cliff.
  const relief = SHADE / Math.max(4, stepX * 1.6);
  const hasStreets = stepX < STREETS_M;
  const line = (target.line ??= ctx.createImageData(wide, 1));
  const pixels = line.data;
  while (target.row < high && performance.now() < untilMs) {
    // Pixel centres, not corners: sampling the corner shifts the whole picture half a pixel
    // north-west of the markers drawn on top of it.
    const z = bounds.minZ + (target.row + 0.5) * stepZ;
    const inZ = world === null || (z >= world.minZ && z <= world.maxZ);
    const isPlain = !hasStreets && z > FOOT_Z;
    const until = Math.min(wide, target.col + CRUMB);
    for (let { col } = target; col < until; col += 1) {
      const x = bounds.minX + (col + 0.5) * stepX;
      let colour: number = LAND.nothing;
      let light = 0;
      if (inZ && (world === null || (x >= world.minX && x <= world.maxX))) {
        const height = heightAt(x, z);
        colour = surfaceAt === null ? mapHeightColour(height, source.rampM) : LAND[surfaceAt(x, z)];
        if (isPlain && (colour === LAND.road || colour === LAND.pavement)) colour = LAND.yard;
        if (surfaceAt !== null && colour !== LAND.sea) {
          const north = target.row === 0 ? height : (above[col] ?? height);
          const west = Number.isNaN(target.west) ? height : target.west;
          const rise = height - west + height - north;
          light = Math.max(-SHADE_MAX, Math.min(SHADE_MAX, rise * relief));
        }
        target.west = height;
        above[col] = height;
      }
      const index = col * 4;
      // A clamped array: past white is white.
      pixels[index] = (colour >> 16) + light;
      pixels[index + 1] = ((colour >> 8) & 0xff) + light;
      pixels[index + 2] = (colour & 0xff) + light;
      pixels[index + 3] = 255;
    }
    target.col = until;
    if (until < wide) continue;
    ctx.putImageData(line, 0, target.row);
    target.row += 1;
    target.col = 0;
    target.west = Number.NaN;
  }
  return target.row >= high;
}

/** Work for whatever time a frame has left. A browser that cannot tell does without. */
function inSpareTime(mostMs: number, work: (untilMs: number) => void): void {
  if (!('requestIdleCallback' in globalThis)) return;
  requestIdleCallback((left) => {
    const forMs = Math.min(mostMs, left.timeRemaining() - SPARE_KEPT_MS);
    if (forMs > 0) work(performance.now() + forMs);
  });
}

function paste(ctx: CanvasRenderingContext2D, from: Picture, projection: MapView): void {
  const { bounds, canvas, row, high } = from;
  if (row === 0) return;
  const left = mapScreenX(projection, bounds.minX);
  const top = mapScreenY(projection, bounds.minZ);
  const wide = (bounds.maxX - bounds.minX) * projection.scale;
  const tall = ((bounds.maxZ - bounds.minZ) * projection.scale * row) / high;
  ctx.drawImage(canvas, 0, 0, canvas.width, row, left, top, wide, tall);
}

export interface MapCanvas {
  readonly ctx: CanvasRenderingContext2D;
  readonly wide: number;
  readonly high: number;
  /** Canvas pixels to a CSS pixel. */
  readonly ratio: number;
}

export interface MapLand {
  /** Samples the city ahead of time, a little at every frame that the map is shut. */
  prepare(source: MapSource): void;
  /**
   * Samples more of what is being looked at, for `forMs` of this frame. True when there is more to
   * see.
   */
  grow(
    source: MapSource,
    look: MapLook,
    canvas: MapCanvas,
    stillMs: number,
    forMs: number,
  ): boolean;
  /** @param kept Where signs will stand on it, in metres, so that no street's name is under one. */
  paint(
    source: MapSource,
    look: MapLook,
    view: MapView,
    canvas: MapCanvas,
    kept?: readonly MapBounds[],
  ): void;
}

export function createMapLand(): MapLand {
  let key = '';
  let world: Picture | null = null;
  let city: Picture | null = null;
  let rough: Picture | null = null;
  let sharp: Picture | null = null;
  let growing: Picture | null = null;

  const isWhole = (each: Picture | null): boolean => each !== null && each.row >= each.high;

  /** The two pictures that serve every look at this world. True while they are being made. */
  function growWorld(source: MapSource, bounds: MapBounds, untilMs: number): boolean {
    if (world === null || key !== source.key) {
      ({ key } = source);
      const longM = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
      world = picture(bounds, longM / COARSE);
      city = rough = sharp = growing = null;
    }
    if (!isWhole(world)) return !sample(world, source, untilMs);
    city ??= picture({ ...bounds, maxZ: Math.min(bounds.maxZ, FOOT_Z) }, cityM());
    return !isWhole(city) && !sample(city, source, untilMs);
  }

  /** The same, and more of it out of what the frame has left over. */
  function growOn(source: MapSource, bounds: MapBounds, forMs: number, spareMs: number): void {
    growWorld(source, bounds, performance.now() + forMs);
    inSpareTime(spareMs, (untilMs) => {
      if (key === source.key) growWorld(source, bounds, untilMs);
    });
  }

  return {
    prepare(source): void {
      const { bounds, heightAt } = source;
      if (heightAt === null || bounds === null || source.isHere?.() === false) return;
      if (key === source.key && isWhole(city)) return;
      growOn(source, bounds, AHEAD_MS, SPARE_MS);
    },

    grow(source, look, { wide, high }, stillMs, forMs): boolean {
      const { bounds, heightAt } = source;
      if (heightAt === null || bounds === null) return false;
      if (source.isHere?.() === false) return true;
      const untilMs = performance.now() + forMs;
      if (key !== source.key || !isWhole(world)) {
        growWorld(source, bounds, untilMs);
        return true;
      }
      const wants = windowOf(look, wide / high);
      if (stillMs >= SETTLE_MS && (sharp === null || !same(sharp.bounds, wants))) {
        const perM = look.spanM / Math.min(wide, SHARP_MAX);
        const isInCity = wants.maxZ <= FOOT_Z || bounds.maxZ <= FOOT_Z;
        if (perM >= CITY_WILL_DO_M && isInCity && isWhole(city)) return false;
        // Something quick first, unless what is there already is as good.
        const isWorthIt = !isWhole(city) || perM * ROUGH < cityM();
        if (isWorthIt && (rough === null || !same(rough.bounds, wants))) {
          rough = picture(wants, perM * ROUGH);
          growing = null;
        }
        if (isWorthIt && rough !== null && !isWhole(rough)) return sample(rough, source, untilMs);
        if (growing === null || !same(growing.bounds, wants)) growing = picture(wants, perM);
        if (!sample(growing, source, untilMs)) {
          const more = growing;
          inSpareTime(WAITED_FOR_MS, (spareMs) => {
            if (more === growing) sample(more, source, spareMs);
          });
          return false;
        }
        sharp = growing;
        rough = growing = null;
        return true;
      }
      if (stillMs < SETTLE_MS || isWhole(city)) return false;
      // Under the sharp one, so there is nothing new to see until the map moves.
      growOn(source, bounds, forMs, WAITED_FOR_MS);
      return false;
    },

    paint(source, look, view, canvas, kept = []): void {
      const { ctx, wide, high, ratio } = canvas;
      ctx.fillStyle = cssColour(source.heightAt === null ? LAND.road : LAND.nothing);
      ctx.fillRect(0, 0, wide, high);
      const pasteAll = (): void => {
        if (source.heightAt === null || key !== source.key) return;
        if (world !== null) paste(ctx, world, view);
        if (city !== null && isWhole(city)) paste(ctx, city, view);
        if (rough !== null && isWhole(rough)) paste(ctx, rough, view);
        if (sharp !== null) paste(ctx, sharp, view);
      };
      if (source.around === null) pasteAll();
      else {
        paintRound(ctx, view, ratio);
        insideReach(ctx, view, pasteAll);
      }
      if (source.gridM > 0 && source.boxes !== null) paintGrid(canvas, source.gridM, view);
      if (source.boxes !== null) paintBoxes(ctx, source, source.boxes(), view);
      const book = streetBook();
      const here = currentStreet();
      const taken = kept.map((each): MapBox => ({
        left: mapScreenX(view, each.minX),
        right: mapScreenX(view, each.maxX),
        top: mapScreenY(view, each.minZ),
        bottom: mapScreenY(view, each.maxZ),
      }));
      if (source.key === 'sf') {
        paintParks(ctx, view, ratio);
        paintSouth(ctx, view, ratio);
        if (source.around !== null) {
          paintRoads(ctx, view, ratio, [GATE_ROAD]);
          paintRoundFog(ctx, view, ratio);
          paintTransit(ctx, view, ratio, look.spanM);
        }
        if (book !== null) paintCurrentStreet(ctx, view, ratio, book, here);
        // The city's own names first: whatever comes later has to find room.
        const { names } = mapArt();
        const more = source.around === null ? [] : [...stopNames(), ...ROUND_NAMES];
        taken.push(...paintNames(ctx, view, ratio, look.spanM, [...names, ...more]));
        if (book !== null) paintStreetNames(ctx, view, ratio, book, here, taken);
      } else if (book !== null) {
        // The baked Mission has the same streets, but its zero is somewhere else.
        const { x, z } = BAKE_SHIFT;
        const shifted = { ...view, originX: view.originX - x, originZ: view.originZ - z };
        paintCurrentStreet(ctx, shifted, ratio, book, here);
        paintStreetNames(ctx, shifted, ratio, book, here, taken);
      }
    },
  };
}

function paintParks(ctx: CanvasRenderingContext2D, view: MapView, ratio: number): void {
  ctx.fillStyle = PARK_FILL;
  ctx.strokeStyle = PARK_EDGE;
  ctx.lineWidth = ratio;
  ctx.lineJoin = 'round';
  for (const { outlines } of ALL_PARKS) {
    for (const ring of outlines) {
      ctx.beginPath();
      for (let at = 0; at < ring.length; at += 2) {
        ctx.lineTo(mapScreenX(view, ring[at] ?? 0), mapScreenY(view, ring[at + 1] ?? 0));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** One road over the Golden Gate. The bitmap of the city ends halfway, and the page round it goes on. */
const GATE_ROAD = Object.freeze({
  points: [SPAN.southEnd, ROAD_S.to].map((s) => {
    const [x, z] = placeAt(s, 0);
    return { x, z };
  }),
  wideM: 2 * DECK.railing,
});

/** The freeway, the runways, and the park of the south Mission. */
function paintSouth(ctx: CanvasRenderingContext2D, view: MapView, ratio: number): void {
  const { areas, strips } = mapArt();
  ctx.lineCap = 'butt';
  for (const { points, wideM, colour } of strips) {
    ctx.beginPath();
    for (const { x, z } of points) ctx.lineTo(mapScreenX(view, x), mapScreenY(view, z));
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(ratio, wideM * view.scale);
    ctx.stroke();
  }
  for (const area of areas) {
    ctx.fillStyle = area.colour;
    ctx.fillRect(
      mapScreenX(view, area.minX),
      mapScreenY(view, area.minZ),
      Math.max(ratio, (area.maxX - area.minX) * view.scale),
      Math.max(ratio, (area.maxZ - area.minZ) * view.scale),
    );
  }
  paintRoads(ctx, view, ratio, mapArt().roads);
}

function paintRoads(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  roads: MapArt['roads'],
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const road of roads) {
    ctx.beginPath();
    for (const { x, z } of road.points) ctx.lineTo(mapScreenX(view, x), mapScreenY(view, z));
    const wide = Math.max(road.wideM * view.scale, 2 * ratio);
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = wide + 1.6 * ratio;
    ctx.stroke();
    ctx.strokeStyle = ROAD_FILL;
    ctx.lineWidth = wide;
    ctx.stroke();
  }
}

function paintGrid({ ctx, wide, high }: MapCanvas, gridM: number, view: MapView): void {
  // A lattice finer than a few pixels is a grey wash, not a grid.
  if (gridM * view.scale < 6) return;
  ctx.strokeStyle = GRID_COLOUR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.ceil(mapWorldX(view, 0) / gridM) * gridM; ; x += gridM) {
    const px = Math.round(mapScreenX(view, x)) + 0.5;
    if (px > wide) break;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, high);
  }
  for (let z = Math.ceil(mapWorldZ(view, 0) / gridM) * gridM; ; z += gridM) {
    const py = Math.round(mapScreenY(view, z)) + 0.5;
    if (py > high) break;
    ctx.moveTo(0, py);
    ctx.lineTo(wide, py);
  }
  ctx.stroke();
}

function paintBoxes(
  ctx: CanvasRenderingContext2D,
  source: MapSource,
  boxes: Iterable<Blocker>,
  view: MapView,
): void {
  ctx.strokeStyle = BOX_EDGE;
  ctx.lineWidth = 1;
  for (const box of boxes) {
    const left = mapScreenX(view, box.minX);
    const top = mapScreenY(view, box.minZ);
    // At least a pixel. A 6 m shed at city scale rounds to zero width and disappears, and a map
    // that hides small buildings is lying about the block you are standing on.
    const width = Math.max(mapScreenX(view, box.maxX) - left, 1);
    const height = Math.max(mapScreenY(view, box.maxZ) - top, 1);
    ctx.fillStyle = cssColour(mapHeightColour(Math.max(box.maxY, source.rampM / 20), source.rampM));
    ctx.fillRect(left, top, width, height);
    if (width > 3 && height > 3) ctx.strokeRect(left + 0.5, top + 0.5, width - 1, height - 1);
  }
}
