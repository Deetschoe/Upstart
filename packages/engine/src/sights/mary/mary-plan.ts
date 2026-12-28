/**
 * The measures of St Mary's roof, as `world/sf-landmarks.ts` raises it, from the middle of the
 * church. It stands on four piers in the corners of a square and is a cross where it ends.
 */
export const MARY = Object.freeze({
  x: -547,
  z: -596,
  turnRad: (9.16 * Math.PI) / 180,
  /** The court it stands on. */
  courtY: 65.31,
  /** From the middle to the glass, and how high that is. */
  half: 31.4,
  glass: 8.4,
  slab: 33,
  eaves: 10,
  top: 58,
  /** How far out an arm of the cross is at the eaves and at the top, and half of its width. */
  reach: 20.5,
  waist: 18.6,
  wide: 1.3,
  /** The lower edge of the roof inside: at a pier, and in the middle between two. */
  pier: 4,
  peak: 12.5,
});

/** How far out the arms are and the corners between them, `up` metres over the floor. */
export function roofAt(up: number): { readonly arm: number; readonly corner: number } {
  const rise = Math.max(0, (up - MARY.eaves) / (MARY.top - MARY.eaves));
  return {
    arm: MARY.reach + (MARY.waist - MARY.reach) * rise,
    corner: MARY.reach + (MARY.wide - MARY.reach) * rise,
  };
}

/** Whether a point is in the air of the church. `x` and `z` from its middle. */
export function isInChurch(x: number, y: number, z: number): boolean {
  const [near, far] = [Math.abs(x), Math.abs(z)].sort((a, b) => a - b) as [number, number];
  if (y < 0.15 || far > MARY.half - 0.3) return false;
  if (far > MARY.reach) {
    const out = (far - MARY.reach) / (MARY.half - MARY.reach);
    const edge = MARY.peak + (MARY.pier - MARY.peak) * Math.min(1, near / MARY.reach);
    return y < edge + (MARY.glass - edge) * out - 0.3;
  }
  // Round the foot of a pier, which is thick where it stands.
  if (Math.hypot(near - MARY.reach, far - MARY.reach) < 2.7 - y * 0.3 && y < 5) return false;
  if (y > MARY.top - 0.4) return false;
  const { arm, corner } = roofAt(y);
  if (near < MARY.wide) return far < arm - 0.3;
  const along = (near - MARY.wide) / Math.max(0.01, corner - MARY.wide);
  return along < 1 && far < arm + (corner - arm) * along - 0.4;
}
