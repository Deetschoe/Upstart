import { describe, expect, it } from 'vitest';

import { key, picture } from '../hud/prompt-text.js';
import { STICK_RADIUS_PX } from '../input/touch.js';
import { isOnStick, isStickLand } from './touch-controls.js';
import { createTouchView, lineLeft, offerOf, sheetRows, thumbSpots, topSpots, type TouchSpot, type TouchView } from './touch-layout.js'; // prettier-ignore

const view = (some: Partial<TouchView>): TouchView => ({ ...createTouchView(), place: 'onFoot', ...some }); // prettier-ignore
const names = (some: Partial<TouchView>): string[] => thumbSpots(view(some), false).map((s) => s.name); // prettier-ignore

/** Every situation there is, with as many buttons as it can have. */
const FULL: Readonly<Record<string, Partial<TouchView>>> = {
  foot: { prompt: `${key('touch:use')}${picture('door', 'Go in')}`, item: 'pizza', mayFly: true },
  building: { builds: 'House', mayFly: true, prompt: `${key('touch:use')}Go in` },
  focus: { isFocusing: true, prompt: `${key('touch:use')}Go in` },
  car: { place: 'driving', seat: 'car', skipTo: 'Work' },
  bike: { place: 'driving', seat: 'bike' },
  passenger: { place: 'driving', seat: 'passenger' },
  cab: { place: 'driving', seat: 'cab' },
  flying: { place: 'flying' },
  dead: { isDead: true, mayStartAgain: true },
  builder: { place: 'builder' },
};

const gap = (a: TouchSpot, b: TouchSpot): number => {
  const across = Math.max(a.right - (b.right + b.size), b.right - (a.right + a.size));
  const along = Math.max(a.bottom - (b.bottom + b.size), b.bottom - (a.bottom + a.size));
  if (across > 0 || along > 0) return Math.max(across, along);
  const reach = Math.hypot(
    a.right + a.size / 2 - b.right - b.size / 2,
    a.bottom + a.size / 2 - b.bottom - b.size / 2,
  );
  return reach - (a.size + b.size) / 2;
};

describe('the buttons under the right thumb', () => {
  for (const [name, some] of Object.entries(FULL)) {
    for (const isUpright of [true, false]) {
      it(`${name}, ${isUpright ? 'upright' : 'on its side'}: big enough, on the glass, apart`, () => {
        const spots = thumbSpots(view(some), isUpright);
        expect(new Set(spots.map((spot) => spot.name)).size).toBe(spots.length);
        for (const spot of spots) {
          expect(spot.size, spot.name).toBeGreaterThanOrEqual(44);
          // The smallest phone there is, 320 by 568, less the row of small ones at the top.
          expect(spot.right + spot.size, spot.name).toBeLessThanOrEqual(isUpright ? 320 : 400);
          expect(spot.bottom + spot.size, spot.name).toBeLessThanOrEqual(isUpright ? 288 : 262);
        }
        spots.forEach((a, i) => {
          for (const b of spots.slice(i + 1)) {
            expect(gap(a, b), `${a.name} and ${b.name}`).toBeGreaterThanOrEqual(2);
          }
        });
      });
    }
  }

  it('leaves the stick alone on the narrowest phone, upright', () => {
    // At rest its middle is 86 px in from the left, 137 px up: see restingPlace.
    for (const some of Object.values(FULL)) {
      for (const spot of thumbSpots(view(some), true)) {
        const isBeside = 320 - spot.right - spot.size >= 86 + STICK_RADIUS_PX;
        // The thumbs stand 64 px higher upright, above the item bar.
        const isAbove = spot.bottom + 64 >= 137 + STICK_RADIUS_PX;
        expect(isBeside || isAbove, spot.name).toBe(true);
      }
    }
  });

  it('offers the big one only when there is something to be done', () => {
    expect(names({})).not.toContain('use');
    expect(names({ prompt: `${key('touch:use')}Go in` })).toContain('use');
  });

  it('shows what somebody lying down can do, and nobody else', () => {
    expect(names({ isDead: true })).toEqual([]);
    expect(names({ isDead: true, mayStartAgain: true })).toEqual(['again']);
    expect(names({})).not.toContain('again');
  });

  it('leaves out what a passenger, a sitter and a full hand cannot do', () => {
    expect(names({ place: 'driving', seat: 'passenger' })).not.toContain('gas');
    const cab = { place: 'driving', seat: 'cab' } as const;
    expect(names(cab)).toEqual(['lookBack']);
    expect(topSpots(view(cab))).toEqual([]);
    expect(sheetRows(view(cab))).toEqual([]);
    expect(sheetRows(view({ ...cab, maySlow: true })).map((row) => row.name)).toEqual(['slowTime']);
    expect(names({ isStill: true })).toEqual([]);
    expect(names({ isRiding: true, mayFly: true })).toEqual([]);
    expect(sheetRows(view({ isRiding: true })).map((row) => row.name)).toContain('lookBack');
    expect(sheetRows(view({ isRiding: true })).map((row) => row.name)).not.toContain('greet');
    expect(names({ isPhoneOut: true })).toEqual([]);
  });

  it('has the item only with one in the hand', () => {
    expect(names({})).not.toContain('item');
    expect(names({ item: 'pizza' })).toContain('item');
  });
});

