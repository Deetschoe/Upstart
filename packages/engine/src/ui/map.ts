/**
 * The `M` map: a top-down look at where you are, drawn on 2D canvases over the game.
 *
 * ## Two canvases, one projection
 *
 * The land goes on the lower canvas and the signs on the upper one, through the same
 * {@link MapView}, so the two never disagree. Each is drawn again only when something on it has
 * changed: a map left open costs nothing.
 *
 * ## Moved by any hand
 *
 * Dragged and pressed with a mouse, pinched with fingers, or moved with keys or a stick, where the
 * place in the middle is the one that is meant. A pointer that rests at the edge moves it too, so
 * that a mouse needs no button for it. A press shows what is there and what can be done
 * about it. Whether somebody may simply *be* there is the game's business, told every frame.
 */

import { BARE_SPOT, placeOf, type SavedPlaces } from '../gameplay/saved-places.js';
import { uiSound } from '../audio/ui-sound.js';
import type { MoveIntent } from '../input/keyboard.js';
import { reachableNear } from '../bay/round-land.js';
import { namesWithRoom } from '../bay/round-names.js';
import { stopAt, stopBoxes, stopPin } from '../bay/transit.js';
import type { PlaceFinder, PlaceHit } from '../world/place-search.js';
import { ALL_PARKS } from '../outer/parks.js';
import { createMapBar } from './map-bar.js';
import { createMapCard, kindOf } from './map-card.js';
import {
  countPins,
  filterPins,
  flipGroup,
  flipType,
  groupName,
  groupsHere,
  NO_FILTER,
  readFilter,
  stepFilter,
  writeFilter,
  type MapFilter,
  type MapGroup,
} from './map-filter.js';
import { groupingScale, groupPins, placesIn, type PinGroup } from './map-groups.js';
import { createMapHand, edgePush, SAME_SPOT_PX } from './map-hand.js';
import { createMapKeys, type MapAction, type MapInput } from './map-keys.js';
import {
  createMapLand,
  landNames,
  type MapCanvas,
  type MapLand,
  type MapSource,
} from './map-land.js';
import { addMapStyle, make } from './map-look.js';
import { createMapSearch } from './map-search.js';
import {
  nextPin,
  paintCar,
  paintGoal,
  boxAround,
  coveredBy,
  coveredKey,
  paintPins,
  paintPlayer,
  paintRoute,
  pointedAt,
  signAt,
  type Box,
  type MapPin,
  type Sign,
} from './map-pins.js';
import { isSmallMap, PLAYER_PX, SMALL_APART_PX } from './map-room.js';
import {
  glide,
  isInRing,
  keepInside,
  mapScreenX,
  mapScreenY,
  mapViewFor,
  wideEnough,
  windowOf,
  zoomAbout,
  type MapBounds,
  type MapLimits,
  type MapLook,
  type MapView,
} from './map-view.js';
import { keyPicture } from './key-picture.js';

export { mapHeightColour, type MapSource } from './map-land.js';
export {
  clampToEdge,
  mapScreenX,
  mapScreenY,
  mapViewFor,
  mapWindowFor,
  mapWorldX,
  mapWorldZ,
  type MapBounds,
  type MapView,
} from './map-view.js';

/** Everything that moves. Rebuilt by the runtime each frame into one reused object. */
export interface MapFrame {
  readonly source: MapSource | null;
  readonly playerX: number;
  readonly playerZ: number;
  readonly playerHeadingRad: number;
  readonly carX: number;
  readonly carZ: number;
  readonly carHeadingRad: number;
  /** Whether there is a car in this world worth drawing at all. */
  readonly carVisible: boolean;
  /** Where the story wants the player, or `null`. */
  readonly goal: { readonly x: number; readonly z: number } | null;
  /** Places with a name in this world. The same array until something in it changes. */
  readonly pins: readonly MapPin[];
  /** The one the player is on his way to. */
  readonly waypoint: MapPin | null;
  /** The way there along the streets, as `x, z, x, z`. A new list whenever it changes. */
  readonly route?: ArrayLike<number> | null;
  /** Whether a place can be gone to by pointing at it. */
  readonly canGo: boolean;
  /** The triggers of a controller are pedals just now. */
  readonly isDriving: boolean;
}

export interface MapPanelOptions {
  /** Where the panel mounts. In the runtime this is the renderer's container. */
  readonly mount: HTMLElement;
  /** Lent to whoever else draws this city while the panel is shut. */
  readonly land?: MapLand;
  /** A place was marked: go there, or stop going there. */
  readonly onPin: (pin: MapPin) => void;
  /** Be there now. Only asked for while {@link MapFrame.canGo}. */
  readonly onGo: (pin: MapPin) => void;
  /** What the field on the map looks in. Without one there is no field. */
  readonly finder?: PlaceFinder;
  /** Where the player keeps what is theirs. Without it nothing can be given a star. */
  readonly saved?: SavedPlaces;
  /** Something small happened that has a small sound. */
  readonly onSound?: (sound: MapSound) => void;
}

