/** The hands the signs of Valencia Street are lettered in, each out of fonts a machine has. */

import type { Brush } from '../places/sheet.js';

import type { Hand } from './shops.js';

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

interface Way {
  readonly font: string;
  /** Of the height of the board. */
  readonly size: number;
  readonly caps?: true;
  /** Between two letters, as a share of their size. */
  readonly apart?: number;
  /** Drawn round the letters after them. */
  readonly edge?: 'shadow' | 'inline';
  readonly slant?: number;
}

const WAYS: Readonly<Record<Hand, Way>> = Object.freeze({
  block: { font: "900 {}px 'Futura','Arial Black','Avenir Next',sans-serif", size: 0.56, caps: true, apart: 0.04 },
  brush: { font: "700 {}px 'Brush Script MT','Snell Roundhand','Segoe Script',cursive", size: 0.86, slant: -0.04 },
  condensed: { font: "700 {}px 'Avenir Next Condensed','Arial Narrow','Roboto Condensed',sans-serif", size: 0.62, caps: true, apart: 0.14 },
  gilt: { font: "700 {}px 'Copperplate','Baskerville',Georgia,serif", size: 0.6, caps: true, apart: 0.05, edge: 'shadow' },
  grotesk: { font: "600 {}px 'Helvetica Neue','Avenir Next','Segoe UI',sans-serif", size: 0.62 },
  inline: { font: "900 {}px 'Futura','Avenir Next','Arial Black',sans-serif", size: 0.66, caps: true, apart: 0.08, edge: 'inline' },
  round: { font: "800 {}px 'Arial Rounded MT Bold','Avenir Next','Nunito',sans-serif", size: 0.6 },
  slab: { font: "700 {}px 'Rockwell','Roboto Slab','American Typewriter',Georgia,serif", size: 0.6 },
  thin: { font: "400 {}px 'Didot','Bodoni 72','Playfair Display',Georgia,serif", size: 0.62, apart: 0.1 },
} satisfies Readonly<Record<Hand, Way>>); // prettier-ignore

const MARGIN = 0.035;

/** A name in the middle of a board, as large as fits. */
export function letter(
  c: Brush,
  name: string,
  hand: Hand,
  ink: string,
  w: number,
  h: number,
): void {
  const way = WAYS[hand];
  const text = way.caps === true ? name.toUpperCase() : name;
  const width = (px: number): number => {
    c.font = way.font.replace('{}', String(px));
    const apart = (way.apart ?? 0) * px;
    return [...text].reduce((sum, one) => sum + c.measureText(one).width + apart, -apart);
  };
  const room = w * (1 - 2 * MARGIN);
  const full = way.size * h;
  // Set smaller and then a little narrower, or a long name would be a line of dots.
  const px = Math.max(full * 0.62, Math.min(full, (full * room) / width(full)));
  const wide = width(px);
  const squeeze = Math.min(1, room / wide);
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.save();
  c.translate(w / 2, h * 0.53);
  c.transform(squeeze, way.slant ?? 0, 0, 1, 0, 0);
  let x = -wide / 2;
  const place = (paint: (one: string, at: number) => void): void => {
    x = -wide / 2;
    // A written hand has to keep its joins.
    if (way.apart === undefined) {
      paint(text, x);
      return;
    }
    for (const one of text) {
      paint(one, x);
      x += c.measureText(one).width + way.apart * px;
    }
  };
  if (way.edge === 'shadow') {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    place((one, at) => { c.fillText(one, at + px * 0.06, px * 0.07); }); // prettier-ignore
  }
  c.fillStyle = ink;
  place((one, at) => { c.fillText(one, at, 0); }); // prettier-ignore
  if (way.edge === 'inline') {
    c.strokeStyle = 'rgba(0,0,0,0.42)';
    c.lineWidth = px * 0.035;
    place((one, at) => { c.strokeText(one, at, 0); }); // prettier-ignore
  }
  c.restore();
}
