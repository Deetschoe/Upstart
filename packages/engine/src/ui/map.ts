/**
 * The `M` map — a top-down look at where you are, drawn on a 2D canvas over the game.
 *
 * ## Why a canvas and not a second camera
 *
 * The obvious implementation is an orthographic camera pointed down and rendered to a corner
 * of the screen. It is also the expensive one: a second pass draws the scene again, and the
 * draw-call budget is 150 for the *whole frame*. San Francisco alone is 47 meshes and 1.59 M
 * triangles, so a top-down pass would roughly double the frame's cost to show something that
 * does not need to be 3D at all.
 *
 * A 2D canvas costs one composited layer and no draw calls, and the data is already in
 * memory: the heightfield the character walks on is a grid of heights, which is a bitmap
 * waiting to be looked at, and the tiled city's building footprints are rectangles. So the
 * map reads the same numbers collision reads, and cannot disagree with the world about where
 * a building is.
 *
 * ## Orientation
 *
 * North-up, always. `+z` is South in the engine's ENU frame, so world `+z` is screen-down and
 * world `+x` is screen-right with no flip anywhere — the frame was already in map order. A
 * rotating map would have to be re-rasterised every frame and is harder to read besides.
 *
 * ## Two layers, two rates
 *
 * Terrain goes on the lower canvas and markers on the upper one, projected through the same
 * {@link MapView}, so the two never disagree.
 *
 * A picture of the land is sampled a few milliseconds a frame into bitmaps that are kept: a
 * coarse one of the whole world, and a sharp one of whatever is being looked at. Moving and
 * zooming only draw those bitmaps somewhere else, so the map can be thrown about at 60 fps
 * while the sharp one catches up, and a map left open costs nothing but its markers.
 */

import { isSouth, mapArt } from '../airport/map-art.js';

import { padLabels } from '../input/gamepad.js';
import type { MoveIntent } from '../input/keyboard.js';
import type { Blocker } from '../world/blockers.js';
import { nextPin, paintPins, pointedAt, type MapPin } from './map-pins.js';

export interface MapBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Where a world's numbers come from. Every field is required and nullable rather than
 * optional: a world either has a heightfield or has footprints, and spelling out which one is
 * absent is clearer at the call site than an object whose shape you have to infer.
 */
export interface MapSource {
  /** Identity. A change forces a redraw — this is how `/sf` repaints the map under you. */
  readonly key: string;
  /** Named on the readout line, so two worlds cannot be confused for one another. */
  readonly label: string;
  /**
   * The height that reads as the top of the colour ramp. Not the tallest thing in the world:
   * see {@link mapHeightColour}.
   */
  readonly rampM: number;
  /** The whole world, or `null` to window {@link followM} metres around the player. */
  readonly bounds: MapBounds | null;
  /** Window width in metres, used only when {@link bounds} is `null`. */
  readonly followM: number;
  /** Ground height, sampled per pixel. `null` for a world made of footprints instead. */
  readonly heightAt: ((x: number, z: number) => number) | null;
  /** Building footprints, drawn as rectangles. `null` for a world with a heightfield. */
  readonly boxes: (() => Iterable<Blocker>) | null;
  /** Grid spacing in metres — the tile lattice — or `0` for none. */
  readonly gridM: number;
}

/** Everything that moves. Rebuilt by the runtime each frame into one reused object. */
export interface MapFrame {
  readonly source: MapSource | null;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerZ: number;
  readonly playerHeadingRad: number;
  readonly carX: number;
  readonly carZ: number;
  readonly carHeadingRad: number;
  /** Whether there is a car in this world worth drawing at all. */
  readonly carVisible: boolean;
  /** Where the story wants the player, or `null`. */
  readonly goal: { readonly x: number; readonly z: number } | null;
  /** Places with a name in this world, and the one the player is on his way to. */
  readonly pins: readonly MapPin[];
  readonly waypoint: MapPin | null;
}

export interface MapPanelOptions {
  /** Where the panel mounts. In the runtime this is the renderer's container. */
  readonly mount: HTMLElement;
  /** A pin was chosen: go there, or stop going there. */
  readonly onPin: (pin: MapPin) => void;
}

export interface MapPanel {
  readonly open: boolean;
  /** Called once per frame from the runtime's loop. Reads the `M` edge itself. */
  update(intent: MoveIntent, frame: MapFrame): void;
  dispose(): void;
}

/**
 * The projection: world metres to canvas pixels, uniform in both axes.
 *
 * Uniform is the point. A map stretched to fill a square panel would show a 6.8 km city as
 * wide as it is tall and every distance judged off it would be wrong.
 */
export interface MapView {
  /** Device pixels per metre. */
  readonly scale: number;
  /** World `x` at pixel column 0. */
  readonly originX: number;
  /** World `z` at pixel row 0. */
  readonly originZ: number;
}

