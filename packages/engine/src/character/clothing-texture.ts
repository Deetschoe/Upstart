/**
 * Painting the top: cloth, stitching, and whatever the player put on it.
 *
 * Pictures go between the two. A pocket is under a print and a zip is over it, because that is
 * the order a screen printer meets them in.
 */

import { Color } from 'three';

import {
  BACK_PANEL,
  CLOTHES_TEXTURE_SIZE,
  FRONT_PANEL,
  LEFT_SLEEVE_PANEL,
  PRINT_RECTS,
  RIGHT_SLEEVE_PANEL,
  SWATCH_PANEL,
  type PixelRect,
} from './clothes-layout.js';
import { bodyPanelY, CUTS, QUILT_PITCH_M, sleevePanelY } from './clothes-mesh.js';
import type { CharacterLook, PictureSource, PrintLayer } from './look.js';
import { smooth } from './mesh-builder.js';

const PRINT_FONT = "800 100px ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

function shade(colour: string, amount: number, towards = '#000000'): string {
  return `#${new Color(colour).lerp(new Color(towards), amount).getHexString()}`;
}

/** The shirt under a vest: whichever of two plain ones can be told apart from the vest. */
export function shirtUnderVest(topColour: string): string {
  const { r, g, b } = new Color(topColour);
  return 0.3 * r + 0.6 * g + 0.1 * b > 0.4 ? '#56657c' : '#dde2e6';
}

/** Collar, hood, ribbing: the cloth again, a shade down so that it has an edge. */
export function trimColour(look: CharacterLook): string {
  return shade(look.topColour, look.top === 'hoodie' ? 0.1 : 0.24);
}

function sizeOf(source: CanvasImageSource): readonly [number, number] {
  if ('naturalWidth' in source) return [source.naturalWidth, source.naturalHeight];
  if ('videoWidth' in source) return [source.videoWidth, source.videoHeight];
  if ('displayWidth' in source) return [source.displayWidth, source.displayHeight];
  if (typeof source.width === 'number' && typeof source.height === 'number') {
    return [source.width, source.height];
  }
  return [0, 0];
}

function paintPrint(
  context: CanvasRenderingContext2D,
  layer: PrintLayer,
  pictures: PictureSource,
): void {
  const area = PRINT_RECTS[layer.area];
  const width = layer.scale * area.width;
  context.save();
  context.beginPath();
  context.rect(area.x, area.y, area.width, area.height);
  context.clip();
  context.translate(area.x + layer.x * area.width, area.y + layer.y * area.height);
  context.rotate(layer.rotationRad);
  if (layer.kind === 'image') {
    const picture = layer.imageId === undefined ? null : pictures(layer.imageId);
    const [wide, high] = picture === null ? [0, 0] : sizeOf(picture);
    if (picture !== null && wide > 0 && high > 0) {
      const height = (width * high) / wide;
      context.drawImage(picture, -width / 2, -height / 2, width, height);
    }
  } else {
    context.font = PRINT_FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = layer.colour ?? '#ffffff';
    const text = layer.text ?? '';
    const natural = context.measureText(text).width;
    if (natural > 0) {
      context.scale(width / natural, width / natural);
      context.fillText(text, 0, 0);
    }
  }
  context.restore();
}

function stitch(context: CanvasRenderingContext2D, colour: string, draw: () => void): void {
  context.save();
  context.strokeStyle = colour;
  context.lineWidth = 1.6;
  context.setLineDash([5, 3.5]);
  context.beginPath();
  draw();
  context.stroke();
  context.restore();
}

function rib(context: CanvasRenderingContext2D, area: PixelRect, base: string): void {
  context.fillStyle = shade(base, 0.16);
  context.fillRect(area.x, area.y, area.width, area.height);
  context.fillStyle = shade(base, 0.36);
  for (let x = area.x; x < area.x + area.width; x += 8)
    context.fillRect(x, area.y, 2.6, area.height);
  context.fillRect(area.x, area.y, area.width, 2.5);
}

/**
 * Shade down both edges of a panel, fading in from `from` to `to`. Above that is the shoulder,
 * where body and sleeve are one curve and shading the join would only draw a line along it.
 */
