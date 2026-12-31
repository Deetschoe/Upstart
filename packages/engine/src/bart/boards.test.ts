import { describe, expect, it } from 'vitest';

import { BOARD_LINES, boardRows, boardTexts } from './boards.js';
import { AIRPORT, arrivals, callAt, EMBARCADERO, firstAt } from './line.js';

describe('the boards over the platform', () => {
  it('has a text for every row that hangs there, short enough for it', () => {
    for (let station = 0; station <= AIRPORT; station += 1) {
      for (let nowS = 0; nowS < 200; nowS += 7) {
        const texts = boardTexts(station, nowS);
        expect(texts).toHaveLength(BOARD_LINES.length);
        for (const text of texts) expect(text.length).toBeLessThanOrEqual(24);
      }
    }
  });
  it('counts down to the train that comes', () => {
    const stopsS = firstAt(4, 'south') + 480;
    expect(boardRows(4, 'south', stopsS - 20)[0]).toMatch(/20 SEC$/);
    expect(boardRows(4, 'south', stopsS - 3)[0]).toMatch(/ARRIVING$/);
    expect(boardRows(4, 'south', stopsS + 1)[0]).toMatch(/BOARDING$/);
    expect(callAt(4, 'south', stopsS + 1).sinceS).toBeCloseTo(1);
  });
  it('promises the East Bay at the last stop before it', () => {
    const names = arrivals(EMBARCADERO, 'north', 0, 4).map(({ route }) => route.name);
    expect(names).toContain('Berkeley/Richmond');
    expect(boardRows(AIRPORT, 'south', 0)[0]).toBe('LAST STOP');
  });
});
