/**
 * The inventory screen: twenty-two slots, a 2×2 crafting grid, and the player's own character
 * turning in a window between them.
 *
 * `Tab` opens it in every mode, driving included, because it is a piece of UI rather than a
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
 * ## The mouse, and what it costs
 *
 * Click a slot to pick the item up onto the cursor; click another to put it down. Drag works
 * out of the same two rules — a press picks up, a release over a *different* cell puts down —
 * so click-click and click-drag-release are the same gesture with different timing, which is
 * how the game the player is comparing this to behaves.
 *
 * That requires pointer lock to be released while the screen is open, which is not free: the
 * follow camera owns the lock, and re-acquiring it is a request the browser can refuse — no
 * user gesture behind it, or the previous lock was released too recently. The runtime asks for
 * it back on close and swallows the refusal; the fallback is the click on the world that the
 * camera already treats as "back to the game". The panel swallows its own clicks, so clicking
 * a slot cannot re-lock the camera underneath it.
 *
 * The keyboard still does everything the mouse does — `Enter` is a click — because the screen
 * opens on a key and losing the hand you already have on the keyboard to reach for the mouse
 * is worse than either alone.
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
import { INVENTORY_SLOTS, QUICK_SLOTS, type ItemKind } from '../gameplay/inventory.js';
import { ITEM_TINT, itemPicture } from './item-art.js';
import { touchMode } from '../input/touch-mode.js';
import {
  addStyle,
  closeButton,
  FOCUS,
  INK,
  INK_SOFT,
  inkVeil,
  PAPER_SHADE,
  PLATE,
} from '../ui/paper.js';

/** Rows of storage above the quick bar. */
const STORAGE_ROWS = 3;
/** Slots per row of storage. The quick bar is two wider, and centred under it. */
export const SCREEN_COLUMNS = (INVENTORY_SLOTS - QUICK_SLOTS) / STORAGE_ROWS;

/** Keys the screen consumes while it is open. */
export const SCREEN_KEYS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  'Escape',
  'KeyQ',
  'Tab',
]);

/** Swaps the bag for the crafting grid and back. Next to `Tab`, which opened the screen. */
export const SECTION_KEY = 'KeyQ';

/** Which half of the screen the cursor is in. {@link SECTION_KEY} swaps them. */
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
 *
 * The last `quick` slots are a row of their own, centred under the grid and wider than it, so a
 * slot in it is not above or below the one with the same place in the row. Up and down go to the
 * slot that is drawn there, and from the two ends that stick out to the nearest one.
 */
