/**
 * Drives any DOM screen from a controller, and from the keyboard by the same rules.
 *
 * The game reads its controller once a frame inside the runtime. The menus need one before the
 * runtime exists and while it is paused, so this has its own small loop: directions move the
 * browser's real focus, Cross clicks what is focused, and the screen itself is ordinary HTML
 * that a mouse and a screen reader already understand.
 *
 * ## One press, one meaning
 *
 * Two readers of one controller would both act on the press that crosses from one to the other.
 * Three rules stop that:
 *
 * - Menus stack, and only the newest one acts.
 * - A button already down when a menu opens is not a press. That covers the way in.
 * - A button down when a menu closes is not a press for whatever is under it either. A menu
 *   under this one has been watching all along, and the game's own reader keeps back exactly
 *   the buttons that were down (`GamepadInput.release`), each until it is let go. Never the
 *   whole controller: a thumb already on the stick is somebody who wants to walk.
 *
 * Keys are caught on the way down, before the game's own listener on the window can see them.
 */

import {
  browserPads,
  padLabels,
  stick,
  type PadDevice,
  type PadLabels,
  type PadState,
} from '../input/gamepad.js';
import { uiSound } from '../audio/ui-sound.js';

export type MenuDirection = 'up' | 'down' | 'left' | 'right';

export type MenuAction =
  MenuDirection | 'confirm' | 'back' | 'previous' | 'next' | 'options' | 'alternate';

/** What just happened, for the caller to turn into a sound or a buzz. */
export type MenuFeedback = 'move' | 'confirm' | 'adjust' | 'back' | 'denied';

export type MenuDevice = 'pad' | 'keyboard' | 'mouse';

/** Indices in the W3C "standard gamepad" layout. */
const BUTTON_ACTIONS: readonly (readonly [number, MenuAction])[] = Object.freeze([
  [0, 'confirm'],
  [1, 'back'],
  [3, 'alternate'],
  [4, 'previous'],
  [5, 'next'],
  [9, 'options'],
] as const);
const DPAD: readonly (readonly [number, MenuDirection])[] = Object.freeze([
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
] as const);

const PRESS_THRESHOLD = 0.5;
/** Lower than the press, so a stick resting near the line does not chatter across it. */
const STICK_RELEASE = 0.3;
/** Long enough that a deliberate single push never moves twice. */
const REPEAT_DELAY_MS = 380;
const REPEAT_EVERY_MS = 110;

export interface MenuPadMemory {
  readonly buttons: readonly number[];
  readonly direction: MenuDirection | null;
  readonly repeatAtMs: number;
}

function directionOf(state: PadState, before: MenuDirection | null): MenuDirection | null {
  for (const [index, direction] of DPAD) {
    if ((state.buttons[index] ?? 0) >= PRESS_THRESHOLD) {
      return direction;
    }
  }
  const { x, y } = stick(state.axes[0] ?? 0, state.axes[1] ?? 0);
  if (Math.max(Math.abs(x), Math.abs(y)) < (before === null ? PRESS_THRESHOLD : STICK_RELEASE)) {
    return null;
  }
  if (Math.abs(x) > Math.abs(y)) {
    return x > 0 ? 'right' : 'left';
  }
  return y > 0 ? 'down' : 'up';
}

/** The memory of a pad that has only just been looked at: whatever is down is not news. */
export function rememberPad(state: PadState): MenuPadMemory {
  return {
    buttons: [...state.buttons],
    direction: directionOf(state, null),
    // Never repeats either: the stick has to come back to the middle first.
    repeatAtMs: Number.POSITIVE_INFINITY,
  };
}

/** One look at the pad, as menu actions. Directions repeat while held; buttons do not. */
export function stepMenuPad(
  state: PadState,
  memory: MenuPadMemory,
  nowMs: number,
): { readonly actions: readonly MenuAction[]; readonly memory: MenuPadMemory } {
  const actions: MenuAction[] = [];
  const direction = directionOf(state, memory.direction);
  let repeatAtMs = memory.repeatAtMs;
  if (direction !== null) {
    if (direction !== memory.direction) {
      actions.push(direction);
      repeatAtMs = nowMs + REPEAT_DELAY_MS;
    } else if (nowMs >= repeatAtMs) {
      actions.push(direction);
      repeatAtMs = nowMs + REPEAT_EVERY_MS;
    }
  }
  for (const [index, action] of BUTTON_ACTIONS) {
    if (
      (state.buttons[index] ?? 0) >= PRESS_THRESHOLD &&
      (memory.buttons[index] ?? 0) < PRESS_THRESHOLD
    ) {
      actions.push(action);
    }
  }
  return { actions, memory: { buttons: [...state.buttons], direction, repeatAtMs } };
}

