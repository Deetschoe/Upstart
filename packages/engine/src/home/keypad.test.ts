import { describe, expect, it } from 'vitest';

import {
  FRESH_KEYPAD,
  HOME_CODE,
  KEYPAD_KEYS,
  keypadKeyOf,
  nextKey,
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

  it('gives nothing away before a wrong try', () => {
    for (const start of ['', '1', '12', '19']) expect(nextKey(type(start))).toBeNull();
  });

  it('then leads whoever follows the glowing key inside, wherever they start from', () => {
    const again = settleKeypad(type('1235'));
    expect(nextKey(again)).toBe('1');
    for (const start of ['', '1', '12', '19', '0000', '77']) {
      let state = type(start, again);
      for (let presses = 0; presses < 5; presses += 1) {
        const key = nextKey(state);
        if (key !== null) state = pressKeypad(state, key);
      }
      expect(state.light).toBe('open');
      expect(nextKey(state)).toBeNull();
    }
  });

  it('asks for a clean start once a digit is wrong', () => {
    expect(nextKey(type('13', settleKeypad(type('1235'))))).toBe('clear');
    expect(nextKey(type('1235'))).toBe('1');
  });

  it('reads both rows of digits on a keyboard, and nothing else', () => {
    expect(keypadKeyOf('Digit7')).toBe('7');
    expect(keypadKeyOf('Numpad0')).toBe('0');
    expect(keypadKeyOf('Backspace')).toBe('clear');
    expect(keypadKeyOf('KeyW')).toBeNull();
  });
});
