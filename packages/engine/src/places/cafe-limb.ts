/** Anything long and thin that is not upright: a branch, a strut, a cable, the point of a star. */

import type { Paint, PlaceBuilder, Point } from './place-builder.js';

const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const unit = (a: Point): Point => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

/** A round bar from one point to another, as thick at each end as it is told. No end caps. */
export function limb(
  b: PlaceBuilder,
  from: Point,
  to: Point,
  thick: readonly [number, number],
  paint: Paint,
  sides = 5,
): void {
  const along = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  const across = unit(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));
  const other = cross(along, across);
  const ring = (at: Point, radius: number, i: number): Point => {
    const angle = (i / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return [
      at[0] + across[0] * cos + other[0] * sin,
      at[1] + across[1] * cos + other[1] * sin,
      at[2] + across[2] * cos + other[2] * sin,
    ];
  };
  for (let i = 0; i < sides; i += 1) {
    b.quad(
      ring(from, thick[0], i),
      ring(from, thick[0], i + 1),
      ring(to, thick[1], i + 1),
      ring(to, thick[1], i),
      paint,
    );
  }
}
