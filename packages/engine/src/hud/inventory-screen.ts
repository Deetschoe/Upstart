/**
 * The inventory screen: twenty slots, a 2×2 crafting grid, and the player's own character
 * turning in a window between them.
 *
 * `E` opens it in every mode, driving included, because it is a piece of UI rather than a
 * gameplay verb — the one thing it must not do is fire while chat owns the keyboard.
 *
 * ## The panel has no background, and that is the entire portrait bug
 *
 * The character is drawn by the WebGL canvas *underneath* this overlay, into a scissored
 * rectangle that {@link InventoryScreen.previewRect} hands the renderer. The first version
 * gave the portrait element `background:transparent` and called that a hole. It was not: an
 * element's background reveals its *parent*, and the parent was a panel painted
 * `rgba(18,21,27,0.92)` inside a root painted `rgba(8,10,14,0.55)`. Stacked, those two veils
 * let 3.6% of the render through onto a near-black base — the character was rendering
 * perfectly and arriving as an almost-black rectangle.
 *
 * So nothing here paints across the portrait. The root and the panel are transparent, and the
 * background belongs to the *blocks* — the crafting block, the bag block, the hint — which sit
 * beside and below the window rather than behind it. The cost is the full-screen dim, which
 * cannot exist without covering the portrait too; the blocks are opaque enough to read as a
 * mode on their own.
 *
 * ## Why this is not a mouse UI
 *
 * The HUD root is `pointer-events: none` and the follow camera holds pointer lock. Clicking a
 * slot would mean releasing the lock on open and re-acquiring it on close, and Chrome throttles
 * a re-request that follows an exit too closely — which shows up as a camera that will not
 * turn for a second after the player closes their bag. Arrow keys and `Enter` cost the player
 * nothing they do not already have their hand on, and cost the camera nothing at all.
 *
 * ## Why the navigation is a set of pure functions
 *
 * `vitest.config.ts` runs the workspace in the `node` environment and neither jsdom nor
 * happy-dom is installed, so DOM code here cannot be asserted at all. The established
 * workaround — `packages/editor/src/ui/palette.ts:19-23` — is to keep the logic in exported
 * functions and leave the DOM half thin. {@link moveCursor}, {@link moveCraftCursor} and
 * {@link slotForVisual} are those functions, and between them they are every rule the screen
 * has.
 */

import { CRAFT_SLOTS } from '../gameplay/crafting.js';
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
  'Tab',
]);

/** Which half of the screen the cursor is in. `Tab` swaps them. */
export type ScreenRegion = 'bag' | 'craft';

/**
 * The result cell's position in the craft region's cursor space: after the four inputs.
 *
 * The output is navigable rather than automatic because taking it is a decision — a grid that
 * emptied itself into your bag the moment a recipe matched would craft things you were only
 * halfway through arranging.
 */
export const CRAFT_RESULT_CURSOR = CRAFT_SLOTS;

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

/**
 * Where the cursor goes inside the crafting block.
 *
 * A table rather than arithmetic, because this shape is not a grid: it is a 2×2 with a fifth
 * cell hanging off the right-hand side, past an arrow. Modular arithmetic over five cells puts
 * the output under the bottom-left input, which is not where it is drawn, and a cursor that
 * moves somewhere other than where the player is looking is worse than one that refuses to
 * move. Five entries per row, indexed by cursor: `[topLeft, topRight, bottomLeft, bottomRight,
 * result]`.
 */
const CRAFT_MOVES: Readonly<Record<string, readonly number[]>> = Object.freeze({
  // Left from the output goes back to the input it came out of, not to the far column.
  ArrowLeft: Object.freeze([1, 0, 3, 2, 1]),
  ArrowRight: Object.freeze([1, 4, 3, 4, 4]),
  ArrowUp: Object.freeze([2, 3, 0, 1, 1]),
  ArrowDown: Object.freeze([2, 3, 0, 1, 3]),
});

export function moveCraftCursor(cursor: number, code: string): number {
  const row = CRAFT_MOVES[code];
  if (row === undefined) {
    return cursor;
  }
  const current = Math.min(Math.max(Math.trunc(cursor), 0), CRAFT_RESULT_CURSOR);
  return row[current] ?? current;
}

/**
 * The slot a screen position holds.
 *
 * Storage is drawn first and the quick bar last, under a gap — the same order Minecraft uses
 * and the same order the HUD uses, where the bar is along the bottom of the screen. The slots
 * themselves are the other way round (`0`–`4` *are* the quick bar), so the two orders have to
 * be reconciled somewhere, and it is better here than in a data model the gameplay rules read.
 */
