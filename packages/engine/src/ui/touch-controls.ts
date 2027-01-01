/**
 * The controls on the glass: a stick under the left thumb, buttons under the right one.
 *
 * It says which finger is on what, and draws it. What that means is up to `input/touch.ts`, and
 * what is there to be pressed to `ui/touch-layout.ts`. It also listens to every button that others
 * draw in a hint (`data-do`) and to the places of the item bar (`data-slot`), so that a picture of
 * a button always is one.
 *
 * A game is dragged across, held and tapped with several fingers, all of which a browser takes for
 * something else: scrolling, zooming, selecting, going back a page. While it is played by touch,
 * the glass belongs to the game.
 */

import { itemPicture } from '../hud/item-art.js';
import type { ItemKind } from '../gameplay/inventory.js';
import { touchMode } from '../input/touch-mode.js';
import {
  createTouchHands,
  IDLE_TOUCH,
  isTouchButton,
  STICK_RADIUS_PX,
  type TouchButton,
  type TouchFrame,
  type TouchPlace,
} from '../input/touch.js';
import { iconMarkup, type IconName } from './icons.js';
import { addStyle, BRIDGE, INK, inkVeil, PAPER, paperVeil } from './paper.js';
import {
  createTouchView,
  sheetRows,
  thumbSpots,
  topSpots,
  type SheetRow,
  type TouchSpot,
  type TouchView,
} from './touch-layout.js';

const STICK_PX = STICK_RADIUS_PX * 2;
const KNOB_PX = 52;
/** Upright the item bar takes the whole width at the bottom, and the thumbs stay above it. */
const UPRIGHT_LIFT_PX = 64;
const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";