export function moveCursor(
  cursor: number,
  code: string,
  total: number,
  columns: number,
  quick = 0,
): number {
  if (total <= 0 || columns <= 0) {
    return 0;
  }
  const current = Math.min(Math.max(Math.trunc(cursor), 0), total - 1);
  const storage = total - quick;
  /** `offset` is how far right of the grid's left edge a row begins, in cells. */
  const rows: { readonly start: number; readonly length: number; readonly offset: number }[] = [];
  for (let start = 0; start < storage; start += columns) {
    rows.push({ start, length: Math.min(columns, storage - start), offset: 0 });
  }
  if (quick > 0) {
    rows.push({ start: storage, length: quick, offset: Math.floor((columns - quick) / 2) });
  }
  const at = rows.findIndex(({ start, length }) => current < start + length);
  const row = rows[at];
  if (row === undefined) {
    return current;
  }
  const place = current - row.start;

  if (code === 'ArrowLeft' || code === 'ArrowRight') {
    const step = code === 'ArrowRight' ? 1 : -1;
    return row.start + ((place + step + row.length) % row.length);
  }
  if (code === 'ArrowUp' || code === 'ArrowDown') {
    const step = code === 'ArrowDown' ? 1 : -1;
    const column = Math.min(Math.max(place + row.offset, 0), columns - 1);
    // Wrapping vertically can land past the end when a row is short, so it keeps stepping until
    // it finds a real slot, at the latest the row it set out from.
    for (let away = 1; away < rows.length; away += 1) {
      const next = rows[(at + step * away + rows.length * away) % rows.length];
      const landing = next === undefined ? -1 : column - next.offset;
      if (next !== undefined && landing >= 0 && landing < next.length) {
        return next.start + landing;
      }
    }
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
 * themselves are the other way round (`0`–`6` *are* the quick bar), so the two orders have to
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

/** What the hint line calls the four buttons this screen answers. */
export interface InventoryPadLabels {
  readonly confirm: string;
  /** Moves to the crafting grid, and back to the bag. */
  readonly crafting: string;
  readonly bag: string;
  readonly close: string;
}

/**
 * Which pile a cell belongs to. `'bag'` indexes {@link InventoryScreenState.slots}, `'craft'`
 * indexes the grid, and `'result'` is the single output cell, whose index is always `0`.
 */
export type CellRegion = 'bag' | 'craft' | 'result';

export interface InventoryScreenState {
  /** The buttons to name in the hint line, or `null` for the keyboard's. */
  readonly pad?: InventoryPadLabels | null;
  readonly slots: readonly (ItemKind | null)[];
  readonly selected: number;
  readonly quickSlots: number;
  /** The crafting grid, {@link CRAFT_SLOTS} long, `null` where empty. */
  readonly craft: readonly (ItemKind | null)[];
  /** What the grid currently makes, or `null`. */
  readonly craftResult: ItemKind | null;
  /** What is on the cursor — picked up out of a cell and not yet put down. */
  readonly carried: ItemKind | null;
  /** What is in the wallet, for the heading. */
  readonly dollars?: number;
}

export interface InventoryScreenHandlers {
  /**
   * A cell was clicked, or `Enter` was pressed on it.
   *
   * One handler for every cell in the panel, because the rule is one rule: an empty hand takes
   * what is in the cell, a full hand exchanges with it. Two handlers — "pick" and "place" —
   * would need the caller to know which one applied, which is the thing the caller is being
   * asked. The output cell is the single exception, and it is the callee's to enforce: it
   * yields to an empty hand only, and spends the grid when it does.
   */
  readonly onActivate: (region: CellRegion, index: number) => void;
  /** Choose the quick slot the HUD highlights and `E` consumes from. */
  readonly onSelect: (index: number) => void;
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
  laptop: 'Laptop',
  coffee: 'Coffee',
  boardingPass: 'Pass',
  sushi: 'Sushi',
});

/** Cell geometry, in CSS pixels. Everything else in the panel is laid out from these. */
const CELL_PX = 40;
const CELL_GAP_PX = 4;
/** Padding inside a raised block, and the gap between the panel's parts. */
const BLOCK_PAD_PX = 10;
const ROW_GAP_PX = 6;

/**
 * The panel's width, measured in cells rather than in text.
 *
 * Fixed on purpose. A centred column sizes itself to its widest child and re-centres whenever
 * that child changes, and the hint line changes every time an item leaves or enters the hand —
 * so picking something up made the whole panel jump a few pixels narrower under the cursor,
 * mid-click. The width is the top row and nothing else: the portrait, the gap, and the
 * crafting block around its own grid, arrow and output.
 */
const PANEL_W_PX =
  // Portrait: four cells across.
  CELL_PX * 4 +
  CELL_GAP_PX * 3 +
  ROW_GAP_PX +
  // Crafting block: its padding, the 2×2, the arrow, the output.
  BLOCK_PAD_PX * 2 +
  (CELL_PX * 2 + CELL_GAP_PX) +
  ROW_GAP_PX +
  CELL_PX +
  ROW_GAP_PX +
  CELL_PX;

/**
 * The hint strip's height, in lines.
 *
 * Two, because the long line wraps to two at this width and the `Holding …` line does not, and
 * a strip that grows a line taller when you put an item down moves everything above it. The
 * box is the taller of the two always; the text is centred inside it.
 */
const HINT_LINE_PX = 17;
const HINT_LINES = 2;

/**
 * The panel's paper, and the line round each cell.
 *
 * The paper of every other panel, and a line of ink round each place in it. The line is solid
 * enough to count the places by from a sofa: a faint one disappears at 40 px, and the player
 * reports that they cannot see any boxes at all.
 */
const CELL = PAPER_SHADE;
const PLAIN_RING = `inset 0 0 0 1.5px ${inkVeil(0.42)}`;

const ROOT_STYLE = [
  'position:absolute',
  'inset:0',
  'display:none',
  'align-items:center',
  'justify-content:center',
  // Interactive, and covering the whole viewport on purpose: a click that reached the canvas
  // would be a click the follow camera answers by re-taking pointer lock, which would hide the
  // cursor the player is aiming at a slot with.
  'pointer-events:auto',
  'cursor:default',
  // Dragging an item between slots is a drag across labelled text, and without this the
  // browser reads it as "select from here to there" and paints the panel blue behind the
  // item. The prefix is for Safari, which unprefixed this property only recently.
  'user-select:none',
  '-webkit-user-select:none',
  // No background. See the docblock: anything painted here is painted across the portrait.
  'background:transparent',
  'font:13px/1.4 system-ui,sans-serif',
  'color:' + INK,
].join(';');

const PANEL_STYLE = [
  'display:flex',
  'flex-direction:column',
  'align-items:stretch',
  `gap:${String(ROW_GAP_PX)}px`,
  // Measured, not derived from the widest child. See PANEL_W_PX.
  `width:${String(PANEL_W_PX)}px`,
  'box-sizing:border-box',
  // Transparent for the same reason the root is. The blocks below carry the background.
  'background:transparent',
].join(';');

/** A sheet of paper: the crafting box, the bag box, the hint strip. */
const BLOCK_STYLE = [`padding:${String(BLOCK_PAD_PX)}px`, 'box-sizing:border-box', PLATE].join(';');

/**
 * The portrait's window.
 *
 * Transparent, and this time actually transparent all the way down to the canvas. The line
 * goes round it and not over it, so nothing of the render is lost under its frame.
 */
const PREVIEW_STYLE = [
  // Taller than it is wide, because the thing in it is a standing person. Sized in cells so
  // the whole panel keeps one grid: four cells across, five down.
  `width:${String(CELL_PX * 4 + CELL_GAP_PX * 3)}px`,
  `height:${String(CELL_PX * 5 + CELL_GAP_PX * 4)}px`,
  // Never squeezed: the portrait is a scissored render at these exact pixels, so a flex line
  // that shrank it by one pixel would put the render out of register with its own window.
  'flex-shrink:0',
  'background:transparent',
  'border-radius:7px',
  `box-shadow:0 0 0 1.5px ${INK}`,
].join(';');

const gridStyle = (columns: number): string =>
  [
    'display:grid',
    `grid-template-columns:repeat(${String(columns)},${String(CELL_PX)}px)`,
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
  'border-radius:6px',
  'background:' + CELL,
  'box-shadow:' + PLAIN_RING,
].join(';');

const LABEL_STYLE = [
  'font-size:11px',
  'letter-spacing:0.06em',
  'text-transform:uppercase',
  'font-weight:700',
  'color:' + INK_SOFT,
  'margin-bottom:6px',
].join(';');

const HINT_STYLE = [
  'font-size:13px',
  'font-weight:600',
  `line-height:${String(HINT_LINE_PX)}px`,
  // A fixed box, with the text centred in it. See HINT_LINES.
  `height:${String(HINT_LINES * HINT_LINE_PX + BLOCK_PAD_PX * 2)}px`,
  'display:flex',
  'align-items:center',
  'justify-content:center',
  'overflow:hidden',
  'color:' + INK,
  'text-align:center',
].join(';');

const ARROW_STYLE = [
  'display:flex',
  'align-items:center',
  'justify-content:center',
  `width:${String(CELL_PX)}px`,
  'font-size:18px',
  'color:' + INK_SOFT,
].join(';');

/** The cell the cursor is on, and the quick slot `Enter` will exchange with. */
// Seen from a sofa, on every tint alike: ink, then the colour of whatever is chosen.
const CURSOR_RING = `inset 0 0 0 1.5px ${INK},0 0 0 3.5px ${FOCUS}`;
// A bar along the bottom, because two rings look like two cursors.
const SELECTED_RING = `inset 0 -4px 0 ${INK},${PLAIN_RING}`;

/**
 * On a phone the same parts stand as they fit: on its side the bag is beside the rest, and upright
 * on the narrowest one the window with the character gives way. The places keep their size.
 */
const TOUCH_STYLE = `
[data-touch] .gfi{touch-action:none}
[data-touch] body:has(.gfi[data-open],.gph) :is(.gfc-hud,.gf-story,.upc,.gf-hud){visibility:hidden}
@media (orientation:landscape) and (max-height:540px){
[data-touch] .gfi-panel{display:grid!important;grid-template-columns:auto auto;width:auto!important}
[data-touch] .gfi-top{grid-row:1/span 2;flex-direction:column}
[data-touch] .gfi-me{width:auto!important;height:138px!important}
[data-touch] .gfi-hint{height:44px!important;padding-block:0!important}
}
@media (max-width:379px){
[data-touch] .gfi-panel{width:312px!important}
[data-touch] .gfi-me{width:110px!important}
[data-touch] .gfi-bag,[data-touch] .gfi-hint{padding-inline:4px!important}
}
`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
  className = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  node.style.cssText = style;
  return node;
}

