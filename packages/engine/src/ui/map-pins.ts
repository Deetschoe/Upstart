/**
 * Places with a name on the map: what a pin is, what it looks like, and which one somebody means.
 *
 * With a mouse the one under the pointer is the one they mean. With keys or a stick it is the one
 * nearest the middle, so what moves the map is also what points.
 */

import type { CompanyType } from '../career/company-types.js';
import type { PlaceIcon } from '../gameplay/saved-places.js';
import { STILL_INTENT, type MoveIntent } from '../input/keyboard.js';
import { placesIn, type PinGroup } from './map-groups.js';
import { settle, worthOf } from './map-room.js';
import type { MapCanvas } from './map-land.js';
import {
  drawIcon,
  FONT,
  GOAL_COLOUR,
  iconNamed,
  PIN_COLOURS,
  WAYPOINT_COLOUR,
  type MapIcon,
} from './map-look.js';
import type { IconName } from './icons.js';
import { INK, INK_SOFT, PAPER, paperVeil } from './paper.js';
import {
  clampToEdge,
  mapScreenX,
  mapScreenY,
  mapWorldX,
  mapWorldZ,
  type MapBounds,
  type MapView,
} from './map-view.js';

export { WAYPOINT_COLOUR };

/** Buildings with an outline everybody knows have a drawing of their own. */
export type SightSign =
  | 'dome'
  | 'clockTower'
  | 'column'
  | 'rotunda'
  | 'sails'
  | 'ballpark'
  | 'seaLion'
  | 'shipWheel'
  | 'glasshouse'
  | 'windmill'
  | 'bison'
  | 'carousel'
  | 'pagoda'
  | 'rose'
  | 'skate'
  | 'pedalo'
  | 'twist'
  | 'livingRoof'
  | 'drum'
  | 'portal'
  | 'bandshell'
  | 'falls'
  | 'leaf'
  | 'mallet'
  | 'glassHall'
  | 'cliffHouse'
  | 'labyrinth'
  | 'wave'
  | 'portHouse'
  | 'tallShip'
  | 'swim'
  | 'kite'
  | 'hangar'
  | 'wrench'
  | 'horn'
  | 'mug'
  | 'marquee'
  | 'steps'
  | 'spray'
  | 'bell'
  | 'papers'
  | 'slide'
  | 'hydrant'
  | 'flower'
  | 'dachshund'
  | 'gradcap'
  | 'mall'
  | 'streetcar'
  | 'sundial'
  | 'puffer';

export interface MapPin {
  readonly id: string;
  readonly name: string;
  /**
   * `spot` is anywhere at all: a point on the map that somebody clicked. A `friend` is somebody in
   * the same room. They move, and so do the `police`, who are only there while they are after you.
   * A `saved` place is one the player put a star on where there was nothing else.
   */
  readonly kind:
    | 'cafe'
    | 'food'
    | 'shop'
    | 'company'
    | 'park'
    | 'landmark'
    | 'airport'
    | 'home'
    | 'spot'
    | 'friend'
    | 'police'
    | 'saved';
  /** The player's own: their home, or a place with a star. Shown whatever is filtered for. */
  readonly mark?: 'home' | 'star';
  /** The picture the player gave it, which goes before that of what it is. */
  readonly own?: PlaceIcon;
  /** Not what was filtered for, but what a map is read by: small, and never in the way. */
  readonly isQuiet?: boolean;
  /** What to say under its name instead of what kind of place it is. */
  readonly note?: string;
  /** What else people call it, for whoever types that. */
  readonly also?: readonly string[];
  /** A drawing of its own, for a building that has a silhouette everybody knows. */
  readonly sign?: SightSign;
  /** One of very many: without a name until the map is close enough to tell them apart. */
  readonly isMinor?: boolean;
  /** A stop of the train, one that is there or one that is only on the map yet. */
  readonly transit?: 'open' | 'soon';
  readonly x: number;
  readonly z: number;
  /** The way out of its door, for a place that is a door. */
  readonly headingRad?: number;
  /** Where to be put down to see it, for a place that is no door. */
  readonly stand?: { readonly x: number; readonly z: number; readonly headingRad: number };
  /** How near counts as being there, for a place wider than a doorway. */
  readonly nearM?: number;
  /** Who is behind the door, where it is a building with companies in it. */
  readonly within?: readonly { readonly name: string; readonly type: CompanyType }[];
}