function shadeSides(
  context: CanvasRenderingContext2D,
  panel: PixelRect,
  reach: number,
  from: number,
  to: number,
): void {
  const across = context.createLinearGradient(panel.x, 0, panel.x + panel.width, 0);
  across.addColorStop(0, 'rgba(20,10,40,.25)');
  across.addColorStop(reach, 'rgba(20,10,40,0)');
  across.addColorStop(1 - reach, 'rgba(20,10,40,0)');
  across.addColorStop(1, 'rgba(20,10,40,.25)');
  context.save();
  context.fillStyle = across;
  const step = 4;
  for (let y = from; y < to; y += step) {
    context.globalAlpha = smooth(from, to, y);
    context.fillRect(panel.x, y, panel.width, step);
  }
  context.globalAlpha = 1;
  context.fillRect(panel.x, to, panel.width, panel.y + panel.height - to);
  context.restore();
}

/** Broad soft shading. One light and no shadow map will not find an armpit by themselves. */
function form(context: CanvasRenderingContext2D, panel: PixelRect): void {
  shadeSides(context, panel, 0.24, 130, 290);
  const down = context.createLinearGradient(0, panel.y, 0, panel.y + panel.height);
  down.addColorStop(0, 'rgba(20,10,40,.2)');
  down.addColorStop(0.09, 'rgba(20,10,40,0)');
  down.addColorStop(0.75, 'rgba(20,10,40,0)');
  down.addColorStop(1, 'rgba(20,10,40,.16)');
  context.fillStyle = down;
  context.fillRect(panel.x, panel.y, panel.width, panel.height);
}

function zip(context: CanvasRenderingContext2D, from: number, to: number, base: string): void {
  const x = FRONT_PANEL.x + FRONT_PANEL.width / 2;
  context.fillStyle = shade(base, 0.45);
  context.fillRect(x - 6, from, 12, to - from);
  context.fillStyle = '#c9ccd2';
  for (let y = from; y < to; y += 5) context.fillRect(x - 2.2, y, 4.4, 2.6);
  context.fillStyle = '#eceef2';
  context.beginPath();
  context.roundRect(x - 4, from + 22, 8, 20, 3);
  context.fill();
}

