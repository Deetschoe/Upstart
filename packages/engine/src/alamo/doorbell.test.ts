import { afterEach, describe, expect, it } from 'vitest';

import { VICTORIAN_UNIFORMS } from '../render/victorian-shader.js';
import { Doorbell } from './doorbell.js';
import { STAINED } from './mansion.js';

const { show } = VICTORIAN_UNIFORMS;
const S = 1 / 60;

/** Lets it play for that long, and counts the windows that came on. */
function run(bell: Doorbell, seconds: number): number {
  let lit = 0;
  for (let t = 0; t < seconds; t += S) if (bell.update(S)) lit += 1;
  return lit;
}

afterEach(() => {
  new Doorbell().darken();
});

describe('the bell of the mansion', () => {
  it('lights one window with every note, and puts them all out again', () => {
    const bell = new Doorbell();
    expect(show.value.y).toBe(0);
    const notes = bell.ring();
    expect(notes).toHaveLength(STAINED);
    expect(bell.isPlaying).toBe(true);
    const lastS = notes.at(-1)!.atS;
    expect(run(bell, lastS + 0.4)).toBe(STAINED);
    expect(show.value.x).toBeCloseTo(STAINED, 5);
    expect(show.value.y).toBe(1);
    expect(bell.isPlaying).toBe(false);
    run(bell, 14);
    expect(show.value.x).toBe(0);
    expect(show.value.y).toBe(0);
  });

  it('plays on with another tune, and comes round to the first', () => {
    const bell = new Doorbell();
    const tunes = [0, 1, 2, 3].map(() => bell.ring());
    expect(tunes[1]).not.toEqual(tunes[0]);
    expect(tunes[2]).not.toEqual(tunes[1]);
    expect(tunes[3]).toEqual(tunes[0]);
    for (const tune of tunes) {
      expect(tune).toHaveLength(STAINED);
      tune.forEach(({ atS }, i) => {
        expect(atS).toBeGreaterThan(tune[i - 1]?.atS ?? 0);
      });
    }
  });
});