export interface MenuBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Which box a direction leads to from `current`, or `null` when there is none.
 *
 * By where things are on the screen rather than by their order in the document, because where
 * they are is all the player can see. Up and down wrap round, as a list does; left and right
 * do not, since falling off a row onto another one is never what was meant.
 */
export function pickNext(
  boxes: readonly MenuBox[],
  current: number,
  direction: MenuDirection,
): number | null {
  const from = boxes[current];
  if (from === undefined) {
    return boxes.length > 0 ? 0 : null;
  }
  const vertical = direction === 'up' || direction === 'down';
  const sign = direction === 'down' || direction === 'right' ? 1 : -1;
  const span = (box: MenuBox): readonly [number, number, number, number] =>
    vertical
      ? [box.top, box.bottom, box.left, box.right]
      : [box.left, box.right, box.top, box.bottom];
  const [near, far, sideStart, sideEnd] = span(from);

  let best: number | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let wrapped: number | null = null;
  let wrappedScore = Number.POSITIVE_INFINITY;
  boxes.forEach((box, index) => {
    if (index === current) {
      return;
    }
    const [start, end, otherStart, otherEnd] = span(box);
    const aside = Math.max(0, otherStart - sideEnd, sideStart - otherEnd);
    const drift = Math.abs((otherStart + otherEnd - sideStart - sideEnd) / 2);
    const ahead = ((start + end - near - far) / 2) * sign;
    // Neighbours on the same line overlap along the travel axis; they are beside, not ahead.
    const overlap = Math.min(far, end) - Math.max(near, start);
    const beside = overlap > Math.min(far - near, end - start) / 2;
    if (beside) {
      return;
    }
    if (ahead > 0) {
      const score = ahead + aside * 2 + drift * 0.1;
      if (score < bestScore) {
        best = index;
        bestScore = score;
      }
    } else {
      const score = ahead + aside * 2 + drift * 0.1;
      if (score < wrappedScore) {
        wrapped = index;
        wrappedScore = score;
      }
    }
  });
  return best ?? (vertical ? wrapped : null);
}

/** Dispatched on a focused control before Cross clicks it. Cancel it to do something else. */
export const MENU_CONFIRM_EVENT = 'menupadconfirm';

/** Where the sticks and triggers are now, for a screen that turns or drags something. */
export interface MenuSticks {
  /** `-1`–`1`, right and down positive, with the dead zone taken out. */
  readonly left: { readonly x: number; readonly y: number };
  readonly right: { readonly x: number; readonly y: number };
  /** `0`–`1`. */
  readonly leftTrigger: number;
  readonly rightTrigger: number;
  readonly deltaS: number;
}

export interface MenuPadOptions {
  /** Focus stays inside this element. */
  readonly root: HTMLElement;
  /** Circle or `Escape`. Left out, neither does anything. */
  readonly onBack?: () => void;
  /** L1 / R1, or `Page Up` / `Page Down`. */
  readonly onSection?: (step: -1 | 1) => void;
  /** The Options button. */
  readonly onOptions?: () => void;
  /**
   * Called every frame a stick or trigger is off its rest.
   *
   * @returns Whether the left stick was used, and so must not also move the focus. The D-pad
   *   always does, or there would be no way out.
   */
  readonly onSticks?: (sticks: MenuSticks) => boolean;
  /** Offered every unmodified key first. @returns Whether it was used. */
  readonly onKey?: (event: KeyboardEvent) => boolean;
  /** Keys, by `code`, that stay the game's: a card shown over a moving street owns only its own. */
  readonly passKeys?: readonly string[];
  readonly onFeedback?: (kind: MenuFeedback, device: MenuDevice) => void;
  /** What it sounds like. Left out, like every other menu. */
  readonly sound?: (kind: MenuFeedback) => void;
  /** The device in use, the labels on it, or whether a pad is awake has changed. */
  readonly onDeviceChange?: (pad: MenuPad) => void;
  /** Pointing at a control focuses it, so there is only ever one highlight. Off by default. */
  readonly hoverFocus?: boolean;
  /** Injected for tests. */
  readonly readPads?: () => readonly (PadDevice | null)[];
}

