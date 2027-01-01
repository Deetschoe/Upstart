/**
 * The city on the phone, with the startups of the list on it.
 *
 * The land, the signs and the hand are those of the big map. That one can only be up while the
 * phone is in the pocket, so its picture of the land is lent rather than sampled a second time.
 */

import { namesWithRoom } from '../bay/round-names.js';
import { stopBoxes } from '../bay/transit.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import type { MenuSticks } from '../ui/menu-pad.js';
import { groupingScale, groupPins, type PinGroup } from '../ui/map-groups.js';
import { createMapHand } from '../ui/map-hand.js';
import { landNames, type MapCanvas } from '../ui/map-land.js';
import {
  boxAround,
  coveredBy,
  coveredKey,
  paintPins,
  paintPlayer,
  paintRoute,
  pointedAt,
  signAt,
  type MapPin,
  type Sign,
} from '../ui/map-pins.js';
import { PLAYER_PX, SMALL_APART_PX } from '../ui/map-room.js';
import {
  glide,
  keepInside,
  mapScreenX,
  mapScreenY,
  mapViewFor,
  windowOf,
  zoomAbout,
  type MapBounds,
  type MapLimits,
  type MapLook,
  type MapView,
} from '../ui/map-view.js';
import { el } from '../places/panel.js';
import { lookAtNearest } from './startup-list.js';

const MAX_PIXEL_RATIO = 1.5;
const NEAREST_SPAN_M = 220;
const OPENING_SPAN_M = 1500;
const ZOOM_STEP = 1.6;
/** Sticks held over: widths of the map, and doublings, a second. */
const PAN_RATE = 0.8;
const ZOOM_RATE = 2;
const ARROW_STEP = 0.16;
const GLIDE_RATE = 16;
const SAMPLE_PART = 0.22;
const SAMPLE_MIN_MS = 3;
const SAMPLE_MAX_MS = 8;
/** Round a sign, and the least there is between what lies over the map. */
const SIGN_ROOM_PX = 34;
const FREE_LEAST_PX = 90;
/** A finger's width. */
const REACH_PX = 22;

export interface PhoneMapOptions {
  readonly lens: PhoneHost;
  readonly player: () => { readonly x: number; readonly z: number; readonly headingRad: number };
  /** A door was pressed, or the bare city, which is nothing but a point of it. */
  readonly onPick: (pin: MapPin | null, at: { readonly x: number; readonly z: number }) => void;
  /** It opens on the player and shows a place that is on no list, rather than going to its pins. */
  readonly isAtlas?: boolean;
  /** The way to draw, as `x, z, x, z`. Another list for another way. */
  readonly way?: () => ArrayLike<number> | null;
}

/** What lies over the map at the top and the bottom, so that nothing is looked at under it. */
export interface MapMargins {
  readonly topPx: number;
  readonly bottomPx: number;
}

export interface PhoneMap {
  readonly root: HTMLElement;
  /** What can hold the focus, for whoever has no pointer. */
  readonly stage: HTMLElement;
  setPins(pins: readonly MapPin[]): void;
  pick(pin: MapPin | null): void;
  /** Marks one that is on the map where it is, without going anywhere. */
  showOnly(pin: MapPin | null): void;
  /** A place and the player, both to be seen between what lies over the map. */
  showWay(pin: MapPin, margins: MapMargins): void;
  /** Back to the player. */
  findMe(): void;
  zoomBy(factor: number): void;
  onKey(event: KeyboardEvent): boolean;
  onSticks(sticks: MenuSticks): boolean;
  update(deltaS: number): void;
}