/** CSS pixels from the middle of the map in which a pin counts as pointed at. */
const REACH_PX = 40;

/** Closer than this many CSS pixels to a metre, a kind of place is worth a name. */
const NAMES_FROM: Readonly<Record<'wide' | 'major' | 'minor', number>> = Object.freeze({
  wide: 0.13,
  major: 0.4,
  minor: 0.95,
});

/** The pin nearest the middle, if there is one near it. */
export function pointedAt(
  pins: readonly MapPin[],
  centre: { readonly x: number; readonly z: number },
  pxPerM: number,
): MapPin | null {
  let best: MapPin | null = null;
  let bestPx = REACH_PX;
  for (const pin of pins) {
    const away = Math.hypot(pin.x - centre.x, pin.z - centre.z) * pxPerM;
    if (away < bestPx) [best, bestPx] = [pin, away];
  }
  return best;
}

/** The next pin outwards from the player, and round again after the farthest. */
export function nextPin(
  pins: readonly MapPin[],
  from: { readonly x: number; readonly z: number },
  after: MapPin | null,
): MapPin | null {
  const away = (pin: MapPin): number => Math.hypot(pin.x - from.x, pin.z - from.z);
  const order = [...pins].sort((a, b) => away(a) - away(b));
  const at = after === null ? -1 : order.findIndex(({ id }) => id === after.id);
  return order[(at + 1) % Math.max(1, order.length)] ?? null;
}

/** Create held asks for the phone. Where there is none, however long it is pressed is the map. */
export function phoneAsMap(intent: MoveIntent): MoveIntent {
  if (!intent.edges.phone) return intent;
  return { ...intent, edges: { ...intent.edges, phone: false, map: true } };
}

/**
 * What the player's body hears while the map is up: walking and steering, and nothing else.
 *
 * Every button means something on the map, and a click on it lands in the same frame as a punch.
 */
export function besideTheMap(intent: MoveIntent): MoveIntent {
  return {
    ...intent,
    jumpHeld: false,
    punchHeld: false,
    focusHeld: false,
    slot: null,
    edges: STILL_INTENT.edges,
  };
}

export interface PinsNow {
  readonly groups: readonly PinGroup[];
  readonly picked: MapPin | null;
  readonly hovered: PinGroup | null;
  readonly waypoint: MapPin | null;
  /** What stands on the land already and has to stay readable. */
  readonly written?: readonly Box[];
  /** On a small map: the buttons and the player, which no sign may lie under or on. */
  readonly firm?: readonly Box[];
}

/** A sign as it was drawn, for whoever asks what is under the pointer. */
export interface Sign {
  readonly group: PinGroup;
  /** Canvas pixels. */
  readonly px: number;
  readonly py: number;
  /** Where its name is, if there was room for it. */
  named?: Box;
}

/** What the signs and their names cover, in metres, for the names of the streets to keep off. */
export function coveredBy(
  signs: readonly Sign[],
  view: MapView,
  ratio: number,
): readonly MapBounds[] {
  return signs
    .flatMap(({ px, py, named }) => {
      const sign = boxAround(px, py, 26 * ratio, 24 * ratio);
      return named === undefined ? [sign] : [sign, named];
    })
    .map(({ left, right, top, bottom }) => ({
      minX: mapWorldX(view, left),
      maxX: mapWorldX(view, right),
      minZ: mapWorldZ(view, top),
      maxZ: mapWorldZ(view, bottom),
    }));
}

