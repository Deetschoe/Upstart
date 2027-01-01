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
 *
 * None of them is shown before it reaches the foot of the map: half of one is land that ends in a
 * straight line. Until the first does, there is the plain shape of the city (`./coast.ts`). And
 * once nobody looks, all but what the next look starts from is given back.
 */

import { mapArt, type MapArt } from '../airport/map-art.js';
import { insideReach, paintRound, paintRoundFog } from '../bay/round-map.js';
import {
  namesWithRoom,
  paintNames,
  ROUND_NAMES,
  type RoundName,
  type StandingName,
} from '../bay/round-names.js';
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
import { cssColour, paintCoast } from './coast.js';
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

/** While nobody is looking: a crumb of every frame, until the whole city is ready to be opened. */
const AHEAD_MS = 0.6;
/** And out of the time left over in each, where the browser says how much that is. */
const SPARE_MS = 5;
/** The same with the map open, when there is somebody waiting for it. */
const WAITED_FOR_MS = 11;
/** Kept back from it, for the frame that comes after. */
const SPARE_KEPT_MS = 2;
/** What a frame is taken to have left where the browser cannot say, as Safari cannot. */
const SPARE_UNKNOWN_PART = 1 / 4;
/** After this long without a look at it the map is shut. */
const SHUT_MS = 1000;
/** The coarse picture of a whole world, in samples along its longer side. */
const COARSE = 420;
/** The city on its own, which is where everybody is most of the time. */
const cityM = (): number => deviceProfile().mapM;
/** Seen from this far up there is no more to see in a picture made for the purpose. */
const CITY_WILL_DO_M = 4;
/**
 * The first look at a new place is this much rougher than the one that follows. On the few pixels
 * of a phone five made blots of the streets, and three is a fifth of a second more.
 */
const roughBy = (): number => (deviceProfile().isPhone ? 3 : 5);
/** Coarser than this it says less than the plain shape of the city does. */
const ROUGH_MOST_M = 40;
/** CSS pixels a sample of the whole world may cover. Larger it is a smear, and the coast is not. */
const SMEAR_PX = 3;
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

/** Work for whatever time a frame has left, or for a little after it where nobody can tell. */
function inSpareTime(mostMs: number, work: (untilMs: number) => void): void {
  if (!('requestIdleCallback' in globalThis)) {
    setTimeout(() => {
      work(performance.now() + mostMs * SPARE_UNKNOWN_PART);
    });
    return;
  }
  requestIdleCallback((left) => {
    const forMs = Math.min(mostMs, left.timeRemaining() - SPARE_KEPT_MS);
    if (forMs > 0) work(performance.now() + forMs);
  });
}

function paste(ctx: CanvasRenderingContext2D, from: Picture, projection: MapView): void {
  const { bounds, canvas } = from;
  const left = mapScreenX(projection, bounds.minX);
  const top = mapScreenY(projection, bounds.minZ);
  const wide = (bounds.maxX - bounds.minX) * projection.scale;
  const tall = (bounds.maxZ - bounds.minZ) * projection.scale;
  ctx.drawImage(canvas, left, top, wide, tall);
}

export interface MapCanvas {
  readonly ctx: CanvasRenderingContext2D;
  readonly wide: number;
  readonly high: number;
  /** Canvas pixels to a CSS pixel. */
  readonly ratio: number;
}

export interface MapLand {
  /**
   * Samples the city ahead of time, a little at every frame that the map is shut, and gives back
   * what only an open one needs.
   */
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
  /**
   * @param kept Where signs will stand on it, in metres, so that no street's name is under one.
   * @param firm What no name of a neighbourhood may lie under either, in canvas pixels.
   */
  paint(
    source: MapSource,
    look: MapLook,
    view: MapView,
    canvas: MapCanvas,
    kept?: readonly MapBounds[],
    firm?: readonly MapBox[],
  ): void;
  /** The names of places that are written on it then, for the signs to keep off. */
  names(
    source: MapSource,
    look: MapLook,
    view: MapView,
    canvas: MapCanvas,
    firm: readonly MapBox[],
  ): readonly StandingName[];
}

