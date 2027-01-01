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
 * A car you can drive is worthless if nothing tells you `E` opens it. The first version of
 * driving shipped with no prompt, and the result was a car that looked broken because there
 * was no way to discover the binding. Every contextual verb goes here.
 */

import type { ItemKind } from '../gameplay/inventory.js';
import { iconMarkup, type IconName } from '../ui/icons.js';
import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  INK,
  inkVeil,
  PAPER,
  paperVeil,
  PARK,
  PLATE,
} from '../ui/paper.js';
import { ITEM_TINT, itemPicture } from './item-art.js';
import { createPhoneTile, type PhoneTile, type PhoneTileState } from './phone-tile.js';
import { promptNodes } from './prompt-text.js';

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
  /** Contextual verb, or `null` for none. Written with `prompt-text.ts`, or in plain words. */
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
   * whatever the player just did. Keys and pictures as `prompt-text.ts` writes them, or words.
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
  sushi: 'Sushi',
});

const HEALTH = '#dd3b36';
/** Below this the heart beats. Purely cosmetic; no mechanic reads it. */
const LOW_HEALTH = 0.3;
const HEART_STYLE = `
.gf-heart[data-low=true]{animation:gf-heart-low 1s ease-in-out infinite}
@keyframes gf-heart-low{0%,45%,100%{transform:none}15%{transform:scale(1.22)}30%{transform:scale(1.04)}}
[data-touch] .gf-hud{left:calc(184px + var(--sa-l))!important;right:calc(236px + var(--sa-r))!important;padding:0 0 calc(12px + var(--sa-b))!important;gap:6px!important;align-items:center!important}
[data-touch] .gf-meter{position:fixed;left:calc(12px + var(--sa-l));top:calc(10px + var(--sa-t))}
[data-touch] .gf-meter~.gf-meter{top:calc(30px + var(--sa-t))}
[data-touch] .gf-meter>:last-child{width:70px!important}
[data-touch] .gf-chat{position:fixed;left:calc(12px + var(--sa-l));bottom:max(186px + var(--sa-b),var(--kb) + 62px);z-index:6;max-width:42vw!important}
[data-touch] .gf-log{max-height:calc(100dvh - 224px - var(--sa-t) - var(--sa-b) - var(--kb)*.3);overflow:hidden;justify-content:flex-end}
[data-touch] .gf-say{position:fixed;z-index:6;left:calc(10px + var(--sa-l));right:calc(10px + var(--sa-r));bottom:calc(8px + max(var(--kb),var(--sa-b)));width:auto!important;height:46px;font-size:16px!important}
[data-touch] .gf-bar{flex-wrap:wrap-reverse;justify-content:center}
[data-touch] .gf-bar>button,[data-touch] .gf-bar [data-paint=empty]:not([data-on=true])~[data-paint=empty]:not([data-on=true]){display:none}
[data-touch] .gf-wallet{position:fixed;left:calc(112px + var(--sa-l));top:calc(3px + var(--sa-t));margin:0!important;padding:3px 9px!important;font-size:14px!important}
:has(>.up-touch[data-builds])>.gf-hud>:not(.gf-chat){display:none!important}
@media (orientation:landscape) and (max-width:640px){[data-touch] .gf-hud:not(:has(~.up-touch [data-do=horn]:not([hidden]))){right:calc(176px + var(--sa-r))!important}[data-touch] .gf-chat+*{zoom:.84}}
@media (orientation:portrait){
[data-touch] .gf-hud{left:8px!important;right:8px!important}
[data-touch] .gf-bar{flex-wrap:nowrap;max-width:100%;margin-top:calc(53vh - 62px)}
[data-touch] .gf-bar>*{flex:0 1 auto;min-width:0}
[data-touch] .gf-chat{bottom:max(260px + var(--sa-b),var(--kb) + 62px);max-width:calc(100vw - 86px)!important}
[data-touch] .gf-hud:has(~.up-touch [data-do=horn]:not([hidden])) .gf-chat{max-width:calc(100vw - 160px)!important}
[data-touch] .gf-log{max-height:36dvh}
}
@media (orientation:portrait) and (max-width:370px){[data-touch] .gf-chat+*{zoom:.8}[data-touch] .gf-bar{margin-top:calc(53vh - 44px)}[data-touch] .gf-chat{bottom:max(250px + var(--sa-b),var(--kb) + 62px)}}
`;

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

const BAR_STYLE = 'display:flex;align-items:center;gap:7px;line-height:0';
const BAR_TRACK_STYLE = [
  'width:132px',
  'height:10px',
  'border-radius:3px',
  `background:${PAPER}`,
  `box-shadow:0 0 0 1.5px ${INK}`,
  'overflow:hidden',
].join(';');
/** A strip of the same paper as the card at the top. */
const STRIP_STYLE = [
  'max-width:min(100%,460px)',
  'box-sizing:border-box',
  'min-height:42px',
  'padding:7px 13px',
  'flex-wrap:wrap',
  'align-items:center',
  'gap:4px 9px',
  'font-size:15px',
  'font-weight:700',
  'text-shadow:none',
  PLATE,
].join(';');

const SLOT_STYLE = [
  'width:44px',
  'height:44px',
  'border-radius:7px',
  'background-position:center',
  'background-size:38px',
  'background-repeat:no-repeat',
].join(';');

