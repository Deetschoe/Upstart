/**
 * The shirt studio: the shirt laid flat, with the pictures on it to push about.
 *
 * The flat view uses the same panels as the shirt's own texture, shape and all, so a picture sits here
 * exactly where it sits on the body beside it. It holds no layers of its own: it reads them,
 * and asks for new ones, which is what makes undo and the live character come for free.
 */

import { Color, SRGBColorSpace } from 'three';

import { PRINT_ASPECT, type PixelRect, type PrintSpot } from '../character/clothes-layout.js';
import {
  MAX_PRINT_LAYERS,
  PRINT_AREAS,
  type PrintArea,
  type PrintLayer,
} from '../character/look.js';
import { touchMode } from '../input/touch-mode.js';
import {
  freshId,
  markChosen,
  section,
  segments,
  slider,
  swatches,
  type Control,
} from './creator-controls.js';
import { MENU_CONFIRM_EVENT, type MenuSticks } from './menu-pad.js';
import { menuButton, menuElement } from './menu-view.js';
import { isStoredPictureId, PictureError, type PictureStore } from './picture-store.js';
import {
  MAX_PRINT_SCALE,
  clampScale,
  contains,
  corners,
  cropTo,
  fillArea,
  fillingScale,
  inFractions,
  inWidths,
  moveTo,
  reorder,
  resizeFrom,
  snapAngle,
  startingScale,
  tidyAngle,
  type Point,
} from './print-geometry.js';
import { STICKERS, stickerById, stickerUrl } from './stickers.js';
import {
  MAX_PRINT_TEXT,
  TEXT_STYLES,
  printTextOf,
  textPictureId,
  tidyPrintText,
  type PrintText,
} from './text-print.js';

const AREA_NAMES: Readonly<Record<PrintArea, string>> = Object.freeze({
  front: 'Front',
  back: 'Back',
  'left-sleeve': 'Left sleeve',
  'right-sleeve': 'Right sleeve',
});

/** Dragging a sticker off its tray says which one with this. */
export const STICKER_DRAG_TYPE = 'application/x-upstart-sticker';

// The flat view is measured in its own widths, down as well as across.
/** How much of the width can be printed on; the rest is shirt around it. */
const PRINT_SHARE = 0.76;
const PRINT_LEFT = (1 - PRINT_SHARE) / 2;
/** Room for the collar, and for a strip of hem. */
const PRINT_TOP = 0.14;
const PRINT_BELOW = 0.08;
const PRINT_HEIGHT = Math.max(...PRINT_AREAS.map((area) => PRINT_SHARE / PRINT_ASPECT[area]));
/** One height for every side, so that the page does not jump between the front and a sleeve. */
const VIEW_HEIGHT = PRINT_TOP + PRINT_HEIGHT + PRINT_BELOW;
/** The chest is well above the middle of the panel, and the chest is where a print goes. */
const CHEST_Y = 0.36;
const HANDLE_PX = 6.5;
/** Bigger than it looks: a finger is not a cursor. */
const HANDLE_REACH_PX = 17;
const TURN_ARM_PX = 28;
const EDGE_PX = 11;
/** A press that moves less than this is a click. */
const CLICK_PX = 3;
const NUDGE = 0.01;
const DEGREE = Math.PI / 180;

const TEXT_COLOURS = Object.freeze([
  '#ffffff',
  '#15181f',
  '#d9573b',
  '#e9b23c',
  '#5ec27a',
  '#3c5fa8',
  '#8a5aa8',
  '#e36f9c',
]);

/** For anyone who wants words but has no keyboard in hand, or no ideas. */
const SLOGANS = Object.freeze([
  'hello world',
  'it compiles',
  'no meetings',
  'sudo coffee',
  'git push --force',
  'pre-revenue',
  'touch grass',
  'fog o’clock',
  'in beta',
  'undefined',
  'ask me about my burn rate',
  'main character',
  'moved fast',
]);

type Grab =
  | { readonly kind: 'move' }
  | { readonly kind: 'corner'; readonly corner: 0 | 1 | 2 | 3 }
  | { readonly kind: 'turn' };

interface Drag {
  readonly grab: Grab;
  readonly pointerId: number;
  /** The layer as it was when it was taken hold of; every move is worked out from here. */
  readonly start: PrintLayer;
  readonly from: Point;
  readonly gesture: string;
  moved: boolean;
}

export interface PrintEditorOptions {
  readonly pictures: PictureStore;
  prints(): readonly PrintLayer[];
  /** @param gesture Changes under one name are one step to undo. */
  setPrints(next: readonly PrintLayer[], gesture?: string): void;
  shirtColour(): string;
  say(message: string, bad?: boolean): void;
  /** The player has gone to another part of the shirt. */
  onArea(area: PrintArea): void;
}

