/**
 * The inventory screen: twenty slots, and the player's own character turning above them.
 *
 * `E` opens it in every mode, driving included, because it is a piece of UI rather than a
 * gameplay verb — the one thing it must not do is fire while chat owns the keyboard.
 *
 * ## Why this is not a mouse UI
 *
 * The HUD root is `pointer-events: none` and the follow camera holds pointer lock. Clicking a
 * slot would mean releasing the lock on open and re-acquiring it on close, and Chrome throttles
 * a re-request that follows an exit too closely — which shows up as a camera that will not
 * turn for a second after the player closes their bag. Arrow keys and `Enter` cost the player
 * nothing they do not already have their hand on, and cost the camera nothing at all.
 *
 * ## Why the navigation is a separate pure function
 *
 * `vitest.config.ts` runs the workspace in the `node` environment and neither jsdom nor
 * happy-dom is installed, so DOM code here cannot be asserted at all. The established
 * workaround — `packages/editor/src/ui/palette.ts:19-23` — is to keep the logic in an exported
 * function and leave the DOM half thin. {@link moveCursor} is that function.
 */

import { QUICK_SLOTS, type ItemKind } from '../gameplay/inventory.js';

/** Slots per row on the screen. Five, so a row lines up with the quick bar beneath it. */
export const SCREEN_COLUMNS = QUICK_SLOTS;

/** Keys the screen consumes while it is open. */
export const SCREEN_KEYS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  'Escape',
]);

/**
 * Where the cursor goes for an arrow key.
 *
 * Rows wrap top to bottom and columns wrap left to right, so the cursor can always reach
 * every slot without the player learning where the edges are. Out-of-range cursors clamp
 * into the grid rather than throwing — the caller is a keyboard.
 */
export function moveCursor(cursor: number, code: string, total: number, columns: number): number {
  if (total <= 0 || columns <= 0) {
    return 0;
  }
  const rows = Math.ceil(total / columns);
  const current = Math.min(Math.max(Math.trunc(cursor), 0), total - 1);
  const row = Math.floor(current / columns);
  const column = current % columns;

  if (code === 'ArrowLeft') {
    return row * columns + ((column - 1 + columns) % columns);
  }
  if (code === 'ArrowRight') {
    return row * columns + ((column + 1) % columns);
  }
  if (code === 'ArrowUp' || code === 'ArrowDown') {
    const step = code === 'ArrowDown' ? 1 : -1;
    // Wrapping vertically can land past the end when the last row is short, so it keeps
    // stepping until it finds a real slot. With at least one full row this always terminates.
    for (let attempt = 0; attempt < rows; attempt += 1) {
      const nextRow = (((row + step * (attempt + 1)) % rows) + rows) % rows;
      const candidate = nextRow * columns + column;
      if (candidate < total) {
        return candidate;
      }
    }
    return current;
  }
  return current;
}

export interface InventoryScreenState {
  readonly slots: readonly (ItemKind | null)[];
  readonly selected: number;
  readonly quickSlots: number;
}

export interface InventoryScreen {
  readonly element: HTMLElement;
  readonly open: boolean;
  /** Where the character portrait goes, in CSS pixels, or `null` while closed. */
  readonly previewRect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  } | null;
  setOpen(open: boolean): void;
  /**
   * Handles one key. Returns whether the screen consumed it, so the caller knows not to
   * treat it as anything else.
   */
  handleKey(code: string): boolean;
  update(state: InventoryScreenState): void;
  dispose(): void;
}

const ITEM_LABEL: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'Food',
  drink: 'Drink',
  building: 'Building',
});

const ITEM_COLOUR: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: '#7bc96f',
  drink: '#d9a441',
  building: '#8fa9c4',
});

const ROOT_STYLE = [
  'position:absolute',
  'inset:0',
  'display:none',
  'align-items:center',
  'justify-content:center',
  'pointer-events:none',
  // Dimming the world is what makes the panel read as a mode rather than as a widget. It is
  // not opaque: the player should still see the street they are standing in.
  'background:rgba(8,10,14,0.55)',
  'font:13px/1.4 system-ui,sans-serif',
  'color:#e8e8ea',
].join(';');

const PANEL_STYLE = [
  'display:flex',
  'flex-direction:column',
  'align-items:center',
  'gap:14px',
  'padding:18px',
  'border-radius:12px',
  'background:rgba(18,21,27,0.92)',
  'box-shadow:0 12px 40px rgba(0,0,0,0.45)',
].join(';');

/**
 * The portrait's hole in the panel.
 *
 * `background:transparent` is load-bearing rather than cosmetic: the character is drawn by
 * the WebGL canvas *underneath* this overlay, so anything painted here would cover it.
 */
const PREVIEW_STYLE = [
  'width:190px',
  'height:230px',
  'border-radius:8px',
  'background:transparent',
  'box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)',
].join(';');

