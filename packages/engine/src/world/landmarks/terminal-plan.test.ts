import { describe, expect, it } from 'vitest';

import { isOnTerminal, TERMINAL, terminalEdge, terminalStops } from './terminal-plan.js';

/** Along the building and across it, towards Mission Street. */
const at = (along: number, across: number): readonly [number, number] => [
  TERMINAL.x + (along - across) * Math.SQRT1_2,
  TERMINAL.z - (along + across) * Math.SQRT1_2,
];

describe('the bus terminal', () => {
  it('is wider than its glass all along, for the walls to lean under', () => {
    const [north, south] = TERMINAL.glass;
    for (const along of terminalStops(4)) {
      const [out, back] = terminalEdge(along);
      expect(out).toBeGreaterThan(Math.abs(along) < TERMINAL.half - 5 ? north + 2 : north);
      expect(back).toBeLessThan(Math.abs(along) < TERMINAL.half - 5 ? south - 2 : south);
    }
  });

  it('knows its garden from the streets round it', () => {
    expect(isOnTerminal([at(0, 0), at(-180, 10), at(190, -12)])).toBe(true);
    expect(isOnTerminal([at(0, 0), at(0, 60)])).toBe(false);
    expect(isOnTerminal([at(TERMINAL.half + 20, 0)])).toBe(false);
  });

  it('leaves two streets room to go through', () => {
    expect(TERMINAL.passages).toHaveLength(2);
    for (const [from, to] of TERMINAL.passages) expect(to - from).toBeGreaterThan(20);
    expect(TERMINAL.ceiling).toBeGreaterThan(4.5);
  });
});
