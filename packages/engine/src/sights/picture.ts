/**
 * What is painted, laid or leaded in one famous place, on a canvas of its own.
 *
 * Only one of these is ever wanted at a time, because the places are far apart, so they all go
 * over the one `sights` material, whoever is near.
 */

import { CanvasTexture, SRGBColorSpace } from 'three';

import { deviceProfile } from '../render/device-profile.js';
import { forgetPainting } from '../render/let-go.js';
import type { Brush } from '../places/sheet.js';
import type { Uv } from './scene.js';

/** Kept off the edge of a piece, or its neighbour shows from far away. */
const EDGE_PX = 1.5;

export interface Picture {
  readonly texture: CanvasTexture;
  /** Paints inside a box, with its corner at nought and nothing getting out of it. */
  draw(x: number, y: number, w: number, h: number, paint: (c: Brush) => void): void;
  /** Said after the last piece: a phone then keeps only what the graphics card has of it. */
  finish(): void;
  dispose(): void;
}

export const PICTURE_PX = 1024;

/** Where a box of the canvas is on the picture. Pixels, y down. */
export const uvOf = (x: number, y: number, w: number, h: number): Uv => [
  (x + EDGE_PX) / PICTURE_PX,
  1 - (y + h - EDGE_PX) / PICTURE_PX,
  (x + w - EDGE_PX) / PICTURE_PX,
  1 - (y + EDGE_PX) / PICTURE_PX,
];

export function createPicture(wantedPx = PICTURE_PX): Picture {
  const sizePx = Math.min(wantedPx, deviceProfile().paintPx);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = sizePx;
  const brush = canvas.getContext('2d');
  if (brush !== null) {
    brush.scale(sizePx / PICTURE_PX, sizePx / PICTURE_PX);
    brush.fillStyle = '#fff';
    brush.fillRect(0, 0, PICTURE_PX, PICTURE_PX);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return {
    texture,
    draw(x, y, w, h, paint): void {
      if (brush === null) return;
      brush.save();
      brush.beginPath();
      brush.rect(x, y, w, h);
      brush.clip();
      brush.translate(x, y);
      paint(brush);
      brush.restore();
      texture.needsUpdate = true;
    },
    finish(): void {
      forgetPainting(texture);
    },
    dispose(): void {
      texture.dispose();
    },
  };
}
