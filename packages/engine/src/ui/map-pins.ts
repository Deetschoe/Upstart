/**
 * Places with a name on the map: a cup or a bag on a small sign, and which of them is picked.
 *
 * The map knows where things are on the screen; this knows what a pin looks like and which one
 * somebody means. The one nearest the middle is the one they mean, so the stick that moves the
 * map is also what points.
 */

import type { MoveIntent } from '../input/keyboard.js';
import type { MapView } from './map.js';

export interface MapPin {
  readonly id: string;
  readonly name: string;
  readonly kind: 'cafe' | 'shop' | 'company';
  /** One of very many: a dot without a name until the map is close enough to tell them apart. */
  readonly isMinor?: boolean;
  readonly x: number;
  readonly z: number;
}

/** CSS pixels from the middle of the map in which a pin counts as pointed at. */
const REACH_PX = 40;
/** Wider than this and the names would lie on top of each other. */
const NAMES_TO_M = 1800;

const INK = 'rgba(10,14,22,0.85)';
const CAFE_COLOUR = '#7a4a2b';
const SHOP_COLOUR = '#3f5f8a';
const COMPANY_COLOUR = '#4b3f8f';
export const WAYPOINT_COLOUR = '#4fe0d0';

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

/** What the player's body hears while the map is up: walking, but none of the map's buttons. */
export function besideTheMap(intent: MoveIntent): MoveIntent {
  return {
    ...intent,
    jumpHeld: false,
    edges: {
      ...intent.edges,
      jump: false,
      build: false,
      buildPrevious: false,
      buildNext: false,
      buildRotate: false,
    },
  };
}

export interface PinsNow {
  readonly pins: readonly MapPin[];
  readonly picked: MapPin | null;
  readonly waypoint: MapPin | null;
}

export function paintPins(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  sizePx: number,
  ratio: number,
  { pins, picked, waypoint }: PinsNow,
): void {
  const spanM = sizePx / view.scale;
  const shown: { pin: MapPin; px: number; py: number }[] = [];
  // The picked one last, on top of its neighbours.
  const order = [...pins].sort((a, b) => Number(a.id === picked?.id) - Number(b.id === picked?.id));
  for (const pin of order) {
    const isGoal = pin.id === waypoint?.id;
    const isPicked = pin.id === picked?.id;
    const inset = 16 * ratio;
    const atX = (pin.x - view.originX) * view.scale;
    const atY = (pin.z - view.originZ) * view.scale;
    const px = Math.min(sizePx - inset, Math.max(inset, atX));
    const py = Math.min(sizePx - inset, Math.max(inset, atY));
    // Where somebody is going stays on the edge while it is off the map. The rest do not.
    if (!isGoal && (px !== atX || py !== atY)) continue;
    ctx.save();
    ctx.translate(px, py);
    const size = (isPicked ? 1.35 : 1) * ratio;
    ctx.scale(size, size);
    const isDot = pin.isMinor === true && spanM > NAMES_TO_M && !isGoal && !isPicked;
    if (isDot) dot(ctx);
    else sign(ctx, pin.kind, isGoal, isPicked);
    ctx.restore();
    if (!isDot) shown.push({ pin, px, py });
  }
  // Signs first, so that no name is under one, and the names that matter most get their place.
  const taken = shown.map(({ px, py }) => boxAround(px, py, 20 * ratio, 20 * ratio));
  const rank = ({ id, isMinor }: MapPin): number =>
    id === picked?.id ? 0 : id === waypoint?.id ? 1 : isMinor ? 3 : 2;
  for (const { pin, px, py } of shown.sort((a, b) => rank(a.pin) - rank(b.pin))) {
    const isPicked = pin.id === picked?.id;
    if (rank(pin) >= 2 && spanM > NAMES_TO_M) continue;
    ctx.font = `650 ${String(Math.round((isPicked ? 14 : 12) * ratio))}px ui-sans-serif,system-ui,sans-serif`;
    const away = (isPicked ? 22 : 18) * ratio;
    const width = ctx.measureText(pin.name).width + 4 * ratio;
    const y = nameHeight(taken, px, py, away, width, 13 * ratio) ?? (isPicked ? py + away : null);
    if (y === null) continue;
    taken.push(boxAround(px, y, width, 13 * ratio));
    name(ctx, pin.name, px, y, ratio);
  }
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

function dot(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fillStyle = COMPANY_COLOUR;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

const COLOURS: Readonly<Record<MapPin['kind'], string>> = Object.freeze({
  cafe: CAFE_COLOUR,
  shop: SHOP_COLOUR,
  company: COMPANY_COLOUR,
});

function sign(
  ctx: CanvasRenderingContext2D,
  kind: MapPin['kind'],
  isGoal: boolean,
  isPicked: boolean,
): void {
  if (isGoal) {
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = WAYPOINT_COLOUR;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-8, -8, 16, 16, 4);
  ctx.fillStyle = COLOURS[kind];
  ctx.fill();
  ctx.lineWidth = isPicked ? 2 : 1.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (kind === 'cafe') {
    ctx.moveTo(-4.5, -3);
    ctx.lineTo(2.5, -3);
    ctx.lineTo(1.7, 3.6);
    ctx.lineTo(-3.7, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(2.8, -0.4, 2, -Math.PI / 2, Math.PI / 2);
  } else if (kind === 'company') {
    // An office block: two rows of windows and a door.
    ctx.rect(-4, -5, 8, 10);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = COMPANY_COLOUR;
    for (const x of [-2.4, 0.8]) {
      for (const y of [-3.4, -0.6]) ctx.rect(x, y, 1.6, 1.6);
    }
    ctx.rect(-1, 2.4, 2, 2.6);
    ctx.fill();
    return;
  } else {
    ctx.rect(-4, -2.4, 8, 6.2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -2.6, 2.2, Math.PI, 0);
  }
  ctx.stroke();
}

function name(
  ctx: CanvasRenderingContext2D,
  text: string,
  px: number,
  y: number,
  ratio: number,
): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5 * ratio;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, px, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, px, y);
}