/** The names of places on this land, those to keep first: the city's own before all others. */
function landNames(source: MapSource): readonly RoundName[] {
  if (source.key !== 'sf') return [];
  const { names } = mapArt();
  return source.around === null ? names : [...names, ...stopNames(), ...ROUND_NAMES];
}

const isWhole = (each: Picture | null): each is Picture => each !== null && each.row >= each.high;

/** Whether what is sampled of it goes on below the foot of the view: what is missing is not seen. */
const isEnough = (each: Picture | null, footZ: number): each is Picture =>
  each !== null &&
  (each.bounds.minZ + ((each.bounds.maxZ - each.bounds.minZ) * each.row) / each.high >= footZ ||
    isWhole(each));

const isSmear = ({ bounds, wide }: Picture, { scale }: MapView, ratio: number): boolean =>
  ((bounds.maxX - bounds.minX) / wide) * scale > SMEAR_PX * ratio;

/** Safari keeps the pixels of a canvas that is only forgotten until it finds the time. */
function giveBack(each: Picture | null): null {
  if (each !== null) each.canvas.width = each.canvas.height = 0;
  return null;
}

export function createMapLand(): MapLand {
  let key = '';
  let world: Picture | null = null;
  let city: Picture | null = null;
  let rough: Picture | null = null;
  let sharp: Picture | null = null;
  let growing: Picture | null = null;
  let lookedAtMs = -Infinity;
  /** Whose names are written on it. They are fetched as well, and may come after the land. */
  let written: ReturnType<typeof streetBook> = null;

  function forget(): void {
    rough = giveBack(rough);
    sharp = giveBack(sharp);
    growing = giveBack(growing);
  }

  /** The coarse one of all there is. */
  function worldOf(source: MapSource, bounds: MapBounds): Picture {
    if (world !== null && key === source.key) return world;
    ({ key } = source);
    forget();
    city = giveBack(city);
    giveBack(world);
    const longM = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    return (world = picture(bounds, longM / COARSE));
  }

  /** More of the two pictures that serve every look at this world, and out of spare time as well. */
  function growOn(
    source: MapSource,
    bounds: MapBounds,
    forMs: number,
    spareMs: number,
    withCity: boolean,
  ): void {
    const work = (untilMs: number): void => {
      let next: Picture | null = worldOf(source, bounds);
      if (isWhole(next)) {
        next = withCity
          ? (city ??= picture({ ...bounds, maxZ: Math.min(bounds.maxZ, FOOT_Z) }, cityM()))
          : null;
      }
      if (next !== null && !isWhole(next)) sample(next, source, untilMs);
    };
    work(performance.now() + forMs);
    inSpareTime(spareMs, (untilMs) => {
      if (key === source.key) work(untilMs);
    });
  }

  /** Makes more of what is looked at, and whether there is more to see for it. */
  function growLook(
    source: MapSource,
    look: MapLook,
    { wide, high }: MapCanvas,
    stillMs: number,
    forMs: number,
  ): boolean {
    const { bounds, heightAt } = source;
    lookedAtMs = performance.now();
    if (heightAt === null || bounds === null || source.isHere?.() === false) return false;
    const untilMs = lookedAtMs + forMs;
    const all = worldOf(source, bounds);
    const wants = windowOf(look, wide / high);
    const perM = look.spanM / Math.min(wide, SHARP_MAX);
    const roughM = perM * roughBy();
    const { isPhone } = deviceProfile();
    const isRoughGood = !isPhone || roughM < ROUGH_MOST_M;
    // Close to, what a phone looks at goes first: the world is a blur from there.
    const isStill = stillMs >= SETTLE_MS;
    if (!isWhole(all) && !(isPhone && isStill && isRoughGood)) {
      return sample(all, source, untilMs);
    }
    if (isStill && (sharp === null || !same(sharp.bounds, wants))) {
      const isInCity = wants.maxZ <= FOOT_Z || bounds.maxZ <= FOOT_Z;
      if (perM >= CITY_WILL_DO_M && isInCity && isWhole(city)) return false;
      // Something quick first, unless what is there already is as good.
      const isWorthIt = isRoughGood && (!isWhole(city) || roughM < cityM());
      if (isWorthIt && (rough === null || !same(rough.bounds, wants))) {
        giveBack(rough);
        rough = picture(wants, roughM);
        growing = giveBack(growing);
      }
      if (isWorthIt && rough !== null && !isWhole(rough)) {
        return sample(rough, source, untilMs);
      }
      if (growing === null || !same(growing.bounds, wants)) {
        giveBack(growing);
        growing = picture(wants, perM);
      }
      if (!sample(growing, source, untilMs)) {
        const more = growing;
        inSpareTime(WAITED_FOR_MS, (spareMs) => {
          if (more === growing) sample(more, source, spareMs);
        });
        return false;
      }
      giveBack(sharp);
      sharp = growing;
      growing = null;
      rough = giveBack(rough);
      return true;
    }
    // Under the sharp one, so there is nothing new to see until the map moves.
    if (isStill && !isWhole(city)) growOn(source, bounds, forMs, WAITED_FOR_MS, true);
    return false;
  }

  return {
    names: (source, look, view, { ctx, ratio }, firm) =>
      namesWithRoom(ctx, view, ratio, look.spanM, landNames(source), firm),

    prepare(source): void {
      const { bounds, heightAt } = source;
      // A phone has no eleven megabytes for a map in a pocket.
      const { isPhone } = deviceProfile();
      if (isPhone && performance.now() - lookedAtMs > SHUT_MS) {
        forget();
        city = giveBack(city);
      }
      if (heightAt === null || bounds === null || source.isHere?.() === false) return;
      if (key === source.key && isWhole(isPhone ? world : city)) return;
      growOn(source, bounds, AHEAD_MS, SPARE_MS, !isPhone);
    },

    grow: (...about) => growLook(...about) || streetBook() !== written,

    paint(source, look, view, canvas, kept = [], firm = []): void {
      const { ctx, wide, high, ratio } = canvas;
      ctx.fillStyle = cssColour(source.heightAt === null ? LAND.road : LAND.nothing);
      ctx.fillRect(0, 0, wide, high);
      const pasteAll = (): void => {
        const isOurs = source.heightAt !== null && key === source.key;
        const footZ = mapWorldZ(view, high);
        // A computer has the world within a blink, and shows the blur of it until then.
        const { isPhone } = deviceProfile();
        const isThere = isPhone ? isEnough(world, footZ) : world !== null && world.row > 0;
        const isBlur = isPhone && world !== null && isSmear(world, view, ratio);
        const isPlain = source.key === 'sf' && !(isOurs && isThere && !isBlur);
        if (isPlain) paintCoast(ctx, view);
        if (!isOurs) return;
        if (!isPlain && isThere && world !== null) paste(ctx, world, view);
        for (const each of [city, rough, sharp]) {
          if (isEnough(each, footZ)) paste(ctx, each, view);
        }
      };
      if (source.around === null) pasteAll();
      else {
        paintRound(ctx, view, ratio);
        insideReach(ctx, view, pasteAll);
      }
      if (source.gridM > 0 && source.boxes !== null) paintGrid(canvas, source.gridM, view);
      if (source.boxes !== null) paintBoxes(ctx, source, source.boxes(), view);
      const book = (written = streetBook());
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
        taken.push(...paintNames(ctx, view, ratio, look.spanM, landNames(source), firm));
        if (book !== null) paintStreetNames(ctx, view, ratio, book, here, [...taken, ...firm]);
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