export function slotForVisual(visual: number, total: number, quickSlots: number): number {
  const quick = Math.min(Math.max(quickSlots, 0), total);
  const storage = total - quick;
  if (visual < 0 || visual >= total) {
    return 0;
  }
  return visual < storage ? quick + visual : visual - storage;
}

/** The inverse of {@link slotForVisual}: where a slot is drawn. */
export function visualForSlot(slot: number, total: number, quickSlots: number): number {
  const quick = Math.min(Math.max(quickSlots, 0), total);
  const storage = total - quick;
  if (slot < 0 || slot >= total) {
    return 0;
  }
  return slot < quick ? storage + slot : slot - quick;
}

export interface InventoryScreenState {
  readonly slots: readonly (ItemKind | null)[];
  readonly selected: number;
  readonly quickSlots: number;
  /** The crafting grid, {@link CRAFT_SLOTS} long, `null` where empty. */
  readonly craft: readonly (ItemKind | null)[];
  /** What the grid currently makes, or `null`. */
  readonly craftResult: ItemKind | null;
}

export interface InventoryScreenHandlers {
  /** Exchange two inventory slots — the cursor's and the selected quick slot's. */
  readonly onSwap: (from: number, to: number) => void;
  /** Choose which quick slot `Enter` exchanges with. */
  readonly onSelect: (index: number) => void;
  /** Exchange a crafting cell with an inventory slot, in either direction, empties included. */
  readonly onCraftSwap: (craftIndex: number, slot: number) => void;
  /** Take the crafted item, spending the grid. A no-op when nothing matches. */
  readonly onCraftTake: () => void;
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

/**
 * Short enough to fit a cell at 10px.
 *
 * `Build` rather than `Building` for the same reason the slot is 40 px: the label is a
 * reminder of a colour the player already knows, not a name they are reading for the first
 * time.
 */
const ITEM_LABEL: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: 'Food',
  drink: 'Drink',
  building: 'Build',
});

const ITEM_COLOUR: Readonly<Record<ItemKind, string>> = Object.freeze({
  food: '#5aa049',
  drink: '#c98a20',
  building: '#5d81ab',
});

/** Cell geometry, in CSS pixels. Everything else in the panel is laid out from these. */
const CELL_PX = 40;
const CELL_GAP_PX = 4;

/**
 * The panel's greys, and the bevel.
 *
 * Two-tone insets — light top-left, dark bottom-right for a raised block, and reversed for a
 * sunken cell — rather than borders and radii. It is the oldest trick in game UI and it is
 * here because it is the one that survives being drawn at 40 px: a 1px translucent ring on a
 * dark panel, which is what this screen used to be, disappears entirely against a bright
 * street behind it, and the player reports that they cannot see any boxes at all.
 */
const PANEL_GREY = '#c6c6c6';
const CELL_GREY = '#8b8b8b';
const SHADE = '#565656';
const DEEP_SHADE = '#373737';
const INK = '#2b2b2b';

const ROOT_STYLE = [
  'position:absolute',
  'inset:0',
  'display:none',
  'align-items:center',
  'justify-content:center',
  'pointer-events:none',
  // No background. See the docblock: anything painted here is painted across the portrait.
  'background:transparent',
  'font:13px/1.4 system-ui,sans-serif',
  'color:' + INK,
].join(';');

const PANEL_STYLE = [
  'display:flex',
  'flex-direction:column',
  'align-items:stretch',
  'gap:6px',
  // Transparent for the same reason the root is. The blocks below carry the background.
  'background:transparent',
].join(';');

/** A raised grey block: the crafting box, the bag box, the hint strip. */
const BLOCK_STYLE = [
  'padding:10px',
  'background:' + PANEL_GREY,
  `box-shadow:inset 3px 3px 0 #ffffff,inset -3px -3px 0 ${SHADE},0 10px 30px rgba(0,0,0,0.45)`,
].join(';');

/**
 * The portrait's window.
 *
 * Transparent, and this time actually transparent all the way down to the canvas. The bevel is
 * an *inset* shadow, so it paints over the outer three pixels of the render rather than behind
 * it, which is what makes it read as a recess cut into the panel rather than a picture stuck
 * on top.
 */
const PREVIEW_STYLE = [
  // Taller than it is wide, because the thing in it is a standing person. Sized in cells so
  // the whole panel keeps one grid: four cells across, five down.
  `width:${String(CELL_PX * 4 + CELL_GAP_PX * 3)}px`,
  `height:${String(CELL_PX * 5 + CELL_GAP_PX * 4)}px`,
  'background:transparent',
  `box-shadow:inset 3px 3px 0 ${DEEP_SHADE},inset -3px -3px 0 #ffffff`,
].join(';');

