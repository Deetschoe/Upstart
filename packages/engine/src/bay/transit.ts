/**
 * The train under the city and the bay, on the map: its line, its stops, and what is said of a stop
 * that is not built yet. The stations themselves are in `bart/`, and each stop is at a way down into
 * its own. Somebody who presses Berkeley is told that it is coming.
 */

import { atStreet, STATIONS } from '../bart/stations.js';
import type { Box, MapPin } from '../ui/map-pins.js';
import { drawIcon, FONT } from '../ui/map-look.js';
import { mapScreenX, mapScreenY, type MapView } from '../ui/map-view.js';
import { PAPER } from '../ui/paper.js';
import type { RoundName } from './round-names.js';

export const LINE_BLUE = '#1c7fb8';
const SOON_BLUE = '#5d8ca6';

export interface Stop {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Outside the city: a train goes there one day. */
  readonly isSoon: boolean;
}

const stop = (name: string, x: number, z: number, isSoon = false): Stop =>
  Object.freeze({ name, x, z, isSoon });

export const STOPS: readonly Stop[] = Object.freeze([
  ...STATIONS.map((station) => {
    const { x, z } = atStreet(station);
    return stop(station.name, x, z);
  }).reverse(),
  stop('West Oakland', 10914, -2896, true),
  stop('12th St Oakland', 12990, -2740, true),
  stop('19th St Oakland', 13236, -3241, true),
  stop('MacArthur', 13385, -5580, true),
  stop('Ashby', 13121, -8231, true),
  stop('Downtown Berkeley', 13289, -10158, true),
]);

/** Every corner of the line, from the airport to Berkeley. Under Market Street it is straight. */
const LINE: readonly number[] = Object.freeze([
  2553, 18230, 2553, 17900, 1500, 16900, 253, 15691, -2181, 12745, -4140, 10482, -4560, 9100,
  -4391, 8094, -3500, 7100, -2492, 6375, -1289, 5098, -500, 4560, 80, 3700, 90, 2939, -46, 1538,
  -70, 700, 60, 330, 477, -72, 985, -622, 1592, -1164, 1948, -1557, 2700, -2130, 5200, -2700,
  8600, -3000, 10914, -2896, 11900, -2520, 12600, -2420, 12990, -2740, 13236, -3241, 13560, -4300,
  13385, -5580, 13080, -6900, 13121, -8231, 13289, -10158,
]); // prettier-ignore

/** Farther out than this the stops in the city are one blot. */
const CITY_STOPS_M = 16000;
const NAMES_M = 5200;
const SOON_NAMES_M = 15000;
/** What a finger or a pointer may miss by. */
const REACH_PX = 13;

const isShown = (each: Stop, spanM: number): boolean => each.isSoon || spanM < CITY_STOPS_M;

/** The stop under a pointer. Everything in canvas pixels. */
export function stopAt(
  view: MapView,
  spanM: number,
  px: number,
  py: number,
  ratio: number,
): Stop | null {
  let best: Stop | null = null;
  let bestPx = REACH_PX * ratio;
  for (const each of STOPS) {
    if (!isShown(each, spanM)) continue;
    const off = Math.hypot(mapScreenX(view, each.x) - px, mapScreenY(view, each.z) - py);
    if (off < bestPx) [best, bestPx] = [each, off];
  }
  return best;
}

/** A stop as a place on the map: one to walk to, or one to wait for. */
export function stopPin(each: Stop): MapPin {
  const { name, x, z, isSoon } = each;
  return {
    id: `stop ${name}`,
    name,
    kind: 'spot',
    x,
    z,
    transit: isSoon ? 'soon' : 'open',
    note: isSoon ? 'Coming soon' : 'BART',
  };
}

const NAMES: readonly RoundName[] = Object.freeze(
  STOPS.map(({ name, x, z, isSoon }) =>
    Object.freeze({
      text: name,
      x,
      z,
      fromM: 0,
      toM: isSoon ? SOON_NAMES_M : NAMES_M,
      soft: true,
      besidePx: isSoon ? 22 : 12,
    }),
  ),
);
/** The names of the stops, for whoever writes all the names. */
export const stopNames = (): readonly RoundName[] => NAMES;

/** Where the stops and their names are on the canvas, for the signs to keep off. */
export function stopBoxes(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  spanM: number,
  ratio: number,
): readonly Box[] {
  if (spanM > NAMES_M) return [];
  ctx.font = `italic 600 ${String(Math.round(13 * ratio))}px ${FONT}`;
  return STOPS.filter(({ isSoon }) => !isSoon).flatMap(({ name, x, z }) => {
    const [px, py] = [mapScreenX(view, x), mapScreenY(view, z)];
    if (px < 0 || py < 0 || px > ctx.canvas.width || py > ctx.canvas.height) return [];
    const right = px + 12 * ratio + ctx.measureText(name).width;
    const half = 7 * ratio;
    return [{ left: px - half, right, top: py - half, bottom: py + half }];
  });
}

export function paintTransit(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  spanM: number,
): void {
  const far = Math.min(1, Math.max(0, (spanM - 3000) / 14000));
  const wide = (4.6 - 1.4 * far) * ratio;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < LINE.length; i += 2) {
    ctx.lineTo(mapScreenX(view, LINE[i] ?? 0), mapScreenY(view, LINE[i + 1] ?? 0));
  }
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = wide + 2.4 * ratio;
  ctx.stroke();
  ctx.strokeStyle = LINE_BLUE;
  ctx.lineWidth = wide;
  ctx.stroke();
  const round = (5.4 - 1.6 * far) * ratio;
  const { width, height } = ctx.canvas;
  for (const each of STOPS) {
    if (!isShown(each, spanM)) continue;
    const px = mapScreenX(view, each.x);
    const py = mapScreenY(view, each.z);
    if (px < -40 || py < -40 || px > width + 40 || py > height + 40) continue;
    ctx.beginPath();
    ctx.arc(px, py, round, 0, Math.PI * 2);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = each.isSoon ? SOON_BLUE : LINE_BLUE;
    ctx.lineWidth = 2.2 * ratio;
    ctx.stroke();
    // Its tag. Farther out only the last one has it, for all of them.
    const isLast = each === STOPS.at(-1);
    if (!each.isSoon || (spanM > SOON_NAMES_M && !isLast)) continue;
    const at = px + round + 7.5 * ratio;
    ctx.beginPath();
    ctx.arc(at, py - round * 0.8, 6.2 * ratio, 0, Math.PI * 2);
    ctx.fillStyle = SOON_BLUE;
    ctx.fill();
    ctx.save();
    ctx.translate(at, py - round * 0.8);
    drawIcon(ctx, 'soon', 9.5 * ratio, PAPER, 3);
    ctx.restore();
  }
}