/** Below this a world has no meaningful extent and the scale would divide by ~zero. */
const MIN_SPAN_M = 1;

/**
 * Fits `bounds` inside the canvas and centres it, letterboxing whichever axis is slack.
 */
export function mapViewFor(bounds: MapBounds, widthPx: number, heightPx: number): MapView {
  const spanX = Math.max(bounds.maxX - bounds.minX, MIN_SPAN_M);
  const spanZ = Math.max(bounds.maxZ - bounds.minZ, MIN_SPAN_M);
  const scale = Math.min(widthPx / spanX, heightPx / spanZ);
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const centreZ = (bounds.minZ + bounds.maxZ) / 2;
  return {
    scale,
    originX: centreX - widthPx / (2 * scale),
    originZ: centreZ - heightPx / (2 * scale),
  };
}

/** `px` kept `insetPx` inside a canvas `sizePx` across, so what is off the map is on its edge. */
export function clampToEdge(px: number, sizePx: number, insetPx: number): number {
  return Math.min(sizePx - insetPx, Math.max(insetPx, px));
}

/** A square window of `spanM` metres centred on a point. */
export function mapWindowFor(x: number, z: number, spanM: number): MapBounds {
  const half = Math.max(spanM, MIN_SPAN_M) / 2;
  return { minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half };
}

export function mapScreenX(view: MapView, x: number): number {
  return (x - view.originX) * view.scale;
}

/** World `+z` is South and screen-down is South, so this is a scale with no flip in it. */
export function mapScreenY(view: MapView, z: number): number {
  return (z - view.originZ) * view.scale;
}

export function mapWorldX(view: MapView, px: number): number {
  return view.originX + px / view.scale;
}

export function mapWorldZ(view: MapView, py: number): number {
  return view.originZ + py / view.scale;
}

/**
 * The colour ramp, packed `0xRRGGBB`.
 *
 * Stops rather than a gradient formula because the map has to be *read*, not admired: five
 * flat bands put a visible edge at the waterfront and at the top of the hills, and an edge is
 * what tells you where you are. This is the same reason the game has no PBR.
 *
 * `rampM` is deliberately not the tallest thing in the world. In San Francisco that would be
 * a 326 m tower, and ramping to it would flatten every hill in the city into the bottom third
 * of the scale to keep two skyscrapers distinguishable. Ramping to the hills instead lets
 * downtown saturate, which is fine — a white blob where the towers are is a landmark too.
 */
export function mapHeightColour(heightM: number, rampM: number): number {
  const t = Math.min(Math.max(heightM / Math.max(rampM, MIN_SPAN_M), 0), 1);
  for (let index = 1; index < RAMP.length; index += 1) {
    const low = RAMP[index - 1];
    const high = RAMP[index];
    if (low === undefined || high === undefined) {
      continue;
    }
    if (t <= high.at) {
      const span = high.at - low.at;
      return mix(low.colour, high.colour, span === 0 ? 0 : (t - low.at) / span);
    }
  }
  // Unreachable: `t` is clamped into the ramp and the last stop is at 1. The compiler cannot
  // see that a frozen array is non-empty, and this is the honest answer if it ever were.
  return RAMP_TOP.colour;
}

interface RampStop {
  readonly at: number;
  readonly colour: number;
}

/** Hilltops, and the towers that saturate past them. Named so the fallback above can use it. */
const RAMP_TOP: RampStop = Object.freeze({ at: 1, colour: 0xf2e6cf });

const RAMP: readonly RampStop[] = Object.freeze([
  { at: 0, colour: 0x16304a }, // The bay, and everything the model reads as flat zero.
  { at: 0.05, colour: 0x2c5f4f }, // Waterfront and the flats behind it.
  { at: 0.3, colour: 0x6f8f4a }, // The green middle, which is most of the city.
  { at: 0.65, colour: 0xc2a35c }, // Upper slopes.
  RAMP_TOP,
]);

function mix(from: number, to: number, t: number): number {
  const r = Math.round((from >> 16) + ((to >> 16) - (from >> 16)) * t);
  const g = Math.round(((from >> 8) & 0xff) + (((to >> 8) & 0xff) - ((from >> 8) & 0xff)) * t);
  const b = Math.round((from & 0xff) + ((to & 0xff) - (from & 0xff)) * t);
  return (r << 16) | (g << 8) | b;
}

/** CSS pixels. As big as the window allows, short of being the game. */
const MAP_MAX_PX = 620;
const MAP_MIN_PX = 240;
/** What the panel's own frame and text take, and some of the game round it. */
const MAP_MARGIN_PX = 170;

/**
 * Backing-store scale cap.
 *
 * A 3x display would make this 1860 pixels a side and several million heightfield samples, for
 * detail nobody can see on a map of a city.
 */
const MAX_PIXEL_RATIO = 1.5;