export interface PrintEditor extends Control {
  /** The flat shirt, which takes the keyboard and the sticks while it has the focus. */
  readonly flat: HTMLElement;
  readonly area: PrintArea;
  readonly selected: PrintLayer | null;
  /** Puts a file on the shirt. Says so itself when it cannot. */
  addFile(file: Blob, spot?: PrintSpot | null): Promise<void>;
  addSticker(id: string, spot?: PrintSpot | null): Promise<void>;
  /** The place on the flat shirt under a point on the screen. */
  spotAt(clientX: number, clientY: number): PrintSpot | null;
  /** Takes hold of whatever picture is there. @returns Whether there was one. */
  pick(spot: PrintSpot): boolean;
  /** Moves what {@link pick} took hold of. */
  carry(spot: PrintSpot): void;
  key(event: KeyboardEvent): boolean;
  sticks(sticks: MenuSticks): boolean;
  duplicate(): void;
}

function nameOf(layer: PrintLayer): string {
  const text = printTextOf(layer.imageId);
  if (text !== null) {
    return `“${text.words}”`;
  }
  return stickerById(layer.imageId ?? '')?.label ?? 'Your picture';
}

/** Moved by so many widths of the area, which look the same length down as across. */
function slid(layer: PrintLayer, right: number, down: number): PrintLayer {
  const by = inFractions(layer.area, { x: right, y: down });
  return moveTo(layer, { x: layer.x + by.x, y: layer.y + by.y }, false).layer;
}

function isDark(hex: string): boolean {
  return new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).l < 0.6;
}

