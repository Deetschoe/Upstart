import { describe, expect, it } from 'vitest';

import { INVENTORY_SLOTS, QUICK_SLOTS } from '../gameplay/inventory.js';
import {
  CRAFT_RESULT_CURSOR,
  SCREEN_COLUMNS,
  moveCraftCursor,
  moveCursor,
  padHint,
  slotForVisual,
  visualForSlot,
} from './inventory-screen.js';

/** A plain grid of four rows of five, to try the arrows on. The bag itself has its own test. */
const TOTAL = 20;

describe('inventory screen navigation', () => {
  it('steps along a row and wraps at both ends', () => {
    expect(moveCursor(0, 'ArrowRight', TOTAL, SCREEN_COLUMNS)).toBe(1);
    // Right off the end of row 0 returns to the start of row 0, not to row 1. Wrapping into
    // the next row would make the grid a list, and the player is reading it as a grid.
    expect(moveCursor(4, 'ArrowRight', TOTAL, SCREEN_COLUMNS)).toBe(0);
    expect(moveCursor(0, 'ArrowLeft', TOTAL, SCREEN_COLUMNS)).toBe(4);
    expect(moveCursor(7, 'ArrowLeft', TOTAL, SCREEN_COLUMNS)).toBe(6);
  });

  it('steps between rows and wraps top to bottom', () => {
    expect(moveCursor(2, 'ArrowDown', TOTAL, SCREEN_COLUMNS)).toBe(7);
    expect(moveCursor(17, 'ArrowDown', TOTAL, SCREEN_COLUMNS)).toBe(2);
    expect(moveCursor(2, 'ArrowUp', TOTAL, SCREEN_COLUMNS)).toBe(17);
    expect(moveCursor(12, 'ArrowUp', TOTAL, SCREEN_COLUMNS)).toBe(7);
  });

  it('skips past the gap when the last row is short', () => {
    // Eighteen slots is three full rows and a last row of three, so columns 3 and 4 of the
    // bottom row do not exist. Stepping down from slot 14 (row 2, column 4) has nowhere to
    // land below it and must wrap to the top rather than return an index outside the grid.
    const short = 18;
    const landing = moveCursor(14, 'ArrowDown', short, SCREEN_COLUMNS);
    expect(landing).toBeLessThan(short);
    expect(landing).toBe(4);
    // And the same going up, from the top row into a column the bottom row is missing.
    expect(moveCursor(4, 'ArrowUp', short, SCREEN_COLUMNS)).toBe(14);
  });

  it('clamps a cursor that is already outside the grid', () => {
    expect(moveCursor(99, 'ArrowRight', TOTAL, SCREEN_COLUMNS)).toBe(15);
    expect(moveCursor(-4, 'ArrowRight', TOTAL, SCREEN_COLUMNS)).toBe(1);
  });

  it('leaves the cursor alone for a key it does not handle', () => {
    expect(moveCursor(6, 'KeyE', TOTAL, SCREEN_COLUMNS)).toBe(6);
    expect(moveCursor(6, 'Enter', TOTAL, SCREEN_COLUMNS)).toBe(6);
  });

  it('survives a degenerate grid rather than dividing by zero', () => {
    expect(moveCursor(3, 'ArrowDown', 0, SCREEN_COLUMNS)).toBe(0);
    expect(moveCursor(3, 'ArrowDown', TOTAL, 0)).toBe(0);
  });
});

describe('the arrows on the bag as it is drawn', () => {
  // Storage is 0-14 in three rows of five. The quick bar is 15-21, and sticks out one on each side.
  const move = (cursor: number, code: string): number =>
    moveCursor(cursor, code, INVENTORY_SLOTS, SCREEN_COLUMNS, QUICK_SLOTS);

  it('goes from storage to the slot of the quick bar that is drawn under it, and back', () => {
    for (let column = 0; column < SCREEN_COLUMNS; column += 1) {
      expect(move(10 + column, 'ArrowDown')).toBe(16 + column);
      expect(move(16 + column, 'ArrowUp')).toBe(10 + column);
      expect(move(column, 'ArrowUp')).toBe(16 + column);
      expect(move(16 + column, 'ArrowDown')).toBe(column);
    }
  });

  it('goes from the two ends of the quick bar to the nearest of storage', () => {
    expect(move(15, 'ArrowUp')).toBe(10);
    expect(move(21, 'ArrowUp')).toBe(14);
    expect(move(15, 'ArrowDown')).toBe(0);
    expect(move(21, 'ArrowDown')).toBe(4);
  });

  it('wraps along the quick bar and along a row of storage', () => {
    expect(move(21, 'ArrowRight')).toBe(15);
    expect(move(15, 'ArrowLeft')).toBe(21);
    expect(move(14, 'ArrowRight')).toBe(10);
  });

  it('can reach every slot from every other', () => {
    const reached = new Set([0]);
    for (const cursor of reached) {
      for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        reached.add(move(cursor, code));
      }
    }
    expect(reached.size).toBe(INVENTORY_SLOTS);
  });
});

