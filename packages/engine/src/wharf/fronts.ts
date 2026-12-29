/** What hangs on the walls of the wharf and stands on its roofs, over and between the shops. */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Uv } from '../sights/scene.js';
import { strut } from '../sights/shapes.js';
import { IRON, patch, slat, WARM, WHITE } from './decking.js';
import { ART, emblemUv, shopUv, windowUv, type Trade } from './wharf-art.js';

/** How much a roof here rises for every metre inwards, and how far it stands out. */
export const PITCH = 0.52;
export const EAVES_M = 0.75;

/** A window with shutters over a box of flowers. `y` is the sill of the sash. */
export function dressed(b: PlaceBuilder, x: number, y: number, kind: number, isLit: boolean): void {
  const put = (): void => {
    b.panel(x, y - 0.65, 0.06, 2, 2.4, { uv: windowUv(kind, isLit) });
  };
  if (isLit) b.shining(put);
  else put();
}

/** A board on an iron arm that shows from along the planks what is sold under it. */
export function hangOut(b: PlaceBuilder, x: number, y: number, trade: Trade): void {
  slat(b, [x, y + 0.78, 0.1], [x, y + 0.78, 0.92], 0.05, IRON);
  const uv = emblemUv(trade);
  for (const s of [-1, 1])
    b.at(x + s * 0.012, 0, 0.56, (s * Math.PI) / 2, () => {
      b.panel(0, y, 0, 0.56, 0.75, { uv });
    });
}

/** A lamp on an arm. */
export function lantern(b: PlaceBuilder, x: number, y: number): void {
  slat(b, [x, y + 0.5, 0.05], [x, y + 0.5, 0.42], 0.05, IRON);
  b.shining(() => {
    b.tin(x, y, 0.4, 0.08, 0.13, 0.34, WARM, { sides: 4, top: null });
  });
  b.tin(x, y + 0.34, 0.4, 0.2, 0.02, 0.18, IRON, { sides: 4, top: null });
}

/**
 * A gable with a window, built out of a roof. Stands in the frame of the wall below it, whose
 * gutter is at `high`; `deep` is how far in the ridge of that roof lies.
 */
export function dormer(
  b: PlaceBuilder,
  x: number,
  high: number,
  deep: number,
  walls: Paint,
  roof: Paint,
  isLit: boolean,
): void {
  const k = Math.min(1, (deep - 0.3) / 4.9);
  const half = 1.05 * k;
  const front = -0.3;
  const foot = high + PITCH * (EAVES_M - front);
  const eaves = foot + 1.4 * k;
  const ridge = eaves + 0.65 * k;
  /** Where the roof behind it is as high. */
  const back = (y: number): number => EAVES_M - (y - high) / PITCH;
  b.at(x, 0, 0, 0, () => {
    b.panel(0, foot - 0.04, front, half * 2, eaves - foot + 0.04, walls);
    b.triangle([-half, eaves, front], [half, eaves, front], [0, ridge, front], WHITE);
    b.triangle([half, foot, front], [half, eaves, back(eaves)], [half, eaves, front], WHITE);
    b.triangle([-half, foot, front], [-half, eaves, front], [-half, eaves, back(eaves)], WHITE);
    const [out, low, lip] = [half + 0.16, eaves - 0.1, front + 0.22];
    b.quad([out, low, lip], [out, low, back(low)], [0, ridge, back(ridge)], [0, ridge, lip], roof);
    b.quad(
      [-out, low, back(low)],
      [-out, low, lip],
      [0, ridge, lip],
      [0, ridge, back(ridge)],
      roof,
    );
    const glass = (): void => {
      b.panel(0, foot + 0.1, front + 0.03, 1.05 * k, 1.25 * k, {
        uv: isLit ? ART.sashLit : ART.sash,
      });
    };
    if (isLit) b.shining(glass);
    else glass();
  });
}

/** Long windows with tables behind them, each under a blind of its own. */
export function dining(b: PlaceBuilder, wide: number, hex: number): void {
  const count = Math.max(1, Math.floor(wide / 4.8));
  const each = wide / count;
  b.panel(0, 0, 0.04, wide, 0.72, { uv: ART.brick, hex: 0xb98a72 });
  for (let i = 0; i < count; i += 1) {
    const x = (i + 0.5 - count / 2) * each;
    b.shining(() => {
      b.panel(x, 0.72, 0.06, 3.7, 1.75, { uv: shopUv('crab'), hex: 0xf2ede2 });
    });
    const [l, r, low, high] = [x - 2, x + 2, 2.4, 2.98];
    patch(
      b,
      [
        [l, low, 0.95],
        [r, low, 0.95],
        [r, high, 0.06],
        [l, high, 0.06],
      ],
      2,
      1,
      { uv: ART.stripe, hex },
    );
    b.quad([r, low, 0.95], [l, low, 0.95], [l, high, 0.06], [r, high, 0.06], { hex });
  }
}

/** A round board on two legs over the gutter, painted on both sides. */
export function roundBoard(b: PlaceBuilder, high: number, uv: Uv): void {
  const [r, y, sides] = [1.75, high + 2.25, 14];
  for (const s of [-1, 1]) strut(b, [s * 0.9, high - 0.1, 0.3], [s * 0.9, y, 0.3], 0.14, IRON);
  const on = (i: number): readonly [number, number] => {
    const a = (i / sides) * Math.PI * 2;
    return [Math.sin(a), Math.cos(a)];
  };
  for (const face of [0, Math.PI])
    b.at(0, 0, 0.3, face, () => {
      b.shining(() => {
        for (let i = 0; i < sides; i += 1) {
          const [p, q] = [on(i + 1), on(i)];
          b.triangle(
            [0, y, 0.09],
            [p[0] * r, y + p[1] * r, 0.09],
            [q[0] * r, y + q[1] * r, 0.09],
            { uv },
            [[0.5, 0.5], ...[p, q].map(([u, v]) => [0.5 + u / 2, 0.5 + v / 2] as const)],
          );
        }
      });
    });
}

/** Bricks with a cap on them, out of a roof whose ridge is at `top`. */
export function chimney(b: PlaceBuilder, x: number, z: number, top: number): void {
  b.box(x, top - 1.6, z, 0.95, 2.4, 0.8, { uv: ART.brick, hex: 0xc07a5e });
  b.box(x, top + 0.8, z, 1.15, 0.16, 1, { hex: 0x9a9488 });
}