export interface MenuPad {
  readonly device: MenuDevice;
  /** Whether a usable controller is awake. Browsers hide one until a button is pressed. */
  readonly connected: boolean;
  readonly labels: PadLabels;
  /** Focuses `target`, else the element marked `data-menu-initial`, else the first control. */
  focus(target?: HTMLElement | null): void;
  /** Stops listening and puts focus back where it was before. */
  dispose(): void;
}

function usable(pad: PadDevice | null): pad is PadDevice {
  return pad?.connected === true && pad.mapping === 'standard';
}

const isHeld = (pad: PadDevice): boolean => pad.buttons.some((button) => button.pressed);

/** Open menus, newest last. */
const stack: object[] = [];

/**
 * Whether the controller belongs to a menu rather than to the game.
 *
 * The game keeps sampling its pad every frame and throws the result away while this is true.
 */
export function menuPadOwnsInput(): boolean {
  return stack.length > 0;
}

const CONTROLS = [
  'button',
  'a[href]',
  'input:not([type=hidden])',
  'select',
  'textarea',
  '[tabindex]:not([tabindex="-1"])',
  '[role=radio]',
  '[role=tab]',
].join(',');
const TEXT_TYPES = /^(text|search|email|url|tel|password|number)$/;
/** One stop each: up and down pass over the group, left and right move inside it. */
const GROUPS = '[role=radiogroup],[role=tablist]';
const MEMBERS = '[role=radio],[role=tab]';

function isTextField(node: Element | null): boolean {
  return (
    node instanceof HTMLTextAreaElement ||
    (node instanceof HTMLInputElement && TEXT_TYPES.test(node.type))
  );
}

function isUsable(node: HTMLElement): boolean {
  return (
    !node.matches(':disabled,[aria-disabled=true]') &&
    // A screen on its way out is a picture of one, and has nothing left to press.
    node.closest('[inert]') === null &&
    node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== 'hidden'
  );
}

/** Focus lands on it, so that its reason can be read. Pressing it is still refused. */
function isLockedInSight(node: HTMLElement): boolean {
  return node.matches('[data-locked]') && node.getClientRects().length > 0;
}

function membersOf(group: Element): HTMLElement[] {
  return [...group.querySelectorAll<HTMLElement>(MEMBERS)].filter(isUsable);
}

function chosenOf(members: readonly HTMLElement[]): HTMLElement | undefined {
  return members.find((node) => node.matches('[aria-checked=true],[aria-selected=true]'));
}

/** Everything focus can land on, with each group standing in as its chosen member. */
function stopsIn(root: HTMLElement, withText: boolean): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter((node) => {
    if (!(isUsable(node) || isLockedInSight(node)) || (!withText && isTextField(node))) {
      return false;
    }
    const group = node.matches(MEMBERS) ? node.closest(GROUPS) : null;
    if (group === null) {
      return true;
    }
    const members = membersOf(group);
    return node === (chosenOf(members) ?? members[0]);
  });
}

/** A group is as wide as the group, so a row above or below it leads there from anywhere. */
function boxOf(node: HTMLElement): MenuBox {
  const group = node.matches(MEMBERS) ? node.closest(GROUPS) : null;
  return (group ?? node).getBoundingClientRect();
}

