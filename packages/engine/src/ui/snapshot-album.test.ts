import { describe, expect, it } from 'vitest';

import {
  memorySnapshots,
  MOST_SNAPSHOTS,
  readSnapshot,
  SNAPSHOT_HEIGHT,
  SNAPSHOT_WIDTH,
  tooMany,
} from './snapshot-album.js';

const pixels = new Uint8ClampedArray(SNAPSHOT_WIDTH * SNAPSHOT_HEIGHT * 4);
const GOOD = { id: 5, when: '9:41 AM', marks: ['Coit Tower'], pixels };

describe('snapshots', () => {
  it('takes back what it put away, and nothing that only looks like it', () => {
    const back = readSnapshot(GOOD);
    expect(back?.pixels).toBe(pixels);
    expect([back?.id, back?.when, back?.marks]).toEqual([5, '9:41 AM', ['Coit Tower']]);
    expect(readSnapshot(null)).toBeNull();
    expect(readSnapshot({ ...GOOD, id: 'five' })).toBeNull();
    expect(readSnapshot({ ...GOOD, pixels: new Uint8ClampedArray(12) })).toBeNull();
    expect(readSnapshot({ ...GOOD, marks: [1, 'Coit Tower'] })?.marks).toEqual(['Coit Tower']);
  });

  it('keeps the newest and lets the oldest go', () => {
    const ids = Array.from({ length: MOST_SNAPSHOTS + 2 }, (_, at) => at + 1);
    expect(tooMany(ids)).toEqual([2, 1]);
    expect(tooMany([3, 1])).toEqual([]);
  });

  it('holds them in memory where there is no database', async () => {
    const shelf = memorySnapshots();
    await shelf.write(GOOD);
    expect(await shelf.ids()).toEqual([5]);
    expect(await shelf.read(5)).toBe(GOOD);
    await shelf.remove(5);
    expect(await shelf.read(5)).toBeNull();
  });
});