export type MapSound = 'move' | 'confirm' | 'back' | 'save';

export interface MapPanel {
  readonly open: boolean;
  /** Called once per frame from the runtime's loop. Reads the `M` edge itself. */
  update(intent: MoveIntent, frame: MapFrame): void;
  close(): void;
  dispose(): void;
}

/**
 * Backing-store scale cap. A 3x display would mean several million heights, for detail nobody can
 * see on a map of a city.
 */
const MAX_PIXEL_RATIO = 1.5;
/** How often footprints may be redrawn, which arrive over several seconds and move with you. */
const BOXES_REDRAW_MS = 500;

const NOTCHES_AN_OCTAVE = 2;
const NEAREST_SPAN_M = 300;
const OPENING_SPAN_M = 3000;
/** One press of a button or a key. */
const ZOOM_STEP = 1.6;
/** A trigger held down, in doublings a second. */
const ZOOM_RATE = 2;
/** Pan speed, in widths of the map a second. */
const PAN_RATE = 0.7;
/** How quickly the map gets to where it was sent, per second. */
const GLIDE_RATE = 16;
/** While the player is walking, the map follows him in steps of this much of its width. */
const FOLLOW_SLACK = 0.2;
/**
 * How much of a frame may go into sampling the land: a part of whatever the frame took, so that a
 * slow machine is not also a slow map, and never enough to make a long frame of a short one.
 */
const SAMPLE_PART = 0.22;
const SAMPLE_MIN_MS = 3;
const SAMPLE_MAX_MS = 8;
/** A finger's width, and a mouse needs no more. */
const REACH_PX = 19;
/** A pointer that only crosses the edge, on its way to a button or out, moves nothing. */
const EDGE_REST_MS = 170;
/** How close to look at something that was searched for. */
const FOUND_SPAN_M = 620;

/** Nothing but a place on the ground. A stop of the train is one with something to say. */
const isBare = (pin: MapPin): boolean => pin.kind === 'spot' && pin.transit === undefined;

