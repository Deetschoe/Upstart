import { describe, expect, it } from 'vitest';

import { solarPosition } from '../render/solar.js';
import { lightStyle, phoneLight, skyOf } from './phone-light.js';

const NOON = Date.parse('2026-06-21T20:10:00Z');
const AFTERNOON = Date.parse('2026-06-22T00:30:00Z');
const SUNSET = Date.parse('2026-06-22T03:20:00Z');
const MIDNIGHT = Date.parse('2026-06-21T07:00:00Z');
const HAND = { skin: '#d9a27c', sleeve: '#3b4668' };

const partsOf = (colour: string | undefined): readonly number[] =>
  (colour ?? '').match(/\d+/g)?.map(Number) ?? [];
const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

describe('the light on the phone', () => {
  it('leaves the skin exactly as it is with the sun up', () => {
    const style = lightStyle(phoneLight(NOON, 0, false), HAND);
    expect(style.get('--gph-skin')).toBe('rgb(217 162 124)');
    expect(style.get('--gph-cloth')).toBe('rgb(59 70 104)');
  });

  it('comes from the side the sun is on', () => {
    const { azimuthRad } = solarPosition(AFTERNOON);
    expect(phoneLight(AFTERNOON, azimuthRad - Math.PI / 2, false).side).toBeGreaterThan(0.4);
    expect(phoneLight(AFTERNOON, azimuthRad + Math.PI / 2, false).side).toBeLessThan(-0.4);
    expect(phoneLight(AFTERNOON, azimuthRad + Math.PI, false).behind).toBeGreaterThan(0.4);
    expect(phoneLight(AFTERNOON, azimuthRad, false).behind).toBe(0);
  });

  it('is dimmer at night, and never so dark that a hand is black', () => {
    for (const skin of ['#f6d5bd', '#a86f47', '#4a2c1c']) {
      const day = lightStyle(phoneLight(NOON, 0, false), { skin, sleeve: null });
      const night = lightStyle(phoneLight(MIDNIGHT, 0, false), { skin, sleeve: null });
      const [before, after] = [
        partsOf(day.get('--gph-skin')),
        partsOf(night.get('--gph-skin')),
      ].map(sum) as [number, number];
      expect(after).toBeLessThan(before * 0.75);
      expect(after).toBeGreaterThan(before * 0.55);
      // Still the colour of skin, with more red than blue in it.
      const [red = 0, , blue = 0] = partsOf(night.get('--gph-skin'));
      expect(red).toBeGreaterThan(blue);
    }
  });

  it('has nails with nothing on them: the skin, a little paler and pinker', () => {
    for (const skin of ['#f6d5bd', '#d9a27c', '#a86f47', '#4a2c1c']) {
      for (const ms of [NOON, SUNSET, MIDNIGHT]) {
        const style = lightStyle(phoneLight(ms, 0, false), { skin, sleeve: null });
        const nail = partsOf(style.get('--gph-nail'));
        const flesh = partsOf(style.get('--gph-skin'));
        expect(nail).toHaveLength(3);
        nail.forEach((part, at) => {
          expect(part).toBeGreaterThanOrEqual(flesh[at] ?? 0);
        });
        const [red = 0, green = 0, blue = 0] = nail;
        expect(red).toBeGreaterThan(green);
        expect(red).toBeGreaterThan(blue);
      }
    }
  });

  it('has the screen light the hand after dark, and only then', () => {
    const glow = (ms: number, isIn: boolean): number =>
      Number(lightStyle(phoneLight(ms, 0, isIn), HAND).get('--gph-glow'));
    expect(glow(NOON, false)).toBe(0);
    expect(glow(MIDNIGHT, false)).toBeGreaterThan(0.4);
    expect(glow(MIDNIGHT, true)).toBe(0);
  });

  it('knows no sun indoors', () => {
    const inside = phoneLight(AFTERNOON, 1, true);
    expect([inside.side, inside.behind, inside.low]).toEqual([0, 0, 0]);
  });

  it('writes the same thing for whoever hardly moves', () => {
    const one = lightStyle(phoneLight(AFTERNOON, 1, false), HAND);
    const two = lightStyle(phoneLight(AFTERNOON + 2000, 1.002, false), HAND);
    expect([...two]).toEqual([...one]);
  });

  it('shows the wall of the hour', () => {
    expect([NOON, SUNSET, MIDNIGHT].map(skyOf)).toEqual(['day', 'dusk', 'night']);
  });
});