const STYLE = `
html[data-touch],html[data-touch] body{overscroll-behavior:none;touch-action:manipulation;-webkit-text-size-adjust:100%}
[data-touch] body{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
[data-touch] :is(input,textarea){-webkit-user-select:text;user-select:text}
[data-touch] canvas{touch-action:none}
[data-touch] :is([data-do],[data-slot]){pointer-events:auto;touch-action:none;cursor:pointer}
[data-touch] .up-key:not([data-touch]){display:none}
.up-key[data-touch]{min-width:36px;height:36px;padding:0;border-radius:50%}
.up-key[data-touch]:empty,[data-touch] button .up-key[data-touch]{display:none}
.up-touch{position:absolute;inset:0;z-index:2;overflow:hidden;pointer-events:none;font:700 13px/1.15 ${FONT};color:${INK};
--l:env(safe-area-inset-left,0px);--r:env(safe-area-inset-right,0px);--t:env(safe-area-inset-top,0px);--b:env(safe-area-inset-bottom,0px)}
.up-touch[hidden],.up-touch [hidden]{display:none!important}
.up-touch button{position:absolute;box-sizing:border-box;display:grid;place-items:center;margin:0;padding:0;border:1.5px solid ${inkVeil(0.75)};border-radius:50%;background:${paperVeil(0.62)};color:${INK};font:inherit;pointer-events:auto;touch-action:none;-webkit-appearance:none;appearance:none}
.up-touch button::before{content:'';position:absolute;inset:-6px;border-radius:50%}
.up-touch button svg{display:block}
.up-touch button[data-on]{background:${INK};color:${PAPER};transform:scale(.94)}
.up-touch-thumb{right:calc(var(--x)*1px + var(--r));bottom:calc(var(--y)*1px + var(--b));width:calc(var(--s)*1px);height:calc(var(--s)*1px)}
.up-touch-thumb[data-do=use],.up-touch-thumb[data-do=again]{background:${PAPER};box-shadow:0 0 0 3px ${PAPER},0 0 0 4.5px ${INK}}
.up-touch-thumb[data-do=use][data-on]{background:${INK}}
.up-touch-thumb>i{width:34px;height:34px;background:center/contain no-repeat}
.up-touch small{font:700 10px/1.25 ${FONT};margin-top:-6px;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.up-touch b{position:absolute;right:calc(100% + 9px);bottom:calc(50% + 4px);padding:7px 11px;border-radius:7px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};color:${INK};font:700 14px/1.15 ${FONT};width:max-content;max-width:min(230px,42vw)}
.up-touch b:empty{display:none}
.up-touch-thumb[data-gauge]::after{content:'';position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(${BRIDGE} calc(var(--g)*1%),transparent 0);-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 5px),#000 0);mask:radial-gradient(closest-side,transparent calc(100% - 5px),#000 0)}
.up-touch-top{position:absolute;top:calc(8px + var(--t));right:calc(10px + var(--r));display:flex;flex-direction:row-reverse;gap:8px}
.up-touch-top button{position:relative;width:44px;height:44px}
.up-touch-top button::before{inset:-4px}
.up-touch-top button[data-new]::after{content:'';position:absolute;top:0;right:0;width:10px;height:10px;border-radius:50%;background:${BRIDGE};box-shadow:0 0 0 1.5px ${PAPER}}
.up-touch-sheet{position:absolute;top:calc(60px + var(--t));right:calc(10px + var(--r));display:grid;grid-template-columns:repeat(4,72px);gap:4px;padding:8px;border-radius:12px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};pointer-events:auto}
.up-touch .up-touch-sheet button{position:static;border:0;border-radius:8px;width:72px;height:62px;padding:6px 0 4px;background:none;font:650 12px/1.1 ${FONT};touch-action:manipulation}
.up-touch .up-touch-sheet button::before{content:none}
.up-touch-stick{position:absolute;left:0;top:0;width:${String(STICK_PX)}px;height:${String(STICK_PX)}px;margin:-${String(STICK_RADIUS_PX)}px;border-radius:50%;box-sizing:border-box;border:1.5px solid ${inkVeil(0.5)};background:${paperVeil(0.22)};box-shadow:inset 0 0 0 1.5px ${paperVeil(0.5)}}
.up-touch-stick i{position:absolute;left:50%;top:50%;width:${String(KNOB_PX)}px;height:${String(KNOB_PX)}px;margin:-${String(KNOB_PX / 2)}px;border-radius:50%;box-sizing:border-box;border:1.5px solid ${inkVeil(0.75)};background:${paperVeil(0.7)}}
.up-touch-stick[data-rests]{opacity:.55}
.up-touch-stick[data-runs]{border-color:${BRIDGE};box-shadow:inset 0 0 0 3px ${BRIDGE}}
@media (orientation:portrait){
.up-touch{--b:calc(${String(UPRIGHT_LIFT_PX)}px + env(safe-area-inset-bottom,0px))}
.up-touch-top{flex-direction:column}
.up-touch-sheet{top:calc(8px + var(--t));right:calc(64px + var(--r));grid-template-columns:repeat(3,72px)}}
.up-touch[data-builds] .up-touch-top{flex-direction:row;right:auto;left:calc(10px + var(--l))}
.up-touch[data-builds] .up-touch-sheet{top:calc(60px + var(--t));right:auto;left:calc(10px + var(--l));grid-template-columns:repeat(2,72px)}
`;

export interface TouchControlsOptions {
  readonly container: HTMLElement;
  readonly canvas: HTMLElement;
  /** Called inside the tap: a phone shows its keyboard for nothing else. */
  readonly openChat: (initial: string) => void;
}

export interface TouchControls {
  /** What the fingers ask for, once a frame. */
  sample(place: TouchPlace, nowMs: number): TouchFrame;
  /** To be filled in and then drawn, so that a frame in which nothing changed makes nothing. */
  readonly view: TouchView;
  draw(): void;
  /** How full a button is, `0`–`1`, or `null` for one that has nothing to be full of. */
  gauge(name: TouchButton, share: number | null): void;
  /** A finger that is lifted over something else never says so. */
  letGo(): void;
  dispose(): void;
}

/** On its side the left thumb has most of its half, upright the lower quarter of the glass. */
export function isStickLand(x: number, y: number, width: number, height: number): boolean {
  return width > height ? x < width * 0.42 && y > height * 0.25 : x < width / 2 && y > height * 0.5;
}

/** Where it waits for the thumb: near enough to the corner that a hand finds it. */
function restingPlace(width: number, height: number): { readonly x: number; readonly y: number } {
  return width > height
    ? { x: Math.max(92, width * 0.13), y: height - 92 }
    : { x: Math.max(86, width * 0.24), y: height - Math.max(134, height * 0.17) };
}

/** The builder's one finger belongs to the scene, except right on the stick. */
const NEAR_STICK_PX = STICK_RADIUS_PX + 16;