/** Nothing in it: enough to see that there is a place, and no more. */
const EMPTY_SLOT = paperVeil(0.5);
const SLOT_IN_HAND = `0 0 0 2.5px ${INK},0 0 0 4.5px ${PAPER}`;
const SLOT_WAITING = `0 0 0 1.5px ${inkVeil(0.5)}`;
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
  root.className = 'gf-hud';

  // First child, so it is the top of a column that flows upward from the bottom edge.
  const chatMount = element(
    'div',
    'display:flex;flex-direction:column;align-items:flex-start;max-width:100%',
  );
  chatMount.className = 'gf-chat';
  root.append(chatMount);

  addPaperStyle();
  addStyle('gf-hud-style', HEART_STYLE);
  const prompt = element('div', `${STRIP_STYLE};display:none`);
  root.append(prompt);

  const meter = (
    name: IconName,
    says: string,
    colour: string,
  ): { readonly row: HTMLElement; readonly mark: HTMLElement; readonly fill: HTMLElement } => {
    const row = element('div', BAR_STYLE);
    row.className = 'gf-meter';
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', says);
    const mark = element('span', `color:${PAPER};filter:drop-shadow(0 1px 1px rgba(0,0,0,.6))`);
    mark.className = 'gf-heart';
    mark.innerHTML = iconMarkup(name, 20);
    const track = element('div', BAR_TRACK_STYLE);
    const fill = element('div', `height:100%;width:100%;background:${colour}`);
    track.append(fill);
    row.append(mark, track);
    root.append(row);
    return { row, mark, fill };
  };
  const health = meter('heart', 'Health', HEALTH);
  const drunk = meter('drink', 'Drunk', '#b07de0');
  drunk.row.style.display = 'none';

  const note = element(
    'div',
    [
      STRIP_STYLE,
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
  slotRow.className = 'gf-bar';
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
      'padding:7px 13px',
      PLATE,
      'text-shadow:none',
      'font-size:17px',
      'font-weight:800',
      'font-variant-numeric:tabular-nums',
      'white-space:nowrap',
      'opacity:0',
    ].join(';'),
  );
  wallet.className = 'gf-wallet';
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
    const delta = element('span', `margin-left:8px;color:${change < 0 ? BRIDGE : PARK}`);
    delta.textContent = change === 0 ? '' : `${change < 0 ? '-' : '+'}$${String(Math.abs(change))}`;
    const balance = element('span', dollars < 0 ? `color:${BRIDGE}` : '');
    balance.textContent = `${dollars < 0 ? '-' : ''}$${String(Math.abs(dollars))}`;
    wallet.replaceChildren(balance, delta);
    wallet.style.transition = still() ? 'none' : `opacity ${String(NOTE_FADE_S)}s ease-out`;
    wallet.style.opacity = '1';
    walletTimer = setTimeout(() => {
      walletTimer = null;
      wallet.style.opacity = '0';
    }, WALLET_MS);
  };

  container.append(root);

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
      // For fingers, which take it by touching it: `ui/touch-controls.ts`.
      node.dataset['slot'] = String(slotNodes.length);
      slotNodes.push(node);
      slotRow.append(node);
    }
    while (slotNodes.length > count) {
      slotNodes.pop()?.remove();
    }
  };

  // What is on the screen, so that a frame in which nothing happened writes nothing at all.
  let healthDrawn = -1;
  let drunkDrawn = 0;
  let promptDrawn: string | null = null;
  let selectedDrawn = -1;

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
        health.fill.style.width = `${String(healthPercent)}%`;
        // The bar is red to begin with, so what changes is the heart.
        const isLow = healthPercent > 0 && state.health <= LOW_HEALTH;
        health.mark.style.color = isLow ? HEALTH : PAPER;
        health.mark.dataset['low'] = String(isLow && !still());
        health.row.setAttribute('aria-label', `Health ${String(healthPercent)}%`);
      }

      // Rounded up, so that the last of it is still seen.
      const drunkPercent = Math.ceil(Math.min(1, Math.max(0, state.drunk)) * 100);
      if (drunkPercent !== drunkDrawn) {
        drunkDrawn = drunkPercent;
        drunk.row.style.display = drunkPercent > 0 ? 'flex' : 'none';
        // On a phone both lie at the top left, and the card under them makes room.
        container.style.setProperty('--hud-l', drunkPercent > 0 ? '20px' : '0px');
        drunk.fill.style.width = `${String(drunkPercent)}%`;
      }

      if (state.prompt !== promptDrawn) {
        promptDrawn = state.prompt;
        prompt.style.display = state.prompt === null ? 'none' : 'flex';
        prompt.replaceChildren(...(state.prompt === null ? [] : promptNodes(state.prompt)));
      }

      if (slotNodes.length !== state.slots.length) {
        ensureSlots(state.slots.length);
        selectedDrawn = -1;
      }
      drawPhone(state.phone ?? null);
      const isSelectedNew = state.selected !== selectedDrawn;
      selectedDrawn = state.selected;
      for (const [index, node] of slotNodes.entries()) {
        const kind = state.slots[index] ?? null;
        if (isSelectedNew) {
          node.style.boxShadow = index === state.selected ? SLOT_IN_HAND : SLOT_WAITING;
          node.dataset['on'] = String(index === state.selected);
        }
        const paint = kind ?? 'empty';
        if (node.dataset['paint'] !== paint) {
          node.dataset['paint'] = paint;
          node.style.backgroundColor = kind === null ? EMPTY_SLOT : ITEM_TINT[kind];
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
      note.replaceChildren(...(text === '' ? [] : promptNodes(text)));
      note.style.transition = still() ? 'none' : `opacity ${String(NOTE_FADE_S)}s ease-out`;
      note.style.display = text === '' ? 'none' : 'flex';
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