export function createMenuPad(options: MenuPadOptions): MenuPad {
  const { root, readPads = browserPads } = options;
  const sound =
    options.sound ??
    ((kind: MenuFeedback): void => {
      uiSound.menu(kind);
    });
  const token = {};
  stack.push(token);
  const restoreTo = document.activeElement;

  let device: MenuDevice = 'mouse';
  let current: PadDevice | null = null;
  let memory: MenuPadMemory | null = null;
  let polledMs = 0;
  let lastFocused: HTMLElement | null = null;
  let disposed = false;

  const isTop = (): boolean => stack.at(-1) === token;
  uiSound.prepare();
  const feedback = (kind: MenuFeedback): void => {
    sound(kind);
    options.onFeedback?.(kind, device);
  };

  const setDevice = (next: MenuDevice): void => {
    if (next === device && root.dataset['menuDevice'] === next) {
      return;
    }
    device = next;
    root.dataset['menuDevice'] = next;
    options.onDeviceChange?.(api);
  };

  const focused = (): HTMLElement | null => {
    const active = document.activeElement;
    return active instanceof HTMLElement && active !== root && root.contains(active)
      ? active
      : null;
  };

  const focusOn = (node: HTMLElement): void => {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  /** Text with nothing to focus in it — a page of bindings — still has to be readable. */
  const scroll = (direction: MenuDirection): boolean => {
    if (direction === 'left' || direction === 'right') {
      return false;
    }
    for (const pane of root.querySelectorAll<HTMLElement>('[data-menu-scroll]')) {
      const before = pane.scrollTop;
      pane.scrollTop += direction === 'down' ? 64 : -64;
      if (pane.scrollTop !== before) {
        return true;
      }
    }
    return false;
  };

  /** Left and right on a control that has a value. @returns Whether it took the press. */
  const adjust = (node: HTMLElement, step: -1 | 1): boolean => {
    const group = node.matches(MEMBERS) ? node.closest(GROUPS) : null;
    if (group !== null) {
      const members = membersOf(group);
      const next = members[members.indexOf(node) + step];
      if (next === undefined) {
        feedback('denied');
      } else {
        focusOn(next);
        next.click();
      }
      return true;
    }
    if (node instanceof HTMLInputElement && node.type === 'range') {
      const before = node.value;
      if (step > 0) node.stepUp();
      else node.stepDown();
      if (node.value === before) {
        feedback('denied');
      } else {
        node.dispatchEvent(new Event('input', { bubbles: true }));
        node.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
    if (node instanceof HTMLSelectElement) {
      const next = node.selectedIndex + step;
      if (next >= 0 && next < node.options.length) {
        node.selectedIndex = next;
        node.dispatchEvent(new Event('change', { bubbles: true }));
        feedback('adjust');
      } else {
        feedback('denied');
      }
      return true;
    }
    if (node.getAttribute('role') === 'switch') {
      if ((node.getAttribute('aria-checked') === 'true') !== step > 0) {
        node.click();
      }
      return true;
    }
    return false;
  };

  /**
   * Up and down go through all of a scrolling part before leaving it. What is scrolled out of
   * sight lies, by its box, underneath whatever comes after the part, and would be skipped.
   */
  const withinPane = (
    stops: readonly HTMLElement[],
    from: HTMLElement,
    direction: MenuDirection,
  ): HTMLElement | undefined => {
    const pane = from.closest<HTMLElement>('[data-menu-scroll]');
    if (pane === null || direction === 'left' || direction === 'right') {
      return undefined;
    }
    const inside = stops.filter((stop) => pane.contains(stop));
    const next = pickNext(inside.map(boxOf), inside.indexOf(from), direction);
    const target = next === null ? undefined : inside[next];
    if (target === undefined) {
      return undefined;
    }
    // Coming round to the other end means there was nothing further on in here.
    const by = boxOf(target).top - boxOf(from).top;
    return (direction === 'down' ? by > 0 : by < 0) ? target : undefined;
  };

  const move = (direction: MenuDirection): void => {
    const from = focused();
    if (from === null) {
      // Focus was lost to a click on nothing. The first push only shows where you are.
      api.focus(lastFocused);
      return;
    }
    if (direction === 'left' || direction === 'right') {
      if (adjust(from, direction === 'right' ? 1 : -1)) {
        return;
      }
    }
    const stops = stopsIn(root, device !== 'pad');
    let index = stops.indexOf(from);
    if (index < 0) {
      // Standing on something this device cannot land on: a name field, for a controller.
      stops.push(from);
      index = stops.length - 1;
    }
    const next = pickNext(stops.map(boxOf), index, direction);
    const target = withinPane(stops, from, direction) ?? (next === null ? undefined : stops[next]);
    if (target === undefined) {
      feedback(scroll(direction) ? 'move' : 'denied');
      return;
    }
    focusOn(target);
    feedback('move');
  };

  const confirm = (): void => {
    const node = focused();
    if (node === null) {
      api.focus(lastFocused);
      return;
    }
    if (isTextField(node)) {
      // A controller cannot type, so Cross on a field moves on past it.
      move('down');
      return;
    }
    if (!isUsable(node)) {
      feedback('denied');
      return;
    }
    if (node.dispatchEvent(new CustomEvent(MENU_CONFIRM_EVENT, { cancelable: true }))) {
      node.click();
    } else {
      feedback('adjust');
    }
  };

  const back = (): void => {
    if (options.onBack === undefined) {
      feedback('denied');
      return;
    }
    feedback('back');
    options.onBack();
  };

  const act = (action: MenuAction): void => {
    switch (action) {
      case 'confirm':
        confirm();
        return;
      case 'back':
        back();
        return;
      case 'previous':
        options.onSection?.(-1);
        return;
      case 'next':
        options.onSection?.(1);
        return;
      case 'options':
        options.onOptions?.();
        return;
      case 'alternate':
        return;
      default:
        move(action);
    }
  };

  // ---- controller ----------------------------------------------------------

  /** The pad in use, or whichever one was just touched. Same rule as the game's own. */
  const choose = (pads: readonly (PadDevice | null)[]): PadDevice | null => {
    const awake = pads.filter(usable);
    const kept = awake.find((pad) => pad.index === current?.index);
    if (kept !== undefined && isHeld(kept)) {
      return kept;
    }
    return awake.find(isHeld) ?? kept ?? awake[0] ?? null;
  };

  const poll = (nowMs: number): void => {
    const pads = readPads();
    const pad = choose(pads);
    const changed = pad?.id !== current?.id || pad?.index !== current?.index;
    if (changed) {
      memory = null;
    }
    // Before the callback, which reads both off the API.
    const woke = current === null && pad !== null && isHeld(pad);
    current = pad;
    if (changed) {
      options.onDeviceChange?.(api);
    }
    const quiet = !isTop() || document.hidden;
    if (pad === null) {
      return;
    }
    const state: PadState = {
      axes: pad.axes,
      buttons: pad.buttons.map((button) =>
        button.pressed ? Math.max(1, button.value) : button.value,
      ),
    };
    if (memory === null) {
      memory = rememberPad(state);
      // The press that woke the pad does nothing else, but it does say what is in their hands.
      if (woke && !quiet) {
        setDevice('pad');
      }
      return;
    }
    const deltaS = Math.min(0.1, Math.max(0, nowMs - polledMs) / 1000);
    polledMs = nowMs;
    const left = stick(state.axes[0] ?? 0, state.axes[1] ?? 0);
    const right = stick(state.axes[2] ?? 0, state.axes[3] ?? 0);
    const leftTrigger = state.buttons[6] ?? 0;
    const rightTrigger = state.buttons[7] ?? 0;
    let taken = false;
    if (
      !quiet &&
      options.onSticks !== undefined &&
      [left.x, left.y, right.x, right.y, leftTrigger, rightTrigger].some(
        (value) => Math.abs(value) > 0.02,
      )
    ) {
      setDevice('pad');
      taken = options.onSticks({ left, right, leftTrigger, rightTrigger, deltaS });
    }
    const step = stepMenuPad(
      taken ? { ...state, axes: [0, 0, ...state.axes.slice(2)] } : state,
      memory,
      nowMs,
    );
    memory = step.memory;
    if (quiet) {
      return;
    }
    for (const action of step.actions) {
      setDevice('pad');
      act(action);
      // An action may have closed this menu or opened another over it.
      if (disposed || !isTop()) {
        return;
      }
    }
  };

  let frame = 0;
  const tick = (nowMs: number): void => {
    if (disposed) {
      return;
    }
    frame = requestAnimationFrame(tick);
    poll(nowMs);
  };
  frame = requestAnimationFrame(tick);

  // ---- keyboard and mouse --------------------------------------------------

  const tab = (step: -1 | 1): void => {
    const stops = stopsIn(root, true);
    const from = focused();
    const index = from === null ? -1 : stops.indexOf(from);
    const next = index < 0 ? (step > 0 ? 0 : stops.length - 1) : index + step;
    const target = stops[(next + stops.length) % stops.length];
    if (target !== undefined) {
      focusOn(target);
      feedback('move');
    }
  };

  /** @returns Whether the key was used, and so must not also scroll or type. */
  const onKey = (event: KeyboardEvent): boolean => {
    const typing = isTextField(document.activeElement);
    switch (event.code) {
      case 'ArrowUp':
        move('up');
        return true;
      case 'ArrowDown':
        move('down');
        return true;
      case 'ArrowLeft':
      case 'ArrowRight':
        if (typing) {
          return false;
        }
        move(event.code === 'ArrowLeft' ? 'left' : 'right');
        return true;
      case 'Tab':
        tab(event.shiftKey ? -1 : 1);
        return true;
      case 'Escape':
        if (!event.repeat) {
          back();
        }
        return true;
      case 'PageUp':
      case 'PageDown':
        if (options.onSection === undefined) {
          return false;
        }
        options.onSection(event.code === 'PageUp' ? -1 : 1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
        // The browser turns this one into a click. Held down, it would do so repeatedly, and
        // walk straight through whatever the first click opened.
        return event.repeat;
      default:
        return false;
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!isTop() || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (target instanceof Element && target !== document.body && !root.contains(target)) {
      return;
    }
    // Not while somebody types: then a letter is a letter, and nobody walks off over a word.
    if (options.passKeys?.includes(event.code) === true && !isTextField(document.activeElement)) {
      return;
    }
    // The game listens on this same window, on the way back up. It must not hear a menu's keys.
    event.stopPropagation();
    setDevice('keyboard');
    if (options.onKey?.(event) === true || onKey(event)) {
      event.preventDefault();
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    // Browsers send a move when the page shifts under a still pointer. That is not the mouse
    // being picked up, and it would steal the highlight from a controller.
    if (!isTop() || (event.movementX === 0 && event.movementY === 0)) {
      return;
    }
    setDevice('mouse');
    if (options.hoverFocus !== true || !(event.target instanceof Element)) {
      return;
    }
    const over = event.target.closest<HTMLElement>(CONTROLS);
    if (
      over !== null &&
      over !== document.activeElement &&
      root.contains(over) &&
      isUsable(over) &&
      // Pointing along a row of choices must not look like choosing one.
      !over.matches(MEMBERS)
    ) {
      over.focus({ preventScroll: true });
      feedback('move');
    }
  };

  const onMouseDown = (event: MouseEvent): void => {
    setDevice('mouse');
    // A click on the background would drop focus on the floor, and the highlight with it.
    if (
      options.hoverFocus === true &&
      event.target instanceof Element &&
      event.target.closest(CONTROLS + ',label') === null
    ) {
      event.preventDefault();
    }
  };

  const onClick = (event: MouseEvent): void => {
    const node = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    if (node === null || !(node instanceof HTMLElement) || !isUsable(node)) {
      return;
    }
    if (isTextField(node) || node.matches('[type=range],select')) {
      return;
    }
    feedback(
      node.matches('[data-menu-back]')
        ? 'back'
        : node.matches('[role=radio],[role=tab],[role=switch],[type=checkbox],[type=radio]')
          ? 'adjust'
          : 'confirm',
    );
  };

  const onInput = (event: Event): void => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'range') {
      feedback('adjust');
    }
  };

  const onFocusIn = (event: FocusEvent): void => {
    if (event.target instanceof HTMLElement && event.target !== root) {
      lastFocused = event.target;
    }
  };

  window.addEventListener('keydown', onKeyDown, true);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('click', onClick, true);
  root.addEventListener('input', onInput);
  root.addEventListener('focusin', onFocusIn);

  const api: MenuPad = {
    get device(): MenuDevice {
      return device;
    },

    get connected(): boolean {
      return current !== null;
    },

    get labels(): PadLabels {
      return padLabels(current?.id ?? '');
    },

    focus(target?: HTMLElement | null): void {
      const wanted =
        target !== null && target !== undefined && root.contains(target) && isUsable(target)
          ? target
          : root.querySelector<HTMLElement>('[data-menu-initial]');
      const node =
        wanted !== null && isUsable(wanted) ? wanted : stopsIn(root, device !== 'pad')[0];
      if (node !== undefined) {
        focusOn(node);
      }
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown, true);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('mousedown', onMouseDown);
      root.removeEventListener('click', onClick, true);
      root.removeEventListener('input', onInput);
      root.removeEventListener('focusin', onFocusIn);
      stack.splice(stack.indexOf(token), 1);
      if (restoreTo instanceof HTMLElement && restoreTo.isConnected) {
        restoreTo.focus({ preventScroll: true });
      }
    },
  };

  // Seeded now rather than on the first frame, so the press that opened this menu is already
  // known to be down however quickly it is let go and pressed again.
  poll(performance.now());
  root.dataset['menuDevice'] = device = current === null ? 'mouse' : 'pad';
  return api;
}
