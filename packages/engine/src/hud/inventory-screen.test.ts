import { describe, expect, it } from 'vitest';

import { SCREEN_COLUMNS, moveCursor } from './inventory-screen.js';

/** The shipping shape: twenty slots in rows of five. */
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
