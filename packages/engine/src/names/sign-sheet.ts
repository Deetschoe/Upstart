/**
 * The picture that all the street signs in the world are cut from: a white plate for each name,
 * painted when a corner with it comes near, over one that has been left behind.
 */

import { CanvasTexture, SRGBColorSpace } from 'three';

import { letteringOf } from './lettering.js';

const SHEET_PX = 1024;
const CELL_W = 512;
const CELL_H = 64;
const COLS = SHEET_PX / CELL_W;
/** The last cell is the paint of the posts. */
const CELLS = COLS * (SHEET_PX / CELL_H) - 1;
/** Kept off the edge, or the neighbour shows from far away. */
const EDGE_PX = 2;
const LETTERS_PX = 45;
const SMALL_PX = 24;
const FONT = "'Avenir Next','Helvetica Neue','Segoe UI',system-ui,sans-serif";
const INK = '#14161a';
const PLATE = '#fbfaf6';
/** The first word in a font waits for it, so all of it is written once behind the loading screen. */
const EVERY_LETTER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789';

export interface SignCell {
  /** Left, bottom, right and top on the picture. */
  readonly uv: readonly [number, number, number, number];
  /** How much longer than high the plate is. */
  readonly long: number;
}

export interface SignSheet {
  readonly texture: CanvasTexture;
  /** A place on the picture that is bare metal. */
  readonly metal: readonly [number, number];
  /** Paints what is new. Names that do not fit are left out of the answer. */
  cells(names: ReadonlySet<string>): ReadonlyMap<string, SignCell>;
  dispose(): void;
}

export function createSignSheet(): SignSheet {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET_PX;
  const c = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // They are read from the side as often as not.
  texture.anisotropy = 8;
  const held = new Map<string, { readonly place: number; readonly cell: SignCell }>();
  const free = Array.from({ length: CELLS }, (_, place) => CELLS - 1 - place);

  function write(place: number, name: string): SignCell {
    const left = (place % COLS) * CELL_W;
    const top = Math.floor(place / COLS) * CELL_H;
    const { big, raised, small } = letteringOf(name);
    let width = CELL_W;
    if (c !== null) {
      c.save();
      c.beginPath();
      c.rect(left, top, CELL_W, CELL_H);
      c.clip();
      c.translate(left, top);
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      c.letterSpacing = '2px';
      const parts = [
        { text: big, px: LETTERS_PX, y: 48, gap: 0 },
        { text: raised, px: SMALL_PX, y: 33, gap: 2 },
        { text: small, px: SMALL_PX, y: 48, gap: 10 },
      ].filter(({ text }) => text !== '');
      const wide = parts.map(({ text, px, gap }) => {
        c.font = `800 ${String(px)}px ${FONT}`;
        return gap + c.measureText(text).width;
      });
      const textWide = wide.reduce((sum, each) => sum + each, 0);
      const squeeze = Math.min(1, (CELL_W - 52) / textWide);
      width = Math.min(CELL_W, Math.max(150, Math.ceil(textWide * squeeze + 52)));
      c.fillStyle = PLATE;
      c.fillRect(0, 0, CELL_W, CELL_H);
      c.strokeStyle = INK;
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(5.5, 5.5, width - 11, CELL_H - 11, 7);
      c.stroke();
      c.fillStyle = INK;
      c.translate((width - textWide * squeeze) / 2, 0);
      c.scale(squeeze, 1);
      let x = 0;
      parts.forEach(({ text, px, y, gap }, i) => {
        c.font = `800 ${String(px)}px ${FONT}`;
        c.fillText(text, x + gap, y);
        x += wide[i] ?? 0;
      });
      c.restore();
    }
    return Object.freeze({
      uv: [
        (left + EDGE_PX) / SHEET_PX,
        1 - (top + CELL_H - EDGE_PX) / SHEET_PX,
        (left + width - EDGE_PX) / SHEET_PX,
        1 - (top + EDGE_PX) / SHEET_PX,
      ] as const,
      long: width / CELL_H,
    });
  }

  if (c !== null) {
    c.fillStyle = '#9aa2a9';
    c.fillRect(0, 0, SHEET_PX, SHEET_PX);
    write(0, EVERY_LETTER);
  }

  return {
    texture,
    metal: [1 - CELL_W / 2 / SHEET_PX, CELL_H / 2 / SHEET_PX],
    cells(names): ReadonlyMap<string, SignCell> {
      const answer = new Map<string, SignCell>();
      let isNew = false;
      for (const name of names) {
        let known = held.get(name);
        if (known === undefined) {
          let place = free.pop();
          if (place === undefined) {
            // The one that has been up the longest and that nobody asks for any more.
            for (const [other, { place: its }] of held) {
              if (names.has(other)) continue;
              held.delete(other);
              place = its;
              break;
            }
          }
          if (place === undefined) continue;
          known = { place, cell: write(place, name) };
          held.set(name, known);
          isNew = true;
        }
        answer.set(name, known.cell);
      }
      if (isNew) texture.needsUpdate = true;
      return answer;
    },
    dispose(): void {
      texture.dispose();
    },
  };
}
