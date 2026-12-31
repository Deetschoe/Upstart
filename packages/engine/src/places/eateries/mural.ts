/** Pictures for a wall, cut out of coloured paper: a ground, and shapes on it from back to front. */

import { fill, type ArtPainter } from '../cafe-art.js';

export type Cut = readonly [colour: string, d: string];

/** The paths are drawn for a sheet of 256 by 160, whatever it is hung as. */
export const cutouts = (ground: string, cuts: readonly Cut[]): ArtPainter => {
  return (c, w, h) => {
    fill(c, ground, 0, 0, w, h);
    c.save();
    c.scale(w / 256, h / 160);
    for (const [colour, d] of cuts) {
      c.fillStyle = colour;
      c.fill(new Path2D(d));
    }
    c.restore();
  };
};

/** A disc, for the sun, a plate, an eye or a flower. */
export const dot = (x: number, y: number, r: number): string =>
  `M${String(x - r)} ${String(y)}a${String(r)} ${String(r)} 0 1 0 ${String(r * 2)} 0a${String(r)} ${String(r)} 0 1 0 ${String(-r * 2)} 0z`; // prettier-ignore