export function createMapPanel(options: MapPanelOptions): MapPanel {
  const { mount, onPin, onGo, finder, saved, onSound } = options;

  addMapStyle();
  /** Round the map there is still some game to be seen, and a press on it is "enough of this". */
  const back = make('div', 'upm-back');
  const root = make('div', 'upm');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Map');
  const landCanvas = make('canvas');
  const signCanvas = make('canvas');
  const middle = make('div', 'upm-middle');
  const tip = make('div', 'upm-tip');
  const keyLine = make('div', 'upm-keys');
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const land = options.land ?? createMapLand();

  let open = false;
  let isResized = true;
  let notchHeard = 0;
  /** CSS pixels. */
  let wide = 1;
  let high = 1;
  let landOn: MapCanvas | null = null;
  let signsOn: MapCanvas | null = null;

  let frame: MapFrame | null = null;
  let source: MapSource | null = null;
  let key: string | null = null;
  let look: MapLook = { x: 0, z: 0, spanM: OPENING_SPAN_M };
  /** Where it is on its way to. */
  let wants: MapLook = look;
  let view: MapView = mapViewFor(windowOf(look, 1), 1, 1);
  /** Until somebody moves the map, the player is in the middle of it. */
  let isFollowing = true;
  let movedAtMs = 0;
  let lastMs = 0;
  let isLandDirty = true;
  let covered: readonly MapBounds[] = [];
  let coveredFor = '';
  /** Canvas pixels: what the buttons cover, until they change, and with it whatever else stays. */
  let buttons: readonly Box[] | null = null;
  let firm: readonly Box[] | undefined;
  /** The map comes up in one frame and its signs in the next, which nobody can see. */
  let isFirstFrame = true;
  let landAtMs = -Infinity;

  let filter: MapFilter = readFilter(localStorage);
  let hand: MapInput = 'mouse';
  let chosen: MapPin | null = null;
  /** What the search went to: it stays chosen, whatever is in hand, until the map is moved. */
  let found: MapPin | null = null;
  /** Since when the pointer has been at the edge, or `null`. */
  let edgeAtMs: number | null = null;
  let pointer: { readonly x: number; readonly y: number } | null = null;
  let hovered: Sign | null = null;
  /** Where he was going before the last press, for the press that turns out to be the first of two. */
  let before: MapPin | null = null;
  /** And what that press marked, since a quick second one can come before the next frame. */
  let marked: MapPin | null = null;
  let visible: readonly MapPin[] = [];
  /** The filters in this world, in the order of their buttons. */
  let numbered: readonly MapGroup[] = [];
  let groups: readonly PinGroup[] = [];
  let signs: readonly Sign[] = [];
  let groupedFor: readonly unknown[] = [];
  let paintedFor = '';
  let lineFor = '';

  // --- Where to look -----------------------------------------------------------------------------

  function limits(): MapLimits {
    const bounds = source?.around ?? source?.bounds ?? null;
    return {
      bounds,
      minSpanM: NEAREST_SPAN_M,
      maxSpanM:
        bounds === null
          ? (source?.followM ?? OPENING_SPAN_M) * 3
          : Math.max(bounds.maxX - bounds.minX, ((bounds.maxZ - bounds.minZ) * wide) / high),
    };
  }

  function send(to: MapLook): void {
    wants = keepInside(to, limits(), wide / high, hand !== 'mouse');
  }

  /** Straight there: a map under a finger must not swim after it. */
  function jump(to: MapLook): void {
    send(to);
    look = wants;
  }

  const placeAt = (px: number, py: number, on: MapLook): { x: number; z: number } => ({
    x: on.x + ((px - wide / 2) * on.spanM) / wide,
    z: on.z + ((py - high / 2) * on.spanM) / wide,
  });

  function zoomBy(factor: number, px = wide / 2, py = high / 2, isDirect = false): void {
    // Closer to the player stays closer to the player. Anything else is a place somebody chose.
    if (px !== wide / 2 || py !== high / 2) isFollowing = false;
    const to = zoomAbout(wants, factor, placeAt(px, py, wants), limits());
    if (isDirect) jump(to);
    else send(to);
    // However it is turned, by a wheel, two fingers or a button, it clicks at the same places.
    const notch = Math.round(Math.log2(wants.spanM) * NOTCHES_AN_OCTAVE);
    if (notch !== notchHeard) uiSound.play('mapNotch');
    notchHeard = notch;
  }

  function findMe(): void {
    if (frame === null) return;
    isFollowing = true;
    send({ x: frame.playerX, z: frame.playerZ, spanM: Math.min(wants.spanM, OPENING_SPAN_M) });
  }

  // --- What is there -----------------------------------------------------------------------------

  function spotAt(atX: number, atZ: number): MapPin {
    // Land that is only drawn has no streets: whoever wants to go there is taken to its edge.
    const { x, z } = source?.around ? reachableNear(atX, atZ) : { x: atX, z: atZ };
    const park =
      source?.key === 'sf'
        ? ALL_PARKS.find(({ outlines }) => outlines.some((ring) => isInRing(ring, x, z)))
        : undefined;
    const id = `spot ${x.toFixed(1)} ${z.toFixed(1)}`;
    return { id, name: park?.name ?? BARE_SPOT, kind: 'spot', x, z };
  }

  /** What is meant while nothing is pointed at: whatever is in the middle. */
  function meant(): MapPin {
    if (chosen !== null && (hand === 'mouse' || !isBare(chosen) || chosen === found)) {
      return chosen;
    }
    return spotAt(wants.x, wants.z);
  }

  /** The stop of the train at a point of the map, in CSS pixels. */
  function trainAt(px: number, py: number): MapPin | null {
    if (!source?.around) return null;
    const stop = stopAt(view, look.spanM, px * ratio, py * ratio, ratio);
    return stop === null ? null : stopPin(stop);
  }

  function mark(pin: MapPin): void {
    if (pin.transit === 'soon') {
      onSound?.('back');
      return;
    }
    onPin(pin);
  }

  function star(): void {
    if (saved === undefined || chosen === null || chosen.transit === 'soon') return;
    onSound?.(saved.toggleStar(placeOf(chosen)) ? 'save' : 'back');
  }

  function live(): void {
    if (saved === undefined || chosen === null || chosen.transit === 'soon') return;
    const isIt = saved.isHome(chosen.id);
    // The home everybody has is given up by choosing another.
    if (isIt && !saved.isHomeChosen) return;
    saved.setHome(isIt ? null : placeOf(chosen));
    onSound?.(isIt ? 'back' : 'save');
  }

  function openSearch(isTyping: boolean): void {
    if (search === null || finder === undefined || search.isOpen) return;
    chosen = found = null;
    search.open(isTyping);
    onSound?.('confirm');
    // The streets of the city are fetched the first time somebody looks for one.
    void finder.open().then(() => {
      search.refresh();
    });
  }

  function goSee({ pin }: PlaceHit): void {
    finder?.picked(pin);
    onSound?.('confirm');
    // What was looked for is not to be hidden by what was filtered for before.
    if (pin.kind !== 'spot' && !visible.some(({ id }) => id === pin.id)) setFilter(NO_FILTER);
    isFollowing = false;
    chosen = found = pin;
    send({ x: pin.x, z: pin.z, spanM: Math.min(wants.spanM, FOUND_SPAN_M) });
  }

  function go(pin: MapPin): void {
    if (frame?.canGo === true && pin.transit !== 'soon') onGo(pin);
  }

  function setFilter(to: MapFilter): void {
    filter = to;
    uiSound.play('filterPop');
    writeFilter(localStorage, filter);
    send(withSome(wants));
  }

  /** Far enough out to see something of what was asked for. */
  function withSome(at: MapLook): MapLook {
    if (frame === null || filter.groups.length === 0) return at;
    return wideEnough(at, filterPins(frame.pins, filter), wide / high);
  }

  const act: Readonly<Record<MapAction, () => void>> = {
    closer: () => {
      zoomBy(ZOOM_STEP);
    },
    farther: () => {
      zoomBy(1 / ZOOM_STEP);
    },
    search: () => {
      if (search?.isOpen === true) search.close();
      else openSearch(hand !== 'pad');
    },
    star,
    me: () => {
      chosen = found = null;
      findMe();
    },
    next: () => {
      if (frame === null) return;
      const from = { x: frame.playerX, z: frame.playerZ };
      const list = visible.filter(({ kind }) => kind !== 'spot');
      const pin = nextPin(list, from, isFollowing ? null : chosen);
      if (pin === null) return;
      isFollowing = false;
      found = null;
      chosen = pin;
      send({ x: pin.x, z: pin.z, spanM: Math.min(wants.spanM, 1100) });
    },
    way: () => {
      mark(meant());
    },
    go: () => {
      go(meant());
    },
    filterNext: () => {
      if (frame !== null) setFilter(stepFilter(filter, 1, countPins(frame.pins)));
    },
    filterBack: () => {
      if (frame !== null) setFilter(stepFilter(filter, -1, countPins(frame.pins)));
    },
    close: hide,
  };

  // --- A hand on it ------------------------------------------------------------------------------

  function press(px: number, py: number, isSecond: boolean): void {
    if (frame === null || source === null) return;
    hand = 'mouse';
    isFollowing = false;
    found = null;
    // Enough of that. The press is still a press.
    search?.close();
    const sign = signAt(signs, px * ratio, py * ratio, REACH_PX * ratio);
    const [first, ...more] = sign?.group.pins ?? [];
    if (sign !== null && more.length > 0) {
      marked = null;
      openUp(sign.group);
      return;
    }
    const train = sign === null ? trainAt(px, py) : null;
    if (train?.transit === 'soon') {
      // The first of two presses may have marked something. This one marks nothing.
      marked = null;
      chosen = found = train;
      onSound?.('confirm');
      return;
    }
    if (frame.canGo) {
      const isSame =
        chosen !== null &&
        (first === undefined
          ? Math.hypot(
              mapScreenX(view, chosen.x) / ratio - px,
              mapScreenY(view, chosen.z) / ratio - py,
            ) <= SAME_SPOT_PX
          : first.id === chosen.id);
      if (isSame && chosen !== null) {
        go(chosen);
        return;
      }
      chosen = first ?? train ?? spotHere(px, py);
      return;
    }
    if (isSecond) {
      // Two presses are "closer", and the first of them has already moved the marker.
      const undo = before ?? marked;
      if (marked !== null && undo !== null) mark(undo);
      marked = null;
      chosen = null;
      zoomBy(ZOOM_STEP * ZOOM_STEP, px, py);
      return;
    }
    before = frame.waypoint;
    const pin = first ?? train ?? spotHere(px, py);
    // A bare spot has nothing to say for itself that the marker does not.
    chosen = pin.kind === 'spot' && pin.transit === undefined ? null : pin;
    marked = pin;
    mark(pin);
  }

  function spotHere(px: number, py: number): MapPin {
    const { x, z } = placeAt(px, py, look);
    return spotAt(x, z);
  }

  /** Close enough to a group to tell its places apart. */
  function openUp({ pins, x, z }: PinGroup): void {
    chosen = null;
    let farM = 0;
    for (const pin of pins) farM = Math.max(farM, Math.abs(pin.x - x), Math.abs(pin.z - z));
    send({ x, z, spanM: Math.min(wants.spanM / 2, farM * 5 + NEAREST_SPAN_M) });
  }

  const mapHand = createMapHand({
    root,
    land: signCanvas,
    onDrag: (dx, dy) => {
      isFollowing = false;
      found = hand === 'mouse' ? found : null;
      const perPx = look.spanM / wide;
      jump({ x: look.x - dx * perPx, z: look.z - dy * perPx, spanM: look.spanM });
    },
    onZoom: (factor, x, y, isDirect) => {
      zoomBy(factor, x, y, isDirect);
    },
    onPoint: (at) => {
      pointer = at;
      if (at !== null) hand = 'mouse';
    },
    onPress: press,
  });
  const keys = createMapKeys({
    root,
    isOpen: () => open && source !== null,
    onAction: (action) => {
      // The list has the pad while it is up: up, down, take it, or enough.
      if (search?.isOpen === true && action !== 'search') {
        if (action === 'next') search.move(-1);
        else if (action === 'me') search.move(1);
        else if (action === 'way') search.pick();
        else if (action === 'close') {
          onSound?.('back');
          search.close();
        }
        return;
      }
      act[action]();
    },
    onTyping: (event) => search?.key(event) === true,
    onNumber: (nth) => {
      const group = numbered[nth - 1];
      if (group !== undefined) setFilter(flipGroup(filter, group));
    },
    onHand: (to) => {
      hand = to;
      pointer = null;
    },
  });
  const bar = createMapBar({
    onGroup: (group) => {
      setFilter(flipGroup(filter, group));
    },
    onType: (type) => {
      setFilter(flipType(filter, type));
    },
    onZoom: (isCloser) => {
      zoomBy(isCloser ? ZOOM_STEP : 1 / ZOOM_STEP);
    },
    onMe: findMe,
    onClose: hide,
    ...(finder === undefined
      ? {}
      : {
          onSearch: () => {
            if (search?.isOpen === true) search.close();
            else openSearch(true);
          },
        }),
  });
  const search =
    finder === undefined
      ? null
      : createMapSearch({
          find: (text) =>
            finder.find(text, { x: frame?.playerX ?? wants.x, z: frame?.playerZ ?? wants.z }),
          onPick: goSee,
          onStep: () => {
            onSound?.('move');
          },
          onClose: () => undefined,
        });
  const card = createMapCard({
    onGo: () => {
      if (chosen !== null) go(chosen);
    },
    onWay: () => {
      if (chosen !== null) mark(chosen);
    },
    onStar: star,
    onHome: live,
  });
  root.append(landCanvas, signCanvas, middle, tip, card.node, ...bar.nodes, keyLine);
  if (search !== null) root.append(search.node);
  back.append(root);
  mount.append(back);

  back.addEventListener('mousedown', (event) => {
    event.stopPropagation();
    // The field on the map is typed in, and has to be able to get the keys.
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
    if (event.target === back) hide();
  });
  back.addEventListener('click', (event) => {
    event.stopPropagation();
  });
  const onResize = (): void => {
    isResized = true;
  };
  window.addEventListener('resize', onResize);

  // --- Drawing -----------------------------------------------------------------------------------

  function fit(): void {
    isResized = false;
    isLandDirty = true;
    paintedFor = '';
    buttons = null;
    groupedFor = [];
    wide = Math.max(1, root.clientWidth);
    high = Math.max(1, root.clientHeight);
    const [landCtx, signCtx] = [landCanvas, signCanvas].map((canvas) => {
      canvas.width = Math.round(wide * ratio);
      canvas.height = Math.round(high * ratio);
      // Nullable because `getContext` is. With no context the map opens empty rather than
      // throwing during a frame.
      return canvas.getContext('2d');
    });
    const on = (ctx: CanvasRenderingContext2D | null | undefined): MapCanvas | null =>
      ctx === null || ctx === undefined
        ? null
        : { ctx, wide: landCanvas.width, high: landCanvas.height, ratio };
    landOn = on(landCtx);
    signsOn = on(signCtx);
  }

  function arrange(now: MapFrame): void {
    const scale = groupingScale(view.scale / ratio);
    const madeOf = [now.pins, filter, scale, now.waypoint, chosen];
    if (madeOf.every((each, n) => each === groupedFor[n])) return;
    if (now.pins !== groupedFor[0] || filter !== groupedFor[1]) {
      bar.update(now.pins, filter);
      buttons = null;
      numbered = groupsHere(countPins(now.pins));
      visible = filterPins(now.pins, filter);
      if (chosen !== null) {
        const was = chosen;
        const { id, name, x, z } = was;
        // A place that has lost its star or is home no longer is still the place somebody chose.
        const isBare = was.kind === 'spot' || was.kind === 'saved' || was.mark === 'home';
        const spot: MapPin =
          was.kind === 'spot'
            ? was
            : { id, name: was.kind === 'home' ? (was.note ?? name) : name, kind: 'spot', x, z };
        chosen = visible.find((pin) => pin.id === id) ?? (isBare ? spot : null);
        if (found === was) found = chosen;
        madeOf[4] = chosen;
      }
    }
    groupedFor = madeOf;
    // The marker and the chosen place are never one of a number.
    const alone = [now.waypoint, chosen].filter(
      (pin) => pin !== null && pin.transit !== 'soon',
    ) as MapPin[];
    const ids = new Set(alone.map(({ id }) => id));
    groups = [
      ...groupPins(
        visible.filter(({ id }) => !ids.has(id)),
        scale,
        isSmallMap(wide, high) ? SMALL_APART_PX : undefined,
      ),
      ...alone
        .filter((pin, n) => alone.findIndex(({ id }) => id === pin.id) === n)
        .map((pin) => ({ x: pin.x, z: pin.z, pins: [pin] })),
    ];
    hovered = null;
    paintedFor = '';
  }

  let lastWay: MapFrame['route'] = null;
  let ways = 0;
  /** Another number for another way there, since the signs are painted over when it changes. */
  function wayNumber(way: MapFrame['route']): number {
    if (way !== lastWay) [lastWay, ways] = [way, ways + 1];
    return ways;
  }

  /** What nothing may be written under on a small map. A large one has room round all of it. */
  function firmOn(now: MapFrame): readonly Box[] | undefined {
    if (!isSmallMap(wide, high)) return undefined;
    if (buttons === null) {
      const from = root.getBoundingClientRect();
      buttons = bar.nodes
        .map((node) => node.getBoundingClientRect())
        .filter(({ width, height }) => width > 0 && height > 0)
        .map(({ left, right, top, bottom }) => ({
          left: (left - from.left) * ratio,
          right: (right - from.left) * ratio,
          top: (top - from.top) * ratio,
          bottom: (bottom - from.top) * ratio,
        }));
    }
    const around = ({ x, z }: { readonly x: number; readonly z: number }): Box =>
      boxAround(mapScreenX(view, x), mapScreenY(view, z), PLAYER_PX * ratio, PLAYER_PX * ratio);
    const player = around({ x: now.playerX, z: now.playerZ });
    return [...buttons, player, ...(now.goal === null ? [] : [around(now.goal)])];
  }

  function paintSigns(now: MapFrame): void {
    if (signsOn === null) return;
    const px = (value: number): number => Math.round(value * view.scale * 2);
    const is = [
      view.scale,
      view.originX,
      view.originZ,
      px(now.playerX),
      px(now.playerZ),
      Math.round(now.playerHeadingRad * 40),
      now.carVisible ? `${String(px(now.carX))} ${String(px(now.carZ))}` : '',
      now.carVisible ? Math.round(now.carHeadingRad * 40) : '',
      now.goal === null ? '' : `${String(px(now.goal.x))} ${String(px(now.goal.z))}`,
      wayNumber(now.route),
      hovered === null ? '' : `${String(hovered.group.x)} ${String(hovered.group.z)}`,
    ].join('|');
    if (is === paintedFor) return;
    paintedFor = is;
    const { ctx } = signsOn;
    ctx.clearRect(0, 0, signsOn.wide, signsOn.high);
    if (now.route) paintRoute(signsOn, view, now.route);
    if (now.carVisible) {
      paintCar(signsOn, view, { x: now.carX, z: now.carZ, headingRad: now.carHeadingRad });
    }
    // The names of the city were there before the signs, and the land is painted with them.
    const names =
      firm === undefined || source === null
        ? []
        : namesWithRoom(ctx, view, ratio, look.spanM, landNames(source), firm);
    const stops = source?.around ? stopBoxes(ctx, view, look.spanM, ratio) : [];
    signs = paintPins(signsOn, view, {
      groups,
      picked: chosen,
      hovered: hovered?.group ?? null,
      waypoint: now.waypoint,
      written: [...stops, ...names.map(({ box }) => box)],
      ...(firm === undefined ? {} : { firm }),
    });
    covered = coveredBy(signs, view, ratio);
    const covers = [
      coveredKey(covered, view.scale / ratio),
      ...names.map(({ name }) => name.text),
    ].join();
    if (covers !== coveredFor) isLandDirty = true;
    coveredFor = covers;
    if (now.goal !== null) paintGoal(signsOn, view, now.goal);
    paintPlayer(signsOn, view, {
      x: now.playerX,
      z: now.playerZ,
      headingRad: now.playerHeadingRad,
    });
  }

  function point(): void {
    const sign =
      pointer === null || mapHand.isDragging
        ? null
        : signAt(signs, pointer.x * ratio, pointer.y * ratio, REACH_PX * ratio);
    root.dataset['hand'] = mapHand.isDragging ? 'drag' : sign === null ? '' : 'pin';
    if (sign?.group !== hovered?.group) {
      const [first, ...more] = sign?.group.pins ?? [];
      tip.textContent = '';
      if (sign !== null && first !== undefined) {
        const kind = make('span');
        kind.textContent = more.length > 0 ? 'Press to see them' : kindOf(first);
        const many = String(placesIn(sign.group.pins));
        const all = groupName(first.kind).toLowerCase();
        tip.append(more.length > 0 ? `${many} ${all}` : first.name, kind);
      }
    }
    hovered = sign;
    const isTold = sign !== null && !(chosen !== null && sign.group.pins[0]?.id === chosen.id);
    tip.style.display = isTold ? 'flex' : 'none';
    if (!isTold) return;
    const x = Math.min(wide - tip.offsetWidth - 8, sign.px / ratio + 16);
    const y = Math.max(8, sign.py / ratio - 44);
    tip.style.transform = `translate(${String(Math.round(x))}px,${String(Math.round(y))}px)`;
  }

  /** The keys, for whoever is using them. A hand on the mouse can see what there is to press. */
  function nameKeys(now: MapFrame): void {
    // Over a sign that is already chosen the cross would only hide what it says.
    const isOnSign = chosen !== null && (!isBare(chosen) || chosen === found);
    const cross = hand === 'mouse' || isOnSign ? 'none' : '';
    if (middle.style.display !== cross) middle.style.display = cross;
    const last = numbered.length;
    const as = `${hand} ${String(now.canGo)} ${String(last)}`;
    if (as === lineFor) return;
    lineFor = as;
    keyLine.style.display = hand === 'mouse' ? 'none' : 'flex';
    if (hand === 'mouse') return;
    const { labels } = keys;
    const isPad = hand === 'pad';
    const hint = (what: string, ...caps: readonly string[]): HTMLElement => {
      const one = make('span');
      one.append(...caps.map((cap) => keyPicture(cap)), what);
      return one;
    };
    keyLine.replaceChildren(
      ...(isPad
        ? [
            hint('Zoom', labels.leftTrigger, labels.rightTrigger),
            hint('Show', labels.leftShoulder, labels.rightShoulder),
            hint('Next', labels.dpadUp),
            hint('Me', labels.dpadDown),
            ...(search === null ? [] : [hint('Search', labels.north)]),
            ...(saved === undefined ? [] : [hint('Save', labels.rightStickPress)]),
          ]
        : [
            hint('Zoom', '-', '+'),
            hint('Show', '1', String(last)),
            hint('Next', 'N'),
            hint('Me', 'Home'),
            ...(search === null ? [] : [hint('Search', 'F')]),
          ]),
      ...(now.canGo ? [hint('Go here', isPad ? labels.west : 'G')] : []),
      hint('Waypoint', isPad ? labels.south : 'Enter'),
    );
  }

  function placeCard(now: MapFrame): void {
    const isShown =
      chosen !== null &&
      search?.isOpen !== true &&
      !(hand !== 'mouse' && isBare(chosen) && chosen !== found);
    card.show(isShown ? chosen : null, {
      canGo: now.canGo,
      isWaypoint: chosen !== null && now.waypoint?.id === chosen.id,
      own:
        saved === undefined || chosen === null || chosen.kind === 'friend' || source?.key !== 'sf'
          ? null
          : {
              isHome: saved.isHome(chosen.id),
              isGiven: !saved.isHomeChosen,
              isStarred: saved.isStarred(chosen.id),
            },
      keys:
        hand === 'mouse'
          ? null
          : hand === 'pad'
            ? { go: keys.labels.west, way: keys.labels.south }
            : { go: 'G', way: 'Enter' },
    });
    if (!isShown || chosen === null) return;
    card.place(mapScreenX(view, chosen.x) / ratio, mapScreenY(view, chosen.z) / ratio, wide, high);
  }

  // --- Open and shut -----------------------------------------------------------------------------

  function show(): void {
    open = true;
    isFirstFrame = true;
    back.style.display = 'block';
    fit();
    hand = keys.reset();
    chosen = found = null;
    edgeAtMs = null;
    before = marked = null;
    pointer = null;
    hovered = null;
    lineFor = '';
    groupedFor = [];
    key = null;
    lastMs = performance.now();
  }

  function hide(): void {
    if (!open) return;
    open = false;
    search?.close();
    mapHand.drop();
    const { activeElement } = document;
    if (activeElement instanceof HTMLElement && root.contains(activeElement)) activeElement.blur();
    back.style.display = 'none';
    // A canvas that nobody sees is paid for all the same.
    for (const canvas of [landCanvas, signCanvas]) canvas.width = canvas.height = 0;
  }

  const NO_PUSH = Object.freeze({ x: 0, z: 0 });
  function pushAtEdge(nowMs: number): { readonly x: number; readonly z: number } {
    const isFree =
      pointer !== null && !mapHand.isDragging && hovered === null && search?.isOpen !== true;
    const push = pointer !== null && isFree ? edgePush(pointer, wide, high) : NO_PUSH;
    if (push.x === 0 && push.z === 0) edgeAtMs = null;
    else edgeAtMs ??= nowMs;
    return edgeAtMs !== null && nowMs - edgeAtMs >= EDGE_REST_MS ? push : NO_PUSH;
  }

  function step(now: MapFrame, from: MapSource): void {
    // `performance.now` rather than the runtime's clock: this is a redraw rate, which is wall
    // time, and it must not slow down with the simulation.
    const nowMs = performance.now();
    const deltaS = Math.min(0.1, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    if (from.key !== key) {
      ({ key } = from);
      isFollowing = true;
      chosen = found = null;
      isLandDirty = true;
      jump(
        withSome({
          x: now.playerX,
          z: now.playerZ,
          spanM: from.bounds === null ? from.followM : OPENING_SPAN_M,
        }),
      );
      movedAtMs = -Infinity;
    }
    const steered = keys.steer(now.isDriving);
    const edge = pushAtEdge(nowMs);
    const x = steered.x + edge.x;
    const z = steered.z + edge.z;
    const { zoom } = steered;
    // A button of the pad may have closed it.
    if (!open) return;
    if (zoom !== 0) zoomBy(2 ** (zoom * ZOOM_RATE * deltaS));
    if (x !== 0 || z !== 0) {
      isFollowing = false;
      if (hand !== 'mouse') found = null;
      const farM = PAN_RATE * wants.spanM * deltaS;
      send({ x: wants.x + x * farM, z: wants.z + z * farM, spanM: wants.spanM });
    } else if (isFollowing) {
      const slackM = wants.spanM * FOLLOW_SLACK;
      const isOff =
        Math.abs(now.playerX - wants.x) > slackM || Math.abs(now.playerZ - wants.z) > slackM / 2;
      if (isOff) send({ x: now.playerX, z: now.playerZ, spanM: wants.spanM });
    }
    const next = glide(look, wants, 1 - Math.exp(-deltaS * GLIDE_RATE));
    const nextView = mapViewFor(windowOf(next, wide / high), wide * ratio, high * ratio);
    look = next;
    if (
      nextView.scale !== view.scale ||
      nextView.originX !== view.originX ||
      nextView.originZ !== view.originZ
    ) {
      view = nextView;
      movedAtMs = nowMs;
      isLandDirty = true;
    }
    if (hand !== 'mouse' && found === null) {
      chosen = isFollowing
        ? null
        : (pointedAt(visible, wants, view.scale / ratio) ?? trainAt(wide / 2, high / 2));
    }
    arrange(now);
    firm = firmOn(now);
    if (landOn !== null) {
      const forMs = Math.min(SAMPLE_MAX_MS, Math.max(SAMPLE_MIN_MS, deltaS * 1000 * SAMPLE_PART));
      if (land.grow(from, look, landOn, nowMs - movedAtMs, forMs)) isLandDirty = true;
      // Footprints stream in, so a world made of them is stale the moment it is drawn.
      if (isLandDirty || (from.boxes !== null && nowMs - landAtMs >= BOXES_REDRAW_MS)) {
        isLandDirty = false;
        landAtMs = nowMs;
        land.paint(from, look, view, landOn, covered, firm);
      }
    }
    if (!isFirstFrame) paintSigns(now);
    isFirstFrame = false;
    point();
    nameKeys(now);
    placeCard(now);
  }

  return {
    get open(): boolean {
      return open;
    },
    close: hide,

    update(intent, now): void {
      ({ source } = now);
      frame = now;
      if (intent.edges.map) {
        if (open) hide();
        // A world with nothing to draw has no map to open.
        else if (source !== null) show();
      }
      if (!open) {
        if (source !== null) land.prepare(source);
        return;
      }
      if (source === null) {
        hide();
        return;
      }
      if (isResized) fit();
      step(now, source);
    },

    dispose(): void {
      window.removeEventListener('resize', onResize);
      keys.dispose();
      back.remove();
    },
  };
}
