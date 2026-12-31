/** The colours of one office. Apart, because both the trades and the brands are made of them. */

export interface Palette {
  readonly accent: number;
  readonly second: number;
  readonly wall: number;
  /** The wall behind everything, and the one with the name on it. */
  readonly feature: number;
  readonly floor: number;
  /** Kept dark, and lit by what glows in it. */
  readonly mood?: {
    readonly ambient: readonly [number, number, number];
    readonly tint: readonly [number, number, number];
    readonly power: number;
    readonly ceiling: number;
    readonly trim: number;
    readonly deskTop: number;
  };
}

export const palette = (
  accent: number,
  second: number,
  wall: number,
  feature: number,
  floor: number,
  mood?: Palette['mood'],
): Palette => ({ accent, second, wall, feature, floor, ...(mood === undefined ? {} : { mood }) });