/** How often footprints may be redrawn, which arrive over several seconds and move with you. */
const TERRAIN_REDRAW_MS = 500;

/** Sampling the land may take this much of a frame. The game goes on behind the map. */
const SAMPLE_MS = 3;
/** The coarse picture of a whole world, in samples along its longer side. */
const COARSE = 420;
/** How long the window has to hold still before a sharp picture of it is worth starting. */
const SETTLE_MS = 140;

/** Widths the map can show, in metres. The last is the whole peninsula. */
const SPANS_M: readonly number[] = Object.freeze([900, 1800, 3500, 7000, 12_000, 22_000]);
const CITY_STEP = 3;
/** Pan speed, in widths of the map a second. */
const PAN_RATE = 0.7;
const STICK_REST = 0.2;
const PAD_ZOOM_IN = 15;
const PAD_ZOOM_OUT = 14;
const PAD_RECENTRE = 13;
const PAD_NEXT_PIN = 12;
/** A key pressed this recently is the one that opened the map. */
const KEY_OPENED_MS = 250;
const PAD_CHOOSE = 0;

/** Packed, not CSS: `putImageData` overwrites alpha rather than blending, so the off-map
 * pixels have to be written into the bitmap itself instead of showing through it. */
const OFF_MAP = 0x0b0f16;
const GRID_COLOUR = 'rgba(232,237,247,0.10)';
const BOX_EDGE = 'rgba(10,14,22,0.55)';
const PLAYER_COLOUR = '#ffd166';
/** The same amber as the beam over the spot and the arrow that points at it. */
const GOAL_COLOUR = '#ffb347';
const GOAL_MARKER_PX = 6;
const CAR_COLOUR = '#e0574f';
const INK = 'rgba(10,14,22,0.8)';
const ROAD_COLOUR = '#f0c35a';
const SOFT_INK = 'rgba(232,237,247,.82)';
/** Nose up and to the right, beside the three letters. */
const PLANE_OUTLINE =
  'M-13-7.5c1 0 1.5 1 1.5 2v3l5.500 3.500v1.500l-5.500-1.500v3.500l1.700 1.300v1.200l-3.200-.8-3.200.8v-1.200l1.700-1.300v-3.500l-5.500 1.500v-1.500l5.500-3.500v-3c0-1 .5-2 1.500-2z';

/** Marker sizes, CSS pixels — set to be findable at a glance, not to scale. */
const PLAYER_MARKER_PX = 9;
const CAR_MARKER_PX = 6;

const ROOT_STYLE = [
  'position:absolute',
  'top:50%',
  'left:50%',
  'transform:translate(-50%,-50%)',
  'display:none',
  'flex-direction:column',
  'gap:8px',
  'align-items:center',
  'padding:12px',
  'border-radius:12px',
  'background:rgba(10,14,22,0.82)',
  'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.22)',
  'pointer-events:none',
  "font:500 12px/1.4 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
  'color:#e8edf7',
  'user-select:none',
].join(';');

const STACK_STYLE = ['position:relative', 'border-radius:8px', 'overflow:hidden'].join(';');

const LAYER_STYLE = 'position:absolute;inset:0;width:100%;height:100%;display:block';

const READOUT_STYLE = 'display:flex;gap:6px 14px;flex-wrap:wrap;justify-content:center';
const KEY_STYLE =
  'display:inline-block;min-width:20px;padding:0 5px;margin-right:5px;border-radius:5px;background:rgba(232,237,247,.16);font-weight:650;text-align:center';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

/** A picture of part of the world, sampled a few rows at a time and kept. */
interface Picture {
  readonly key: string;
  readonly bounds: MapBounds;
  readonly canvas: HTMLCanvasElement;
  readonly wide: number;
  readonly high: number;
  row: number;
}