const GRID_STYLE = [
  'display:grid',
  `grid-template-columns:repeat(${String(SCREEN_COLUMNS)},${String(CELL_PX)}px)`,
  `gap:${String(CELL_GAP_PX)}px`,
].join(';');

const CRAFT_GRID_STYLE = [
  'display:grid',
  `grid-template-columns:repeat(2,${String(CELL_PX)}px)`,
  `gap:${String(CELL_GAP_PX)}px`,
].join(';');

const CELL_STYLE = [
  `width:${String(CELL_PX)}px`,
  `height:${String(CELL_PX)}px`,
  'display:flex',
  'align-items:center',
  'justify-content:center',
  'font-size:10px',
  'font-weight:600',
  'text-align:center',
  'background:' + CELL_GREY,
  `box-shadow:inset 2px 2px 0 ${DEEP_SHADE},inset -2px -2px 0 #ffffff`,
].join(';');

const LABEL_STYLE = [
  'font-size:11px',
  'letter-spacing:0.06em',
  'text-transform:uppercase',
  'font-weight:700',
  'color:' + SHADE,
  'margin-bottom:6px',
].join(';');

const HINT_STYLE = ['font-size:11px', 'color:' + SHADE, 'text-align:center'].join(';');

const ARROW_STYLE = [
  'display:flex',
  'align-items:center',
  'justify-content:center',
  `width:${String(CELL_PX)}px`,
  'font-size:18px',
  'color:' + SHADE,
].join(';');

/** The cell the cursor is on, and the quick slot `Enter` will exchange with. */
const CURSOR_RING = 'inset 0 0 0 3px #ffffff';
const SELECTED_RING = `inset 0 0 0 3px ${DEEP_SHADE}`;
const PLAIN_RING = `inset 2px 2px 0 ${DEEP_SHADE},inset -2px -2px 0 #ffffff`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

/**
 * One slot, painted. Shared by the bag, the crafting grid and the output.
 *
 * Guarded by a signature on the element rather than by comparing the styles back, because a
 * style read does not return what was written: `background: #8b8b8b` reads back as
 * `rgb(139, 139, 139)`, so every such comparison fails and the "skip if unchanged" is a
 * write every frame plus the cost of formatting the string to check. Twenty-five cells,
 * sixty times a second, against a ~0 MB/min heap budget.
 */
function paintCell(
  cell: HTMLDivElement,
  kind: ItemKind | null,
  ring: 'cursor' | 'selected' | 'plain',
): void {
  const signature = `${kind ?? 'empty'}:${ring}`;
  if (cell.dataset['paint'] === signature) {
    return;
  }
  cell.dataset['paint'] = signature;
  cell.textContent = kind === null ? '' : ITEM_LABEL[kind];
  cell.style.background = kind === null ? CELL_GREY : ITEM_COLOUR[kind];
  cell.style.color = kind === null ? SHADE : '#101317';
  cell.style.boxShadow =
    ring === 'cursor' ? CURSOR_RING : ring === 'selected' ? SELECTED_RING : PLAIN_RING;
}