function paintCloth(context: CanvasRenderingContext2D, look: CharacterLook): void {
  const { top, topColour } = look;
  const sleeve = top === 'vest' ? shirtUnderVest(topColour) : topColour;
  const seam = shade(topColour, 0.34);
  const hem = bodyPanelY(CUTS[top].hemY);
  context.fillStyle = topColour;
  context.fillRect(0, 0, CLOTHES_TEXTURE_SIZE, FRONT_PANEL.height);
  context.fillStyle = sleeve;
  context.fillRect(0, LEFT_SLEEVE_PANEL.y, SWATCH_PANEL.x, LEFT_SLEEVE_PANEL.height);
  context.fillStyle = trimColour(look);
  context.fillRect(SWATCH_PANEL.x, SWATCH_PANEL.y, SWATCH_PANEL.width, SWATCH_PANEL.height);

  for (const panel of [FRONT_PANEL, BACK_PANEL]) {
    form(context, panel);
    if (top === 'vest') {
      for (let y = CUTS.vest.hemY; y < 1.42; y += QUILT_PITCH_M) {
        const at = bodyPanelY(y);
        const fold = context.createLinearGradient(0, at - 16, 0, at + 16);
        fold.addColorStop(0, 'rgba(10,5,30,0)');
        fold.addColorStop(0.5, 'rgba(10,5,30,.34)');
        fold.addColorStop(1, 'rgba(10,5,30,0)');
        context.fillStyle = fold;
        context.fillRect(panel.x, at - 16, panel.width, 32);
      }
    }
    if (top === 'hoodie' || top === 'jacket') {
      rib(
        context,
        { x: panel.x, y: bodyPanelY(0.868), width: panel.width, height: hem - bodyPanelY(0.868) },
        topColour,
      );
    } else if (top !== 'vest') {
      stitch(context, seam, () => {
        context.moveTo(panel.x, hem - 20);
        context.lineTo(panel.x + panel.width, hem - 20);
      });
    }
  }

  const middle = FRONT_PANEL.x + FRONT_PANEL.width / 2;
  if (top === 'hoodie') {
    // The front pocket, which is most of what says hoodie from across a street.
    const high = bodyPanelY(1.035);
    const low = bodyPanelY(0.872);
    const outline = (): void => {
      context.moveTo(middle - 78, high);
      context.lineTo(middle + 78, high);
      context.quadraticCurveTo(middle + 96, high + 60, middle + 122, high + 82);
      context.lineTo(middle + 122, low);
      context.lineTo(middle - 122, low);
      context.lineTo(middle - 122, high + 82);
      context.quadraticCurveTo(middle - 96, high + 60, middle - 78, high);
    };
    context.fillStyle = shade(topColour, 0.09);
    context.strokeStyle = shade(topColour, 0.42);
    context.lineWidth = 4;
    context.beginPath();
    outline();
    context.fill();
    context.stroke();
  }
  if (top === 'jacket') {
    context.strokeStyle = shade(topColour, 0.5);
    context.lineWidth = 5;
    context.lineCap = 'round';
    for (const side of [1, -1]) {
      context.beginPath();
      context.moveTo(middle + side * 74, bodyPanelY(1.06));
      context.lineTo(middle + side * 108, bodyPanelY(0.945));
      context.stroke();
    }
    // A yoke across the shoulders, front and back.
    for (const panel of [FRONT_PANEL, BACK_PANEL]) {
      stitch(context, seam, () => {
        context.moveTo(panel.x, bodyPanelY(1.335));
        context.lineTo(panel.x + panel.width, bodyPanelY(1.335));
      });
    }
  }

  const { sleeveM } = CUTS[top];
  for (const panel of [LEFT_SLEEVE_PANEL, RIGHT_SLEEVE_PANEL]) {
    shadeSides(context, panel, 0.34, panel.y + 70, panel.y + 190);
    if (sleeveM !== null) {
      stitch(context, seam, () => {
        context.moveTo(panel.x, sleevePanelY(sleeveM) - 15);
        context.lineTo(panel.x + panel.width, sleevePanelY(sleeveM) - 15);
      });
    } else {
      const cuff = sleevePanelY(0.53);
      const area = {
        x: panel.x,
        y: cuff,
        width: panel.width,
        height: panel.y + panel.height - cuff,
      };
      if (CUTS[top].ribbed) rib(context, area, topColour);
      else {
        context.fillStyle = shade(sleeve, 0.14);
        context.fillRect(area.x, area.y, area.width, area.height);
      }
    }
    if (top === 'vest') {
      // The armhole's binding, round the shoulder the shirt comes out of.
      context.fillStyle = shade(topColour, 0.2);
      context.fillRect(panel.x, panel.y, panel.width, sleevePanelY(-0.018) - panel.y);
    }
  }
}

function paintFastenings(context: CanvasRenderingContext2D, look: CharacterLook): void {
  const { top, topColour } = look;
  if (top === 'vest' || top === 'jacket') {
    zip(context, 0, bodyPanelY(CUTS[top].hemY) + 12, topColour);
  }
  if (top === 'hoodie') {
    const middle = FRONT_PANEL.x + FRONT_PANEL.width / 2;
    context.strokeStyle = '#efeade';
    context.lineWidth = 5.5;
    context.lineCap = 'round';
    for (const side of [1, -1]) {
      context.beginPath();
      context.moveTo(middle + side * 24, bodyPanelY(1.425));
      context.quadraticCurveTo(
        middle + side * 32,
        bodyPanelY(1.36),
        middle + side * 28,
        bodyPanelY(1.3 + side * 0.008),
      );
      context.stroke();
    }
  }
}

export interface ClothingPainter {
  readonly canvas: HTMLCanvasElement;
  paint(look: CharacterLook, pictures: PictureSource): void;
  /** Gives the canvas back at once. */
  dispose(): void;
}

/** @returns `null` where there is no canvas to draw on, which is every test run in Node. */
export function createClothingPainter(): ClothingPainter | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CLOTHES_TEXTURE_SIZE;
  canvas.height = CLOTHES_TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context === null) return null;
  context.imageSmoothingQuality = 'high';
  return {
    canvas,
    paint(look, pictures) {
      paintCloth(context, look);
      for (const layer of look.prints) paintPrint(context, layer, pictures);
      paintFastenings(context, look);
    },
    dispose() {
      canvas.width = 0;
    },
  };
}
