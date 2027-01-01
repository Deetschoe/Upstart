import { describe, expect, it } from 'vitest';

import { padLabels } from '../input/gamepad.js';
import { CONTROL_SECTIONS, TOUCH_SECTIONS, bindingParts, padButtonNames } from './menu-controls.js';
import { TOUCH_ICONS } from './touch-labels.js';

const PLAYSTATION = padButtonNames(padLabels('DualSense Wireless Controller'));
const XBOX = padButtonNames(padLabels('Xbox Wireless'));

const text = (binding: string, names: Readonly<Record<string, string>>): string =>
  bindingParts(binding, names)
    .map((part) => part.text)
    .join(' ');

describe('controls page', () => {
  it('names the buttons on the pad in hand', () => {
    expect(text('{leftTrigger} or {leftStickClick}', PLAYSTATION)).toBe('L2 or L3');
    expect(text('{share} or {touchpad}', PLAYSTATION)).toBe('Create or Touchpad');
  });

  it('drops a button the pad does not have, and the word before it', () => {
    expect(text('{share} or {touchpad}', XBOX)).toBe('View');
  });

  it('knows every button it mentions', () => {
    for (const section of CONTROL_SECTIONS) {
      for (const { pad } of section.rows) {
        for (const [, token] of pad.matchAll(/\{(\w+)\}/g)) {
          expect(PLAYSTATION).toHaveProperty(token ?? '');
        }
      }
    }
  });

  it('draws bracket keys as keys', () => {
    expect(bindingParts('{[} {]}')).toEqual([
      { text: '[', key: true },
      { text: ']', key: true },
    ]);
  });
});

describe('controls page for fingers', () => {
  it('shows a button as it is on the glass', () => {
    // The pedal that brakes a car has a face of its own; the rest are in the list.
    const extra = ['stick', 'swipe', 'touch', 'dots', 'reverse'];
    const onGlass = new Set<string>([...extra, ...Object.values(TOUCH_ICONS)]);
    for (const { glass } of TOUCH_SECTIONS) {
      for (const { icons } of glass) {
        expect(icons.filter((name) => !onGlass.has(name))).toEqual([]);
      }
    }
  });
});
