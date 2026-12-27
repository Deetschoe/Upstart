/**
 * Where a print sits, and what dragging it does. No DOM, so every rule here can be tested.
 *
 * Points are in the units of {@link PrintLayer}: fractions of the area, x to the right and y
 * down, with a layer placed by its middle. The front of a shirt is taller than it is wide, so a
 * tenth down is further than a tenth across, and anything about angles or lengths has to be
 * worked out in {@link inWidths} instead.
 */

import { PRINT_ASPECT } from '../character/clothes-layout.js';
import type { PrintArea, PrintLayer } from '../character/look.js';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Small enough for a chest badge, large enough to crop into a picture. */
export const MIN_PRINT_SCALE = 0.06;
/** The most that survives being saved: `parseLook` holds a print to this too. */
export const MAX_PRINT_SCALE = 4;
/** How near the middle counts as meaning the middle. */
const CENTRE_SNAP = 0.018;
/** How near a multiple of 45 degrees counts as meaning it. */
const ANGLE_SNAP_RAD = (5 * Math.PI) / 180;
const EIGHTH_TURN = Math.PI / 4;
const TWELFTH_STEP = Math.PI / 12;

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

function turned(point: Point, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

/** A point or a distance with both directions measured in widths of the area. */
export function inWidths(area: PrintArea, point: Point): Point {
  return { x: point.x, y: point.y / PRINT_ASPECT[area] };
}

/** Back from {@link inWidths} to fractions of the area. */
export function inFractions(area: PrintArea, point: Point): Point {
  return { x: point.x, y: point.y * PRINT_ASPECT[area] };
}

/** Into `-PI`–`PI`, so that a layer spun round ten times is not stored as ten turns. */
export function tidyAngle(angle: number): number {
  const full = Math.PI * 2;
  const wrapped = ((((angle + Math.PI) % full) + full) % full) - Math.PI;
  return Math.abs(wrapped) < 1e-6 ? 0 : wrapped;
}

export function clampScale(scale: number): number {
  return clamp(scale, MIN_PRINT_SCALE, MAX_PRINT_SCALE);
}

/** The corners, clockwise from top left. */
export function corners(layer: PrintLayer, aspect: number): readonly [Point, Point, Point, Point] {
  const halfWide = layer.scale / 2;
  const halfHigh = layer.scale / aspect / 2;
  const at = (x: number, y: number): Point => {
    const offset = inFractions(layer.area, turned({ x, y }, layer.rotationRad));
    return { x: layer.x + offset.x, y: layer.y + offset.y };
  };
  return [
    at(-halfWide, -halfHigh),
    at(halfWide, -halfHigh),
    at(halfWide, halfHigh),
    at(-halfWide, halfHigh),
  ];
}

/** @param slack How far outside still counts, in widths of the area. */
export function contains(layer: PrintLayer, aspect: number, point: Point, slack = 0): boolean {
  const offset = inWidths(layer.area, { x: point.x - layer.x, y: point.y - layer.y });
  const local = turned(offset, -layer.rotationRad);
  return (
    Math.abs(local.x) <= layer.scale / 2 + slack &&
    Math.abs(local.y) <= layer.scale / aspect / 2 + slack
  );
}

export interface Moved {
  readonly layer: PrintLayer;
  /** Which centre lines it is being held on, for the guides. */
  readonly snapped: { readonly x: boolean; readonly y: boolean };
}

/** Moves the middle to `to`. It cannot leave the area, so a print can never be lost. */
export function moveTo(layer: PrintLayer, to: Point, snap: boolean): Moved {
  const snapX = snap && Math.abs(to.x - 0.5) < CENTRE_SNAP;
  const snapY = snap && Math.abs(to.y - 0.5) / PRINT_ASPECT[layer.area] < CENTRE_SNAP;
  return {
    layer: {
      ...layer,
      x: snapX ? 0.5 : clamp(to.x, 0, 1),
      y: snapY ? 0.5 : clamp(to.y, 0, 1),
    },
    snapped: { x: snapX, y: snapY },
  };
}

/**
 * Drags one corner to `to` with the opposite one held still and the proportions kept.
 *
 * @param fromCentre Holds the middle still instead.
 */
export function resizeFrom(
  layer: PrintLayer,
  aspect: number,
  corner: 0 | 1 | 2 | 3,
  to: Point,
  fromCentre = false,
): PrintLayer {
  const all = corners(layer, aspect);
  const anchor: Point = fromCentre ? layer : (all[(corner + 2) % 4] ?? layer);
  const dragged = all[corner];
  const diagonal = { x: dragged.x - anchor.x, y: dragged.y - anchor.y };
  const reach = inWidths(layer.area, diagonal);
  const pull = inWidths(layer.area, { x: to.x - anchor.x, y: to.y - anchor.y });
  const along = (pull.x * reach.x + pull.y * reach.y) / (reach.x ** 2 + reach.y ** 2);
  const scale = clampScale(layer.scale * along);
  if (fromCentre) {
    return { ...layer, scale };
  }
  const grown = scale / layer.scale / 2;
  return {
    ...layer,
    scale,
    x: clamp(anchor.x + diagonal.x * grown, 0, 1),
    y: clamp(anchor.y + diagonal.y * grown, 0, 1),
  };
}

/** @param steps Holds to every 15 degrees, rather than only settling near each 45. */
export function snapAngle(angle: number, steps: boolean): number {
  if (steps) {
    return tidyAngle(Math.round(angle / TWELFTH_STEP) * TWELFTH_STEP);
  }
  const nearest = Math.round(angle / EIGHTH_TURN) * EIGHTH_TURN;
  return tidyAngle(Math.abs(angle - nearest) < ANGLE_SNAP_RAD ? nearest : angle);
}

/** The width at which a picture this shape reaches every edge of the area. */
export function fillingScale(aspect: number, area: PrintArea): number {
  return Math.max(1, aspect / PRINT_ASPECT[area]);
}

/** Straight, in the middle, and large enough to leave none of the area bare. */
export function fillArea(layer: PrintLayer, aspect: number): PrintLayer {
  const scale = clampScale(fillingScale(aspect, layer.area));
  return { ...layer, x: 0.5, y: 0.5, rotationRad: 0, scale };
}

/** A comfortable size for a new print of this shape: neither a stamp nor a billboard. */
export function startingScale(aspect: number, area: PrintArea): number {
  return clampScale(0.62 * Math.min(1, aspect / PRINT_ASPECT[area]));
}

/** Part of a picture, in fractions of its own width and height. */
export interface PictureBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The layer for a picture cut down to `box`, with what is left of it exactly where it was. */
export function cropTo(layer: PrintLayer, aspect: number, box: PictureBox): PrintLayer {
  const middle = {
    x: (box.x + box.width / 2 - 0.5) * layer.scale,
    y: ((box.y + box.height / 2 - 0.5) * layer.scale) / aspect,
  };
  const offset = inFractions(layer.area, turned(middle, layer.rotationRad));
  return {
    ...layer,
    x: clamp(layer.x + offset.x, 0, 1),
    y: clamp(layer.y + offset.y, 0, 1),
    scale: clampScale(layer.scale * box.width),
  };
}

/** One place up or down the stack, skipping layers on other parts of the shirt. */
export function reorder(
  prints: readonly PrintLayer[],
  id: string,
  step: -1 | 1,
): readonly PrintLayer[] {
  const from = prints.findIndex((layer) => layer.id === id);
  const moving = prints[from];
  if (moving === undefined) {
    return prints;
  }
  let to = from + step;
  while (prints[to] !== undefined && prints[to]?.area !== moving.area) {
    to += step;
  }
  const other = prints[to];
  if (other === undefined) {
    return prints;
  }
  const next = [...prints];
  next[from] = other;
  next[to] = moving;
  return next;
}