export function createMapPanel(options: MapPanelOptions): MapPanel {
  const { mount, onPin } = options;

  const root = element('div', ROOT_STYLE);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Map');
  const stack = element('div', STACK_STYLE);
  const terrainCanvas = element('canvas', LAYER_STYLE);
  const markerCanvas = element('canvas', LAYER_STYLE);
  const readout = element('div', READOUT_STYLE);
  const place = element('span', 'color:#8fbcbb;font-weight:650');
  const coords = element('span', 'font-variant-numeric:tabular-nums');
  const keys = element('div', `${READOUT_STYLE};color:rgba(232,237,247,.84)`);
  readout.append(place, coords);
  stack.append(terrainCanvas, markerCanvas);
  root.append(stack, readout, keys);
  mount.append(root);

  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  let sizePx = 0;

  function fit(): void {
    const css = Math.max(
      MAP_MIN_PX,
      Math.min(MAP_MAX_PX, window.innerWidth - 48, window.innerHeight - MAP_MARGIN_PX),
    );
    stack.style.width = `${css}px`;
    stack.style.height = `${css}px`;
    const next = Math.round(css * ratio);
    if (next === sizePx) return;
    sizePx = next;
    for (const canvas of [terrainCanvas, markerCanvas]) {
      canvas.width = sizePx;
      canvas.height = sizePx;
    }
  }

  // Nullable because `getContext` is: a browser with no 2D canvas cannot run this game at
  // all, but the type says it might and the map is not the place to assert otherwise. With
  // no context the panel opens empty rather than throwing during a frame.
  const terrainCtx = terrainCanvas.getContext('2d');
  const markerCtx = markerCanvas.getContext('2d');

  const plane = new Path2D(PLANE_OUTLINE);

  let open = false;
  let view: MapView | null = null;
  let drawnKey: string | null = null;
  let drawnAtMs = Number.NEGATIVE_INFINITY;
  let dirty = true;

  /** Where the map is looking, once somebody has moved it. `null` keeps the player on it. */
  let looking: { x: number; z: number } | null = null;
  /** Which of `SPANS_M`, once somebody has zoomed. */
  let step: number | null = null;
  let centreX = 0;
  let centreZ = 0;
  let spanM = 0;
  let movedAtMs = 0;
  let lastMs = 0;
  let coarse: Picture | null = null;
  let sharp: Picture | null = null;
  let growing: Picture | null = null;

  const held = new Set<string>();
  let padWas: readonly boolean[] = [];
  let padInHand = false;
  let picked: MapPin | null = null;
  /** What the key line under the map was last written for. */
  let keyedFor = '';
  let shown: MapFrame | null = null;

  // --- Where to look -----------------------------------------------------------------------------

  /** Steps that make sense in this world, whose footprints only reach so far. */
  function lastStep(source: MapSource): number {
    return source.bounds === null ? 1 : SPANS_M.length - 1;
  }

  function wantedSpan(source: MapSource): number {
    if (step !== null) return SPANS_M[Math.min(step, lastStep(source))] ?? source.followM;
    return source.bounds === null ? source.followM : (SPANS_M[CITY_STEP] ?? source.followM);
  }

  function zoomBy(by: number, source: MapSource): void {
    const from =
      step ??
      SPANS_M.reduce(
        (best, each, n) =>
          Math.abs(each - spanM) < Math.abs((SPANS_M[best] ?? 0) - spanM) ? n : best,
        0,
      );
    step = Math.min(lastStep(source), Math.max(0, from + by));
  }

  function aim(source: MapSource, frame: MapFrame): void {
    const span = wantedSpan(source);
    let x = centreX;
    let z = centreZ;
    if (looking !== null) {
      ({ x, z } = looking);
    } else if (source.bounds === null || step !== null || !fitsCity(source, frame)) {
      // Following, but in steps: a window that slides every frame is never sharp.
      const slack = source.bounds === null ? 0 : span * 0.22;
      if (span !== spanM || Math.abs(frame.playerX - x) > slack) x = frame.playerX;
      if (span !== spanM || Math.abs(frame.playerZ - z) > slack) z = frame.playerZ;
    } else {
      // The whole of the city, which is the map this game has always had.
      x = 350;
      z = -540;
    }
    if (source.bounds !== null) {
      const { minX, maxX, minZ, maxZ } = source.bounds;
      x = within(x, minX, maxX, span);
      z = within(z, minZ, maxZ, span);
      if (looking !== null) looking = { x, z };
    }
    if (x === centreX && z === centreZ && span === spanM && view !== null) return;
    centreX = x;
    centreZ = z;
    spanM = span;
    view = mapViewFor(mapWindowFor(x, z, span), sizePx, sizePx);
    movedAtMs = performance.now();
    dirty = true;
  }

  /** Keeps the edge of the world at the edge of the map, or a small world in the middle of it. */
  function within(at: number, min: number, max: number, span: number): number {
    if (max - min <= span) return (min + max) / 2;
    return Math.min(max - span / 2, Math.max(min + span / 2, at));
  }

  function fitsCity(source: MapSource, frame: MapFrame): boolean {
    return source.key === 'sf' && !isSouth(frame.playerZ);
  }

  // --- Pictures of the land ------------------------------------------------------------------------

  function picture(key: string, bounds: MapBounds, samples: number): Picture {
    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    const per = Math.max(spanX, spanZ) / samples;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(spanX / per));
    canvas.height = Math.max(1, Math.round(spanZ / per));
    return { key, bounds, canvas, wide: canvas.width, high: canvas.height, row: 0 };
  }

  /** Samples rows until the time is up. True once the picture is whole. */
  function sample(target: Picture, source: MapSource, untilMs: number): boolean {
    const { heightAt } = source;
    const ctx = target.canvas.getContext('2d');
    if (heightAt === null || ctx === null) return true;
    const { bounds, wide, high } = target;
    const stepX = (bounds.maxX - bounds.minX) / wide;
    const stepZ = (bounds.maxZ - bounds.minZ) / high;
    const world = source.bounds;
    while (target.row < high && performance.now() < untilMs) {
      const rows = Math.min(4, high - target.row);
      const image = ctx.createImageData(wide, rows);
      const pixels = image.data;
      for (let row = 0; row < rows; row += 1) {
        // Pixel centres, not corners: sampling the corner shifts the whole picture half a
        // pixel north-west of the markers drawn on top of it.
        const z = bounds.minZ + (target.row + row + 0.5) * stepZ;
        const inZ = world === null || (z >= world.minZ && z <= world.maxZ);
        // The added land lies low and flat, and would read as water beside the city's hills.
        const lift = source.key === 'sf' && isSouth(z) ? 9 : 0;
        for (let col = 0; col < wide; col += 1) {
          const x = bounds.minX + (col + 0.5) * stepX;
          const inside = inZ && (world === null || (x >= world.minX && x <= world.maxX));
          let colour = OFF_MAP;
          if (inside) {
            const height = heightAt(x, z);
            colour = mapHeightColour(height > -0.3 ? height + lift : 0, source.rampM);
          }
          const index = (row * wide + col) * 4;
          pixels[index] = colour >> 16;
          pixels[index + 1] = (colour >> 8) & 0xff;
          pixels[index + 2] = colour & 0xff;
          pixels[index + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, target.row);
      target.row += rows;
    }
    return target.row >= high;
  }

  function grow(source: MapSource, nowMs: number): void {
    if (source.heightAt === null || source.bounds === null) return;
    const untilMs = nowMs + SAMPLE_MS;
    if (coarse === null || coarse.key !== source.key) {
      coarse = picture(source.key, source.bounds, COARSE);
      sharp = null;
      growing = null;
    }
    const wasRow = coarse.row;
    if (wasRow < coarse.high) {
      sample(coarse, source, untilMs);
      dirty = true;
      return;
    }
    const wants = mapWindowFor(centreX, centreZ, spanM);
    if (nowMs - movedAtMs < SETTLE_MS || (sharp !== null && same(sharp.bounds, wants))) return;
    if (growing === null || !same(growing.bounds, wants)) {
      growing = picture(source.key, wants, sizePx);
    }
    if (sample(growing, source, untilMs)) {
      sharp = growing;
      growing = null;
      dirty = true;
    }
  }

  function same(a: MapBounds, b: MapBounds): boolean {
    return a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;
  }

  function paste(ctx: CanvasRenderingContext2D, from: Picture, projection: MapView): void {
    const { bounds, canvas, row, high } = from;
    if (row === 0) return;
    const left = mapScreenX(projection, bounds.minX);
    const top = mapScreenY(projection, bounds.minZ);
    const wide = (bounds.maxX - bounds.minX) * projection.scale;
    const tall = ((bounds.maxZ - bounds.minZ) * projection.scale * row) / high;
    ctx.drawImage(canvas, 0, 0, canvas.width, row, left, top, wide, tall);
  }

  function drawTerrain(source: MapSource): void {
    if (terrainCtx === null || view === null) {
      return;
    }
    terrainCtx.fillStyle = cssColour(OFF_MAP);
    terrainCtx.fillRect(0, 0, sizePx, sizePx);
    if (coarse?.key === source.key) paste(terrainCtx, coarse, view);
    if (sharp?.key === source.key) paste(terrainCtx, sharp, view);
    if (source.gridM > 0) {
      paintGrid(terrainCtx, source.gridM, view);
    }
    if (source.boxes !== null) {
      paintBoxes(terrainCtx, source, source.boxes(), view);
    }
    if (source.key === 'sf') {
      paintSouth(terrainCtx, view);
    }
  }

  /** The freeway, the runways, and what things are called. */
  function paintSouth(ctx: CanvasRenderingContext2D, projection: MapView): void {
    const { roads, areas, names, airport } = mapArt();
    for (const area of areas) {
      ctx.fillStyle = area.colour;
      ctx.fillRect(
        mapScreenX(projection, area.minX),
        mapScreenY(projection, area.minZ),
        Math.max(ratio, (area.maxX - area.minX) * projection.scale),
        Math.max(ratio, (area.maxZ - area.minZ) * projection.scale),
      );
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const road of roads) {
      ctx.beginPath();
      road.points.forEach((point, n) => {
        const px = mapScreenX(projection, point.x);
        const py = mapScreenY(projection, point.z);
        if (n === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      const wide = Math.max(road.wideM * projection.scale, 2 * ratio);
      ctx.strokeStyle = INK;
      ctx.lineWidth = wide + 2 * ratio;
      ctx.stroke();
      ctx.strokeStyle = ROAD_COLOUR;
      ctx.lineWidth = wide;
      ctx.stroke();
    }
    for (const each of names) {
      if (spanM < each.fromM || spanM > each.toM) continue;
      write(ctx, each.text, projection, each.x, each.z, each.soft === true ? SOFT_INK : '#ffffff');
    }
    paintAirport(ctx, mapScreenX(projection, airport.x), mapScreenY(projection, airport.z));
  }

  function write(
    ctx: CanvasRenderingContext2D,
    text: string,
    projection: MapView,
    x: number,
    z: number,
    colour: string,
  ): void {
    ctx.font = `650 ${String(Math.round(13 * ratio))}px ui-sans-serif,system-ui,sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5 * ratio;
    ctx.strokeStyle = 'rgba(10,14,22,.72)';
    const px = mapScreenX(projection, x);
    const py = mapScreenY(projection, z);
    ctx.strokeText(text, px, py);
    ctx.fillStyle = colour;
    ctx.fillText(text, px, py);
  }

  /** A sign with a plane on it. On the edge, pointing the way, while the airport is off the map. */
  function paintAirport(ctx: CanvasRenderingContext2D, atX: number, atY: number): void {
    const inset = 26 * ratio;
    const px = clampToEdge(atX, sizePx, inset);
    const py = clampToEdge(atY, sizePx, inset);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(ratio, ratio);
    if (px === atX && py === atY) {
      // Held up on a post, so that somebody standing at the doors can be seen under it.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -20, 2, 20);
      ctx.translate(0, -29);
    }
    ctx.beginPath();
    ctx.roundRect(-23, -11, 46, 22, 6);
    ctx.fillStyle = '#12658f';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fill(plane);
    ctx.font = '750 12px ui-sans-serif,system-ui,sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SFO', -4, 0.5);
    ctx.restore();
  }

  function paintGrid(ctx: CanvasRenderingContext2D, gridM: number, projection: MapView): void {
    const stepPx = gridM * projection.scale;
    // A lattice finer than a few pixels is a grey wash, not a grid, and costs a stroke per
    // line to produce it.
    if (stepPx < 6) {
      return;
    }
    ctx.strokeStyle = GRID_COLOUR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const firstX = Math.ceil(mapWorldX(projection, 0) / gridM) * gridM;
    for (let x = firstX; mapScreenX(projection, x) <= sizePx; x += gridM) {
      const px = Math.round(mapScreenX(projection, x)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, sizePx);
    }
    const firstZ = Math.ceil(mapWorldZ(projection, 0) / gridM) * gridM;
    for (let z = firstZ; mapScreenY(projection, z) <= sizePx; z += gridM) {
      const py = Math.round(mapScreenY(projection, z)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(sizePx, py);
    }
    ctx.stroke();
  }

  function paintBoxes(
    ctx: CanvasRenderingContext2D,
    source: MapSource,
    boxes: Iterable<Blocker>,
    projection: MapView,
  ): void {
    ctx.strokeStyle = BOX_EDGE;
    ctx.lineWidth = 1;
    for (const box of boxes) {
      const left = mapScreenX(projection, box.minX);
      const top = mapScreenY(projection, box.minZ);
      // At least a pixel. A 6 m shed at city scale rounds to zero width and disappears, and a
      // map that hides small buildings is lying about the block you are standing on.
      const width = Math.max(mapScreenX(projection, box.maxX) - left, 1);
      const height = Math.max(mapScreenY(projection, box.maxZ) - top, 1);
      ctx.fillStyle = cssColour(mapHeightColour(box.maxY, source.rampM));
      ctx.fillRect(left, top, width, height);
      if (width > 3 && height > 3) {
        ctx.strokeRect(left + 0.5, top + 0.5, width - 1, height - 1);
      }
    }
  }

  function drawMarkers(frame: MapFrame): void {
    if (markerCtx === null || view === null) {
      return;
    }
    markerCtx.clearRect(0, 0, sizePx, sizePx);
    if (frame.carVisible) {
      paintCar(markerCtx, view, frame);
    }
    if (frame.goal !== null) {
      paintGoal(markerCtx, view, frame.goal);
    }
    const { pins, waypoint } = frame;
    paintPins(markerCtx, view, sizePx, ratio, { pins, picked, waypoint });
    paintPlayer(markerCtx, view, frame);
  }

  function paintGoal(
    ctx: CanvasRenderingContext2D,
    projection: MapView,
    goal: { readonly x: number; readonly z: number },
  ): void {
    const radius = GOAL_MARKER_PX * ratio;
    // The ring as well as the dot, or half of it is cut off at the edge.
    const inset = radius * 2.2;
    const px = clampToEdge(mapScreenX(projection, goal.x), sizePx, inset);
    const py = clampToEdge(mapScreenY(projection, goal.z), sizePx, inset);
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = GOAL_COLOUR;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ratio * 2;
    ctx.stroke();
    // The player is an amber-ish arrow; a ring is what makes this one a place. Dark either side,
    // because the buildings are amber as well.
    ctx.beginPath();
    ctx.arc(px, py, radius * 1.7, 0, Math.PI * 2);
    ctx.lineWidth = ratio * 5;
    ctx.stroke();
    ctx.lineWidth = ratio * 2;
    ctx.strokeStyle = GOAL_COLOUR;
    ctx.stroke();
  }

  function paintCar(ctx: CanvasRenderingContext2D, projection: MapView, frame: MapFrame): void {
    const px = mapScreenX(projection, frame.carX);
    const py = mapScreenY(projection, frame.carZ);
    const size = CAR_MARKER_PX * ratio;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-frame.carHeadingRad);
    ctx.fillStyle = CAR_COLOUR;
    ctx.strokeStyle = INK;
    ctx.lineWidth = ratio;
    // Longer than it is wide, and the long axis is the heading: at this size a rectangle is
    // the cheapest way to say which way a car is pointing.
    ctx.fillRect(-size / 2, -size, size, size * 2);
    ctx.strokeRect(-size / 2, -size, size, size * 2);
    ctx.restore();
  }

  function paintPlayer(ctx: CanvasRenderingContext2D, projection: MapView, frame: MapFrame): void {
    const px = mapScreenX(projection, frame.playerX);
    const py = mapScreenY(projection, frame.playerZ);
    const size = PLAYER_MARKER_PX * ratio;
    ctx.save();
    ctx.translate(px, py);
    // Heading zero faces `+z`, which is South and screen-down. Canvas rotation is clockwise
    // from screen-right, so a heading measured anticlockwise from screen-down negates.
    ctx.rotate(-frame.playerHeadingRad);
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(-size * 0.62, -size * 0.7);
    ctx.lineTo(0, -size * 0.3);
    ctx.lineTo(size * 0.62, -size * 0.7);
    ctx.closePath();
    ctx.fillStyle = PLAYER_COLOUR;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = ratio;
    ctx.stroke();
    ctx.restore();
  }

  function updateReadout(source: MapSource, frame: MapFrame): void {
    const text = `x ${Math.round(frame.playerX)} · z ${Math.round(frame.playerZ)} · ${Math.round(frame.playerY)} m`;
    if (place.textContent !== source.label) place.textContent = source.label;
    if (coords.textContent !== text) coords.textContent = text;
  }

  // --- Moving it -----------------------------------------------------------------------------------

  function nameKeys(): void {
    const hint = (key: string, what: string): HTMLElement => {
      const one = element('span', '');
      const cap = element('span', KEY_STYLE);
      cap.textContent = key;
      one.append(cap, what);
      return one;
    };
    const id = [...navigator.getGamepads()].find((pad) => pad?.mapping === 'standard')?.id ?? '';
    const pin = (next: string, choose: string): HTMLElement[] => [
      ...(shown === null || shown.pins.length === 0 ? [] : [hint(next, 'Next café or shop')]),
      ...(picked === null
        ? []
        : [hint(choose, shown?.waypoint?.id === picked.id ? 'Clear marker' : 'Mark the way')]),
    ];
    keys.replaceChildren(
      ...(padInHand
        ? [
            hint('Right stick', 'Move'),
            hint('D-pad left / right', 'Zoom'),
            hint('D-pad down', 'Find me'),
            ...pin('D-pad up', padLabels(id).south),
          ]
        : [
            hint('Arrows', 'Move'),
            hint('- +', 'Zoom'),
            hint('Home', 'Find me'),
            ...pin('N', 'Enter'),
          ]),
    );
  }

  function usePad(inHand: boolean): void {
    if (padInHand === inHand) return;
    padInHand = inHand;
    nameKeys();
  }

  let source: MapSource | null = null;

  function onKey(event: KeyboardEvent): void {
    keyAtMs = performance.now();
    if (!open || source === null || event.metaKey || event.ctrlKey || event.altKey) return;
    // Somebody typing in the chat, or a menu that is up over this, has the keys.
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input,textarea,[role=dialog]') !== null)
      return;
    switch (event.code) {
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowRight':
        held.add(event.code);
        break;
      case 'Equal':
      case 'NumpadAdd':
        zoomBy(-1, source);
        break;
      case 'Minus':
      case 'NumpadSubtract':
        zoomBy(1, source);
        break;
      case 'Home':
        findMe();
        break;
      case 'KeyN':
        goToNext();
        break;
      case 'Enter':
        choose();
        break;
      default:
        return;
    }
    usePad(false);
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function onKeyUp(event: KeyboardEvent): void {
    held.delete(event.code);
  }
  function onWheel(event: WheelEvent): void {
    if (!open || source === null || event.deltaY === 0) return;
    // A menu over the map scrolls its own lists.
    if (event.target instanceof HTMLElement && event.target.closest('[role=dialog]') !== null)
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // A trackpad sends dozens of these for one push.
    const nowMs = performance.now();
    if (nowMs - wheelAtMs < 160) return;
    wheelAtMs = nowMs;
    zoomBy(event.deltaY > 0 ? 1 : -1, source);
  }
  let wheelAtMs = 0;
  let keyAtMs = -Infinity;
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });

  function findMe(): void {
    looking = null;
    step = null;
  }

  function goToNext(): void {
    if (shown === null) return;
    const from = { x: shown.playerX, z: shown.playerZ };
    const pin = nextPin(shown.pins, from, looking === null ? null : picked);
    if (pin === null) return;
    looking = { x: pin.x, z: pin.z };
    step ??= 0;
  }

  function choose(): void {
    if (picked !== null) onPin(picked);
  }

  /** What is in the middle, once somebody has put something there. */
  function pick(frame: MapFrame): void {
    shown = frame;
    const centre = { x: centreX, z: centreZ };
    const perM = view === null ? 0 : view.scale / ratio;
    picked = looking === null ? null : pointedAt(frame.pins, centre, perM);
    const is = `${picked?.id ?? ''} ${frame.waypoint?.id ?? ''} ${String(frame.pins.length)}`;
    if (is !== keyedFor) nameKeys();
    keyedFor = is;
  }

  function steer(from: MapSource, deltaS: number): void {
    let x = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
    let z = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
    for (const pad of navigator.getGamepads()) {
      if (pad?.mapping !== 'standard') continue;
      const stickX = pad.axes[2] ?? 0;
      const stickZ = pad.axes[3] ?? 0;
      if (Math.hypot(stickX, stickZ) > STICK_REST) {
        x += stickX;
        z += stickZ;
        usePad(true);
      }
      const now = [PAD_ZOOM_IN, PAD_ZOOM_OUT, PAD_RECENTRE, PAD_NEXT_PIN, PAD_CHOOSE].map(
        (button) => pad.buttons[button]?.pressed === true,
      );
      const hit = now.map((down, n) => down && padWas[n] !== true);
      if (now.includes(true)) usePad(true);
      padWas = now;
      if (hit[0] === true) zoomBy(-1, from);
      if (hit[1] === true) zoomBy(1, from);
      if (hit[2] === true) findMe();
      if (hit[3] === true) goToNext();
      if (hit[4] === true) choose();
      break;
    }
    if (x === 0 && z === 0) return;
    const far = PAN_RATE * spanM * deltaS;
    looking = { x: centreX + x * far, z: centreZ + z * far };
  }

  function show(): void {
    open = true;
    root.style.display = 'flex';
    fit();
    findMe();
    held.clear();
    view = null;
    dirty = true;
    lastMs = performance.now();
    // Opened with a key, it names keys, even with a controller lying on the desk.
    padInHand =
      performance.now() - keyAtMs > KEY_OPENED_MS &&
      [...navigator.getGamepads()].some((pad) => pad?.mapping === 'standard');
    // Whatever was pressed to get here is not also a press in here.
    padWas = [true, true, true, true, true];
    nameKeys();
  }

  function hide(): void {
    open = false;
    held.clear();
    root.style.display = 'none';
  }

  return {
    get open(): boolean {
      return open;
    },

    update(intent: MoveIntent, frame: MapFrame): void {
      if (intent.edges.map) {
        if (open) {
          hide();
        } else {
          show();
        }
      }
      if (!open) {
        return;
      }
      ({ source } = frame);
      if (source === null) {
        // A world with nothing to draw still says so, rather than showing the last world's
        // picture with this world's player on it.
        place.textContent = 'No map for this world';
        coords.textContent = '';
        view = null;
        terrainCtx?.clearRect(0, 0, sizePx, sizePx);
        markerCtx?.clearRect(0, 0, sizePx, sizePx);
        drawnKey = null;
        return;
      }
      // `performance.now` rather than the runtime's clock: this is a redraw rate, which is
      // wall time, and it must not slow down with the simulation.
      const nowMs = performance.now();
      const deltaS = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      if (source.key !== drawnKey) {
        findMe();
        view = null;
        drawnKey = source.key;
      }
      steer(source, deltaS);
      aim(source, frame);
      pick(frame);
      grow(source, nowMs);
      // Footprints stream in, so a world made of them is stale the moment it is drawn.
      if (dirty || (source.boxes !== null && nowMs - drawnAtMs >= TERRAIN_REDRAW_MS)) {
        drawTerrain(source);
        dirty = false;
        drawnAtMs = nowMs;
      }
      drawMarkers(frame);
      updateReadout(source, frame);
    },

    dispose(): void {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('wheel', onWheel, { capture: true });
      root.remove();
    },
  };
}

function cssColour(packed: number): string {
  return `#${packed.toString(16).padStart(6, '0')}`;
}