/** What the buttons do from where the cursor is now, holding what it is holding. */
export function padHint(
  pad: InventoryPadLabels,
  region: ScreenRegion,
  carried: ItemKind | null,
): string {
  const section = region === 'bag' ? `${pad.crafting} for crafting` : `${pad.bag} for the bag`;
  return carried === null
    ? `D-pad moves · ${pad.confirm} picks up · ${section} · ${pad.close} closes`
    : `Holding ${ITEM_LABEL[carried]} · ${pad.confirm} puts it down · ${section}`;
}

/**
 * One slot, painted. Shared by the bag, the crafting grid and the output.
 *
 * Guarded by a signature on the element rather than by comparing the styles back, because a
 * style read does not return what was written: `background: #ece8de` reads back as
 * `rgb(236, 232, 222)`, so every such comparison fails and the "skip if unchanged" is a
 * write every frame plus the cost of formatting the string to check. Twenty-seven cells,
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
  // A background and not an element: whatever is in it, a click still lands on the cell.
  cell.style.background =
    kind === null ? CELL : `${ITEM_TINT[kind]} center/36px no-repeat ${itemPicture(kind)}`;
  cell.title = kind === null ? '' : ITEM_LABEL[kind];
  cell.style.boxShadow =
    ring === 'cursor' ? CURSOR_RING : ring === 'selected' ? SELECTED_RING : PLAIN_RING;
}

export function createInventoryScreen(
  container: HTMLElement,
  handlers: InventoryScreenHandlers,
): InventoryScreen {
  addStyle('upstart-bag-style', TOUCH_STYLE);
  const root = element('div', ROOT_STYLE, 'gfi');
  const panel = element('div', PANEL_STYLE, 'gfi-panel');

  // Top row: the portrait window, then the crafting block beside it.
  const topRow = element(
    'div',
    `display:flex;gap:${String(ROW_GAP_PX)}px;align-items:stretch`,
    'gfi-top',
  );
  const preview = element('div', PREVIEW_STYLE, 'gfi-me');
  // Centred vertically, because the block is as tall as the portrait beside it and a 2×2 grid
  // pinned to the top of that would read as an afterthought rather than a pair.
  const craftBlock = element(
    'div',
    // `flex-shrink:0` for the same reason the portrait has it: the panel is exactly as wide as
    // this block plus the portrait, and a sub-pixel rounding that shrank it would come out of
    // the cells rather than out of the padding.
    BLOCK_STYLE + ';display:flex;flex-direction:column;justify-content:center;flex-shrink:0',
  );
  const craftLabel = element('div', LABEL_STYLE);
  craftLabel.textContent = 'Crafting';
  const craftRow = element('div', `display:flex;gap:${String(ROW_GAP_PX)}px;align-items:center`);
  const craftGrid = element('div', gridStyle(2));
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

  // The bag: storage above, a gap, then the seven slots the number keys reach. Centred, because
  // both are narrower than the portrait and the crafting block side by side, and a grid
  // pinned to the left of a wider block reads as a mistake.
  const bagBlock = element(
    'div',
    BLOCK_STYLE + ';display:flex;flex-direction:column;align-items:center',
    'gfi-bag',
  );
  const bagLabel = element('div', LABEL_STYLE);
  const grid = element('div', gridStyle(SCREEN_COLUMNS));
  const quickRow = element('div', gridStyle(QUICK_SLOTS) + ';margin-top:10px');
  bagBlock.append(bagLabel, grid, quickRow);

  const hint = element('div', BLOCK_STYLE + ';' + HINT_STYLE, 'gfi-hint');

  /**
   * The item on the cursor, drawn where the cursor is.
   *
   * `position:fixed` and `pointer-events:none`: it follows the mouse across the whole viewport,
   * and it must never be what a click lands on — a chip that swallowed the mouseup would make
   * an item impossible to put down.
   */
  const chip = element(
    'div',
    CELL_STYLE + ';position:fixed;display:none;pointer-events:none;z-index:2;opacity:0.92',
  );

  panel.append(topRow, bagBlock, hint);
  root.append(
    panel,
    chip,
    closeButton(
      () => {
        show(false);
      },
      'screen',
      'Close the bag',
    ),
  );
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
  /** What the pool was last laid out for, so the steady state does no DOM work at all. */
  let mappedCount = -1;
  let mappedQuick = -1;

  /**
   * Grows the cell pool to the slot count, splitting it across the two rows.
   *
   * The quick bar is a second grid rather than the last row of the first, because the gap
   * between them is what says "these seven are the ones you can actually use" — the invariant
   * `gameplay/inventory.ts` is built on, drawn rather than explained.
   */
  const ensureCells = (count: number, quick: number): void => {
    if (count === mappedCount && quick === mappedQuick) {
      return;
    }
    mappedCount = count;
    mappedQuick = quick;
    const storage = Math.max(0, count - quick);
    while (cells.length < count) {
      cells.push(element('div', CELL_STYLE));
    }
    while (cells.length > count) {
      cells.pop()?.remove();
    }
    for (let index = 0; index < cells.length; index += 1) {
      const cell = cells[index];
      if (cell === undefined) {
        continue;
      }
      // The address a click reports, written here rather than in `update` because it changes
      // only when the layout does — and `update` runs sixty times a second.
      cell.dataset['cell'] = `bag:${String(slotForVisual(index, count, quick))}`;
      const parent = index < storage ? grid : quickRow;
      if (cell.parentElement !== parent) {
        parent.append(cell);
      }
    }
  };

  for (let index = 0; index < craftCells.length; index += 1) {
    const cell = craftCells[index];
    if (cell !== undefined) {
      cell.dataset['cell'] = `craft:${String(index)}`;
    }
  }
  resultCell.dataset['cell'] = 'result:0';

  /** The cell that was hit, or `null` if the click landed on the panel itself. */
  const cellUnder = (target: EventTarget | null): { region: CellRegion; index: number } | null => {
    if (!(target instanceof Element)) {
      return null;
    }
    const address = target.closest<HTMLElement>('[data-cell]')?.dataset['cell'];
    if (address === undefined) {
      return null;
    }
    const [name, raw] = address.split(':');
    const index = Number.parseInt(raw ?? '', 10);
    if (!Number.isInteger(index)) {
      return null;
    }
    return name === 'bag' || name === 'craft' || name === 'result' ? { region: name, index } : null;
  };

  /** Who moved last, and so whether the chip belongs at the pointer or at the lit cell. */
  let pointing = false;

  const placeChip = (left: number, top: number): void => {
    const x = `${left.toFixed(0)}px`;
    const y = `${top.toFixed(0)}px`;
    if (chip.style.left !== x || chip.style.top !== y) {
      chip.style.left = x;
      chip.style.top = y;
    }
  };

  const litCell = (): HTMLDivElement | undefined =>
    region === 'bag'
      ? cells[cursor]
      : craftCursor === CRAFT_RESULT_CURSOR
        ? resultCell
        : craftCells[craftCursor];

  /** Offset so the cursor arrow is never sitting on top of the thing it is carrying. */
  const chipToPointer = (event: MouseEvent): void => {
    pointing = true;
    placeChip(event.clientX + 12, event.clientY + 12);
  };

  /** Where the press started, so a release somewhere else can be told from a click. */
  let pressed: string | null = null;

  const onMouseDown = (event: MouseEvent): void => {
    // Every click inside the panel is the panel's, whether or not it hit a cell. Letting one
    // through re-locks the camera under an open screen.
    event.preventDefault();
    event.stopPropagation();
    // Before it is picked up, or it shows for a frame wherever the last one was put down.
    chipToPointer(event);
    press(event.target);
  };

  const press = (target: EventTarget | null): void => {
    const hit = cellUnder(target);
    pressed = hit === null ? null : `${hit.region}:${String(hit.index)}`;
    if (hit !== null) {
      handlers.onActivate(hit.region, hit.index);
      // The keyboard cursor follows the mouse, so a player who starts with one and finishes
      // with the other does not find the highlight somewhere they were not looking.
      if (hit.region === 'bag') {
        region = 'bag';
        cursor = visualForSlot(hit.index, slotCount, quickSlots);
      } else {
        region = 'craft';
        craftCursor = hit.region === 'result' ? CRAFT_RESULT_CURSOR : hit.index;
      }
    }
  };

  const onMouseUp = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    letGo(event.target);
  };

  const letGo = (target: EventTarget | null): void => {
    const hit = cellUnder(target);
    const from = pressed;
    pressed = null;
    // Releasing on the cell the press started on leaves the item on the cursor — that is a
    // click, and click-to-carry is the half of the gesture drag would otherwise swallow.
    //
    // `from === null` is a press that began on the panel rather than on a cell. Drifting onto
    // a slot before letting go is not a drop: nothing was picked up to drop.
    if (hit === null || from === null || `${hit.region}:${String(hit.index)}` === from) {
      return;
    }
    handlers.onActivate(hit.region, hit.index);
  };

  // Fingers: the same press and release. What is carried rides above the finger, which would hide
  // it, and between two taps it waits at the place it was taken from.
  root.addEventListener('pointerdown', ({ pointerType, isPrimary, target }) => {
    if (pointerType !== 'touch' || !isPrimary) return;
    pointing = false;
    press(target);
  });
  root.addEventListener('pointermove', ({ pointerType, isPrimary, clientX, clientY }) => {
    if (pointerType !== 'touch' || !isPrimary || pressed === null) return;
    pointing = true;
    placeChip(clientX - CELL_PX / 2, clientY - CELL_PX * 1.5);
  });
  root.addEventListener('pointerup', ({ pointerType, isPrimary, clientX, clientY }) => {
    if (pointerType !== 'touch' || !isPrimary) return;
    // A finger's events all go to where it came down.
    letGo(document.elementFromPoint(clientX, clientY));
    pointing = false;
  });
  root.addEventListener('pointercancel', () => {
    pressed = null;
    pointing = false;
  });
  // Or the browser plays the mouse afterwards, and everything happens twice.
  root.addEventListener(
    'touchstart',
    (event) => {
      if (!(event.target instanceof Element && event.target.closest('button') !== null)) {
        event.preventDefault();
      }
    },
    { passive: false },
  );

  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('mouseup', onMouseUp);
  root.addEventListener('mousemove', chipToPointer);
  // A right-click inside the panel is a context menu over the game otherwise.
  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };
  root.addEventListener('contextmenu', onContextMenu);

  const show = (next: boolean): void => {
    open = next;
    root.style.display = next ? 'flex' : 'none';
    root.toggleAttribute('data-open', next);
    // A press that was in progress when the screen closed has no release to match.
    pressed = null;
    if (next) {
      // Opens on the slot the player is holding, which is the one they were just looking at
      // along the bottom of the screen.
      cursor = visualForSlot(selected, slotCount, quickSlots);
      region = 'bag';
      // And the grid starts at its first cell for the same reason: a recipe learned by thumb
      // is a fixed run of presses, and it has to work the second time as well.
      craftCursor = 0;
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

    setOpen: show,

    handleKey(code: string): boolean {
      if (!open) {
        return false;
      }
      pointing = false;
      if (code === 'Escape') {
        show(false);
        return true;
      }
      if (code === 'Tab') {
        // The runtime shuts the screen, on the same press that opened it. Claimed here only so
        // that the browser does not take it for a step to its next button.
        return true;
      }
      if (code === SECTION_KEY) {
        region = region === 'bag' ? 'craft' : 'bag';
        return true;
      }
      if (code === 'Enter') {
        // Exactly a click, on whichever cell the cursor is on. One rule for both hands.
        if (region === 'craft') {
          if (craftCursor === CRAFT_RESULT_CURSOR) {
            handlers.onActivate('result', 0);
          } else {
            handlers.onActivate('craft', craftCursor);
          }
          return true;
        }
        handlers.onActivate('bag', slotForVisual(cursor, slotCount, quickSlots));
        return true;
      }
      if (code.startsWith('Arrow')) {
        if (region === 'craft') {
          craftCursor = moveCraftCursor(craftCursor, code);
        } else {
          cursor = moveCursor(cursor, code, slotCount, SCREEN_COLUMNS, quickSlots);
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
      const filled = state.slots.reduce<number>((total, slot) => total + (slot ? 1 : 0), 0);
      const { dollars } = state;
      const money =
        dollars === undefined ? '' : ` · ${dollars < 0 ? '-' : ''}$${String(Math.abs(dollars))}`;
      const heading = `Inventory — ${String(filled)} / ${String(slotCount)}${money}`;
      if (bagLabel.textContent !== heading) {
        bagLabel.textContent = heading;
      }

      // The hand is drawn twice: on the cursor, and in words. The chip is invisible to a
      // player who has not touched the mouse, and the line is the only thing that tells them
      // why the slot they just pressed `Enter` on went empty.
      const pad = state.pad ?? null;
      let line: string;
      if (touchMode().active) {
        line =
          state.carried === null
            ? 'Tap or drag to move things'
            : `Holding ${ITEM_LABEL[state.carried]}. Tap where it goes`;
      } else if (pad !== null) {
        line = padHint(pad, region, state.carried);
      } else {
        line =
          state.carried === null
            ? 'Click or drag to move items · Enter picks up and puts down · Q to crafting · Tab closes'
            : `Holding ${ITEM_LABEL[state.carried]} — click a slot to put it down`;
      }
      if (hint.textContent !== line) {
        hint.textContent = line;
      }
      paintCell(chip, state.carried, 'plain');
      const chipDisplay = state.carried === null ? 'none' : 'flex';
      if (chip.style.display !== chipDisplay) {
        chip.style.display = chipDisplay;
      }
      if (state.carried !== null && !pointing) {
        const lit = litCell()?.getBoundingClientRect();
        if (lit !== undefined) {
          // Up and to the right, so the ring and what is already in the cell stay in sight.
          placeChip(lit.left + CELL_PX * 0.5, lit.top - CELL_PX * 0.5);
        }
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
      root.removeEventListener('mousedown', onMouseDown);
      root.removeEventListener('mouseup', onMouseUp);
      root.removeEventListener('mousemove', chipToPointer);
      root.removeEventListener('contextmenu', onContextMenu);
      root.remove();
    },
  };
}
