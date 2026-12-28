/**
 * The player-facing HUD: health, drunkenness, the item bar with the phone at its end, and a prompt line.
 *
 * Deliberately separate from `debug/overlay.ts`. That one is F3 diagnostics — frame time,
 * draw calls, tile residency — and is meant to be off. This one is part of the game and is
 * meant to be on, so folding them together would mean the player either sees the profiler or
 * loses their health bar.
 *
 * DOM, not a rendered layer. A canvas HUD costs draw calls against a hard budget and buys
 * nothing here; the browser already has a text renderer and it is free.
 *
 * ## Why the prompt line exists
 *
 * A car you can drive is worthless if nothing tells you `F` opens it. The first version of
 * driving shipped with no prompt, and the result was a car that looked broken because there
 * was no way to discover the binding. Every contextual verb goes here.
 */

import type { ItemKind } from '../gameplay/inventory.js';
import { itemPicture } from './item-art.js';
import { createPhoneTile, type PhoneTile, type PhoneTileState } from './phone-tile.js';

export interface HudState {
  /** 0..1. */
  readonly health: number;
  /** 0..1. Hidden entirely at zero, so a sober player never sees the meter. */
  readonly drunk: number;
  readonly slots: readonly (ItemKind | null)[];
  /** The lit slot. Any number that is none of them lights none, as while the phone is in hand. */
  readonly selected: number;
  /** The phone at the end of the bar, or `null` where nobody has one. */
  readonly phone?: PhoneTileState | null;
  /** Contextual verb, or `null` for none. */
  readonly prompt: string | null;
  /** What is in the wallet. Shown for a moment whenever it changes. */
  readonly dollars?: number;
}

export interface Hud {
  /**
   * Where the chat block mounts: the top of the bottom-left column, above the prompt line.
   *
   * A mount point rather than chat being built here, because chat owns its own lifetime and
   * has rules in it, and because the HUD should not have to know what a command is. But it
   * has to be *this* column: the HUD is bottom-anchored and so is chat, and two independently
   * bottom-anchored overlays sit on top of each other. Sharing the flex column means the log
   * grows upward off the top of the stack and the layout maths is the browser's problem.
   */
  readonly chatMount: HTMLElement;
  update(state: HudState): void;
  /** Another purse from here on. Its balance is a new start, not something spent or earned. */
  changePurse(): void;
  /**
   * One short line over the slots that fades by itself: what was picked up, what is in hand, why
   * nothing happened. A new one replaces the old, because only the newest is an answer to
   * whatever the player just did.
   */
  note(text: string, forMs?: number): void;
  /**
   * Bumps one slot, so the eye goes to the box that changed. One past the last is the phone.
   * Still under reduced motion.
   */
  pulse(index: number): void;
  dispose(): void;
}

export interface HudOptions {
  /** Read each time, because the setting can be changed in the middle of a session. */
  readonly reduceMotion?: () => boolean;
  /** The phone's tile was clicked. */
  readonly onPhone?: () => void;
}

/** Long enough to read five words while running, short enough not to sit over the street. */
const NOTE_MS = 1800;
const NOTE_FADE_S = 0.25;

const ITEM_LABEL: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'Food',
  drink: 'Drink',
  building: 'Build',
  laptop: 'Laptop',
  coffee: 'Coffee',
  boardingPass: 'Pass',
});

/** Behind the drawing: enough of a tint to tell two boxes apart from the corner of an eye. */
const ITEM_COLOUR: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'rgba(123,201,111,0.4)',
  drink: 'rgba(217,164,65,0.4)',
  building: 'rgba(143,169,196,0.42)',
  laptop: 'rgba(120,150,190,0.45)',
  coffee: 'rgba(196,140,98,0.45)',
  boardingPass: 'rgba(111,179,201,0.42)',
});

/** Below this the health bar turns red. Purely cosmetic; no mechanic reads it. */
const LOW_HEALTH = 0.3;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

const ROOT_STYLE = [
  'position:absolute',
  'inset:auto 0 0 0',
  'padding:16px',
  'display:flex',
  'flex-direction:column',
  'gap:10px',
  'align-items:flex-start',
  'pointer-events:none',
  "font:500 13px/1.4 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
  'color:#e8edf7',
  'text-shadow:0 1px 2px rgba(0,0,0,0.75)',
  'user-select:none',
].join(';');

const BAR_TRACK_STYLE = [
  'width:220px',
  'height:10px',
  'border-radius:5px',
  'background:rgba(10,14,22,0.66)',
  'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.18)',
  'overflow:hidden',
].join(';');

