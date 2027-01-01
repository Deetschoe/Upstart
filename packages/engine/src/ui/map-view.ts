/**
 * Where the map is looking: world metres to pixels and back, and how a hand moves it.
 *
 * North-up, always. `+z` is South in the engine's frame, so world `+z` is screen-down and world
 * `+x` is screen-right with no flip anywhere: the frame was already in map order.
 */

/** A piece of a map that is taken, in canvas pixels. */
interface Taken {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Whether one lies over the other. To touch is not enough. */
export const isOver = (a: Taken, b: Taken): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export interface MapBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * The projection: world metres to canvas pixels, uniform in both axes.
 *
 * Uniform is the point. A map stretched to fill its panel would show a 6.8 km city as wide as it
 * is tall and every distance judged off it would be wrong.
 */
export interface MapView {
  /** Device pixels per metre. */
  readonly scale: number;
  /** World `x` at pixel column 0. */
  readonly originX: number;
  /** World `z` at pixel row 0. */
  readonly originZ: number;
}

/** What is in the middle of the map, and how much of the world is across it. */
export interface MapLook {
  readonly x: number;
  readonly z: number;
  /** Metres from the left edge to the right one. */
  readonly spanM: number;
}

/** How near and how far a world can be looked at. */
export interface MapLimits {
  readonly bounds: MapBounds | null;
  readonly minSpanM: number;
  readonly maxSpanM: number;
}

/** Below this a world has no meaningful extent and the scale would divide by ~zero. */
const MIN_SPAN_M = 1;

/** Fits `bounds` inside the canvas and centres it, letterboxing whichever axis is slack. */
export function mapViewFor(bounds: MapBounds, widthPx: number, heightPx: number): MapView {
  const spanX = Math.max(bounds.maxX - bounds.minX, MIN_SPAN_M);
  const spanZ = Math.max(bounds.maxZ - bounds.minZ, MIN_SPAN_M);
  const scale = Math.min(widthPx / spanX, heightPx / spanZ);
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const centreZ = (bounds.minZ + bounds.maxZ) / 2;
  return {
    scale,
    originX: centreX - widthPx / (2 * scale),
    originZ: centreZ - heightPx / (2 * scale),
  };
}

/** `px` kept `insetPx` inside a canvas `sizePx` across, so what is off the map is on its edge. */
export function clampToEdge(px: number, sizePx: number, insetPx: number): number {
  return Math.min(sizePx - insetPx, Math.max(insetPx, px));
}

/** A square window of `spanM` metres centred on a point. */
export function mapWindowFor(x: number, z: number, spanM: number): MapBounds {
  return windowOf({ x, z, spanM }, 1);
}

/** What a map `aspect` times as wide as it is tall shows. */
export function windowOf({ x, z, spanM }: MapLook, aspect: number): MapBounds {
  const halfX = Math.max(spanM, MIN_SPAN_M) / 2;
  const halfZ = halfX / aspect;
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
}

export function mapScreenX(view: MapView, x: number): number {
  return (x - view.originX) * view.scale;
}

/** World `+z` is South and screen-down is South, so this is a scale with no flip in it. */
export function mapScreenY(view: MapView, z: number): number {
  return (z - view.originZ) * view.scale;
}

export function mapWorldX(view: MapView, px: number): number {
  return view.originX + px / view.scale;
}

export function mapWorldZ(view: MapView, py: number): number {
  return view.originZ + py / view.scale;
}

/**
 * Keeps the edge of the world at the edge of the map, or a small world in the middle of it.
 *
 * @param isAimed Somebody without a pointer points with the middle of the map, so that has to get
 * to the edge of the world too.
 */
export function keepInside(
  look: MapLook,
  limits: MapLimits,
  aspect: number,
  isAimed = false,
): MapLook {
  const { bounds, minSpanM, maxSpanM } = limits;
  const spanM = Math.min(maxSpanM, Math.max(minSpanM, look.spanM));
  if (bounds === null) return { ...look, spanM };
  const wideM = isAimed ? 0 : spanM;
  return {
    x: within(look.x, bounds.minX, bounds.maxX, wideM),
    z: within(look.z, bounds.minZ, bounds.maxZ, wideM / aspect),
    spanM,
  };
}

function within(at: number, min: number, max: number, span: number): number {
  if (max - min <= span) return (min + max) / 2;
  return Math.min(max - span / 2, Math.max(min + span / 2, at));
}

/**
 * Closer by `factor`, or farther for a factor under one, with the place under the pointer staying
 * under the pointer.
 */
export function zoomAbout(
  look: MapLook,
  factor: number,
  at: { readonly x: number; readonly z: number },
  limits: MapLimits,
): MapLook {
  const spanM = Math.min(limits.maxSpanM, Math.max(limits.minSpanM, look.spanM / factor));
  // Measured after the limit, or the map would slide sideways once it can zoom no further.
  const kept = spanM / look.spanM;
  return { x: at.x + (look.x - at.x) * kept, z: at.z + (look.z - at.z) * kept, spanM };
}

/** How far in from the edge a place is brought to be seen, as a share of the way out to it. */
const SEEN_SHARE = 0.8;

/**
 * Wide enough to show the nearest of `places`, when none of them is on the map: a filter that
 * answered with an empty map would look like one that found nothing.
 */
export function wideEnough(
  look: MapLook,
  places: readonly { readonly x: number; readonly z: number }[],
  aspect: number,
): MapLook {
  let spanM = Infinity;
  for (const { x, z } of places) {
    const needsM = 2 * Math.max(Math.abs(x - look.x), Math.abs(z - look.z) * aspect);
    if (needsM <= look.spanM) return look;
    spanM = Math.min(spanM, needsM / SEEN_SHARE);
  }
  return spanM === Infinity ? look : { ...look, spanM };
}

/** Near enough to there that nobody can see the difference: a tenth of a pixel or so. */
const ARRIVED = 1e-4;

/**
 * Part of the way from one look to another.
 *
 * All three numbers go the same share of the way, which is what keeps the point under the pointer
 * still during a zoom that takes a few frames.
 */
export function glide(from: MapLook, to: MapLook, share: number): MapLook {
  const offM = Math.abs(to.x - from.x) + Math.abs(to.z - from.z) + Math.abs(to.spanM - from.spanM);
  if (share >= 1 || offM < to.spanM * ARRIVED) return to;
  return {
    x: from.x + (to.x - from.x) * share,
    z: from.z + (to.z - from.z) * share,
    spanM: from.spanM + (to.spanM - from.spanM) * share,
  };
}

/** Whether a point is inside a ring of corners given `x, z, x, z`. */
export function isInRing(ring: readonly number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [x1 = 0, z1 = 0] = [ring[i], ring[i + 1]];
    const [x2 = 0, z2 = 0] = [ring[j], ring[j + 1]];
    if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) inside = !inside;
  }
  return inside;
}
