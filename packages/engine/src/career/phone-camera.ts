/**
 * The Camera app: a hole in the phone, and the game behind it.
 *
 * There is no second picture of the world. The game's own camera zooms and turns round, the case is
 * drawn about what it shows, and the shutter copies that piece of the finished frame. What was
 * copied is read back and developed a strip at a time over the next frames, since reading a whole
 * picture back at once is the one slow thing here.
 *
 * It is never the webcam. That one belongs to `face/` and nothing here can reach it.
 */

import { clamp } from '../core/math.js';
import type { PadDevice } from '../input/gamepad.js';
import { SELFIE_POSES } from '../character/selfie-pose.js';
import { el } from '../places/panel.js';
import type { PhoneHost, PhoneOut } from '../runtime/world-layer.js';
import { develop, FILM_LOOKS } from '../ui/film-looks.js';
import { icon, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { BRIDGE, INK, PAPER, addStyle } from '../ui/paper.js';
import { SNAPSHOT_HEIGHT, SNAPSHOT_WIDTH, type SnapshotAlbum } from '../ui/snapshot-album.js';
import type { PhoneAppView } from './phone-app.js';
import { addStampStyle, stampOf } from './phone-stamp.js';

const STYLE_ID = 'upstart-phone-camera-style';
const ASPECT = SNAPSHOT_WIDTH / SNAPSHOT_HEIGHT;
const MOST_ZOOM = 5;
/** Any closer is a nostril. */
const MOST_ZOOM_SELFIE = 1.8;
const ZOOM_STEP = 1.35;
const ZOOM_RATE = 14;
/** A trigger pulled all the way doubles it in a little over half a second. */
const TRIGGER_RATE = 1.2;
const WHEEL_RATE = 0.0016;
const DRAG_RAD_PX = 0.0036;
const KEY_RAD_S = 1.1;
const STICK_RAD_S = 1.9;
/** The copy is made on the graphics card. Asked for at once, everything would wait for it. */
const DEVELOP_AFTER_FRAMES = 3;
const STRIP_ROWS = 80;
const LOOK_FOR_S = 0.35;
const STAMP_S = 1.9;
const FLASH_MS = 260;
/** On the standard pad. */
const [WEST, NORTH] = [2, 3];

const AIM: Readonly<Record<string, readonly [left: number, up: number]>> = Object.freeze({
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
});

const STYLE = `
.gph-case[data-at=camera] :is(.gph-status,.gph-foot){background:${INK};color:${PAPER}}
.gph-case[data-at=camera] .gph-status::after{background:#070b14}
.gph-case[data-at=camera] .up-key{background:${PAPER};color:${INK};box-shadow:none}
.gpc-key>span{display:flex;flex-direction:column;align-items:center;gap:3px}
.gph-hold[data-wide] .gph-case{box-shadow:0 0 0 1.5px ${PAPER},0 0 0 200vmax rgba(9,14,25,.52)}
.gpc{flex:1;min-height:0;display:flex;color:${PAPER}}
.gpc-bar{flex:none;width:90px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:4px 0 2px;background:${INK}}
.gfp .gpc-key{display:flex;flex-direction:column;align-items:center;gap:4px;width:78px;padding:5px 0;border-radius:14px;background:none;color:${PAPER};font-size:14px;font-weight:700;line-height:1.1}
.gpc-key>i{display:grid;place-items:center;width:50px;height:50px;border-radius:50%;box-shadow:inset 0 0 0 2px ${PAPER};line-height:0}
.gfp .gpc-key:hover>i{background:${PAPER};color:${INK}}
.gpc-key[hidden]{display:flex!important;visibility:hidden}
.gfp .gpc-shoot{position:relative;display:grid;place-items:center;width:74px;height:74px;border-radius:50%;background:${PAPER};box-shadow:0 0 0 3px ${INK},0 0 0 6px ${PAPER}}
.gpc-shoot i{width:56px;height:56px;border-radius:50%;background:${BRIDGE};transition:transform .08s}
.gpc-shoot:active i,.gpc-shoot[data-busy] i{transform:scale(.82)}
.gpc-shoot .up-key{position:absolute;bottom:-13px;left:50%;transform:translateX(-50%)}
.gfp .gpc-last{width:72px;height:50px;padding:0;overflow:hidden;border-radius:9px;background:rgba(247,240,223,.14);box-shadow:inset 0 0 0 2px ${PAPER};color:${PAPER};line-height:0;display:grid;place-items:center}
.gpc-last canvas{width:72px;height:50px;object-fit:cover}
.gpc-view{position:relative;flex:1;min-width:0;overflow:hidden;cursor:grab;touch-action:none}
.gpc-view:active{cursor:grabbing}
.gpc-film,.gpc-flash{position:absolute;inset:0;pointer-events:none}
.gpc-flash{background:#fffdf6;opacity:0}
.gpc-thirds{position:absolute;inset:0;pointer-events:none;opacity:.26;background:linear-gradient(90deg,transparent 33.2%,${PAPER} 33.2% 33.4%,transparent 33.4% 66.6%,${PAPER} 66.6% 66.8%,transparent 66.8%),linear-gradient(transparent 33.1%,${PAPER} 33.1% 33.4%,transparent 33.4% 66.6%,${PAPER} 66.6% 66.9%,transparent 66.9%)}
.gpc-seen{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:5px 12px 5px 9px;border-radius:15px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};font-size:15px;font-weight:750;white-space:nowrap}
.gpc-zoom{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:3px;padding:3px;border-radius:20px;background:rgba(16,24,42,.72);font-size:15px;font-weight:750;font-variant-numeric:tabular-nums}
.gpc-zoom b{min-width:44px;text-align:center}
.gfp .gpc-zoom button{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:none;color:${PAPER};line-height:0}
.gfp .gpc-zoom button:hover{background:${PAPER};color:${INK}}
.gfp .gpc :is(.gpc-key,.gpc-last,.gpc-zoom button):focus-visible{outline:3px solid ${PAPER};outline-offset:2px}
.gfp .gpc-shoot:focus-visible{outline:3px solid ${BRIDGE};outline-offset:7px}
.gpc-view .gpz{position:absolute;right:26px;top:22px;width:124px;height:124px}
@media (prefers-reduced-motion:no-preference){
.gpc-seen{animation:gpc-seen .18s ease-out}
.gpc-view .gpz{animation:gpc-stamp .22s cubic-bezier(.3,0,.4,1)}
}
@keyframes gpc-seen{from{opacity:0;transform:translate(-50%,-8px)}}
@keyframes gpc-stamp{from{opacity:0;transform:rotate(-2deg) scale(2.1)}}
`;

export interface PhoneCameraOptions {
  readonly lens: PhoneHost;
  readonly album: SnapshotAlbum;
  /** The names of what is in a piece of the window, the largest first. */
  readonly marksIn: (box: DOMRect) => readonly string[];
  /** The time and the day in the game, as it is written under a picture. */
  readonly when: () => string;
  readonly feedback: (what: 'shot' | 'stamp' | 'turn' | 'denied') => void;
  /** The buttons of the pad in hand, `null` for a keyboard. */
  readonly padLabels: () => { readonly west: string; readonly north: string } | null;
  readonly readPad: () => Pick<PadDevice, 'buttons'> | null;
  readonly onPhotos: () => void;
}

interface Exposed {
  readonly canvas: HTMLCanvasElement;
  readonly film: number;
  readonly marks: readonly string[];
  readonly when: string;
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  waitFrames: number;
  row: number;
}

export function addCameraStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneCamera(options: PhoneCameraOptions): PhoneAppView {
  const { lens, album, marksIn, when, feedback, padLabels, readPad, onPhotos } = options;
  addCameraStyle();
  addStampStyle();
  const out: { -readonly [Key in keyof PhoneOut]: PhoneOut[Key] } = {
    view: 'camera',
    zoom: 1,
    pose: 0,
  };
  let zoomTo = 1;
  let film = 0;
  let exposed: Exposed | null = null;
  let isAsked = false;
  let lookS = LOOK_FOR_S;
  let stampS = 0;
  let shownLast: HTMLCanvasElement | null | undefined;
  const held = new Set<string>();
  /** Both down until seen up: whatever opened this may still be pressed. */
  const wasDown = new Map([
    [WEST, true],
    [NORTH, true],
  ]);

  const root = el('div', 'gpc');
  const [left, right] = [el('div', 'gpc-bar'), el('div', 'gpc-bar')];
  const view = el('div', 'gpc-view');
  root.append(left, view, right);

  function control(name: IconName, press: () => void): readonly [HTMLButtonElement, HTMLElement] {
    const button = el('button', 'gpc-key');
    button.type = 'button';
    const face = el('i');
    face.append(icon(name, 28));
    const label = el('span');
    button.append(face, label);
    button.addEventListener('click', press);
    return [button, label];
  }

  const last = el('button', 'gpc-last');
  last.type = 'button';
  last.setAttribute('aria-label', 'Your pictures');
  last.addEventListener('click', onPhotos);
  const [filmKey, filmName] = control('film', nextFilm);
  const [poseKey, poseName] = control('face', nextPose);
  const [flipKey, flipName] = control('flip', flip);
  const shoot = el('button', 'gpc-shoot');
  shoot.type = 'button';
  shoot.setAttribute('aria-label', 'Take the picture');
  shoot.append(el('i'));
  shoot.addEventListener('click', shutter);
  left.append(filmKey, poseKey, last);
  // The thumb is on the shutter, with one thing above it and nothing below.
  const foot = el('span');
  foot.style.height = '50px';
  right.append(flipKey, shoot, foot);

  const filmGlass = el('div', 'gpc-film');
  const flash = el('div', 'gpc-flash');
  const seen = el('div', 'gpc-seen');
  seen.hidden = true;
  seen.setAttribute('role', 'status');
  const seenName = el('span');
  seen.append(icon('eye', 19), seenName);
  const zoomBox = el('div', 'gpc-zoom');
  const readout = el('b');
  const zoomKey = (name: 'minus' | 'plus', says: string, by: number): HTMLButtonElement => {
    const button = el('button');
    button.type = 'button';
    button.setAttribute('aria-label', says);
    button.append(icon(name, 20));
    button.addEventListener('click', () => {
      zoomBy(by);
    });
    return button;
  };
  zoomBox.append(
    zoomKey('minus', 'Zoom out', 1 / ZOOM_STEP),
    readout,
    zoomKey('plus', 'Zoom in', ZOOM_STEP),
  );
  view.append(filmGlass, el('div', 'gpc-thirds'), seen, zoomBox, flash);

  const isSelfie = (): boolean => out.view === 'selfie';

  function zoomBy(factor: number): void {
    zoomTo = clamp(zoomTo * factor, 1, isSelfie() ? MOST_ZOOM_SELFIE : MOST_ZOOM);
  }

  function relabel(): void {
    const labels = padLabels();
    const name = (label: HTMLElement, key: string | null, text: string): void => {
      label.replaceChildren(...(key === null ? [] : [keyPicture(key)]), text);
    };
    name(flipName, labels === null ? 'F' : labels.west, isSelfie() ? 'Street' : 'Selfie');
    name(filmName, labels === null ? 'C' : labels.north, FILM_LOOKS[film]?.name ?? '');
    name(poseName, labels === null ? 'V' : null, SELFIE_POSES[out.pose] ?? '');
    poseKey.hidden = !isSelfie();
  }

  function flip(): void {
    if (!isSelfie() && !lens.canSelfie) {
      feedback('denied');
      return;
    }
    out.view = isSelfie() ? 'camera' : 'selfie';
    [out.zoom, zoomTo] = [1, 1];
    feedback('turn');
    relabel();
  }

  function nextPose(): void {
    if (!isSelfie()) return;
    out.pose = (out.pose + 1) % SELFIE_POSES.length;
    feedback('turn');
    relabel();
  }

  function nextFilm(): void {
    film = (film + 1) % FILM_LOOKS.length;
    const css = FILM_LOOKS[film]?.css ?? 'none';
    filmGlass.style.setProperty('-webkit-backdrop-filter', css);
    filmGlass.style.setProperty('backdrop-filter', css);
    feedback('turn');
    relabel();
  }

  /** The middle of the window in the phone, in the shape of a picture. */
  function boxOf(): DOMRect {
    const { left: x, top: y, width, height } = view.getBoundingClientRect();
    const wide = Math.min(width, height * ASPECT);
    const high = wide / ASPECT;
    return new DOMRect(x + (width - wide) / 2, y + (height - high) / 2, wide, high);
  }

  function shutter(): void {
    if (isAsked || exposed !== null) return;
    isAsked = true;
    shoot.dataset['busy'] = '';
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT];
    const box = boxOf();
    lens.take({
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      onto: canvas,
      onTaken: () => {
        exposed = {
          canvas,
          film,
          marks: marksIn(box),
          when: when(),
          pixels: new Uint8ClampedArray(SNAPSHOT_WIDTH * SNAPSHOT_HEIGHT * 4),
          waitFrames: DEVELOP_AFTER_FRAMES,
          row: 0,
        };
        isAsked = false;
      },
    });
    feedback('shot');
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    flash.animate([{ opacity: isStill ? 0.3 : 0.95 }, { opacity: 0 }], {
      duration: FLASH_MS,
      easing: 'ease-out',
    });
  }

  function developStrip(shot: Exposed): void {
    const pen = shot.canvas.getContext('2d');
    const look = FILM_LOOKS[shot.film];
    if (pen === null || look === undefined) return;
    const rows = Math.min(STRIP_ROWS, SNAPSHOT_HEIGHT - shot.row);
    const { data } = pen.getImageData(0, shot.row, SNAPSHOT_WIDTH, rows);
    develop(data, look);
    shot.pixels.set(data, shot.row * SNAPSHOT_WIDTH * 4);
    shot.row += rows;
  }

  function finish({ marks, when: at, pixels }: Exposed): void {
    exposed = null;
    delete shoot.dataset['busy'];
    album.add({ id: Date.now(), when: at, marks, pixels });
    const [mark] = marks;
    if (mark === undefined) return;
    view.querySelector('.gpz')?.remove();
    view.append(stampOf(mark));
    stampS = STAMP_S;
    feedback('stamp');
  }

  function showLast(): void {
    const newest = album.pictures[0]?.thumb ?? null;
    if (newest === shownLast) return;
    shownLast = newest;
    if (newest === null) {
      last.replaceChildren(icon('picture', 28));
      return;
    }
    const copy = document.createElement('canvas');
    [copy.width, copy.height] = [newest.width / 2, newest.height / 2];
    copy.getContext('2d')?.drawImage(newest, 0, 0, copy.width, copy.height);
    last.replaceChildren(copy);
  }

  function lookFor(): void {
    const [name] = isSelfie() ? [] : marksIn(boxOf());
    seen.hidden = name === undefined;
    if (name !== undefined && seenName.textContent !== name) seenName.textContent = name;
  }

  function readButtons(): void {
    const pad = readPad();
    for (const [index, press] of [
      [WEST, flip],
      [NORTH, nextFilm],
    ] as const) {
      const isDown = pad?.buttons[index]?.pressed === true;
      if (isDown && wasDown.get(index) === false) press();
      wasDown.set(index, isDown);
    }
  }

  const aim = (yaw: number, pitch: number): void => {
    lens.look(yaw / out.zoom, pitch / out.zoom);
  };
  let dragging: number | null = null;
  view.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('button') !== null) return;
    dragging = event.pointerId;
    view.setPointerCapture(event.pointerId);
    // The street goes with the finger, as it does in a hand. And the thumb stays on the shutter.
    event.preventDefault();
  });
  view.addEventListener('pointermove', (event) => {
    if (event.pointerId !== dragging) return;
    aim(event.movementX * DRAG_RAD_PX, event.movementY * DRAG_RAD_PX);
  });
  for (const end of ['pointerup', 'pointercancel']) {
    view.addEventListener(end, () => {
      dragging = null;
    });
  }
  root.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      zoomBy(Math.exp(-event.deltaY * WHEEL_RATE));
    },
    { passive: false },
  );
  const letGo = (event: KeyboardEvent): void => {
    held.delete(event.code);
  };
  const letAllGo = (): void => {
    held.clear();
  };
  window.addEventListener('keyup', letGo);
  window.addEventListener('blur', letAllGo);

  relabel();
  showLast();

  return {
    root,
    out,
    isWide: true,
    first: () => shoot,
    relabel,
    update(deltaS): void {
      out.zoom += (zoomTo - out.zoom) * (1 - Math.exp(-deltaS * ZOOM_RATE));
      if (Math.abs(out.zoom - zoomTo) < 0.002) out.zoom = zoomTo;
      const text = `${out.zoom.toFixed(1)}×`;
      if (readout.textContent !== text) readout.textContent = text;
      for (const code of held) {
        const [yaw, pitch] = AIM[code] ?? [0, 0];
        aim(yaw * KEY_RAD_S * deltaS, pitch * KEY_RAD_S * deltaS);
      }
      readButtons();
      // Got into a van with the lens turned round.
      if (isSelfie() && !lens.canSelfie) flip();
      if (exposed !== null) {
        if (exposed.waitFrames > 0) exposed.waitFrames -= 1;
        else if (exposed.row < SNAPSHOT_HEIGHT) developStrip(exposed);
        else finish(exposed);
      }
      showLast();
      if (stampS > 0) {
        stampS -= deltaS;
        if (stampS <= 0) view.querySelector('.gpz')?.remove();
      }
      lookS += deltaS;
      if (lookS < LOOK_FOR_S) return;
      lookS = 0;
      lookFor();
    },
    onKey(event): boolean {
      if (AIM[event.code] !== undefined) {
        held.add(event.code);
        return true;
      }
      if (event.repeat) return ['KeyF', 'KeyC', 'KeyV', 'Space'].includes(event.code);
      switch (event.code) {
        case 'KeyF':
          flip();
          return true;
        case 'KeyC':
          nextFilm();
          return true;
        case 'KeyV':
          nextPose();
          return true;
        case 'Space':
          shutter();
          return true;
        case 'Equal':
        case 'NumpadAdd':
          zoomBy(ZOOM_STEP);
          return true;
        case 'Minus':
        case 'NumpadSubtract':
          zoomBy(1 / ZOOM_STEP);
          return true;
        default:
          return false;
      }
    },
    onSticks({ right: aimed, leftTrigger, rightTrigger, deltaS }): boolean {
      aim(-aimed.x * STICK_RAD_S * deltaS, -aimed.y * STICK_RAD_S * deltaS);
      const pull = rightTrigger - leftTrigger;
      if (Math.abs(pull) > 0.05) zoomBy(Math.exp(pull * TRIGGER_RATE * deltaS));
      return true;
    },
    hide(): void {
      letAllGo();
      // The rest of it at once: nobody would be there to finish it.
      while (exposed !== null && exposed.row < SNAPSHOT_HEIGHT) developStrip(exposed);
      if (exposed !== null) finish(exposed);
    },
    dispose(): void {
      this.hide?.();
      window.removeEventListener('keyup', letGo);
      window.removeEventListener('blur', letAllGo);
    },
  };
}
