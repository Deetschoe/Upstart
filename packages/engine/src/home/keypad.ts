/**
 * The lock of a street door: four digits, tried as soon as the fourth is down.
 *
 * It remembers nothing. Whoever comes home types them, every time, as one does. Nothing on the
 * house says them, because the whole street would read along: they are in a message on the phone,
 * and on the landlord's note that is in the player's hand while the plate is up.
 * The key to press next glows only once a try was wrong.
 */

/** Everybody in the house has the same, and the landlady texts it to whoever moves in. */
export const HOME_CODE = '1234';

/** As they sit on the plate, left to right and top to bottom. */
export const KEYPAD_KEYS = Object.freeze([
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'clear',
  '0',
  'enter',
] as const);
export type KeypadKey = (typeof KEYPAD_KEYS)[number];

export interface KeypadState {
  readonly typed: string;
  /** Wrong tries since the plate came up. */
  readonly wrong: number;
  readonly light: 'idle' | 'wrong' | 'open';
}

export const FRESH_KEYPAD: KeypadState = Object.freeze({ typed: '', wrong: 0, light: 'idle' });

/** What pressing a key makes of it. An open lock stays open. */
export function pressKeypad(
  state: KeypadState,
  key: KeypadKey,
  code: string = HOME_CODE,
): KeypadState {
  if (state.light === 'open') return state;
  if (key === 'clear') return { ...state, typed: '', light: 'idle' };
  // The first digit after a wrong one starts anew, however red the light still is.
  const before = state.light === 'wrong' ? '' : state.typed;
  const typed = key === 'enter' ? before : before + key;
  if (key !== 'enter' && typed.length < code.length) return { ...state, typed, light: 'idle' };
  // Nothing typed is nothing tried.
  if (typed === '') return state;
  if (typed === code) return { ...state, typed, light: 'open' };
  return { typed, wrong: state.wrong + 1, light: 'wrong' };
}

/** The red goes out by itself, and the digits with it. */
export const settleKeypad = (state: KeypadState): KeypadState =>
  state.light === 'wrong' ? { ...state, typed: '', light: 'idle' } : state;

/** The key that glows, as it gets one closer to being in. `null` before a wrong try and once open. */
export function nextKey(state: KeypadState, code: string = HOME_CODE): KeypadKey | null {
  const { typed, light, wrong } = state;
  if (wrong === 0 || light === 'open') return null;
  // After a wrong try the next digit is the first of a new one.
  const before = light === 'wrong' ? '' : typed;
  if (!code.startsWith(before)) return 'clear';
  return KEYPAD_KEYS.find((key) => key === code[before.length]) ?? null;
}

/** The key on the plate that a key of the keyboard stands for. */
export function keypadKeyOf(code: string): KeypadKey | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
  if (digit !== undefined) return KEYPAD_KEYS.find((key) => key === digit) ?? null;
  if (code === 'Backspace' || code === 'Delete') return 'clear';
  return null;
}
