/**
 * Numeric helpers whose whole purpose is byte-for-byte reproducibility.
 *
 * Two re-bakes of the same pinned input must produce the same SHA-256. That is easy to
 * lose: `-0` serialises as `0` in JSON but as a different bit pattern in a Float32Array,
 * `0.1 + 0.2` printed at full precision leaks the order in which values were summed, and
 * a double written to a float32 buffer and read back is not the double you wrote. Every
 * number that reaches an output file goes through one of these first.
 */

/** Rounds to `decimals`, normalising `-0` to `0`. */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Snaps to a millimetre and collapses `-0`.
 *
 * Everything geometric is quantised before it is written: a building corner at
 * 1.0000000000000002 m and one at 1 m are the same corner, and treating them as different
 * both wastes vertices and makes the output depend on floating-point summation order.
 */
export function quantiseMm(value: number): number {
  return roundTo(value, 3);
}

/**
 * The float32 a `Float32Array` would actually store.
 *
 * Positions are written as float32, so the manifest's `bounds` and the accessor `min`/
 * `max` must be computed from the float32 values or a validator comparing them to the
 * decoded buffer finds a mismatch in the last bit.
 */
export function toFloat32(value: number): number {
  const rounded = Math.fround(value);
  return rounded === 0 ? 0 : rounded;
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/** Linear interpolation. `t` is not clamped; callers that need that clamp first. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * FNV-1a over a string, as an unsigned 32-bit integer.
 *
 * Used to derive per-building facade colour from the building's **stable source id**. That
 * is the entire point: colour must survive a re-bake, an upstream row reordering and a
 * neighbouring building being demolished. Deriving it from an array index would repaint
 * half the Mission the first time OpenStreetMap renumbers a way.
 */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index) & 0xff;
    // The FNV prime, 16777619, via shifts: a plain `*` overflows into a double and loses
    // the low bits that make the hash worth having.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash >>> 0;
}

/** Sum of a numeric list, left to right, so the result is order-stable. */
export function sum(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

/** Arithmetic mean, or 0 for an empty list. */
export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : sum(values) / values.length;
}

/**
 * Lower-median of a copy of `values`. Deterministic for even-length input, unlike the
 * usual "average the middle two", which invents a value that is not in the dataset.
 */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[(sorted.length - 1) >> 1] ?? 0;
}
