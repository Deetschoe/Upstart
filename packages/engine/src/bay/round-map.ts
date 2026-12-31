/**
 * The land round the game on the map, drawn like a page of an atlas that nobody has coloured in.
 *
 * It is painted first and the pictures of the game's own ground are laid into it, cut to where one
 * can go. So the two never show each other's sea, and what is full of streets and warm in colour is
 * what there is to visit. The page itself ends in drawn fog.
 */

import { BAY } from '../freeway/plan.js';
import { LAND } from '../ui/map-look.js';
import type { MapView } from '../ui/map-view.js';
import { ROUND_BOUNDS } from './map-data.js';
import { REACH, REACH_FADES, readRound, type RoundKind } from './round-land.js';

const css = (packed: number): string => `#${packed.toString(16).padStart(6, '0')}`;

/** Quieter than the city's yards and parks, and a little nearer to the colour of the air. */
const QUIET = Object.freeze({
  land: '#dcd9ce',
  park: '#c3cfb4',
  beach: '#e9e2c9',
  freeway: '#e6d2a3',
  road: '#ece9e0',
  street: '#e7e4da',
  shore: 'rgba(60,98,117,.55)',
});
const FOG = '#eef0ec';
/** The quiet land once more, thin, and how wide it is laid over the edge each time. */
const VEIL = 'rgba(220,217,206,.24)';
const FADE_M = Object.freeze([1500, 1220, 960, 720, 500, 300, 130]);
const FOG_LINE = 'rgba(74,85,107,.34)';

/** The page's own line over the Golden Gate is a rough one. The map of the city draws the bridge there. */
const GATE = Object.freeze({ minX: -5700, minZ: -5690, wide: 900, deep: 2000 });

interface Paths {
  readonly by: Readonly<Record<RoundKind, Path2D>>;
  readonly reach: Path2D;
  readonly fades: Path2D;
  /** Small drawn curls of fog over the land that is only there to be looked at. */
  readonly curls: Path2D;
  /** The page with a scalloped edge, and everything outside of it. */
  readonly edge: Path2D;
  readonly outside: Path2D;
  /** Everywhere but in the {@link GATE}. */
  readonly ashore: Path2D;
  /** Everywhere but on the water, which looks alike on both sides of the edge. */
  readonly dry: readonly Path2D[];
}

function trace(path: Path2D, points: readonly number[], isClosed: boolean): void {
  for (let i = 0; i < points.length; i += 2) {
    const [x, z] = [points[i] ?? 0, points[i + 1] ?? 0];
    if (i === 0) path.moveTo(x, z);
    else path.lineTo(x, z);
  }
  if (isClosed) path.closePath();
}

/** Where the curls lie: the coast to the south, Marin, over the East Bay. None on a street of the city. */
export const CURLS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-5400, 7700, 1.1],
  [-4900, 11800, 1.2], [-5600, 15600, 1.1], [-9500, -8200, 1.3], [-12800, -10800, 1.5],
  [-6900, -12900, 1.2], [17800, -7300, 1.3], [18600, -300, 1.2], [21500, -4000, 1.6],
  [25200, 3900, 1.5], [24600, -10800, 1.7], [30200, -3300, 1.8], [28800, 8600, 1.5],
  [31500, 17000, 1.6], [4800, 5000, 0.7],
  // And over the south of the game's own land, which is hills in fog on both sides of the road.
  [-1900, 8000, 1.1], [-700, 12300, 1.2], [-1500, 15600, 1],
]); // prettier-ignore

/** What a curl of size one is measured in, metres: it is three of these long. */
export const CURL_M = 520;

/** One curl: a long line with a roll at its end, and a shorter one under it. */
function curl(path: Path2D, x: number, z: number, size: number): void {
  const m = CURL_M * size;
  path.moveTo(x - 1.5 * m, z);
  path.bezierCurveTo(x - 0.8 * m, z - 0.16 * m, x - 0.1 * m, z + 0.14 * m, x + 0.75 * m, z);
  path.bezierCurveTo(x + 1.4 * m, z - 0.12 * m, x + 1.35 * m, z - 0.75 * m, x + 0.85 * m, z - 0.68 * m);
  path.bezierCurveTo(x + 0.5 * m, z - 0.62 * m, x + 0.58 * m, z - 0.24 * m, x + 0.9 * m, z - 0.3 * m);
  path.moveTo(x - 0.9 * m, z + 0.36 * m);
  path.bezierCurveTo(x - 0.3 * m, z + 0.24 * m, x + 0.2 * m, z + 0.46 * m, x + 0.8 * m, z + 0.34 * m);
} // prettier-ignore

/** Round lobes along the edge of the page, of sizes that do not repeat at a glance. */
function scallops(path: Path2D): void {
  const { minX, maxX, minZ, maxZ } = ROUND_BOUNDS;
  const corners = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ], [minX, minZ]] as const; // prettier-ignore
  let n = 0;
  corners.forEach(([x, z], i) => {
    const from = corners[i - 1];
    if (from === undefined) {
      path.moveTo(x, z);
      return;
    }
    const long = Math.hypot(x - from[0], z - from[1]);
    const [dx, dz] = [(x - from[0]) / long, (z - from[1]) / long];
    let at = 0;
    while (at < long) {
      n += 1;
      const wide = Math.min(long - at, 1300 + 700 * Math.sin(n * 2.4) + 350 * Math.sin(n * 5.3));
      const deep = wide * 0.62;
      const [ax, az] = [from[0] + dx * at, from[1] + dz * at];
      const [bx, bz] = [ax + dx * wide, az + dz * wide];
      // Into the page, which lies to the right of the way round.
      path.bezierCurveTo(
        ax - dz * deep, az + dx * deep, bx - dz * deep, bz + dx * deep, bx, bz,
      ); // prettier-ignore
      at += wide;
    }
  });
  path.closePath();
}

