/** What can be ordered at the sushi counter. The bag only knows that it is sushi. */

export const SUSHI_KINDS = Object.freeze([
  'salmon-nigiri',
  'tuna-nigiri',
  'tamago',
  'uni',
  'hand-roll',
  'rainbow-roll',
  'dragon-roll',
  'sushi-boat',
] as const);
export type SushiKind = (typeof SUSHI_KINDS)[number];

export const isSushi = (art: string | undefined): art is SushiKind =>
  SUSHI_KINDS.some((kind) => kind === art);

/** The counter: a place to eat in front, a hand higher the place where it is made. */
export const BAR = Object.freeze({
  from: -3.5,
  to: 2.15,
  ledgeZ: 4.4,
  ledgeY: 0.76,
  z: 4.98,
  y: 1.04,
});
