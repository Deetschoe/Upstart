import { describe, expect, it } from 'vitest';

import {
  FRESH_KEYPAD,
  hasNote,
  HOME_CODE,
  KEYPAD_KEYS,
  keypadKeyOf,
  pressKeypad,
  settleKeypad,
  type KeypadKey,
  type KeypadState,
} from './keypad.js';

const isKey = (key: string): key is KeypadKey => KEYPAD_KEYS.some((one) => one === key);
const type = (digits: string, from: KeypadState = FRESH_KEYPAD): KeypadState =>
  [...digits].reduce((state, key) => (isKey(key) ? pressKeypad(state, key) : state), from);

describe('the lock of the street door', () => {
  it('opens on the fourth right digit, without being asked to', () => {
    expect(type('123').light).toBe('idle');
    expect(type(HOME_CODE).light).toBe('open');
  });

  it('goes red on four wrong ones, and takes the next digit as the first of a new try', () => {
    const wrong = type('1235');
    expect(wrong).toMatchObject({ light: 'wrong', wrong: 1 });
    expect(type('1', wrong)).toMatchObject({ typed: '1', light: 'idle' });
    expect(type(HOME_CODE, wrong).light).toBe('open');
    expect(settleKeypad(wrong)).toMatchObject({ typed: '', light: 'idle', wrong: 1 });
  });

  it('takes the enter key for a try, but not on an empty plate', () => {
    expect(pressKeypad(FRESH_KEYPAD, 'enter')).toEqual(FRESH_KEYPAD);
    expect(pressKeypad(type('12'), 'enter')).toMatchObject({ light: 'wrong', wrong: 1 });
  });

  it('clears, and stays open once it is open', () => {
    expect(pressKeypad(type('12'), 'clear').typed).toBe('');
    expect(pressKeypad(type(HOME_CODE), '5').light).toBe('open');
  });

  it('has a note beside it after two wrong tries', () => {
    const once = type('0000');
    expect(hasNote(once)).toBe(false);
    expect(hasNote(type('9999', once))).toBe(true);
  });

  it('reads both rows of digits on a keyboard, and nothing else', () => {
    expect(keypadKeyOf('Digit7')).toBe('7');
    expect(keypadKeyOf('Numpad0')).toBe('0');
    expect(keypadKeyOf('Backspace')).toBe('clear');
    expect(keypadKeyOf('KeyW')).toBeNull();
  });
});
