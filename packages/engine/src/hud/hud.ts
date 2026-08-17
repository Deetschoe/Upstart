/**
 * The player-facing HUD: health, drunkenness, the five carried items, and a prompt line.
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

export interface HudState {
  /** 0..1. */
  readonly health: number;
  /** 0..1. Hidden entirely at zero, so a sober player never sees the meter. */
  readonly drunk: number;
  readonly slots: readonly (ItemKind | null)[];
  readonly selected: number;
  /** Contextual verb, or `null` for none. */
  readonly prompt: string | null;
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
  dispose(): void;
}

const ITEM_LABEL: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'Food',
  drink: 'Drink',
  building: 'Build',
});

const ITEM_COLOUR: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: '#7bc96f',
  drink: '#d9a441',
  building: '#8fa9c4',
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
].join(';');

/**
 * @param container The element the canvas lives in. It is given `position:relative` if it is
 * still static, because the HUD is absolutely positioned and would otherwise escape to the
 * document body — which is the classic "HUD in the top-left of the page" bug.
 */
export function createHud(container: HTMLElement): Hud {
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

  const slotRow = element('div', 'display:flex;gap:8px');
  const slotNodes: HTMLDivElement[] = [];
  root.append(slotRow);

  container.append(root);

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

    update(state: HudState): void {
      const healthPercent = Math.round(Math.min(1, Math.max(0, state.health)) * 100);
      healthFill.style.width = `${String(healthPercent)}%`;
      healthFill.style.background = state.health <= LOW_HEALTH ? '#e0574f' : '#5ec27a';

      drunkTrack.style.display = state.drunk > 0 ? 'block' : 'none';
      drunkFill.style.width = `${String(Math.round(Math.min(1, state.drunk) * 100))}%`;

      prompt.style.display = state.prompt === null ? 'none' : 'block';
      if (state.prompt !== null && prompt.textContent !== state.prompt) {
        prompt.textContent = state.prompt;
      }

      ensureSlots(state.slots.length);
      for (const [index, node] of slotNodes.entries()) {
        const kind = state.slots[index] ?? null;
        const active = index === state.selected;
        node.style.boxShadow = active
          ? 'inset 0 0 0 2px rgba(232,237,247,0.85)'
          : 'inset 0 0 0 1px rgba(232,237,247,0.18)';
        node.style.color = kind === null ? 'rgba(232,237,247,0.45)' : ITEM_COLOUR[kind];
        const label = kind === null ? String(index + 1) : ITEM_LABEL[kind];
        if (node.textContent !== label) {
          node.textContent = label;
        }
      }
    },

    dispose(): void {
      root.remove();
    },
  };
}
