/**
 * Pins too close together to tell apart, drawn as one with a number on it.
 *
 * Which ones stand together depends on how far out the map is and not on where it is looking, so
 * nothing changes places while the map is dragged; and it changes at a few fixed zooms, not at
 * every frame of one.
 */

import type { MapPin } from './map-pins.js';

export interface PinGroup {
  readonly x: number;
  readonly z: number;
  /** In the order they came. One pin is a group of one. */
  readonly pins: readonly MapPin[];
}

/** CSS pixels between two signs of a kind before they are drawn as one. */
const APART_PX = 34;
/** This near, two doors of one street are two signs whatever they are called. */
const ALONE_PX_PER_M = 1.1;
/** Farther out than this the parks and sights are dots as well, and are counted like the rest. */
const WIDE_PX_PER_M = 0.18;
/** Zooms at which the groups are worked out again, for every doubling. */
const STEPS = 2;

/** The nearest of the fixed zooms: the same number for every zoom drawn with the same groups. */
export function groupingScale(pxPerM: number): number {
  if (pxPerM >= ALONE_PX_PER_M) return Infinity;
  return 2 ** (Math.floor(Math.log2(pxPerM) * STEPS) / STEPS);
}

/**
 * @param scale From {@link groupingScale}.
 */
export function groupPins(
  pins: readonly MapPin[],
  scale: number,
  apartPx = APART_PX,
): readonly PinGroup[] {
  const apartM = apartPx / scale;
  const groups: { x: number; z: number; at: MapPin; pins: MapPin[] }[] = [];
  // Those worth a name first: they start the groups, and the many small ones join them.
  const order = [...pins].sort((a, b) => Number(a.isMinor ?? false) - Number(b.isMinor ?? false));
  for (const pin of order) {
    const near = canJoin(pin, scale)
      ? groups.find(
          ({ at }) =>
            at.kind === pin.kind &&
            at.mark === undefined &&
            Math.hypot(at.x - pin.x, at.z - pin.z) < apartM,
        )
      : undefined;
    if (near === undefined) groups.push({ x: pin.x, z: pin.z, at: pin, pins: [pin] });
    else near.pins.push(pin);
  }
  return groups.map(({ pins: list }) => ({
    x: list.reduce((sum, { x }) => sum + x, 0) / list.length,
    z: list.reduce((sum, { z }) => sum + z, 0) / list.length,
    pins: list,
  }));
}

/** There is one airport, what the player marked is theirs, and a green shape with a name is no dot until it is tiny. */
const canJoin = ({ kind, mark, isQuiet }: MapPin, scale: number): boolean =>
  mark === undefined &&
  isQuiet !== true &&
  (kind === 'company' ||
    kind === 'cafe' ||
    kind === 'food' ||
    kind === 'shop' ||
    (scale < WIDE_PX_PER_M && (kind === 'park' || kind === 'landmark')));

/** How many places a sign stands for: every company behind every door of it. */
export function placesIn(pins: readonly MapPin[]): number {
  return pins.reduce((sum, { within }) => sum + (within?.length ?? 1), 0);
}