const GRID_STYLE = [
  'display:grid',
  `grid-template-columns:repeat(${SCREEN_COLUMNS},44px)`,
  'gap:8px',
].join(';');

const SLOT_STYLE = [
  'width:44px',
  'height:44px',
  'border-radius:8px',
  'display:flex',
  'align-items:center',
  'justify-content:center',
  'font-size:10px',
  'text-align:center',
  'background:rgba(255,255,255,0.06)',
  'box-shadow:inset 0 0 0 1px rgba(255,255,255,0.12)',
].join(';');

const HINT_STYLE = ['opacity:0.65', 'font-size:11px'].join(';');

const TITLE_STYLE = [
  'font-size:12px',
  'letter-spacing:0.08em',
  'text-transform:uppercase',
  'opacity:0.7',
].join(';');

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

export function createInventoryScreen(
  container: HTMLElement,
  onSwap: (from: number, to: number) => void,
  onSelect: (index: number) => void,
): InventoryScreen {
  const root = element('div', ROOT_STYLE);
  const panel = element('div', PANEL_STYLE);
  const title = element('div', TITLE_STYLE);
  title.textContent = 'Inventory';
  const preview = element('div', PREVIEW_STYLE);
  const grid = element('div', GRID_STYLE);
  const hint = element('div', HINT_STYLE);
  hint.textContent = 'Arrows move · Enter swaps into the bar · 1–5 pick a quick slot · E closes';

  panel.append(title, preview, grid, hint);
  root.append(panel);
  container.append(root);

  const cells: HTMLDivElement[] = [];
  let open = false;
  let cursor = 0;
  let slotCount = 0;
  let selected = 0;
  let quickSlots = QUICK_SLOTS;

  const ensureCells = (count: number): void => {
    while (cells.length < count) {
      const cell = element('div', SLOT_STYLE);
      cells.push(cell);
      grid.append(cell);
    }
    while (cells.length > count) {
      cells.pop()?.remove();
    }
  };

  return {
    element: root,

    get open(): boolean {
      return open;
    },

    get previewRect() {
      if (!open) {
        return null;
      }
      const box = preview.getBoundingClientRect();
      const host = container.getBoundingClientRect();
      // Relative to the canvas rather than to the page: the renderer's viewport is in canvas
      // pixels, and the container is what the canvas fills.
      return {
        left: box.left - host.left,
        top: box.top - host.top,
        width: box.width,
        height: box.height,
      };
    },

    setOpen(next: boolean): void {
      open = next;
      root.style.display = next ? 'flex' : 'none';
      if (next) {
        cursor = selected;
      }
    },

    handleKey(code: string): boolean {
      if (!open) {
        return false;
      }
      if (code === 'Escape') {
        this.setOpen(false);
        return true;
      }
      if (code === 'Enter') {
        // Swapping with the *selected quick slot* rather than with slot zero: the player
        // picked which of the five they want this in by pressing 1-5, and honouring that is
        // what makes the bar arrangeable rather than merely fillable.
        onSwap(cursor, selected);
        return true;
      }
      if (code.startsWith('Arrow')) {
        cursor = moveCursor(cursor, code, slotCount, SCREEN_COLUMNS);
        return true;
      }
      const digit = SCREEN_KEYS.includes(code)
        ? -1
        : Number.parseInt(code.replace('Digit', ''), 10);
      if (
        code.startsWith('Digit') &&
        Number.isInteger(digit) &&
        digit >= 1 &&
        digit <= quickSlots
      ) {
        onSelect(digit - 1);
        return true;
      }
      return false;
    },

    update(state: InventoryScreenState): void {
      slotCount = state.slots.length;
      selected = state.selected;
      quickSlots = state.quickSlots;
      if (!open) {
        return;
      }
      ensureCells(slotCount);
      cursor = Math.min(cursor, Math.max(0, slotCount - 1));

      for (let index = 0; index < cells.length; index += 1) {
        const cell = cells[index];
        const kind = state.slots[index] ?? null;
        if (cell === undefined) {
          continue;
        }
        const label = kind === null ? '' : ITEM_LABEL[kind];
        if (cell.textContent !== label) {
          cell.textContent = label;
        }
        cell.style.background = kind === null ? 'rgba(255,255,255,0.06)' : ITEM_COLOUR[kind];
        cell.style.color = kind === null ? '#e8e8ea' : '#12151b';
        // Three states on one property, deliberately: the cursor is where the player is
        // looking, the quick bar is what they can use, and a plain slot is storage.
        const ring =
          index === cursor
            ? 'inset 0 0 0 2px #ffffff'
            : index < state.quickSlots
              ? 'inset 0 0 0 1px rgba(255,255,255,0.45)'
              : 'inset 0 0 0 1px rgba(255,255,255,0.12)';
        if (cell.style.boxShadow !== ring) {
          cell.style.boxShadow = ring;
        }
      }
    },

    dispose(): void {
      root.remove();
    },
  };
}
