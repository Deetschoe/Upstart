import { describe, expect, it } from 'vitest';
import { COMPASS_SPAN_RAD, createOnTrack, offCentre, placeOnStrip } from './compass.js';

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

describe('which way something is', () => {
  it('is nothing for what is straight ahead, whichever way that is', () => {
    // A camera at yaw 0 looks north, and one turned a quarter to the left looks west.
    expect(offCentre(0, 0, -50)).toBeCloseTo(0);
    expect(offCentre(rad(90), -50, 0)).toBeCloseTo(0);
    expect(offCentre(rad(-90), 50, 0)).toBeCloseTo(0);
    expect(offCentre(rad(360 * 3), 0, -50)).toBeCloseTo(0);
  });

  it('is plus to the right and minus to the left', () => {
    expect(offCentre(0, 50, 0)).toBeCloseTo(rad(90));
    expect(offCentre(0, -50, 0)).toBeCloseTo(rad(-90));
    expect(offCentre(rad(90), 0, -50)).toBeCloseTo(rad(90));
  });
});

describe('where on the strip that is', () => {
  it('slides from end to end and says which way to turn beyond them', () => {
    expect(placeOnStrip(0, 0)).toEqual({ across: 0, side: 0 });
    expect(placeOnStrip(COMPASS_SPAN_RAD / 2, 0)).toEqual({ across: 0.5, side: 0 });
    expect(placeOnStrip(rad(100), 0)).toEqual({ across: 1, side: 1 });
    expect(placeOnStrip(rad(-100), 0)).toEqual({ across: -1, side: -1 });
  });

  it('does not flicker from one end to the other for what is behind', () => {
    let { side } = placeOnStrip(rad(170), 0);
    for (const off of [178, -179, 179, -176, -160]) {
      ({ side } = placeOnStrip(rad(off), side));
      expect(side).toBe(1);
    }
    // Well round to the left, that is the shorter way after all.
    expect(placeOnStrip(rad(-150), side).side).toBe(-1);
  });
});

describe('heading the right way', () => {
  const FRAME_S = 1 / 60;
  const hold = (on: ReturnType<typeof createOnTrack>, degrees: number, seconds: number): number => {
    let sounds = 0;
    for (let s = 0; s < seconds; s += FRAME_S) sounds += on.update(rad(degrees), FRAME_S) ? 1 : 0;
    return sounds;
  };

  it('sounds once when the way is found, and not for a glance past it', () => {
    const on = createOnTrack();
    expect(hold(on, 2, 0.08)).toBe(0);
    expect(on.isOn).toBe(false);
    expect(hold(on, 60, 0.5)).toBe(0);
    expect(hold(on, 2, 3)).toBe(1);
    expect(on.isOn).toBe(true);
  });

  it('is not lost over a little', () => {
    const on = createOnTrack();
    hold(on, 0, 1);
    hold(on, -15, 1);
    expect(on.isOn).toBe(true);
    hold(on, -25, 0.1);
    expect(on.isOn).toBe(false);
  });

  it('says nothing about looking round for a moment, or too often', () => {
    const on = createOnTrack();
    hold(on, 0, 8);
    hold(on, 80, 0.5);
    expect(hold(on, 0, 1)).toBe(0);
    hold(on, 80, 3);
    expect(hold(on, 0, 1)).toBe(1);
    hold(on, 80, 2);
    expect(hold(on, 0, 1)).toBe(0);
  });

  it('greets another place afresh', () => {
    const on = createOnTrack();
    hold(on, 0, 1);
    on.reset();
    expect(on.isOn).toBe(false);
    expect(hold(on, 0, 1)).toBe(1);
  });
});
