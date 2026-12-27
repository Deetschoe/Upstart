import { describe, expect, it } from 'vitest';

import { padLabels } from '../input/gamepad.js';
import { CONTROL_SECTIONS, bindingParts, padButtonNames } from './menu-controls.js';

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