export function createPrintEditor(options: PrintEditorOptions): PrintEditor {
  const { pictures, say } = options;
  let area: PrintArea = 'front';
  let selectedId: string | null = null;
  let drag: Drag | null = null;
  let guides = { x: false, y: false };
  let carried: {
    readonly start: PrintLayer;
    readonly from: Point;
    readonly gesture: string;
  } | null = null;
  let gestures = 0;

  const aspectOf = (layer: PrintLayer): number => pictures.aspect(layer.imageId ?? '');
  const here = (): readonly PrintLayer[] => options.prints().filter((layer) => layer.area === area);
  const selected = (): PrintLayer | null => here().find((layer) => layer.id === selectedId) ?? null;

  const replace = (next: PrintLayer, gesture?: string): void => {
    options.setPrints(
      options.prints().map((layer) => (layer.id === next.id ? next : layer)),
      gesture,
    );
  };
  const nextGesture = (name: string): string => {
    gestures += 1;
    return `print-${name}-${String(gestures)}`;
  };

  const goTo = (next: PrintArea): void => {
    if (next !== area) {
      area = next;
      selectedId = here().at(-1)?.id ?? null;
      options.onArea(next);
      sync();
    }
  };

  const select = (id: string | null): void => {
    selectedId = id;
    sync();
  };

  const place = (imageId: string, spot: PrintSpot | null | undefined, name: string): boolean => {
    if (options.prints().length >= MAX_PRINT_LAYERS) {
      say(`That is ${String(MAX_PRINT_LAYERS)} pictures on one shirt. Delete one first.`, true);
      return false;
    }
    const aspect = pictures.aspect(imageId);
    const layer: PrintLayer = {
      id: `layer-${crypto.randomUUID()}`,
      area: spot?.area ?? area,
      kind: 'image',
      imageId,
      x: spot?.x ?? 0.5,
      y: spot?.y ?? (area === 'front' || area === 'back' ? CHEST_Y : 0.5),
      scale: startingScale(aspect, spot?.area ?? area),
      rotationRad: 0,
    };
    const moved = layer.area !== area;
    area = layer.area;
    // Dropped on the figure itself, it is in sight already. Otherwise it may be round the back.
    if (moved || spot === null || spot === undefined) {
      options.onArea(area);
    }
    selectedId = layer.id;
    options.setPrints([...options.prints(), layer]);
    say(`${name} is on the ${AREA_NAMES[area].toLowerCase()}. Drag it to move it.`);
    return true;
  };

  const addFile = async (file: Blob, spot?: PrintSpot | null): Promise<void> => {
    try {
      place(await pictures.add(file), spot, 'Your picture');
    } catch (error: unknown) {
      if (!(error instanceof PictureError)) {
        console.error('A picture could not be added.', error);
      }
      say(error instanceof PictureError ? error.message : 'That picture could not be added.', true);
    }
  };

  const addSticker = async (id: string, spot?: PrintSpot | null): Promise<void> => {
    const sticker = stickerById(id);
    if (sticker !== null) {
      await pictures.load([id]);
      place(id, spot, sticker.label);
    }
  };

  // ---- the flat shirt ------------------------------------------------------

  const flat = menuElement('div', 'gfc-flat');
  flat.tabIndex = 0;
  // Arrow keys mean something of their own here, which is what this role is for.
  flat.setAttribute('role', 'application');
  const help = menuElement('p', 'gfc-note');
  help.id = freshId('help');
  flat.setAttribute('aria-describedby', help.id);
  const byHand = 'Drag to move, corners to resize, the round handle to turn.';
  help.textContent = touchMode().active
    ? byHand
    : `${byHand} Or use the arrow keys, + and −, [ and ], Enter for the next picture and Delete.`;
  const canvas = menuElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  flat.append(canvas);

  flat.style.aspectRatio = String(1 / VIEW_HEIGHT);

  const sizePx = (): number => Math.max(1, flat.clientWidth);
  /** Where the printable panel is, in pixels of the view. */
  const panelPx = (): PixelRect => {
    const across = sizePx();
    const height = PRINT_SHARE / PRINT_ASPECT[area];
    return {
      x: PRINT_LEFT * across,
      y: (PRINT_TOP + (PRINT_HEIGHT - height) / 2) * across,
      width: PRINT_SHARE * across,
      height: height * across,
    };
  };
  /** From fractions of the panel to pixels of the view, and back. */
  const toView = (point: Point): Point => {
    const panel = panelPx();
    return { x: panel.x + point.x * panel.width, y: panel.y + point.y * panel.height };
  };
  const fromEvent = (event: { clientX: number; clientY: number }): Point => {
    const box = flat.getBoundingClientRect();
    const panel = panelPx();
    return {
      x: (event.clientX - box.left - panel.x) / panel.width,
      y: (event.clientY - box.top - panel.y) / panel.height,
    };
  };

  /** Kept in view: a picture bigger than the shirt still needs handles to shrink it by. */
  const reachable = (point: Point): Point => ({
    x: Math.min(sizePx() - EDGE_PX, Math.max(EDGE_PX, point.x)),
    y: Math.min(sizePx() * VIEW_HEIGHT - EDGE_PX, Math.max(EDGE_PX, point.y)),
  });
  const handlesOf = (
    layer: PrintLayer,
  ): { readonly corners: readonly Point[]; readonly top: Point; readonly turn: Point } => {
    const at = corners(layer, aspectOf(layer)).map(toView);
    const [first = { x: 0, y: 0 }, second = first] = at;
    const top = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    return {
      corners: at.map(reachable),
      top,
      turn: reachable({
        x: top.x + Math.sin(layer.rotationRad) * TURN_ARM_PX,
        y: top.y - Math.cos(layer.rotationRad) * TURN_ARM_PX,
      }),
    };
  };

  const topmostAt = (point: Point): PrintLayer | null =>
    [...here()].reverse().find((layer) => contains(layer, aspectOf(layer), point, 0.015)) ?? null;

  const grabAt = (point: Point): { readonly grab: Grab; readonly layer: PrintLayer } | null => {
    const chosen = selected();
    if (chosen !== null) {
      const at = toView(point);
      const near = (handle: Point): boolean =>
        Math.hypot(handle.x - at.x, handle.y - at.y) < HANDLE_REACH_PX;
      const handles = handlesOf(chosen);
      if (near(handles.turn)) {
        return { grab: { kind: 'turn' }, layer: chosen };
      }
      const corner = handles.corners.findIndex(near);
      if (corner === 0 || corner === 1 || corner === 2 || corner === 3) {
        return { grab: { kind: 'corner', corner }, layer: chosen };
      }
      if (contains(chosen, aspectOf(chosen), point)) {
        return { grab: { kind: 'move' }, layer: chosen };
      }
    }
    const layer = topmostAt(point);
    return layer === null ? null : { grab: { kind: 'move' }, layer };
  };

  const cursorFor = (grab: Grab | undefined, layer: PrintLayer | undefined): string => {
    if (grab === undefined || layer === undefined) {
      return 'default';
    }
    if (grab.kind === 'corner') {
      // Which diagonal it pulls along depends on how far the layer has been turned.
      const slant = (grab.corner % 2 === 0 ? 45 : 135) + layer.rotationRad / DEGREE;
      const eighth = ((Math.round(slant / 45) % 4) + 4) % 4;
      return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][eighth] ?? 'nwse-resize';
    }
    return grab.kind === 'turn' ? 'grab' : 'move';
  };

  flat.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    flat.focus({ preventScroll: true });
    const from = fromEvent(event);
    const found = grabAt(from);
    if (found === null) {
      select(null);
      return;
    }
    flat.setPointerCapture(event.pointerId);
    drag = {
      grab: found.grab,
      pointerId: event.pointerId,
      start: found.layer,
      from,
      gesture: nextGesture(found.grab.kind),
      moved: false,
    };
    select(found.layer.id);
  });

  flat.addEventListener('pointermove', (event) => {
    const at = fromEvent(event);
    if (drag === null) {
      const found = grabAt(at);
      flat.style.cursor = cursorFor(found?.grab, found?.layer);
      return;
    }
    if (event.pointerId !== drag.pointerId) {
      return;
    }
    const { grab, start, from, gesture } = drag;
    const moved = { x: at.x - from.x, y: at.y - from.y };
    const panel = panelPx();
    const movedPx = Math.hypot(moved.x * panel.width, moved.y * panel.height);
    if (!drag.moved && movedPx < CLICK_PX) {
      return;
    }
    drag.moved = true;
    if (grab.kind === 'move') {
      const next = moveTo(start, { x: start.x + moved.x, y: start.y + moved.y }, !event.altKey);
      guides = next.snapped;
      replace(next.layer, gesture);
    } else if (grab.kind === 'corner') {
      const aspect = aspectOf(start);
      const corner = corners(start, aspect)[grab.corner];
      const to = { x: corner.x + moved.x, y: corner.y + moved.y };
      replace(resizeFrom(start, aspect, grab.corner, to, event.altKey), gesture);
    } else {
      const angleOf = (point: Point): number => {
        const arm = inWidths(start.area, { x: point.x - start.x, y: point.y - start.y });
        return Math.atan2(arm.y, arm.x);
      };
      const turnedBy = angleOf(at) - angleOf(from);
      replace(
        { ...start, rotationRad: snapAngle(start.rotationRad + turnedBy, event.shiftKey) },
        gesture,
      );
    }
  });

  const letGo = (event: PointerEvent): void => {
    if (drag === null || event.pointerId !== drag.pointerId) {
      return;
    }
    const { moved, grab } = drag;
    drag = null;
    guides = { x: false, y: false };
    if (!moved && grab.kind === 'move') {
      // A plain click picks what is on top, even through the picture that was chosen before.
      selectedId = topmostAt(fromEvent(event))?.id ?? selectedId;
    }
    sync();
  };
  flat.addEventListener('pointerup', letGo);
  flat.addEventListener('pointercancel', letGo);

  const selectNext = (step: 1 | -1): void => {
    const all = here();
    if (all.length > 0) {
      const at = all.findIndex((layer) => layer.id === selectedId);
      const next = all[at < 0 ? 0 : (at + step + all.length) % all.length];
      select(next?.id ?? null);
      if (next !== undefined) {
        say(`${nameOf(next)} selected.`);
      }
    }
  };
  flat.addEventListener(MENU_CONFIRM_EVENT, (event) => {
    event.preventDefault();
    selectNext(1);
  });

  const context = canvas.getContext('2d');

  const paintShirt = (pen: CanvasRenderingContext2D, size: number, high: number): void => {
    const colour = options.shirtColour();
    pen.fillStyle = '#0d121c';
    pen.fillRect(0, 0, size, high);
    pen.fillStyle = colour;
    pen.beginPath();
    const neck = area === 'back' ? 0.045 : 0.115;
    if (area === 'front' || area === 'back') {
      pen.moveTo(size * 0.36, 0);
      pen.quadraticCurveTo(size * 0.5, size * neck * 2, size * 0.64, 0);
      pen.lineTo(size * 0.82, 0);
      pen.lineTo(size, size * 0.075);
      pen.lineTo(size, high);
      pen.lineTo(0, high);
      pen.lineTo(0, size * 0.075);
      pen.lineTo(size * 0.18, 0);
    } else {
      pen.moveTo(size * 0.05, high);
      pen.lineTo(size * 0.02, size * 0.12);
      pen.quadraticCurveTo(size * 0.5, -size * 0.1, size * 0.98, size * 0.12);
      pen.lineTo(size * 0.95, high);
    }
    pen.closePath();
    pen.fill();
    // Seams, in whichever of black and white shows up on this cloth.
    pen.strokeStyle = isDark(colour) ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.2)';
    pen.lineWidth = size * 0.006;
    pen.beginPath();
    if (area === 'front' || area === 'back') {
      pen.moveTo(size * 0.335, 0);
      pen.quadraticCurveTo(size * 0.5, size * (neck * 2 + 0.05), size * 0.665, 0);
    } else {
      pen.moveTo(size * 0.05, high - size * 0.045);
      pen.lineTo(size * 0.95, high - size * 0.045);
    }
    pen.stroke();
  };

  const paintLayer = (pen: CanvasRenderingContext2D, layer: PrintLayer): void => {
    const picture = pictures.source(layer.imageId ?? '');
    const at = toView(layer);
    const width = layer.scale * panelPx().width;
    const height = width / aspectOf(layer);
    pen.save();
    pen.translate(at.x, at.y);
    pen.rotate(layer.rotationRad);
    if (picture === null) {
      pen.strokeStyle = '#8a93a6';
      pen.strokeRect(-width / 2, -height / 2, width, height);
    } else {
      pen.drawImage(picture, -width / 2, -height / 2, width, height);
    }
    pen.restore();
  };

  const paint = (): void => {
    const size = flat.clientWidth;
    if (context === null || size === 0) {
      return;
    }
    const ratio = Math.min(window.devicePixelRatio, 2);
    const high = size * VIEW_HEIGHT;
    const [across, down] = [Math.round(size * ratio), Math.round(high * ratio)];
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.imageSmoothingQuality = 'high';
    paintShirt(context, size, high);
    const panel = panelPx();
    const chosen = selected();
    if (chosen !== null) {
      // What hangs over the edge will not be printed, and should look like it.
      context.globalAlpha = 0.2;
      paintLayer(context, chosen);
      context.globalAlpha = 1;
    }
    context.save();
    context.beginPath();
    context.rect(panel.x, panel.y, panel.width, panel.height);
    context.clip();
    for (const layer of here()) {
      paintLayer(context, layer);
    }
    context.restore();

    context.lineWidth = 1;
    const light = isDark(options.shirtColour());
    context.strokeStyle = light ? 'rgba(255,255,255,.42)' : 'rgba(0,0,0,.42)';
    context.setLineDash([5, 5]);
    context.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.width - 1, panel.height - 1);
    context.setLineDash([]);
    if (here().length === 0) {
      context.fillStyle = light ? 'rgba(255,255,255,.92)' : 'rgba(0,0,0,.82)';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = "600 15px ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";
      const { x, y } = toView({ x: 0.5, y: 0.5 });
      context.fillText('Drop a picture here', x, y - 11);
      context.font = "500 13px ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";
      context.fillText('or paste one', x, y + 11);
    }
    context.strokeStyle = '#ff5fa2';
    context.lineWidth = 1.5;
    const middle = toView({ x: 0.5, y: 0.5 });
    context.beginPath();
    if (guides.x) {
      context.moveTo(middle.x, panel.y);
      context.lineTo(middle.x, panel.y + panel.height);
    }
    if (guides.y) {
      context.moveTo(panel.x, middle.y);
      context.lineTo(panel.x + panel.width, middle.y);
    }
    context.stroke();
    if (chosen !== null) {
      paintHandles(context, chosen);
    }
  };

  const paintHandles = (pen: CanvasRenderingContext2D, layer: PrintLayer): void => {
    const handles = handlesOf(layer);
    const outline = new Path2D();
    corners(layer, aspectOf(layer))
      .map(toView)
      .forEach((point, index) => {
        if (index === 0) outline.moveTo(point.x, point.y);
        else outline.lineTo(point.x, point.y);
      });
    outline.closePath();
    outline.moveTo(handles.top.x, handles.top.y);
    outline.lineTo(handles.turn.x, handles.turn.y);
    // Dark under light, so that it shows on any shirt and any picture.
    pen.strokeStyle = 'rgba(13,17,25,.75)';
    pen.lineWidth = 3.5;
    pen.stroke(outline);
    pen.strokeStyle = '#fff';
    pen.lineWidth = 1.5;
    pen.stroke(outline);
    for (const point of [...handles.corners, handles.turn]) {
      pen.beginPath();
      pen.arc(point.x, point.y, HANDLE_PX, 0, Math.PI * 2);
      pen.fillStyle = point === handles.turn ? '#5ec27a' : '#fff';
      pen.fill();
      pen.strokeStyle = 'rgba(13,17,25,.85)';
      pen.stroke();
    }
  };
  // Its size is not known until it is on the page, and changes with the window.
  new ResizeObserver(paint).observe(flat);

  // ---- what can be done to a layer -----------------------------------------

  const remove = (): void => {
    const layer = selected();
    if (layer === null) {
      return;
    }
    const all = here();
    const at = all.indexOf(layer);
    selectedId = (all[at + 1] ?? all[at - 1])?.id ?? null;
    options.setPrints(options.prints().filter(({ id }) => id !== layer.id));
    say(`${nameOf(layer)} deleted.`);
  };

  const duplicate = (): void => {
    const layer = selected();
    if (layer === null) {
      return;
    }
    if (options.prints().length >= MAX_PRINT_LAYERS) {
      say(`That is ${String(MAX_PRINT_LAYERS)} pictures on one shirt. Delete one first.`, true);
      return;
    }
    const copy = { ...slid(layer, 0.06, 0.06), id: `layer-${crypto.randomUUID()}` };
    selectedId = copy.id;
    options.setPrints([...options.prints(), copy]);
    say(`${nameOf(layer)} copied.`);
  };

  const change = (update: (layer: PrintLayer) => PrintLayer, gesture?: string): void => {
    const layer = selected();
    if (layer !== null) {
      replace(update(layer), gesture);
    }
  };

  const clearBackground = async (): Promise<void> => {
    const layer = selected();
    if (layer?.imageId === undefined) {
      return;
    }
    try {
      const cleared = await pictures.withoutBackground(layer.imageId);
      if (cleared === null) {
        say('That picture has no plain background to clear.', true);
        return;
      }
      const now = options.prints().find(({ id }) => id === layer.id);
      if (now !== undefined) {
        replace({ ...cropTo(now, aspectOf(now), cleared.box), imageId: cleared.id });
        say('Background cleared. Undo brings it back.');
      }
    } catch (error: unknown) {
      say(error instanceof PictureError ? error.message : 'That did not work.', true);
    }
  };

  const action = (label: string, run: () => void, wide = false): HTMLButtonElement =>
    menuButton(label, `gfc-button${wide ? ' gfc-wide' : ''}`, run);

  const chooser = menuElement('input');
  chooser.type = 'file';
  chooser.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
  chooser.multiple = true;
  chooser.hidden = true;
  chooser.addEventListener('change', () => {
    const files = [...(chooser.files ?? [])];
    // Or choosing the same file twice running would not count as a change.
    chooser.value = '';
    void (async () => {
      for (const file of files) {
        await addFile(file);
      }
    })();
  });

  const addText = (): void => {
    const words = SLOGANS[Math.floor(Math.random() * SLOGANS.length)] ?? 'hello world';
    const [style] = TEXT_STYLES;
    if (style === undefined) {
      return;
    }
    const colour = isDark(options.shirtColour()) ? '#ffffff' : '#15181f';
    if (place(textPictureId({ words, style, colour }), null, 'Your text')) {
      wordsField.focus({ preventScroll: true });
      wordsField.select();
      wordsField.scrollIntoView({ block: 'nearest' });
    }
  };

  const forward = action('Forward', () => {
    options.setPrints(reorder(options.prints(), selectedId ?? '', 1));
  });
  forward.title = 'In front of the next one up';
  const backward = action('Backward', () => {
    options.setPrints(reorder(options.prints(), selectedId ?? '', -1));
  });
  backward.title = 'Behind the next one down';
  const clear = action('Clear background', () => void clearBackground(), true);
  clear.title = 'Makes a plain background see-through';
  const needsLayer = [
    action('Centre', () => {
      change((layer) => ({ ...layer, x: 0.5, y: 0.5 }));
    }),
    action('Fill', () => {
      change((layer) => fillArea(layer, aspectOf(layer)));
      const layer = selected();
      if (layer !== null && fillingScale(aspectOf(layer), layer.area) > MAX_PRINT_SCALE) {
        say('That is as big as it goes. It is too long and thin to cover the whole side.');
      }
    }),
    action('Duplicate', duplicate),
    action('Delete', remove),
  ];
  const does = menuElement('div', 'gfc-does');
  does.append(
    action(
      'Choose a picture',
      () => {
        chooser.click();
      },
      true,
    ),
    action('Add text', addText, true),
    ...needsLayer,
    backward,
    forward,
    clear,
    chooser,
  );

  const layerRow = menuElement('div', 'gfc-layers');
  layerRow.setAttribute('role', 'radiogroup');
  layerRow.setAttribute('aria-label', 'Pictures here, back to front');
  const layerButtons = new Map<string, HTMLButtonElement>();

  const drawThumb = (button: HTMLButtonElement, imageId: string): void => {
    const thumb = button.querySelector('canvas');
    const pen = thumb?.getContext('2d') ?? null;
    const picture = pictures.source(imageId);
    if (thumb === null || pen === null) {
      return;
    }
    thumb.width = thumb.height = 88;
    if (picture !== null) {
      const aspect = pictures.aspect(imageId);
      // A line of words shrunk to fit is a grey smear. Its first few letters are not.
      const least = printTextOf(imageId) === null ? 0 : 34;
      const width = Math.max(least * aspect, Math.min(88, 88 * aspect));
      const height = width / aspect;
      pen.drawImage(picture, Math.max(0, (88 - width) / 2), (88 - height) / 2, width, height);
    }
  };

  const syncLayers = (): void => {
    const all = here();
    const hadFocus = layerRow.contains(document.activeElement);
    for (const [id, button] of layerButtons) {
      if (!all.some((layer) => layer.id === id)) {
        button.remove();
        layerButtons.delete(id);
      }
    }
    const buttons = all.map((layer) => {
      let button = layerButtons.get(layer.id);
      if (button === undefined) {
        button = menuButton('', 'gfc-layer', () => {
          select(layer.id);
        });
        button.setAttribute('role', 'radio');
        button.append(menuElement('canvas'));
        layerButtons.set(layer.id, button);
      }
      const imageId = layer.imageId ?? '';
      if (button.dataset['picture'] !== imageId) {
        button.dataset['picture'] = imageId;
        button.setAttribute('aria-label', nameOf(layer));
        button.title = nameOf(layer);
        drawThumb(button, imageId);
      }
      return button;
    });
    if (buttons.some((button, index) => layerRow.children[index] !== button)) {
      layerRow.replaceChildren(...buttons);
    }
    const chosen = all.findIndex((layer) => layer.id === selectedId);
    markChosen(buttons, chosen);
    if (hadFocus && !layerRow.contains(document.activeElement)) {
      (buttons[Math.max(0, chosen)] ?? flat).focus({ preventScroll: true });
    }
  };

  // Each step multiplies the size, so everyday sizes get most of the track and not the first
  // quarter of it.
  const smallest = 0.06;
  const growth = Math.log(MAX_PRINT_SCALE / smallest);
  const size = slider({
    label: 'Size',
    step: 1,
    format: () => `${String(Math.round((selected()?.scale ?? 0.5) * 100))}%`,
    get: () => (Math.log((selected()?.scale ?? 0.5) / smallest) / growth) * 100,
    set: (value) => {
      const scale = clampScale(smallest * Math.exp((value / 100) * growth));
      change((layer) => ({ ...layer, scale }), 'print-size');
    },
  });
  const turn = slider({
    label: 'Turn',
    min: -180,
    max: 180,
    step: 5,
    format: (value) => `${String(value)}°`,
    get: () => (selected()?.rotationRad ?? 0) / DEGREE,
    set: (value) => {
      change((layer) => ({ ...layer, rotationRad: tidyAngle(value * DEGREE) }), 'print-turn');
    },
  });

  // ---- words ---------------------------------------------------------------

  /** Keeps the height of the letters: a longer line should be longer, not smaller. */
  const rewrite = (update: Partial<PrintText>, gesture?: string): void => {
    change((layer) => {
      const text = printTextOf(layer.imageId);
      if (text === null) {
        return layer;
      }
      const imageId = textPictureId({ ...text, ...update });
      const grown = pictures.aspect(imageId) / aspectOf(layer);
      return {
        ...layer,
        imageId,
        scale: clampScale(Math.min(Math.max(0.96, layer.scale), layer.scale * grown)),
      };
    }, gesture);
  };
  const wordsField = menuElement('input', 'gfc-field');
  wordsField.type = 'text';
  wordsField.maxLength = MAX_PRINT_TEXT;
  wordsField.autocomplete = 'off';
  wordsField.setAttribute('aria-label', 'Words on the shirt');
  wordsField.addEventListener('input', () => {
    const words = tidyPrintText(wordsField.value);
    rewrite({ words: words === '' ? ' ' : words }, 'print-words');
  });
  wordsField.addEventListener('change', () => {
    if (wordsField.value.trim() === '') {
      remove();
    }
  });
  const another = menuButton('Surprise me', 'gfc-button', () => {
    const others = SLOGANS.filter((words) => words !== wordsField.value);
    rewrite({ words: others[Math.floor(Math.random() * others.length)] ?? 'hello world' });
  });
  const wordsRow = menuElement('div', 'gfc-row');
  wordsRow.append(wordsField, another);
  const fonts = menuElement('div', 'gfc-fonts');
  fonts.setAttribute('role', 'radiogroup');
  fonts.setAttribute('aria-label', 'Lettering');
  const fontButtons = TEXT_STYLES.map((style) => {
    const button = menuButton(style.label, 'gfc-font', () => {
      rewrite({ style });
    });
    button.style.font = `${style.weight} 16px/22px ${style.font}`;
    button.setAttribute('role', 'radio');
    return button;
  });
  fonts.append(...fontButtons);
  const colours = swatches({
    label: 'Text colour',
    colours: TEXT_COLOURS,
    get: () => printTextOf(selected()?.imageId)?.colour ?? '#ffffff',
    set: (colour, dragging) => {
      rewrite({ colour }, dragging ? 'print-text-colour' : undefined);
    },
  });
  const wordsPart = section('Text', wordsRow, fonts, colours.node);

  // ---- stickers ------------------------------------------------------------

  const tray = menuElement('div', 'gfc-stickers');
  for (const sticker of STICKERS) {
    const button = menuButton('', 'gfc-sticker', () => void addSticker(sticker.id));
    button.setAttribute('aria-label', sticker.label);
    button.title = sticker.label;
    button.draggable = true;
    button.addEventListener('dragstart', (event) => {
      event.dataTransfer?.setData(STICKER_DRAG_TYPE, sticker.id);
    });
    const image = menuElement('img');
    image.alt = '';
    image.src = stickerUrl(sticker);
    button.append(image);
    tray.append(button);
  }

  // ---- the page ------------------------------------------------------------

  const where = segments<PrintArea>({
    label: 'Part of the shirt',
    options: PRINT_AREAS,
    names: AREA_NAMES,
    get: () => area,
    set: goTo,
  });
  const shirt = menuElement('div', 'gfc-shirt');
  shirt.append(flat, does);
  const layerPart = section('On this side', layerRow, size.node, turn.node);
  const keeps = menuElement(
    'p',
    'gfc-note',
    pictures.lasting
      ? 'Your pictures stay in this browser. They are never uploaded.'
      : 'Your pictures are never uploaded. This window is private, so they go when it closes.',
  );
  const top = menuElement('section', 'gfc-section');
  top.append(where.node, shirt, keeps);
  keeps.style.marginTop = '10px';
  const node = menuElement('div');
  const helpPart = section('Moving things about', help);
  node.append(top, wordsPart, layerPart, section('Stickers', tray), helpPart);

  function sync(): void {
    const all = here();
    if (!all.some(({ id }) => id === selectedId)) {
      // Undo can take away the very layer that was chosen.
      selectedId = null;
    }
    const layer = selected();
    where.sync();
    syncLayers();
    size.sync();
    turn.sync();
    layerPart.hidden = all.length === 0;
    for (const part of [size.node, turn.node]) {
      part.style.display = layer === null ? 'none' : '';
    }
    const focusedAction = document.activeElement;
    for (const button of needsLayer) {
      button.disabled = layer === null;
    }
    const at = layer === null ? -1 : all.indexOf(layer);
    backward.disabled = at <= 0;
    forward.disabled = at < 0 || at === all.length - 1;
    clear.disabled = layer?.imageId === undefined || !isStoredPictureId(layer.imageId);
    // A button that turns itself off drops the focus, and a controller with it.
    if (focusedAction instanceof HTMLButtonElement && focusedAction.disabled) {
      flat.focus({ preventScroll: true });
    }
    const text = printTextOf(layer?.imageId);
    wordsPart.hidden = text === null;
    if (text !== null) {
      if (document.activeElement !== wordsField || wordsField.value.trim() !== text.words.trim()) {
        wordsField.value = text.words.trim() === '' ? '' : text.words;
      }
      markChosen(
        fontButtons,
        TEXT_STYLES.findIndex((style) => style.id === text.style.id),
      );
      colours.sync();
    }
    flat.setAttribute(
      'aria-label',
      `Shirt, ${AREA_NAMES[area].toLowerCase()}. ${
        layer === null
          ? `${String(all.length)} pictures, none selected`
          : `${nameOf(layer)} selected`
      }`,
    );
    paint();
  }

  return {
    node,
    flat,
    sync,
    get area(): PrintArea {
      return area;
    },
    get selected(): PrintLayer | null {
      return selected();
    },
    addFile,
    addSticker,

    spotAt(clientX, clientY): PrintSpot | null {
      const box = flat.getBoundingClientRect();
      if (
        clientX < box.left ||
        clientX > box.right ||
        clientY < box.top ||
        clientY > box.bottom ||
        box.width === 0
      ) {
        return null;
      }
      const at = fromEvent({ clientX, clientY });
      const inside = (value: number): number => Math.min(1, Math.max(0, value));
      return { area, x: inside(at.x), y: inside(at.y) };
    },

    pick(spot): boolean {
      const layer = [...options.prints()]
        .reverse()
        .find((each) => each.area === spot.area && contains(each, aspectOf(each), spot, 0.02));
      if (layer === undefined) {
        carried = null;
        return false;
      }
      area = spot.area;
      carried = { start: layer, from: spot, gesture: nextGesture('carry') };
      select(layer.id);
      return true;
    },

    carry(spot): void {
      if (carried !== null && spot.area === carried.start.area) {
        const { start, from, gesture } = carried;
        const to = { x: start.x + spot.x - from.x, y: start.y + spot.y - from.y };
        replace(moveTo(start, to, false).layer, gesture);
      }
    },

    key(event): boolean {
      const onFlat = document.activeElement === flat;
      if (!onFlat && !layerRow.contains(document.activeElement)) {
        return false;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        remove();
        return true;
      }
      const layer = selected();
      if (!onFlat) {
        return false;
      }
      if (event.key === 'Enter' && !event.repeat) {
        selectNext(event.shiftKey ? -1 : 1);
        return true;
      }
      if (layer === null) {
        return false;
      }
      const far = event.shiftKey ? NUDGE * 5 : NUDGE;
      const slide = (x: number, y: number): true => {
        replace(slid(layer, x, y), 'print-nudge');
        return true;
      };
      const grow = (by: number): true => {
        replace({ ...layer, scale: clampScale(layer.scale * by) }, 'print-grow');
        return true;
      };
      const spin = (by: number): true => {
        const angle = tidyAngle(layer.rotationRad + by * (event.shiftKey ? 15 : 5) * DEGREE);
        replace({ ...layer, rotationRad: angle }, 'print-spin');
        return true;
      };
      switch (event.key) {
        case 'ArrowLeft':
          return slide(-far, 0);
        case 'ArrowRight':
          return slide(far, 0);
        case 'ArrowUp':
          return slide(0, -far);
        case 'ArrowDown':
          return slide(0, far);
        case '+':
        case '=':
          return grow(1.05);
        case '-':
        case '_':
          return grow(1 / 1.05);
        case '[':
        case '{':
          return spin(-1);
        case ']':
        case '}':
          return spin(1);
        default:
          return false;
      }
    },

    sticks({ left, right, leftTrigger, rightTrigger, deltaS }): boolean {
      const layer = selected();
      if (document.activeElement !== flat || layer === null) {
        return false;
      }
      const moved = slid(layer, left.x * deltaS * 0.55, left.y * deltaS * 0.55);
      replace(
        {
          ...moved,
          rotationRad: tidyAngle(layer.rotationRad + right.x * deltaS * 2.2),
          scale: clampScale(layer.scale * Math.exp((rightTrigger - leftTrigger) * deltaS * 1.3)),
        },
        'print-sticks',
      );
      return true;
    },

    duplicate,
  };
}
