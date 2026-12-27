/**
 * Words on a shirt.
 *
 * A line of text is a picture whose name says how to draw it: `text:mono:ffffff:ship it`. So the
 * shirt, the flat view and the game all show the same letters, nothing has to be stored, and the
 * words can still be edited, because the name can be read back.
 */

import type { PrintLayer } from '../character/look.js';

export const MAX_PRINT_TEXT = 40;

export interface TextStyle {
  readonly id: string;
  readonly label: string;
  readonly font: string;
  readonly weight: string;
}

/** Fonts the player's own system has. Nothing is downloaded for a word on a shirt. */
export const TEXT_STYLES: readonly TextStyle[] = Object.freeze([
  {
    id: 'plain',
    label: 'Plain',
    font: "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
    weight: '800',
  },
  {
    id: 'mono',
    label: 'Mono',
    font: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",
    weight: '700',
  },
  {
    id: 'serif',
    label: 'Serif',
    font: "ui-serif,'New York',Georgia,'Times New Roman',serif",
    weight: 'italic 700',
  },
  {
    id: 'round',
    label: 'Round',
    font: "ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold','Trebuchet MS',sans-serif",
    weight: '800',
  },
  {
    id: 'poster',
    label: 'Poster',
    font: "Impact,Haettenschweiler,'Arial Narrow Bold',sans-serif",
    weight: '400',
  },
  {
    id: 'script',
    label: 'Script',
    font: "'Snell Roundhand','Savoye LET','Segoe Script','Brush Script MT',cursive",
    weight: '700',
  },
] as const);

const FIRST_STYLE = TEXT_STYLES[0] as TextStyle;

export interface PrintText {
  readonly words: string;
  readonly style: TextStyle;
  readonly colour: string;
}

const TEXT_ID = /^text:([a-z]+):([0-9a-f]{6}):(.+)$/su;

export function textPictureId(text: PrintText): string {
  return `text:${text.style.id}:${text.colour.slice(1).toLowerCase()}:${text.words}`;
}

/** The words behind a picture's name, or `null` when it is an ordinary picture. */
export function printTextOf(imageId: string | undefined): PrintText | null {
  const [, style, colour, words] = TEXT_ID.exec(imageId ?? '') ?? [];
  if (words === undefined || colour === undefined) {
    return null;
  }
  return {
    words: tidyPrintText(words),
    colour: `#${colour}`,
    style: TEXT_STYLES.find(({ id }) => id === style) ?? FIRST_STYLE,
  };
}

/** The presets write their slogans the short way. Here every layer is a picture. */
export function asPicture(layer: PrintLayer): PrintLayer {
  if (layer.kind === 'image') {
    return layer;
  }
  const { text = '', colour = '#ffffff', ...placed } = layer;
  return {
    ...placed,
    kind: 'image',
    imageId: textPictureId({ words: tidyPrintText(text), style: FIRST_STYLE, colour }),
  };
}

/** One line, trimmed to length, with nothing invisible in it. */
export function tidyPrintText(raw: string): string {
  return [...raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ')].slice(0, MAX_PRINT_TEXT).join('');
}

const FONT_PX = 120;
/** Room for the tail of a "y" and for a script that leans outside its own box. */
const PADDING = 0.14;
const MAX_WIDTH = 1024;

/** Draws a line of text as tightly as it will go. */
export function drawPrintText({ words: text, style, colour }: PrintText): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (context === null) {
    return canvas;
  }
  const words = text.trim() === '' ? ' ' : text;
  const fontAt = (size: number): string => `${style.weight} ${String(size)}px ${style.font}`;
  context.font = fontAt(FONT_PX);
  const wide = Math.max(1, context.measureText(words).width);
  const size = FONT_PX * Math.min(1, MAX_WIDTH / (wide + FONT_PX * PADDING * 2));
  canvas.width = Math.ceil((wide * size) / FONT_PX + size * PADDING * 2);
  canvas.height = Math.ceil(size * (1 + PADDING * 2));
  // Resizing a canvas forgets everything it was told.
  context.font = fontAt(size);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = colour;
  context.fillText(words, canvas.width / 2, canvas.height / 2 + size * 0.03);
  return canvas;
}