describe('a prompt that is one press', () => {
  it('becomes the button and leaves the line empty', () => {
    const prompt = `${key('touch:use')}${picture('door', 'Go in')}`;
    expect(offerOf(prompt)?.icon).toBe('door');
    expect(lineLeft(prompt)).toBeNull();
  });

  it('tells a screen reader what a drawing without words is', () => {
    const offer = offerOf(`${key('touch:use')}${picture('eye', 'Look')}`);
    expect(offer).toMatchObject({ icon: 'eye', words: '', says: 'Look' });
  });

  it('stays a line when it says more than that', () => {
    const two = `${key('touch:use')}Sit ${key('touch:item')}Eat`;
    expect(offerOf(two)).toBeNull();
    expect(lineLeft(two)).toBe(two);
    expect(lineLeft('You died.')).toBe('You died.');
    expect(lineLeft(null)).toBeNull();
  });
});

describe('the small ones', () => {
  it('has pause always and the phone only with one', () => {
    expect(topSpots(view({})).map((s) => s.name)).toEqual(['pause', 'map']);
    expect(topSpots(view({ hasPhone: true })).map((s) => s.name)).toContain('phone');
  });

  it('keeps the way out of the builder clear of its panels, which have the right side', () => {
    const builder = view({ place: 'builder' });
    expect(thumbSpots(builder, false)).toEqual([]);
    expect(topSpots(builder).map((s) => s.name)).toEqual(['leaveBuilder', 'pause']);
    expect(sheetRows(builder).map((row) => row.name)).toEqual(['chat', 'chatCommand']);
  });

  it('slows time only where time can be slowed, and keeps chat at hand', () => {
    const rows = (some: Partial<TouchView>): string[] => sheetRows(view(some)).map((r) => r.name);
    expect(rows({})).not.toContain('slowTime');
    expect(rows({ maySlow: true })).toContain('slowTime');
    expect(rows({ isDead: true })).toContain('chat');
  });
});

describe('where the stick begins', () => {
  it('is the left, below the top, and never under the right thumb', () => {
    expect(isStickLand(100, 300, 844, 390)).toBe(true);
    expect(isStickLand(100, 40, 844, 390)).toBe(false);
    expect(isStickLand(500, 300, 844, 390)).toBe(false);
    expect(isStickLand(80, 700, 390, 844)).toBe(true);
    expect(isStickLand(80, 300, 390, 844)).toBe(false);
    expect(isStickLand(250, 700, 390, 844)).toBe(false);
  });

  it('has a place where a finger always means it, on its side and upright', () => {
    for (const [w, h] of [
      [844, 390],
      [568, 320],
      [390, 844],
      [320, 568],
    ] as const) {
      const rest = w > h ? { x: Math.max(92, w * 0.13), y: h - 92 } : { x: Math.max(86, w * 0.24), y: h - Math.max(134, h * 0.17) }; // prettier-ignore
      expect(isOnStick(rest.x, rest.y, w, h)).toBe(true);
      expect(isOnStick(rest.x + STICK_RADIUS_PX, rest.y, w, h)).toBe(true);
      expect(isOnStick(w - 60, h - 60, w, h)).toBe(false);
    }
  });
});