/** Whether a finger there means the stick, whatever else has been drawn over it. */
export function isOnStick(x: number, y: number, width: number, height: number): boolean {
  const rest = restingPlace(width, height);
  return Math.hypot(x - rest.x, y - rest.y) < NEAR_STICK_PX;
}

const isText = (node: EventTarget | null): boolean =>
  node instanceof Element && node.closest('input,textarea,[contenteditable]') !== null;

/**
 * What the finger is on, if that is a button of the controls. One that is drawn inside somebody
 * else's button only says so there: the click has to reach the button round it.
 */
function buttonUnder(target: Element): { node: HTMLElement; name: TouchButton } | null {
  const node = target.closest<HTMLElement>('[data-do]');
  const name = node?.dataset['do'];
  if (node === null || !isTouchButton(name)) return null;
  const around = node.closest('button,a');
  return around === null || around === node ? { node, name } : null;
}

export function createTouchControls(options: TouchControlsOptions): TouchControls {
  const { container, canvas } = options;
  const mode = touchMode();
  const hands = createTouchHands();
  const view = createTouchView();
  addStyle('up-touch-style', STYLE);

  const make = (className: string, parent: HTMLElement): HTMLElement => {
    const node = document.createElement('div');
    node.className = className;
    parent.append(node);
    return node;
  };
  const root = make('up-touch', container);
  root.hidden = true;
  const stick = make('up-touch-stick', root);
  const knob = document.createElement('i');
  stick.append(knob);
  const thumbs = make('', root);
  const top = make('up-touch-top', root);
  const sheet = make('up-touch-sheet', root);
  sheet.hidden = true;

  let place: TouchPlace = 'menu';
  const buttons = new Map<TouchButton, HTMLElement>();
  /** Which finger is on which button. The button may be gone before the finger is. */
  const holders = new Map<number, { readonly name: TouchButton; readonly node: HTMLElement }>();
  const onGlass = new Set<number>();
  const drawn = new Map<HTMLElement, string>();
  let viewDrawn = '';
  let stickDrawn = '';

  const press = (id: number, name: TouchButton, node: HTMLElement): void => {
    holders.set(id, { name, node });
    node.dataset['on'] = '';
    hands.press(name);
  };
  const lift = (id: number): void => {
    const holder = holders.get(id);
    if (holder !== undefined) {
      holders.delete(id);
      const rest = [...holders.values()];
      if (!rest.some(({ node }) => node === holder.node)) delete holder.node.dataset['on'];
      if (!rest.some(({ name }) => name === holder.name)) hands.release(holder.name);
    }
    if (onGlass.delete(id)) hands.lift(id, performance.now());
  };
  const letGo = (): void => {
    for (const { node } of holders.values()) delete node.dataset['on'];
    holders.clear();
    onGlass.clear();
    hands.letGo();
  };
  const closeSheet = (): void => {
    sheet.hidden = true;
  };

  const land = (event: PointerEvent): void => {
    const { clientX: x, clientY: y, pointerId: id } = event;
    const { width, height, left, top: above } = canvas.getBoundingClientRect();
    const [inX, inY] = [x - left, y - above];
    if (place === 'builder') {
      const isStick = isOnStick(inX, inY, width, height);
      if (!isStick && onGlass.size === 0 && event.isPrimary) {
        // The first finger is the editor's. It is only remembered in case a second one comes.
        onGlass.add(id);
        hands.land(id, inX, inY, false, event.timeStamp);
        return;
      }
      if (!isStick) {
        for (const pointerId of onGlass) {
          canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true }));
        }
      }
      event.stopPropagation();
      onGlass.add(id);
      hands.land(id, inX, inY, isStick, event.timeStamp);
      return;
    }
    onGlass.add(id);
    hands.land(id, inX, inY, isStickLand(inX, inY, width, height), event.timeStamp);
  };

  const onDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
    const { target } = event;
    if (!sheet.hidden && !sheet.contains(target) && target.closest('[data-do=dots]') === null) {
      closeSheet();
    }
    if (place === 'menu') return;
    // What is not let through as a click does not take the caret out of the chat either.
    if (!isText(target) && isText(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
    const button = buttonUnder(target);
    // A hint can come up under the resting thumb, and walking on must not press what it shows.
    if (button !== null && !root.contains(button.node) && !stick.hidden) {
      const { width, height, left, top: above } = canvas.getBoundingClientRect();
      if (isOnStick(event.clientX - left, event.clientY - above, width, height)) {
        land(event);
        return;
      }
    }
    if (button !== null) {
      press(event.pointerId, button.name, button.node);
      return;
    }
    const slot = target.closest<HTMLElement>('[data-slot]')?.dataset['slot'];
    if (slot !== undefined) hands.pick(Number(slot));
    else if (target === canvas) land(event);
  };
  const onMove = (event: PointerEvent): void => {
    if (!onGlass.has(event.pointerId)) return;
    if (place === 'builder' && onGlass.size > 1) event.stopPropagation();
    const { left, top: above } = canvas.getBoundingClientRect();
    hands.move(event.pointerId, event.clientX - left, event.clientY - above, event.timeStamp);
  };
  const onUp = (event: PointerEvent): void => {
    if (event.isTrusted) lift(event.pointerId);
  };

  /** Keeps the browser from making a click, a scroll, a zoom or a page back out of it. */
  const onTouchStart = (event: TouchEvent): void => {
    if (!(event.target instanceof Element) || !event.cancelable) return;
    const isOurs =
      place !== 'menu' && (event.target === canvas || buttonUnder(event.target) !== null);
    if (isOurs) event.preventDefault();
  };
  /** The last finger is up: none can be left on anything, whatever became of its own event. */
  const onTouchEnd = (event: TouchEvent): void => {
    if (event.touches.length > 0) return;
    for (const id of [...holders.keys(), ...onGlass]) lift(id);
  };
  const onMenuKey = (event: Event): void => {
    if (mode.active && !isText(event.target)) event.preventDefault();
  };
  const onZoom = (event: Event): void => {
    if (mode.active) event.preventDefault();
  };
  const onHidden = (): void => {
    if (document.hidden) letGo();
  };

  const listening = new AbortController();
  const { signal } = listening;
  const early = { signal, capture: true };
  window.addEventListener('pointerdown', onDown, early);
  window.addEventListener('pointermove', onMove, early);
  window.addEventListener('pointerup', onUp, early);
  window.addEventListener('pointercancel', onUp, early);
  window.addEventListener('touchstart', onTouchStart, { ...early, passive: false });
  window.addEventListener('touchend', onTouchEnd, early);
  window.addEventListener('touchcancel', onTouchEnd, early);
  window.addEventListener('contextmenu', onMenuKey, early);
  window.addEventListener('gesturestart', onZoom, early);
  window.addEventListener('blur', letGo, { signal });
  document.addEventListener('visibilitychange', onHidden, { signal });
  // Buttons are put elsewhere when the phone is turned round.
  window.addEventListener('resize', () => (viewDrawn = ''), { signal });

  const faceOf = (icon: IconName, size: number, spot?: TouchSpot): string =>
    `${iconMarkup(icon, size)}${spot?.told === 'inside' ? `<small></small>` : ''}`;

  const drawButton = (spot: TouchSpot, parent: HTMLElement): HTMLElement => {
    let node = buttons.get(spot.name);
    if (node === undefined) {
      node = document.createElement('button');
      node.tabIndex = -1;
      node.dataset['do'] = spot.name;
      buttons.set(spot.name, node);
      parent.append(node);
    }
    node.hidden = false;
    node.toggleAttribute('data-new', spot.isNew === true);
    const { name, icon, says, told, size, turned = 0 } = spot;
    const picture = name === 'item' && view.item !== null ? view.item : null;
    const face = JSON.stringify([
      icon,
      says,
      spot.label,
      told,
      size,
      turned,
      picture,
      spot.right,
      spot.bottom,
    ]);
    if (drawn.get(node) === face) return node;
    drawn.set(node, face);
    node.setAttribute('aria-label', spot.label ?? says);
    node.innerHTML = faceOf(icon, Math.round(Math.max(24, size * 0.46)), spot);
    const svg = node.querySelector('svg');
    if (turned !== 0 && svg !== null) svg.style.transform = `rotate(${String(turned)}deg)`;
    const small = node.querySelector('small');
    if (small !== null) small.textContent = says;
    if (told === 'beside') {
      const words = document.createElement('b');
      words.textContent = says;
      node.append(words);
    }
    if (picture !== null) {
      const held = document.createElement('i');
      held.style.backgroundImage = itemPicture(picture as ItemKind);
      node.replaceChildren(held);
    }
    node.style.setProperty('--x', String(spot.right));
    node.style.setProperty('--y', String(spot.bottom));
    node.style.setProperty('--s', String(size));
    return node;
  };

  let rowsDrawn = '';
  const drawSheet = (rows: readonly SheetRow[]): void => {
    // The same ones stay, or a finger that is on one of them would come up on another.
    const next = rows.map(({ name }) => name).join();
    if (next === rowsDrawn) return;
    rowsDrawn = next;
    sheet.replaceChildren(
      ...rows.map(({ name, icon, says }) => {
        const node = document.createElement('button');
        node.innerHTML = iconMarkup(icon, 26);
        node.append(says);
        // A click and not the finger coming down: only that may open the keyboard of a phone.
        node.addEventListener('click', () => {
          closeSheet();
          if (name === 'chat') options.openChat('');
          else if (name === 'chatCommand') options.openChat('/');
          else hands.tap(name, performance.now());
        });
        return node;
      }),
    );
  };
  const dots = document.createElement('button');
  dots.dataset['do'] = 'dots';
  dots.tabIndex = -1;
  dots.setAttribute('aria-label', 'More');
  dots.innerHTML = iconMarkup('dots', 24);
  dots.addEventListener('click', () => {
    sheet.hidden = !sheet.hidden;
  });

  const drawStick = (): void => {
    const { base, knobX, knobY, isRunning } = hands.stick;
    const { clientWidth, clientHeight } = root;
    const at = base ?? restingPlace(clientWidth, clientHeight);
    const isUseful =
      view.place !== 'menu' && !view.isDead && view.seat !== 'passenger' && view.seat !== 'cab';
    const next = `${String(isUseful)} ${String(base === null)} ${String(isRunning)} ${[at.x, at.y, knobX, knobY].map((n) => n.toFixed(1)).join(' ')}`;
    if (next === stickDrawn) return;
    stickDrawn = next;
    stick.hidden = !isUseful;
    stick.toggleAttribute('data-rests', base === null);
    stick.toggleAttribute('data-runs', isRunning && view.seat === 'foot');
    stick.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
    knob.style.transform = `translate(${knobX.toFixed(1)}px,${knobY.toFixed(1)}px)`;
  };

  return {
    view,

    sample(next, nowMs) {
      if (!mode.active) {
        if (holders.size + onGlass.size > 0) letGo();
        place = 'menu';
        return IDLE_TOUCH;
      }
      if (next === 'menu' && place !== 'menu') {
        letGo();
        closeSheet();
      }
      place = next;
      return hands.sample(next, nowMs);
    },

    draw() {
      const isShown = mode.active && view.place !== 'menu';
      if (root.hidden === isShown) root.hidden = !isShown;
      if (!isShown) return;
      drawStick();
      const next = JSON.stringify(view);
      if (next === viewDrawn) return;
      viewDrawn = next;
      root.toggleAttribute('data-builds', view.place === 'builder');
      const spots = thumbSpots(view, root.clientHeight > root.clientWidth);
      const tops = topSpots(view);
      const shown = new Set<HTMLElement>();
      for (const spot of spots) {
        const node = drawButton(spot, thumbs);
        node.className = 'up-touch-thumb';
        shown.add(node);
      }
      for (const spot of tops) shown.add(drawButton(spot, top));
      top.append(dots);
      for (const node of buttons.values()) if (!shown.has(node)) node.hidden = true;
      // The finger stays where a button was, but it does not go on pressing it.
      for (const [id, { node }] of holders) if (node.hidden) lift(id);
      const rows = sheetRows(view);
      dots.hidden = rows.length === 0;
      drawSheet(rows);
    },

    gauge(name, share) {
      const node = buttons.get(name);
      if (node === undefined) return;
      const next = share === null ? '' : String(Math.round(share * 50) * 2);
      if ((node.dataset['gauge'] ?? '') === next) return;
      if (next === '') delete node.dataset['gauge'];
      else node.dataset['gauge'] = next;
      node.style.setProperty('--g', next);
    },

    letGo,

    dispose() {
      listening.abort();
      letGo();
      root.remove();
    },
  };
}