const SLOT_STYLE = [
  'width:44px',
  'height:44px',
  'border-radius:8px',
  'background:rgba(10,14,22,0.6)',
  'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.18)',
  'display:flex',
  'align-items:center',
  'justify-content:center',
  'font-size:10px',
  'letter-spacing:0.03em',
  'color:rgba(232,237,247,0.62)',
  'background-position:center',
  'background-size:38px',
  'background-repeat:no-repeat',
].join(';');

const EMPTY_SLOT = 'rgba(10,14,22,0.6)';
const SLOT_IN_HAND = 'inset 0 0 0 2px rgba(232,237,247,0.85)';
const SLOT_WAITING = 'inset 0 0 0 1px rgba(232,237,247,0.18)';
const WALLET_MS = 4000;

/**
 * @param container The element the canvas lives in. It is given `position:relative` if it is
 * still static, because the HUD is absolutely positioned and would otherwise escape to the
 * document body — which is the classic "HUD in the top-left of the page" bug.
 */
export function createHud(container: HTMLElement, options: HudOptions = {}): Hud {
  const still = (): boolean => options.reduceMotion?.() ?? false;
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }

  const root = element('div', ROOT_STYLE);

  // First child, so it is the top of a column that flows upward from the bottom edge.
  const chatMount = element(
    'div',
    'display:flex;flex-direction:column;align-items:flex-start;max-width:100%',
  );
  root.append(chatMount);

  const prompt = element(
    'div',
    [
      'padding:6px 12px',
      'border-radius:6px',
      'background:rgba(10,14,22,0.72)',
      'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.2)',
      'font-weight:600',
    ].join(';'),
  );
  root.append(prompt);

  const healthTrack = element('div', BAR_TRACK_STYLE);
  const healthFill = element('div', 'height:100%;width:100%;background:#5ec27a');
  healthTrack.append(healthFill);
  root.append(healthTrack);

  const drunkTrack = element('div', BAR_TRACK_STYLE);
  const drunkFill = element('div', 'height:100%;width:0%;background:#b07de0');
  drunkTrack.append(drunkFill);
  root.append(drunkTrack);

  const note = element(
    'div',
    [
      'max-width:min(100%,460px)',
      'box-sizing:border-box',
      'padding:5px 11px',
      'border-radius:6px',
      'background:rgba(10,14,22,0.72)',
      'font-weight:600',
      // Out of the column while it says nothing, so it does not hold the health bar up.
      'display:none',
      'opacity:0',
    ].join(';'),
  );
  // Announced rather than only drawn: it is the one place the game says a bag is full.
  note.setAttribute('role', 'status');
  // Above the rest of the column, so that coming and going it moves nothing but the chat.
  root.insertBefore(note, prompt);
  let noteTimer: ReturnType<typeof setTimeout> | null = null;

  const slotRow = element('div', 'display:flex;gap:8px;align-items:center');
  const slotNodes: HTMLDivElement[] = [];
  root.append(slotRow);
  // Made with the first phone there is, so that a world without one has nothing of it.
  let phoneTile: PhoneTile | null = null;

  // Beside the slots, so that it coming and going never moves anything above it.
  const wallet = element(
    'div',
    [
      'order:1',
      'margin-left:6px',
      'padding:5px 11px',
      'border-radius:8px',
      'background:rgba(10,14,22,0.72)',
      'font-size:16px',
      'font-weight:700',
      'font-variant-numeric:tabular-nums',
      'white-space:nowrap',
      'opacity:0',
    ].join(';'),
  );
  slotRow.append(wallet);
  let dollarsShown: number | null = null;
  /** Several sales in a row are one change to read, not three. */
  let dollarsFrom = 0;
  let walletTimer: ReturnType<typeof setTimeout> | null = null;

  const showWallet = (dollars: number): void => {
    if (dollars === dollarsShown) {
      return;
    }
    const before = dollarsShown;
    dollarsShown = dollars;
    if (before === null) {
      // The balance a visit starts with is not news.
      return;
    }
    if (walletTimer === null) {
      dollarsFrom = before;
    } else {
      clearTimeout(walletTimer);
    }
    const change = dollars - dollarsFrom;
    const delta = element('span', `margin-left:8px;color:${change < 0 ? '#ffb9a8' : '#9fe0b0'}`);
    delta.textContent = change === 0 ? '' : `${change < 0 ? '-' : '+'}$${String(Math.abs(change))}`;
    wallet.replaceChildren(`$${String(dollars)}`, delta);
    wallet.style.transition = still() ? 'none' : `opacity ${String(NOTE_FADE_S)}s ease-out`;
    wallet.style.opacity = '1';
    walletTimer = setTimeout(() => {
      walletTimer = null;
      wallet.style.opacity = '0';
    }, WALLET_MS);
  };

  container.append(root);

  // What is on the page, so that a frame in which nothing changed writes nothing to it.
  let healthDrawn = -1;
  let drunkDrawn = -1;
  let promptDrawn: string | null | undefined;

  const drawPhone = (state: PhoneTileState | null): void => {
    if (state === null) {
      phoneTile?.element.remove();
      phoneTile = null;
      return;
    }
    if (phoneTile === null) {
      phoneTile = createPhoneTile({
        style: SLOT_STYLE,
        ringInHand: SLOT_IN_HAND,
        ringWaiting: SLOT_WAITING,
        onOpen: () => options.onPhone?.(),
      });
      // After the slots and before the wallet, whichever of them is put in the row first.
      phoneTile.element.style.order = '1';
      slotRow.insertBefore(phoneTile.element, wallet);
    }
    phoneTile.update(state);
  };

  /** Rebuilt only when the slot count changes, which in practice means once. */
  const ensureSlots = (count: number): void => {
    while (slotNodes.length < count) {
      const node = element('div', SLOT_STYLE);
      slotNodes.push(node);
      slotRow.append(node);
    }
    while (slotNodes.length > count) {
      slotNodes.pop()?.remove();
    }
  };

  return {
    chatMount,

    changePurse(): void {
      dollarsShown = null;
      if (walletTimer !== null) clearTimeout(walletTimer);
      walletTimer = null;
      wallet.style.opacity = '0';
    },

    update(state: HudState): void {
      const healthPercent = Math.round(Math.min(1, Math.max(0, state.health)) * 100);
      if (healthPercent !== healthDrawn) {
        healthDrawn = healthPercent;
        healthFill.style.width = `${String(healthPercent)}%`;
        healthFill.style.background = healthPercent <= LOW_HEALTH * 100 ? '#e0574f' : '#5ec27a';
      }

      const drunkPercent = Math.ceil(Math.min(1, Math.max(0, state.drunk)) * 100);
      if (drunkPercent !== drunkDrawn) {
        drunkDrawn = drunkPercent;
        drunkTrack.style.display = drunkPercent > 0 ? 'block' : 'none';
        drunkFill.style.width = `${String(drunkPercent)}%`;
      }

      if (state.prompt !== promptDrawn) {
        promptDrawn = state.prompt;
        prompt.style.display = state.prompt === null ? 'none' : 'block';
        if (state.prompt !== null) prompt.textContent = state.prompt;
      }

      ensureSlots(state.slots.length);
      drawPhone(state.phone ?? null);
      for (const [index, node] of slotNodes.entries()) {
        const kind = state.slots[index] ?? null;
        const ring = index === state.selected ? 'inHand' : 'waiting';
        if (node.dataset['ring'] !== ring) {
          node.dataset['ring'] = ring;
          node.style.boxShadow = ring === 'inHand' ? SLOT_IN_HAND : SLOT_WAITING;
        }
        const paint = kind ?? 'empty';
        if (node.dataset['paint'] !== paint) {
          node.dataset['paint'] = paint;
          node.textContent = kind === null ? String(index + 1) : '';
          node.style.backgroundColor = kind === null ? EMPTY_SLOT : ITEM_COLOUR[kind];
          node.style.backgroundImage = kind === null ? 'none' : itemPicture(kind);
          node.setAttribute('role', 'img');
          node.setAttribute(
            'aria-label',
            `Slot ${String(index + 1)}: ${kind === null ? 'empty' : ITEM_LABEL[kind]}`,
          );
        }
      }
      if (state.dollars !== undefined) {
        showWallet(state.dollars);
      }
    },

    note(text: string, forMs = NOTE_MS): void {
      note.textContent = text;
      note.style.transition = still() ? 'none' : `opacity ${String(NOTE_FADE_S)}s ease-out`;
      note.style.display = text === '' ? 'none' : 'block';
      note.style.opacity = '1';
      if (noteTimer !== null) {
        clearTimeout(noteTimer);
      }
      noteTimer = setTimeout(() => {
        note.style.opacity = '0';
        noteTimer = setTimeout(() => {
          noteTimer = null;
          note.style.display = 'none';
        }, NOTE_FADE_S * 1000);
      }, forMs);
    },

    pulse(index: number): void {
      if (still()) {
        return;
      }
      const node = index === slotNodes.length ? phoneTile?.element : slotNodes[index];
      node?.animate(
        [{ transform: 'scale(1.22)' }, { transform: 'scale(0.96)' }, { transform: 'scale(1)' }],
        { duration: 220, easing: 'ease-out' },
      );
    },

    dispose(): void {
      if (noteTimer !== null) {
        clearTimeout(noteTimer);
      }
      if (walletTimer !== null) {
        clearTimeout(walletTimer);
      }
      root.remove();
    },
  };
}
