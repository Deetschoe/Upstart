/** The names on the land round the game, and how names of any kind find room on a map. */

import type { MapName } from '../airport/map-art.js';
import type { MapBox } from '../names/map-names.js';
import { FONT } from '../ui/map-look.js';
import { mapScreenX, mapScreenY, type MapView } from '../ui/map-view.js';
import { INK, INK_SOFT } from '../ui/paper.js';

/** Of water, of land, or of a stop on the way. */
export interface RoundName extends MapName {
  readonly isWater?: boolean;
  /** Written this far to the right of its place, in CSS pixels, not over it. */
  readonly besidePx?: number;
}

const land = (text: string, x: number, z: number, toM: number, fromM = 0): RoundName =>
  Object.freeze({ text, x, z, fromM, toM, soft: true });
const water = (text: string, x: number, z: number, toM: number, fromM = 0): RoundName =>
  Object.freeze({ text, x, z, fromM, toM, soft: true, isWater: true });

/** The ones to keep come first: what finds no room is left out. */
export const ROUND_NAMES: readonly RoundName[] = Object.freeze([
  land('Oakland', 14900, -1900, 70000),
  land('Berkeley', 14600, -9300, 70000),
  water('Pacific Ocean', -12200, 4200, 70000, 6000),
  water('San Francisco Bay', 8600, 5200, 70000, 6000),
  land('Marin Headlands', -9300, -6500, 38000),
  land('Alameda', 14700, 1450, 38000),
  land('Daly City', -4750, 9300, 38000),
  land('Presidio', -4500, -2300, 17000),
  land('Sunset', -6000, 2900, 17000),
  land('Richmond', -5800, -250, 17000),
  land('Mission', 130, 2480, 11000),
  land('Potrero Hill', 1500, 2330, 11000),
  land('Dogpatch', 2650, 2230, 11000),
  land('Twin Peaks', -2495, 2900, 15000),
  land('Bernal Heights', 411, 3993, 15000),
  land('Bayview', 2650, 5300, 15000),
  land('Lake Merced', -6671, 6650, 17000),
  land('Excelsior', -689, 6050, 15000),
  land('Ingleside', -3944, 6250, 15000),
  land('Hunters Point', 4300, 5661, 15000),
  land('Visitacion Valley', 1158, 7350, 13000),
  land('Ocean View', -4032, 7400, 13000),
  land('SF State', -5200, 6106, 11000),
  land('Candlestick Point', 3000, 7500, 11000),
  water('Golden Gate', -7200, -4500, 26000, 3000),
  land('Alcatraz', -337, -5650, 26000),
  land('Treasure Island', 4350, -5450, 26000),
  land('Angel Island', -1300, -9250, 38000),
  land('Sausalito', -6300, -9100, 38000),
  land('Tiburon', -3300, -11900, 38000),
  land('Mount Tamalpais', -14900, -14600, 70000, 9000),
  land('Emeryville', 11700, -6350, 17000),
  land('Ocean Beach', -9100, 2400, 13000),
  land('Pacifica', -5500, 17900, 38000),
  land('San Leandro', 23100, 6000, 70000, 9000),
  land('Hayward', 29700, 12200, 70000, 9000),
  land('Walnut Creek', 31100, -14100, 70000, 9000),
]);

/** A name that has its place. Canvas pixels, and the box round it with a little air. */
interface StandingName {
  readonly name: RoundName;
  readonly size: number;
  readonly left: number;
  readonly py: number;
  readonly box: MapBox;
}

const fontOf = ({ soft }: RoundName, size: number): string =>
  `${soft === true ? 'italic 600' : '750'} ${String(Math.round(size))}px ${FONT}`;

/** The names there is room for, the first ones first, and none of them on what is `firm` there. */
export function namesWithRoom(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  spanM: number,
  names: readonly RoundName[],
  firm: readonly MapBox[] = [],
): readonly StandingName[] {
  const { width, height } = ctx.canvas;
  const taken = [...firm];
  const standing: StandingName[] = [];
  for (const each of names) {
    if (spanM < each.fromM || spanM > each.toM) continue;
    const size = (each.soft === true ? 13 : 17) * ratio;
    const beside = (each.besidePx ?? 0) * ratio;
    const px = mapScreenX(view, each.x) + beside;
    const py = mapScreenY(view, each.z);
    // Text is dear even where nobody sees it.
    const reach = each.text.length * size;
    if (px < -reach || px > width + reach || py < -size || py > height + size) continue;
    ctx.font = fontOf(each, size);
    const wide = ctx.measureText(each.text).width;
    const left = beside > 0 ? px : px - wide / 2;
    const gap = 5 * ratio;
    const box = {
      left: left - gap,
      right: left + wide + gap,
      top: py - size * 0.75,
      bottom: py + size * 0.75,
    };
    const isInTheWay = taken.some(
      (other) =>
        box.left < other.right &&
        box.right > other.left &&
        box.top < other.bottom &&
        box.bottom > other.top,
    );
    if (isInTheWay) continue;
    taken.push(box);
    standing.push({ name: each, size, left, py, box });
  }
  return standing;
}

/** Writes them, and says where they are. */
export function paintNames(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  spanM: number,
  names: readonly RoundName[],
  firm: readonly MapBox[] = [],
): readonly MapBox[] {
  const standing = namesWithRoom(ctx, view, ratio, spanM, names, firm);
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const { name: each, size, left, py } of standing) {
    ctx.font = fontOf(each, size);
    ctx.textAlign = 'left';
    ctx.lineWidth = 3.5 * ratio;
    ctx.strokeStyle = each.isWater === true ? 'rgba(169,203,214,.9)' : 'rgba(247,240,223,.85)';
    ctx.strokeText(each.text, left, py);
    ctx.fillStyle = each.isWater === true ? '#2c5f77' : each.soft === true ? INK_SOFT : INK;
    ctx.fillText(each.text, left, py);
  }
  return standing.map(({ box }) => box);
}