export function createPhoneMap(options: PhoneMapOptions): PhoneMap {
  const { lens, player, onPick, isAtlas = false, way = () => null } = options;
  const root = el('div', 'gpa-map');
  const landCanvas = el('canvas');
  const stage = el('canvas');
  stage.tabIndex = 0;
  stage.setAttribute('role', 'button');
  stage.setAttribute('aria-label', 'Map. Arrows move it, Enter takes the place in the middle.');
  const cross = el('i', 'gpa-cross');
  cross.setAttribute('aria-hidden', 'true');
  root.append(landCanvas, stage, cross);
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);

  let [wide, high] = [0, 0];
  let [landOn, signsOn]: readonly [MapCanvas | null, MapCanvas | null] = [null, null];
  let look: MapLook = { ...player(), spanM: OPENING_SPAN_M };
  let wants = look;
  let view: MapView = mapViewFor(windowOf(look, 1), 1, 1);
  let pins: readonly MapPin[] = [];
  let picked: MapPin | null = null;
  let groups: readonly PinGroup[] = [];
  let signs: readonly Sign[] = [];
  let isLandDirty = true;
  let covered: readonly MapBounds[] = [];
  let coveredFor = '';
  let groupedFor: readonly unknown[] = [];
  let paintedFor = '';
  let paintedWay: ArrayLike<number> | null = null;
  /** How long the map has been lying still. */
  let stillMs = Infinity;
  let isAimed = false;
  /** Pins came that nobody could see from here, so the map has to go to them. */
  let isLost = !isAtlas;
  let isNew = true;

  const limits = (): MapLimits => {
    const bounds = lens.landSource?.around ?? lens.landSource?.bounds ?? null;
    return {
      bounds,
      minSpanM: NEAREST_SPAN_M,
      maxSpanM: bounds === null ? OPENING_SPAN_M * 3 : bounds.maxX - bounds.minX,
    };
  };
  const aspect = (): number => Math.max(1, wide) / Math.max(1, high);
  const send = (to: MapLook): void => {
    wants = keepInside(to, limits(), aspect(), isAimed);
  };
  const placeAt = (px: number, py: number): { x: number; z: number } => ({
    x: look.x + ((px - wide / 2) * look.spanM) / Math.max(1, wide),
    z: look.z + ((py - high / 2) * look.spanM) / Math.max(1, wide),
  });

  function choose(group: PinGroup | null, at: { readonly x: number; readonly z: number }): void {
    const [first, ...more] = group?.pins ?? [];
    if (group === null || first === undefined) {
      picked = null;
      onPick(null, at);
      return;
    }
    if (more.length > 0) {
      // Close enough to tell them apart.
      let farM = 0;
      for (const { x, z } of group.pins) {
        farM = Math.max(farM, Math.abs(x - group.x), Math.abs(z - group.z));
      }
      send({
        x: group.x,
        z: group.z,
        spanM: Math.min(wants.spanM / 2, farM * 4 + NEAREST_SPAN_M),
      });
      return;
    }
    picked = first;
    onPick(first, at);
  }

  const hand = createMapHand({
    root,
    land: stage,
    onDrag: (dx, dy) => {
      isAimed = false;
      const perPx = look.spanM / Math.max(1, wide);
      send({ x: look.x - dx * perPx, z: look.z - dy * perPx, spanM: look.spanM });
      look = wants;
    },
    onZoom: (factor, x, y, isDirect) => {
      send(zoomAbout(wants, factor, placeAt(x, y), limits()));
      if (isDirect) look = wants;
    },
    onPoint: (at) => {
      if (at !== null) isAimed = false;
    },
    onPress: (x, y) => {
      choose(signAt(signs, x * ratio, y * ratio, REACH_PX * ratio)?.group ?? null, placeAt(x, y));
    },
  });
  // Enter and Cross press what is focused, and there is no pointer in that.
  stage.addEventListener('click', (event) => {
    if (event.detail !== 0) return;
    const centre = signAt(signs, (wide / 2) * ratio, (high / 2) * ratio, REACH_PX * 2 * ratio);
    const near = pointedAt(pins, look, view.scale / ratio);
    choose(centre?.group ?? (near === null ? null : { x: near.x, z: near.z, pins: [near] }), look);
  });

  function fit(): void {
    const box = [root.clientWidth, root.clientHeight] as const;
    if (box[0] === wide && box[1] === high) return;
    [wide, high] = box;
    const on = (canvas: HTMLCanvasElement): MapCanvas | null => {
      canvas.width = Math.max(1, Math.round(wide * ratio));
      canvas.height = Math.max(1, Math.round(high * ratio));
      const ctx = canvas.getContext('2d');
      return ctx === null ? null : { ctx, wide: canvas.width, high: canvas.height, ratio };
    };
    [landOn, signsOn] = [on(landCanvas), on(stage)];
    send(wants);
    look = wants;
    isLandDirty = true;
    paintedFor = '';
  }

  // An app that is left takes its root off the screen, and a phone is short of memory: what the
  // two canvases hold goes at once, and `fit` makes them anew.
  new ResizeObserver(() => {
    if (root.clientWidth > 0 || wide === 0) return;
    [wide, high, landOn, signsOn] = [0, 0, null, null];
    for (const canvas of [landCanvas, stage]) canvas.width = canvas.height = 0;
  }).observe(root);

  /** Over to the nearest of them: at once the first time, for there is nothing to glide from. */
  function goToPins(): void {
    isLost = false;
    if (pins.length === 0) return;
    send(lookAtNearest(player(), pins, aspect()));
    if (isNew) look = wants;
    isNew = false;
  }

  function arrange(waypoint: MapPin | null): void {
    const scale = groupingScale(view.scale / ratio);
    const madeOf = [pins, scale, waypoint, picked];
    if (madeOf.every((each, at) => each === groupedFor[at])) return;
    groupedFor = madeOf;
    // The marker and the chosen door are never one of a number.
    const alone = [picked, waypoint].filter((pin) => pin !== null);
    const ids = new Set(alone.map(({ id }) => id));
    groups = [
      ...groupPins(
        pins.filter(({ id }) => !ids.has(id)),
        scale,
        SMALL_APART_PX,
      ),
      ...alone
        .filter((pin, at) => alone.findIndex(({ id }) => id === pin.id) === at)
        .map((pin) => ({ x: pin.x, z: pin.z, pins: [pin] })),
    ];
    paintedFor = '';
  }

  return {
    root,
    stage,
    setPins(next): void {
      pins = next;
      picked = pins.find(({ id }) => id === picked?.id) ?? (isAtlas ? picked : null);
      if (isAtlas) return;
      const { minX, maxX, minZ, maxZ } = windowOf(wants, aspect());
      isLost ||= !pins.some(({ x, z }) => x > minX && x < maxX && z > minZ && z < maxZ);
    },
    pick(pin): void {
      picked = pin;
      if (pin !== null) send({ x: pin.x, z: pin.z, spanM: Math.min(wants.spanM, 700) });
    },
    showOnly(pin): void {
      picked = pin;
    },
    showWay(pin, { topPx, bottomPx }): void {
      picked = pin;
      const here = player();
      const [across, down] = [Math.abs(pin.x - here.x), Math.abs(pin.z - here.z)];
      const freePx = Math.max(FREE_LEAST_PX, high - topPx - bottomPx - SIGN_ROOM_PX * 2);
      const perPx = Math.max(across / Math.max(1, wide - SIGN_ROOM_PX * 2), down / freePx);
      const spanM = Math.max(NEAREST_SPAN_M * 1.6, perPx * wide);
      // The middle of what can be seen is above the middle of the map by half of what is under it.
      const aside = ((bottomPx - topPx) / 2) * (spanM / Math.max(1, wide));
      isAimed = false;
      send({ x: (pin.x + here.x) / 2, z: (pin.z + here.z) / 2 + aside, spanM });
    },
    findMe(): void {
      const { x, z } = player();
      send({ x, z, spanM: Math.min(wants.spanM, OPENING_SPAN_M) });
    },
    zoomBy(factor): void {
      send(zoomAbout(wants, factor, wants, limits()));
    },
    onKey(event): boolean {
      const wasAimed = isAimed;
      isAimed = true;
      if (event.code === 'Equal' || event.code === 'NumpadAdd') this.zoomBy(ZOOM_STEP);
      else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
        this.zoomBy(1 / ZOOM_STEP);
      } else {
        if (document.activeElement !== stage) {
          isAimed = wasAimed;
          return false;
        }
        const farM = wants.spanM * ARROW_STEP;
        const step = {
          ArrowUp: [0, -farM],
          ArrowDown: [0, farM],
          ArrowLeft: [-farM, 0],
          ArrowRight: [farM, 0],
        }[event.code];
        if (step === undefined) {
          isAimed = wasAimed;
          return false;
        }
        send({ x: wants.x + (step[0] ?? 0), z: wants.z + (step[1] ?? 0), spanM: wants.spanM });
      }
      return true;
    },
    onSticks({ right, leftTrigger, rightTrigger, deltaS }): boolean {
      isAimed = true;
      const zoom = rightTrigger - leftTrigger;
      if (zoom !== 0) this.zoomBy(2 ** (zoom * ZOOM_RATE * deltaS));
      if (right.x !== 0 || right.y !== 0) {
        const farM = PAN_RATE * wants.spanM * deltaS;
        send({ x: wants.x + right.x * farM, z: wants.z + right.y * farM, spanM: wants.spanM });
      }
      return true;
    },

    update(deltaS): void {
      fit();
      if (wide === 0 || high === 0) return;
      if (isLost) goToPins();
      const next = glide(look, wants, 1 - Math.exp(-deltaS * GLIDE_RATE));
      const nextView = mapViewFor(windowOf(next, aspect()), wide * ratio, high * ratio);
      look = next;
      if (
        nextView.scale !== view.scale ||
        nextView.originX !== view.originX ||
        nextView.originZ !== view.originZ
      ) {
        view = nextView;
        stillMs = 0;
        isLandDirty = true;
        paintedFor = '';
      } else stillMs += deltaS * 1000;
      root.dataset['hand'] = hand.isDragging ? 'drag' : isAimed ? 'aim' : '';
      const { waypoint, landSource: source, land } = lens;
      arrange(waypoint);
      const at = player();
      // It is a small map on any screen: one sign to a place, and none on a name or the player.
      const wideAt = PLAYER_PX * ratio;
      const firm = [boxAround(mapScreenX(view, at.x), mapScreenY(view, at.z), wideAt, wideAt)];
      if (source !== null && landOn !== null) {
        const part = deltaS * 1000 * SAMPLE_PART;
        const forMs = Math.min(SAMPLE_MAX_MS, Math.max(SAMPLE_MIN_MS, part));
        if (land.grow(source, look, landOn, stillMs, forMs)) isLandDirty = true;
        if (isLandDirty) {
          isLandDirty = false;
          land.paint(source, look, view, landOn, covered, firm);
        }
      }
      if (signsOn === null) return;
      const px = (value: number): string => (value * view.scale).toFixed(0);
      const leads = way();
      if (leads !== paintedWay) {
        paintedWay = leads;
        paintedFor = '';
      }
      const is = `${px(at.x)} ${px(at.z)} ${(at.headingRad * 20).toFixed(0)}`;
      if (is === paintedFor) return;
      paintedFor = is;
      signsOn.ctx.clearRect(0, 0, signsOn.wide, signsOn.high);
      if (leads !== null) paintRoute(signsOn, view, leads);
      const names =
        source === null
          ? []
          : namesWithRoom(signsOn.ctx, view, ratio, look.spanM, landNames(source), firm);
      const stops = source?.around ? stopBoxes(signsOn.ctx, view, look.spanM, ratio) : [];
      const written = [...stops, ...names.map(({ box }) => box)];
      signs = paintPins(signsOn, view, { groups, picked, hovered: null, waypoint, written, firm });
      covered = coveredBy(signs, view, ratio);
      const covers = [
        coveredKey(covered, view.scale / ratio),
        ...names.map(({ name }) => name.text),
      ].join();
      if (covers !== coveredFor) isLandDirty = true;
      coveredFor = covers;
      paintPlayer(signsOn, view, at);
    },
  };
}
