/**
 * For tests only: the streets of the San Francisco model as the game downloads them, `MODEL_CITY_URL`
 * in `street-maps.ts`, read off the disk.
 */

import { readFileSync } from 'node:fs';

export const LANES = readFileSync(
  new URL('../../../../content/sf/lanes.txt', import.meta.url),
  'utf8',
);
