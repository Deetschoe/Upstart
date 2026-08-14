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
 * Terrain goes on the lower canvas and markers on the upper one. Sampling 130,000 pixels of
 * heightfield is about a millisecond; doing it 60 times a second to move a triangle three
 * pixels would be a sixteenth of the frame budget spent on redrawing an unchanged picture. So
 * terrain is throttled and markers are not, and the two never fight because the marker layer
 * projects through the same {@link MapView} the terrain was drawn with.
 */

import type { MoveIntent } from '../input/keyboard.js';
import type { Blocker } from '../world/blockers.js';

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
}

export interface MapPanelOptions {
  /** Where the panel mounts. In the runtime this is the renderer's container. */
  readonly mount: HTMLElement;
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

/** CSS pixels. Big enough to find a street on, small enough not to be the game. */
const MAP_SIZE_PX = 360;

/**
 * Backing-store scale cap.
 *
 * A 3x display would make this a 1080² buffer and a million heightfield samples per redraw,
 * for detail nobody can see on a map of a city. 2 is retina-sharp and a quarter of the work.
 */
const MAX_PIXEL_RATIO = 2;

/**
 * How often the terrain layer may be rebuilt while the map is open.
 *
 * It exists for the two worlds that change under the map: the streamed city, whose footprints
 * arrive over several seconds, and the follow window, which has to keep up with a player who
 * is flying. Twice a second is below the rate either changes usefully, and is 2% of a frame.
 */
const TERRAIN_REDRAW_MS = 500;

/** Packed, not CSS: `putImageData` overwrites alpha rather than blending, so the off-map
 * pixels have to be written into the bitmap itself instead of showing through it. */
const OFF_MAP = 0x0b0f16;
const GRID_COLOUR = 'rgba(232,237,247,0.10)';
const BOX_EDGE = 'rgba(10,14,22,0.55)';
const PLAYER_COLOUR = '#ffd166';
const CAR_COLOUR = '#e0574f';
const INK = 'rgba(10,14,22,0.8)';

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

const STACK_STYLE = [
  'position:relative',
  `width:${MAP_SIZE_PX}px`,
  `height:${MAP_SIZE_PX}px`,
  'border-radius:8px',
  'overflow:hidden',
].join(';');

const LAYER_STYLE = [
  'position:absolute',
  'inset:0',
  `width:${MAP_SIZE_PX}px`,
  `height:${MAP_SIZE_PX}px`,
  'display:block',
].join(';');

const READOUT_STYLE = ['display:flex', 'gap:14px', 'letter-spacing:0.02em'].join(';');

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

export function createMapPanel(options: MapPanelOptions): MapPanel {
  const { mount } = options;

  const root = element('div', ROOT_STYLE);
  const stack = element('div', STACK_STYLE);
  const terrainCanvas = element('canvas', LAYER_STYLE);
  const markerCanvas = element('canvas', LAYER_STYLE);
  const readout = element('div', READOUT_STYLE);
  const place = element('span', 'color:#8fbcbb');
  const coords = element('span', '');
  readout.append(place, coords);
  stack.append(terrainCanvas, markerCanvas);
  root.append(stack, readout);
  mount.append(root);

  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const sizePx = Math.round(MAP_SIZE_PX * ratio);
  for (const canvas of [terrainCanvas, markerCanvas]) {
    canvas.width = sizePx;
    canvas.height = sizePx;
  }

  // Nullable because `getContext` is: a browser with no 2D canvas cannot run this game at
  // all, but the type says it might and the map is not the place to assert otherwise. With
  // no context the panel opens empty rather than throwing during a frame.
  const terrainCtx = terrainCanvas.getContext('2d');
  const markerCtx = markerCanvas.getContext('2d');

  let open = false;
  let view: MapView | null = null;
  let drawnKey: string | null = null;
  let drawnAtMs = Number.NEGATIVE_INFINITY;

  function drawTerrain(source: MapSource, frame: MapFrame): void {
    if (terrainCtx === null) {
      return;
    }
    const bounds = source.bounds ?? mapWindowFor(frame.playerX, frame.playerZ, source.followM);
    view = mapViewFor(bounds, sizePx, sizePx);
    terrainCtx.fillStyle = cssColour(OFF_MAP);
    terrainCtx.fillRect(0, 0, sizePx, sizePx);

    if (source.heightAt !== null) {
      paintField(terrainCtx, source, source.heightAt, view);
    }
    if (source.gridM > 0) {
      paintGrid(terrainCtx, source.gridM, view);
    }
    if (source.boxes !== null) {
      paintBoxes(terrainCtx, source, source.boxes(), view);
    }
  }

  function paintField(
    ctx: CanvasRenderingContext2D,
    source: MapSource,
    heightAt: (x: number, z: number) => number,
    projection: MapView,
  ): void {
    const image = ctx.createImageData(sizePx, sizePx);
    const pixels = image.data;
    const bounds = source.bounds;
    for (let row = 0; row < sizePx; row += 1) {
      // Pixel centres, not corners: sampling the corner shifts the whole picture half a
      // pixel north-west of the markers drawn on top of it.
      const worldZ = mapWorldZ(projection, row + 0.5);
      const inZ = bounds === null || (worldZ >= bounds.minZ && worldZ <= bounds.maxZ);
      for (let col = 0; col < sizePx; col += 1) {
        const index = (row * sizePx + col) * 4;
        const worldX = mapWorldX(projection, col + 0.5);
        const inside = inZ && (bounds === null || (worldX >= bounds.minX && worldX <= bounds.maxX));
        const colour = inside ? mapHeightColour(heightAt(worldX, worldZ), source.rampM) : OFF_MAP;
        pixels[index] = colour >> 16;
        pixels[index + 1] = (colour >> 8) & 0xff;
        pixels[index + 2] = colour & 0xff;
        pixels[index + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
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
    paintPlayer(markerCtx, view, frame);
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
    place.textContent = source.label;
    coords.textContent = `x ${Math.round(frame.playerX)} · z ${Math.round(frame.playerZ)} · ${Math.round(frame.playerY)} m`;
  }

  function show(): void {
    open = true;
    root.style.display = 'flex';
    drawnKey = null; // Forces a redraw on the frame it opens, whatever the throttle says.
  }

  function hide(): void {
    open = false;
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
      const { source } = frame;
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
      // A fixed-bounds heightfield world is the same picture for ever, so it is drawn once.
      // Everything else — streamed footprints, a window that follows the player — is stale
      // the moment it is drawn and is rebuilt on the throttle.
      const streams = source.boxes !== null || source.bounds === null;
      if (source.key !== drawnKey || (streams && nowMs - drawnAtMs >= TERRAIN_REDRAW_MS)) {
        drawTerrain(source, frame);
        drawnKey = source.key;
        drawnAtMs = nowMs;
      }
      drawMarkers(frame);
      updateReadout(source, frame);
    },

    dispose(): void {
      root.remove();
    },
  };
}

function cssColour(packed: number): string {
  return `#${packed.toString(16).padStart(6, '0')}`;
}