/** Changes when the names of the streets have to make way somewhere else. */
export const coveredKey = (covered: readonly MapBounds[], pxPerM: number): string =>
  covered
    .map(({ minX, minZ, maxX }) =>
      [minX, minZ, maxX].map((m) => Math.round((m * pxPerM) / COVER_STEP_PX)).join(),
    )
    .join(' ');
/** A friend on the map walks about, and the land is not painted again for every step. */
const COVER_STEP_PX = 14;

export function paintPins(
  { ctx, wide, high, ratio }: MapCanvas,
  view: MapView,
  { groups, picked, hovered, waypoint, written, firm }: PinsNow,
): readonly Sign[] {
  const perM = view.scale / ratio;
  const signs: Sign[] = [];
  const holds = ({ pins }: PinGroup, pin: MapPin | null): boolean =>
    pin !== null && pins.some(({ id }) => id === pin.id);
  const rank = (group: PinGroup): number => {
    if (holds(group, picked)) return 0;
    if (group === hovered) return 1;
    if (holds(group, waypoint)) return 2;
    const [first] = group.pins;
    if (first?.kind === 'friend' || first?.kind === 'police' || first?.mark !== undefined) return 2;
    if (first === undefined || first.isMinor === true) return 5;
    return isWide(first) ? 3 : 4;
  };
  const ranks = new Map(groups.map((group) => [group, rank(group)]));
  const rankOf = (group: PinGroup): number => ranks.get(group) ?? 5;
  const quiet: { group: PinGroup; first: MapPin; px: number; py: number }[] = [];
  let placed: {
    group: PinGroup;
    first: MapPin;
    px: number;
    py: number;
    half: number;
    isKept: boolean;
  }[] = [];
  for (const group of groups) {
    const [first] = group.pins;
    if (first === undefined) continue;
    const isGoal = holds(group, waypoint);
    let px = mapScreenX(view, group.x);
    let py = mapScreenY(view, group.z);
    // Where somebody is going stays on the edge while it is off the map, and so does the airport,
    // which is most of a peninsula away, and a friend, wherever they have got to. The rest do not.
    if (isGoal || first.kind === 'airport' || first.kind === 'friend') {
      px = clampToEdge(px, wide, 30 * ratio);
      py = clampToEdge(py, high, 24 * ratio);
    } else if (px < 0 || py < 0 || px > wide || py > high) {
      continue;
    }
    if (first.isQuiet === true && rankOf(group) > 2) {
      quiet.push({ group, first, px, py });
      continue;
    }
    const text = signText(group);
    const isKept = rankOf(group) <= 2 || first.kind === 'airport';
    // Where signs only step aside, a number of any length counts as one of two digits.
    const half = text === '' ? 12 : firm === undefined ? 21 : 15 + text.length * 4;
    placed.push({ group, first, px, py, half: half * ratio, isKept });
  }
  if (firm === undefined) spread(placed, 22 * ratio, written);
  else {
    placed.sort(
      (a, b) => Number(b.isKept) - Number(a.isKept) || worthOf(b.group) - worthOf(a.group),
    );
    placed = settle(placed, 26 * ratio, [...firm, ...(written ?? [])]);
  }
  const blocked = firm === undefined ? [] : [...firm, ...(written ?? [])];
  for (const { group, first, px, py } of quiet) {
    // Beside a sign that has its place, or not at all: they are here to help with reading.
    const step = 20 * ratio;
    const isFree = (y: number): boolean =>
      ![...placed, ...signs].some(
        (other) => Math.abs(other.px - px) < step * 1.15 && Math.abs(other.py - y) < step,
      ) &&
      !blocked.some(
        ({ left, right, top, bottom }) =>
          left < px + step / 2 &&
          right > px - step / 2 &&
          top < y + step / 2 &&
          bottom > y - step / 2,
      );
    const y = [py, py - step, py + step].find(isFree);
    if (y === undefined) continue;
    ctx.save();
    ctx.translate(px, y);
    ctx.scale(ratio, ratio);
    drawIcon(ctx, first.kind, 15.5, PAPER, 5.5);
    drawIcon(ctx, first.kind, 15.5, PIN_COLOURS[first.kind]);
    ctx.restore();
    signs.push({ group, px, py: y });
  }
  // What matters most is drawn last, on top of its neighbours.
  placed.sort((a, b) => rankOf(b.group) - rankOf(a.group));
  for (const { group, px, py } of placed) {
    ctx.save();
    ctx.translate(px, py);
    const size = rankOf(group) < 2 ? 1.22 * ratio : ratio;
    ctx.scale(size, size);
    sign(ctx, group, holds(group, waypoint), holds(group, picked));
    ctx.restore();
    signs.push({ group, px, py });
  }

  // Signs first, so that no name is under one, and the names that matter most get their place.
  const taken = [
    ...signs.map(({ px, py }) => boxAround(px, py, 24 * ratio, 24 * ratio)),
    ...(written ?? []),
    ...(firm ?? []),
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5 * ratio;
  ctx.strokeStyle = paperVeil(0.92);
  const byRank = [...signs].reverse().sort((a, b) => Number(isHush(a)) - Number(isHush(b)));
  for (const each of byRank) {
    const { group, px, py } = each;
    const [first] = group.pins;
    // The picked one and the one under the pointer are named beside them, and in larger letters.
    if (first === undefined || group.pins.length > 1 || rankOf(group) < 2) continue;
    if (first.kind === 'airport' || first.kind === 'spot' || first.kind === 'police') continue;
    const from = isWide(first) ? 'wide' : first.isMinor === true ? 'minor' : 'major';
    if (perM < NAMES_FROM[from] && rankOf(group) !== 2) continue;
    const isSmall = first.isQuiet === true;
    ctx.font = `${isSmall ? '600' : '650'} ${String(Math.round((isSmall ? 11.5 : 12.5) * ratio))}px ${FONT}`;
    const width = ctx.measureText(first.name).width + 4 * ratio;
    const y = nameHeight(taken, px, py, (isSmall ? 16 : 21) * ratio, width, 14 * ratio);
    if (y === null) continue;
    each.named = boxAround(px, y, width, 14 * ratio);
    taken.push(each.named);
    ctx.strokeText(first.name, px, y);
    ctx.fillStyle = first.kind === 'park' ? PIN_COLOURS.park : isSmall ? INK_SOFT : INK;
    ctx.fillText(first.name, px, y);
  }
  return signs;
}

const isHush = ({ group }: Sign): boolean => group.pins[0]?.isQuiet === true;

const isWide = ({ kind }: Pick<MapPin, 'kind'>): boolean =>
  kind === 'park' ||
  kind === 'landmark' ||
  kind === 'home' ||
  kind === 'friend' ||
  kind === 'saved';

/** How far a sign may stand beside its place to be read, in its own heights. */
const ASIDE = 1.1;
/** A stop of the train is smaller than its sign would be, and has its name beside it. */
const ASIDE_OF_STOP = 1.6;

interface Placed {
  readonly first: MapPin;
  px: number;
  py: number;
  readonly half: number;
}

/**
 * Moves signs of different kinds off one another and off what is `written` there, where a small
 * step will do it.
 *
 * The big places stay where they are, and who gives way depends on nothing that a pointer changes:
 * a sign that jumped aside as it was reached for would be a joke.
 */
export function spread(signs: Placed[], tall: number, written: readonly Box[] = []): void {
  const weight = ({ kind }: MapPin): number => (isWide({ kind }) ? 0 : kind === 'company' ? 2 : 1);
  const order = [...signs].sort((a, b) => weight(a.first) - weight(b.first));
  order.forEach((each, at) => {
    const near = [
      ...order
        .slice(0, at)
        .map(({ px, py, half }) => ({ ...boxAround(px, py, half * 2, tall), reach: ASIDE * tall })),
      ...written.map((box) => ({ ...box, reach: ASIDE_OF_STOP * tall })),
    ];
    const over = (px: number, py: number): number =>
      near.reduce((sum, { left, right, top, bottom }) => {
        const wide = Math.min(right, px + each.half) - Math.max(left, px - each.half);
        const high = Math.min(bottom, py + tall / 2) - Math.max(top, py - tall / 2);
        return wide > 0 && high > 0 ? sum + wide * high : sum;
      }, 0);
    const [fromX, fromY] = [each.px, each.py];
    let least = over(fromX, fromY) - tall / 2;
    if (least < 0) return;
    // A step off one of them can be a step onto the next, so every step is tried against all, and
    // up or down only where there is no room beside.
    const isNear = ({ top, bottom }: Box): boolean =>
      top < fromY + tall / 2 && bottom > fromY - tall / 2;
    const steps = near.filter(isNear).flatMap(({ left, right, top, bottom, reach }) =>
      [
        { px: left - each.half, py: fromY, far: 0 },
        { px: right + each.half, py: fromY, far: 0 },
        { px: fromX, py: top - tall / 2, far: tall },
        { px: fromX, py: bottom + tall / 2, far: tall },
      ].flatMap(({ px, py, far }) => {
        const by = Math.abs(px - fromX) + Math.abs(py - fromY);
        return by <= reach ? [{ px, py, by: by + far }] : [];
      }),
    );
    for (const { px, py } of steps.sort((one, other) => one.by - other.by)) {
      const left = over(px, py);
      if (left < least - 0.01) [least, each.px, each.py] = [left, px, py];
    }
  });
}

/** The sign under the pointer: the nearest, for signs that lie over one another. */
export function signAt(
  signs: readonly Sign[],
  px: number,
  py: number,
  reachPx: number,
): Sign | null {
  let best: Sign | null = null;
  let bestPx = reachPx;
  for (const each of signs) {
    const away = Math.hypot(each.px - px, each.py - py);
    if (away <= bestPx) [best, bestPx] = [each, away];
  }
  return best;
}

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function boxAround(x: number, y: number, width: number, height: number): Box {
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
}

/** Where a name can be read: under its sign, else above it, else (`null`) nowhere. */
export function nameHeight(
  taken: readonly Box[],
  px: number,
  py: number,
  away: number,
  width: number,
  height: number,
): number | null {
  for (const y of [py + away, py - away]) {
    const box = boxAround(px, y, width, height);
    const isFree = !taken.some(
      (other) =>
        other.left < box.right &&
        other.right > box.left &&
        other.top < box.bottom &&
        other.bottom > box.top,
    );
    if (isFree) return y;
  }
  return null;
}

/** What a place is, as a picture. A company on its own shows what it does. */
export function iconOf(pin: MapPin): MapIcon {
  if (pin.own !== undefined) return pin.own;
  if (pin.transit !== undefined) return 'train';
  const [only, ...more] = pin.within ?? [];
  return only !== undefined && more.length === 0 ? only.type : (pin.sign ?? pin.kind);
}

/** The same, for what is not the map: the compass, and the sign over the place itself. */
export const pinIcon = (pin: MapPin): IconName => iconNamed(iconOf(pin));

/** Half the height of a sign. */
const HALF_PX = 10.5;

/** What is written on it: how many places it stands for, where that is not one. */
function signText({ pins }: PinGroup): string {
  if (pins[0]?.kind === 'airport') return 'SFO';
  const many = placesIn(pins);
  return many > 1 ? String(many) : '';
}

function sign(
  ctx: CanvasRenderingContext2D,
  group: PinGroup,
  isGoal: boolean,
  isPicked: boolean,
): void {
  const [first] = group.pins;
  if (first === undefined) return;
  const text = signText(group);
  ctx.font = `750 12px ${FONT}`;
  const half = text === '' ? HALF_PX : HALF_PX + 2 + ctx.measureText(text).width / 2;
  const plate = (grow: number, colour: string): void => {
    ctx.beginPath();
    ctx.roundRect(
      -half - grow,
      -HALF_PX - grow,
      (half + grow) * 2,
      (HALF_PX + grow) * 2,
      5.5 + grow,
    );
    ctx.fillStyle = colour;
    ctx.fill();
  };
  if (isGoal) {
    plate(6, INK);
    plate(4.6, WAYPOINT_COLOUR);
  } else if (isPicked) {
    plate(4.2, INK);
  }
  plate(1.8, PAPER);
  plate(0, PIN_COLOURS[first.kind]);
  if (text !== '') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PAPER;
    ctx.fillText(text, -half + 18, 0.8);
    ctx.translate(-half + 10, 0);
  }
  drawIcon(ctx, group.pins.length > 1 ? first.kind : iconOf(first), 14.5, PAPER);
  if (first.mark !== undefined && first.kind !== 'home' && first.kind !== 'saved') {
    // The corner of a sign that is the player's own as well as what it always was.
    ctx.translate(HALF_PX - 0.5, -HALF_PX + 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = PIN_COLOURS.home;
    ctx.fill();
    drawIcon(ctx, first.mark, 8.5, PAPER, 3);
  }
}

/** The way there, along the streets, as `x, z, x, z`: ink with the teal of the marker in it. */
export function paintRoute({ ctx, ratio }: MapCanvas, view: MapView, way: ArrayLike<number>): void {
  if (way.length < 4) return;
  ctx.save();
  ctx.beginPath();
  for (let at = 0; at + 1 < way.length; at += 2) {
    ctx.lineTo(mapScreenX(view, way[at] ?? 0), mapScreenY(view, way[at + 1] ?? 0));
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, colour] of [
    [7.5, INK],
    [4.5, WAYPOINT_COLOUR],
  ] as const) {
    ctx.lineWidth = width * ratio;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  ctx.restore();
}

/** The story's amber light, or the job's. A ring, because the player is a pointed thing. */
export function paintGoal(
  { ctx, wide, high, ratio }: MapCanvas,
  view: MapView,
  goal: { readonly x: number; readonly z: number },
): void {
  // The ring as well as the dot, or half of it is cut off at the edge.
  const inset = 14 * ratio;
  ctx.save();
  ctx.translate(
    clampToEdge(mapScreenX(view, goal.x), wide, inset),
    clampToEdge(mapScreenY(view, goal.z), high, inset),
  );
  ctx.scale(ratio, ratio);
  for (const [radius, colour] of [
    [12.5, INK],
    [11, GOAL_COLOUR],
    [7.5, INK],
    [6, GOAL_COLOUR],
  ] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.restore();
}

/** Where the car was left: a car, from above, pointing the way it is parked. */
export function paintCar(
  { ctx, ratio }: MapCanvas,
  view: MapView,
  car: { readonly x: number; readonly z: number; readonly headingRad: number },
): void {
  ctx.save();
  ctx.translate(mapScreenX(view, car.x), mapScreenY(view, car.z));
  // Heading zero faces `+z`, which is screen-down. Canvas rotation is clockwise and a heading is
  // not, so it negates.
  ctx.rotate(-car.headingRad);
  ctx.scale(ratio, ratio);
  ctx.beginPath();
  ctx.roundRect(-5.5, -9.5, 11, 19, 3.5);
  ctx.fillStyle = '#e0574f';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(-3.6, 1.6, 7.2, 3);
  ctx.fillRect(-3.4, -6.4, 6.8, 2);
  ctx.restore();
}

/** The player: an arrow on a white disc, which nothing else on the map is. */
export function paintPlayer(
  { ctx, ratio }: MapCanvas,
  view: MapView,
  player: { readonly x: number; readonly z: number; readonly headingRad: number },
): void {
  ctx.save();
  ctx.translate(mapScreenX(view, player.x), mapScreenY(view, player.z));
  ctx.scale(ratio, ratio);
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.rotate(-player.headingRad);
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.lineTo(-6, -6.5);
  ctx.lineTo(0, -3.2);
  ctx.lineTo(6, -6.5);
  ctx.closePath();
  ctx.fillStyle = '#e2700c';
  ctx.fill();
  ctx.restore();
}
