import { describe, expect, it } from 'vitest';

import {
  CUTS_EACH,
  DISHES,
  HEAT_S,
  pressCooking,
  READY,
  startCooking,
  steamOf,
  waitCooking,
  type Cooking,
  type CookingStep,
} from './cooking.js';
import { boardSvg, dishSvg, heatSvg, plateSvg, stirSvg } from './dish-art.js';

/** Presses until it is something else that is asked for. */
function through(state: Cooking, step: CookingStep): Cooking {
  let now = state;
  for (let i = 0; i < 20 && now.step === step; i += 1) now = pressCooking(now);
  return now;
}
const onTheStove = (): Cooking => through(through(startCooking('curry'), 'cut'), 'stir');

describe('cooking', () => {
  it('goes from the board to the pot to the plate', () => {
    const cut = startCooking('ramen');
    expect(cut.step).toBe('cut');
    const stirred = through(cut, 'cut');
    expect(stirred).toMatchObject({ step: 'stir', pressed: 0 });
    const hot = through(stirred, 'stir');
    expect(hot).toMatchObject({ step: 'heat', heat: 0 });
    const ready = waitCooking(hot, HEAT_S * (READY.from + 0.1));
    const served = pressCooking(ready);
    expect(served).toMatchObject({ step: 'eat', isPerfect: true });
    const done = through(served, 'eat');
    expect(done.step).toBe('done');
    expect(pressCooking(done)).toBe(done);
  });

  it('lets one look under the lid, which is not perfect any more', () => {
    const peeked = pressCooking(waitCooking(onTheStove(), 1));
    expect(peeked).toMatchObject({ step: 'heat', isPeeked: true });
    const served = pressCooking(waitCooking(peeked, HEAT_S * READY.from));
    expect(served).toMatchObject({ step: 'eat', isPerfect: false });
  });

  it('is still something to eat when it is forgotten', () => {
    const late = waitCooking(onTheStove(), HEAT_S * (READY.to + 0.05));
    expect(late.step).toBe('heat');
    expect(pressCooking(late)).toMatchObject({ step: 'eat', isPerfect: false });
    expect(waitCooking(late, HEAT_S)).toMatchObject({ step: 'eat', isPerfect: false });
  });

  it('waits for nobody anywhere but on the stove', () => {
    const cut = startCooking('pasta');
    expect(waitCooking(cut, 60)).toBe(cut);
    expect(waitCooking(onTheStove(), 0).heat).toBe(0);
  });

  it('steams more the longer it is on', () => {
    const hot = onTheStove();
    expect(steamOf(startCooking('curry'))).toBe(0);
    expect(steamOf(waitCooking(hot, 3))).toBeGreaterThan(steamOf(hot));
    expect(steamOf(waitCooking(hot, HEAT_S * 0.99))).toBeLessThanOrEqual(1);
  });
});

describe('the pictures', () => {
  it('are there for every dish and change with every press', () => {
    for (const dish of DISHES) {
      const boards = Array.from({ length: 6 }, (_, i) => boardSvg(dish, i, CUTS_EACH));
      expect(new Set(boards).size).toBe(6);
      const plates = [0, 1, 2].map((bites) => plateSvg(dish, bites, false));
      expect(new Set(plates).size).toBe(3);
      expect(plateSvg(dish, 0, true)).not.toBe(plates[0]);
      for (const svg of [
        ...boards,
        ...plates,
        stirSvg(dish, 2),
        heatSvg(dish, READY),
        dishSvg(dish),
      ]) {
        expect(svg).not.toMatch(/NaN|undefined/);
        expect(svg.match(/<g/g)?.length ?? 0).toBe(svg.match(/<\/g>/g)?.length ?? 0);
      }
    }
    expect(new Set(DISHES.map(dishSvg)).size).toBe(DISHES.length);
  });
});