let known: Paths | null = null;

/** Worked out the first time a map of the city is painted, then kept. */
function paths(): Paths {
  if (known !== null) return known;
  const by = {
    ring: new Path2D(),
    water: new Path2D(),
    park: new Path2D(),
    beach: new Path2D(),
    freeway: new Path2D(),
    road: new Path2D(),
    street: new Path2D(),
    pond: new Path2D(),
    ocean: new Path2D(),
  };
  for (const { kind, points } of readRound()) {
    const isLine = kind === 'freeway' || kind === 'road' || kind === 'street';
    // An island is a hole in the water that it lies in.
    trace(by[kind === 'ring' ? 'water' : kind], points, !isLine);
  }
  // The way round on the island and the lookout beside it are the game's own.
  for (const { stations } of [BAY.loop, BAY.vista])
    trace(
      by.freeway,
      stations.flatMap(({ x, z }) => [x, z]),
      false,
    );
  const reach = new Path2D();
  trace(reach, REACH, true);
  const fades = new Path2D();
  trace(fades, REACH_FADES, false);
  const curls = new Path2D();
  for (const [x, z, size] of CURLS) curl(curls, x, z, size);
  const edge = new Path2D();
  scallops(edge);
  const outside = new Path2D();
  const { minX, maxX, minZ, maxZ } = ROUND_BOUNDS;
  outside.rect(minX - 90_000, minZ - 90_000, maxX - minX + 180_000, maxZ - minZ + 180_000);
  outside.addPath(edge);
  const ashore = new Path2D();
  ashore.rect(minX - 90_000, minZ - 90_000, maxX - minX + 180_000, maxZ - minZ + 180_000);
  ashore.rect(GATE.minX, GATE.minZ, GATE.wide, GATE.deep);
  const dry = [by.water, by.ocean].map((wet) => {
    const path = new Path2D(wet);
    path.rect(minX - 90_000, minZ - 90_000, maxX - minX + 180_000, maxZ - minZ + 180_000);
    return path;
  });
  return (known = { by, reach, fades, curls, edge, outside, ashore, dry });
}

/** The page, with nothing on it yet of the game's own. */
export function paintRound(ctx: CanvasRenderingContext2D, view: MapView, ratio: number): void {
  const { by, ashore } = paths();
  const { scale, originX, originZ } = view;
  /** A width on the screen, in metres of the map. */
  const px = (wide: number): number => (wide * ratio) / scale;
  ctx.save();
  ctx.fillStyle = QUIET.land;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originZ * scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Lines first, and wider than they are wanted: what covers half of them is the shore.
  ctx.fillStyle = QUIET.park;
  ctx.fill(by.park);
  ctx.fillStyle = QUIET.beach;
  ctx.fill(by.beach);
  ctx.strokeStyle = QUIET.shore;
  ctx.lineWidth = px(2.6);
  ctx.stroke(by.water);
  ctx.stroke(by.pond);
  ctx.fillStyle = css(LAND.sea);
  ctx.fill(by.water, 'evenodd');
  ctx.fill(by.pond);
  // Each county has its own piece of the water, and no line on it where two of them meet.
  ctx.strokeStyle = css(LAND.sea);
  ctx.lineWidth = px(0.8);
  ctx.stroke(by.water);
  ctx.fill(by.ocean);
  const streets = Math.min(1, scale / ratio / 0.03);
  if (streets > 0.5) {
    ctx.strokeStyle = QUIET.street;
    ctx.lineWidth = Math.max(px(1.3), 14);
    ctx.stroke(by.street);
  }
  ctx.strokeStyle = QUIET.road;
  ctx.lineWidth = Math.max(px(1.5), 18);
  ctx.stroke(by.road);
  ctx.clip(ashore, 'evenodd');
  ctx.strokeStyle = 'rgba(74,85,107,.3)';
  ctx.lineWidth = Math.max(px(3.4), 34);
  ctx.stroke(by.freeway);
  ctx.strokeStyle = QUIET.freeway;
  ctx.lineWidth = Math.max(px(2), 26);
  ctx.stroke(by.freeway);
  ctx.restore();
}

/** Calls `paint` with the canvas cut to where one can go. */
export function insideReach(ctx: CanvasRenderingContext2D, view: MapView, paint: () => void): void {
  const { reach, fades, dry } = paths();
  const { scale, originX, originZ } = view;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originZ * scale);
  ctx.clip(reach);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paint();
  // No straight cut where the town goes on: the last of it goes under a veil, a little at a time.
  ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originZ * scale);
  for (const path of dry) ctx.clip(path, 'evenodd');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = VEIL;
  for (const wide of FADE_M) {
    ctx.lineWidth = wide;
    ctx.stroke(fades);
  }
  ctx.restore();
}

/** The fog, over all of it. */
export function paintRoundFog(ctx: CanvasRenderingContext2D, view: MapView, ratio: number): void {
  const { curls, edge, outside } = paths();
  const { scale, originX, originZ } = view;
  const px = (wide: number): number => (wide * ratio) / scale;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originZ * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = FOG;
  ctx.lineWidth = Math.max(px(5), 90);
  ctx.stroke(curls);
  ctx.strokeStyle = FOG_LINE;
  ctx.lineWidth = px(1.2);
  ctx.stroke(curls);
  ctx.fillStyle = FOG;
  ctx.fill(outside, 'evenodd');
  ctx.strokeStyle = FOG_LINE;
  ctx.lineWidth = px(1.4);
  ctx.stroke(edge);
  ctx.restore();
}
