/**
 * Who somebody is, small and round or square: a face from the story, the plate that hangs over a
 * company's door, or a plain picture for everybody else. None of the plates is anybody's logo.
 */

import { personById } from '../people/cast.js';
import { drawPortrait } from '../people/portrait.js';
import { el } from '../places/panel.js';
import { icon, type IconName } from '../ui/icons.js';
import { addStyle } from '../ui/paper.js';
import { markOf, paintMark, streetColour } from './entrance-marks.js';
import type { TalkFace } from './phone-talks.js';

const STYLE_ID = 'upstart-phone-faces-style';
/** Sharp on a screen with two pixels to one, at the biggest any of them is drawn. */
const PIXELS = 112;
/** A pin of a company is called after the building it stands at. */
const DOOR = /^building /;

const STYLE = `
.gpf{flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(20,23,31,.1);color:#fff;line-height:0;overflow:hidden}
canvas.gpf{display:block}
.gpf[data-plate]{border-radius:14px}
`;

function sheet(): {
  readonly canvas: HTMLCanvasElement;
  readonly pen: CanvasRenderingContext2D | null;
} {
  const canvas = el('canvas', 'gpf');
  canvas.width = PIXELS;
  canvas.height = PIXELS;
  canvas.setAttribute('aria-hidden', 'true');
  return { canvas, pen: canvas.getContext('2d') };
}

export function addFacesStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

/** The plate that hangs over the pavement at the door of a company, by the pin of that door. */
export function companyPlate(pinId: string, colour: string): HTMLElement {
  addFacesStyle();
  const { canvas, pen } = sheet();
  canvas.dataset['plate'] = '';
  if (pen !== null) {
    paintMark(pen, PIXELS, PIXELS, markOf(pinId.replace(DOOR, '')), streetColour(colour));
  }
  return canvas;
}

export function iconFace(name: IconName, colour: string): HTMLElement {
  addFacesStyle();
  const face = el('i', 'gpf');
  face.style.background = colour;
  face.append(icon(name, 26));
  return face;
}

export function faceOf(face: TalkFace): HTMLElement {
  addFacesStyle();
  switch (face.kind) {
    case 'company':
      return companyPlate(face.pinId, face.colour);
    case 'icon':
      return iconFace(face.icon, face.colour);
    case 'person': {
      const { canvas } = sheet();
      const { look, mood } = personById(face.who);
      drawPortrait(canvas, look, mood === 'angry' ? 'cross' : 'calm');
      return canvas;
    }
  }
}
