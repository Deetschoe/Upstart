import { expect, it } from 'vitest';

import { skirtOf } from './sheet.js';
import { COLS, MODEL_SURVEY, readHeights, ROWS } from './survey.js';

it('lays land all round the model, up to its edge and not a step into it', () => {
  const skirt = skirtOf(readHeights(new Int16Array(COLS * ROWS)));
  const { minX, minY, stepX, stepY, cells } = MODEL_SURVEY;
  const [maxX, maxY] = [minX + stepX * cells, minY + stepY * cells];
  const position = skirt.getAttribute('position');
  const index = skirt.getIndex()!;
  const sides = new Set<string>();
  for (let at = 0; at < index.count; at += 3) {
    const corners = [0, 1, 2].map((n) => index.getX(at + n));
    const x = corners.reduce((sum, n) => sum + position.getX(n), 0) / 3;
    const y = corners.reduce((sum, n) => sum + position.getY(n), 0) / 3;
    expect(x > minX && x < maxX && y > minY && y < maxY).toBe(false);
    if (x < minX) sides.add('west');
    if (x > maxX) sides.add('east');
    if (y < minY) sides.add('south');
    if (y > maxY) sides.add('north');
  }
  expect([...sides].sort()).toEqual(['east', 'north', 'south', 'west']);
});