describe('the hint under the bag', () => {
  const pad = { confirm: 'Cross', crafting: 'R1', bag: 'L1', close: 'Triangle' };

  it('names the shoulder button that leads somewhere from here', () => {
    expect(padHint(pad, 'bag', null)).toContain('R1 for crafting');
    expect(padHint(pad, 'craft', null)).toContain('L1 for the bag');
    expect(padHint(pad, 'craft', null)).not.toContain('R1');
  });

  it('says how to put down what is in the hand', () => {
    expect(padHint(pad, 'bag', 'drink')).toMatch(/^Holding .+Cross puts it down/);
  });
});

describe('screen order', () => {
  it('draws storage first and the quick bar last, under the gap', () => {
    // Fifteen storage slots fill the first three rows, so the bottom row is slots 0-6 — the
    // ones the number keys reach, in the same place the HUD strip draws them.
    expect(slotForVisual(0, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(7);
    expect(slotForVisual(14, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(21);
    expect(slotForVisual(15, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(0);
    expect(slotForVisual(21, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(6);
  });

  it('is a bijection, so no slot is drawn twice and none is unreachable', () => {
    const drawn = new Set<number>();
    for (let visual = 0; visual < INVENTORY_SLOTS; visual += 1) {
      const slot = slotForVisual(visual, INVENTORY_SLOTS, QUICK_SLOTS);
      expect(visualForSlot(slot, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(visual);
      drawn.add(slot);
    }
    expect(drawn.size).toBe(INVENTORY_SLOTS);
  });

  it('folds an out-of-range position to the first cell rather than off the end', () => {
    expect(slotForVisual(-1, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(0);
    expect(slotForVisual(INVENTORY_SLOTS, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(0);
    expect(visualForSlot(-1, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(0);
    expect(visualForSlot(INVENTORY_SLOTS, INVENTORY_SLOTS, QUICK_SLOTS)).toBe(0);
  });

  it('degenerates safely when the bag is all quick bar', () => {
    // `createInventory` clamps the quick bar to the bag size, so a five-slot bag really can be
    // five quick slots and nothing else. There is then no storage row and the order is direct.
    expect(slotForVisual(2, 5, 5)).toBe(2);
    expect(visualForSlot(2, 5, 5)).toBe(2);
  });
});

describe('crafting navigation', () => {
  it('moves around the 2×2 the way it is drawn', () => {
    expect(moveCraftCursor(0, 'ArrowRight')).toBe(1);
    expect(moveCraftCursor(0, 'ArrowDown')).toBe(2);
    expect(moveCraftCursor(3, 'ArrowUp')).toBe(1);
    expect(moveCraftCursor(2, 'ArrowRight')).toBe(3);
    expect(moveCraftCursor(2, 'ArrowLeft')).toBe(3);
  });

  it('reaches the output from the right-hand column, which is where the arrow points', () => {
    expect(moveCraftCursor(1, 'ArrowRight')).toBe(CRAFT_RESULT_CURSOR);
    expect(moveCraftCursor(3, 'ArrowRight')).toBe(CRAFT_RESULT_CURSOR);
    // And back into the grid, rather than stranding the cursor on a cell it cannot leave.
    expect(moveCraftCursor(CRAFT_RESULT_CURSOR, 'ArrowLeft')).toBe(1);
    expect(moveCraftCursor(CRAFT_RESULT_CURSOR, 'ArrowDown')).toBe(3);
  });

  it('never leaves the five cells, whatever it is handed', () => {
    for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      for (let cursor = 0; cursor <= CRAFT_RESULT_CURSOR; cursor += 1) {
        const next = moveCraftCursor(cursor, code);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(CRAFT_RESULT_CURSOR);
      }
    }
    expect(moveCraftCursor(99, 'ArrowLeft')).toBe(1);
    expect(moveCraftCursor(-3, 'ArrowRight')).toBe(1);
  });

  it('leaves the cursor alone for a key it does not handle', () => {
    expect(moveCraftCursor(2, 'Enter')).toBe(2);
    expect(moveCraftCursor(2, 'Tab')).toBe(2);
  });
});