export function createInventoryScreen(
  container: HTMLElement,
  handlers: InventoryScreenHandlers,
): InventoryScreen {
  const root = element('div', ROOT_STYLE);
  const panel = element('div', PANEL_STYLE);

  // Top row: the portrait window, then the crafting block beside it.
  const topRow = element('div', 'display:flex;gap:6px;align-items:stretch');
  const preview = element('div', PREVIEW_STYLE);
  // Centred vertically, because the block is as tall as the portrait beside it and a 2×2 grid
  // pinned to the top of that would read as an afterthought rather than a pair.
  const craftBlock = element(
    'div',
    BLOCK_STYLE + ';display:flex;flex-direction:column;justify-content:center',
  );
  const craftLabel = element('div', LABEL_STYLE);
  craftLabel.textContent = 'Crafting';
  const craftRow = element('div', 'display:flex;gap:6px;align-items:center');
  const craftGrid = element('div', CRAFT_GRID_STYLE);
  const craftCells: HTMLDivElement[] = [];
  for (let index = 0; index < CRAFT_SLOTS; index += 1) {
    const cell = element('div', CELL_STYLE);
    craftCells.push(cell);
    craftGrid.append(cell);
  }
  const arrow = element('div', ARROW_STYLE);
  arrow.textContent = '➜';
  const resultCell = element('div', CELL_STYLE);
  craftRow.append(craftGrid, arrow, resultCell);
  craftBlock.append(craftLabel, craftRow);
  topRow.append(preview, craftBlock);

  // The bag: storage above, a gap, then the five slots the number keys reach. Centred, because
  // five columns is narrower than the portrait and the crafting block side by side, and a grid
  // pinned to the left of a wider block reads as a mistake.
  const bagBlock = element(
    'div',
    BLOCK_STYLE + ';display:flex;flex-direction:column;align-items:center',
  );
  const bagLabel = element('div', LABEL_STYLE);
  const grid = element('div', GRID_STYLE);
  const quickRow = element('div', GRID_STYLE + ';margin-top:10px');
  bagBlock.append(bagLabel, grid, quickRow);

  const hint = element('div', BLOCK_STYLE + ';' + HINT_STYLE);
  hint.textContent = 'Arrows move · Enter swaps with the quick slot · Tab to crafting · E closes';

  panel.append(topRow, bagBlock, hint);
  root.append(panel);
  container.append(root);

  const cells: HTMLDivElement[] = [];
  let open = false;
  let region: ScreenRegion = 'bag';
  /** In *visual* order, not slot order. See {@link slotForVisual}. */
  let cursor = 0;
  let craftCursor = 0;
  let slotCount = 0;
  let selected = 0;
  let quickSlots = QUICK_SLOTS;

  /**
   * Grows the cell pool to the slot count, splitting it across the two rows.
   *
   * The quick bar is a second grid rather than the last row of the first, because the gap
   * between them is what says "these five are the ones you can actually use" — the invariant
   * `gameplay/inventory.ts` is built on, drawn rather than explained.
   */
  const ensureCells = (count: number, quick: number): void => {
    const storage = Math.max(0, count - quick);
    while (cells.length < count) {
      const cell = element('div', CELL_STYLE);
      cells.push(cell);
    }
    while (cells.length > count) {
      cells.pop()?.remove();
    }
    for (let index = 0; index < cells.length; index += 1) {
      const cell = cells[index];
      const parent = index < storage ? grid : quickRow;
      if (cell !== undefined && cell.parentElement !== parent) {
        parent.append(cell);
      }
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
        // Opens on the slot the player is holding, which is the one they were just looking at
        // along the bottom of the screen.
        cursor = visualForSlot(selected, slotCount, quickSlots);
        region = 'bag';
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
      if (code === 'Tab') {
        region = region === 'bag' ? 'craft' : 'bag';
        return true;
      }
      if (code === 'Enter') {
        if (region === 'craft') {
          if (craftCursor === CRAFT_RESULT_CURSOR) {
            handlers.onCraftTake();
          } else {
            handlers.onCraftSwap(craftCursor, selected);
          }
          return true;
        }
        // Swapping with the *selected quick slot* rather than with slot zero: the player
        // picked which of the five they want this in by pressing 1-5, and honouring that is
        // what makes the bar arrangeable rather than merely fillable.
        handlers.onSwap(slotForVisual(cursor, slotCount, quickSlots), selected);
        return true;
      }
      if (code.startsWith('Arrow')) {
        if (region === 'craft') {
          craftCursor = moveCraftCursor(craftCursor, code);
        } else {
          cursor = moveCursor(cursor, code, slotCount, SCREEN_COLUMNS);
        }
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
        handlers.onSelect(digit - 1);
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
      ensureCells(slotCount, quickSlots);
      cursor = Math.min(cursor, Math.max(0, slotCount - 1));

      // The count is the answer to "how much can I carry", asked and answered without the
      // player having to count boxes.
      const carried = state.slots.reduce<number>((total, slot) => total + (slot ? 1 : 0), 0);
      const heading = `Inventory — ${String(carried)} / ${String(slotCount)}`;
      if (bagLabel.textContent !== heading) {
        bagLabel.textContent = heading;
      }

      for (let visual = 0; visual < cells.length; visual += 1) {
        const cell = cells[visual];
        if (cell === undefined) {
          continue;
        }
        const slot = slotForVisual(visual, slotCount, quickSlots);
        const onCursor = region === 'bag' && visual === cursor;
        paintCell(
          cell,
          state.slots[slot] ?? null,
          onCursor ? 'cursor' : slot === selected ? 'selected' : 'plain',
        );
      }

      for (let index = 0; index < craftCells.length; index += 1) {
        const cell = craftCells[index];
        if (cell === undefined) {
          continue;
        }
        const onCursor = region === 'craft' && index === craftCursor;
        paintCell(cell, state.craft[index] ?? null, onCursor ? 'cursor' : 'plain');
      }
      paintCell(
        resultCell,
        state.craftResult,
        region === 'craft' && craftCursor === CRAFT_RESULT_CURSOR ? 'cursor' : 'plain',
      );
    },

    dispose(): void {
      root.remove();
    },
  };
}
