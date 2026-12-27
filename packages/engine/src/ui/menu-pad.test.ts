import { describe, expect, it } from 'vitest';

import type { PadState } from '../input/gamepad.js';
import {
  menuPadOwnsInput,
  pickNext,
  rememberPad,
  stepMenuPad,
  type MenuBox,
  type MenuPadMemory,
} from './menu-pad.js';

function pad(down: readonly number[] = [], axes: readonly number[] = [0, 0, 0, 0]): PadState {
  return {
    axes,
    buttons: Array.from({ length: 18 }, (_, index) => (down.includes(index) ? 1 : 0)),
  };
}

const REST: MenuPadMemory = rememberPad(pad());

describe('stepMenuPad', () => {
  it('reports each button once per press', () => {
    const first = stepMenuPad(pad([0]), REST, 0);
    expect(first.actions).toEqual(['confirm']);
    expect(stepMenuPad(pad([0]), first.memory, 5000).actions).toEqual([]);
    expect(stepMenuPad(pad([1, 4, 5, 9, 3]), REST, 0).actions).toEqual([
      'back',
      'alternate',
      'previous',
      'next',
      'options',
    ]);
  });

  it('ignores what was already down when the menu opened, until it is let go', () => {
    const opened = rememberPad(pad([0, 13]));
    const held = stepMenuPad(pad([0, 13]), opened, 9999);
    expect(held.actions).toEqual([]);
    const released = stepMenuPad(pad(), held.memory, 10000);
    expect(stepMenuPad(pad([0, 13]), released.memory, 10001).actions).toEqual(['down', 'confirm']);
  });

  it('repeats a held direction after a pause', () => {
    let step = stepMenuPad(pad([13]), REST, 1000);
    expect(step.actions).toEqual(['down']);
    step = stepMenuPad(pad([13]), step.memory, 1300);
    expect(step.actions).toEqual([]);
    step = stepMenuPad(pad([13]), step.memory, 1400);
    expect(step.actions).toEqual(['down']);
    step = stepMenuPad(pad([13]), step.memory, 1450);
    expect(step.actions).toEqual([]);
    expect(stepMenuPad(pad([13]), step.memory, 1520).actions).toEqual(['down']);
  });

  it('reads the stronger axis of the stick and does not chatter at the edge', () => {
    let step = stepMenuPad(pad([], [0.4, 0.9]), REST, 0);
    expect(step.actions).toEqual(['down']);
    step = stepMenuPad(pad([], [0, 0.52]), step.memory, 10);
    expect(step.actions).toEqual([]);
    step = stepMenuPad(pad([], [0, 0.9]), step.memory, 20);
    expect(step.actions).toEqual([]);
    expect(stepMenuPad(pad([], [0.1, 0.1]), REST, 0).actions).toEqual([]);
  });
});

describe('pickNext', () => {
  const box = (left: number, top: number, width: number, height = 30): MenuBox => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  // A name row with a button beside it, two choices side by side, and one wide button.
  const form = [
    box(0, 0, 200),
    box(210, 0, 90),
    box(0, 50, 145),
    box(155, 50, 145),
    box(0, 100, 300),
  ];

  it('goes to what is there on the screen', () => {
    expect(pickNext(form, 0, 'right')).toBe(1);
    expect(pickNext(form, 1, 'down')).toBe(3);
    expect(pickNext(form, 3, 'left')).toBe(2);
    expect(pickNext(form, 2, 'down')).toBe(4);
    expect(pickNext(form, 2, 'up')).toBe(0);
  });

  it('wraps up and down, and stops at the sides', () => {
    expect(pickNext(form, 4, 'down')).toBe(0);
    expect(pickNext(form, 0, 'up')).toBe(4);
    expect(pickNext(form, 1, 'right')).toBeNull();
    expect(pickNext([box(0, 0, 10)], 0, 'down')).toBeNull();
  });

  it('starts at the beginning when nothing is focused', () => {
    expect(pickNext(form, -1, 'down')).toBe(0);
    expect(pickNext([], -1, 'down')).toBeNull();
  });
});

describe('menuPadOwnsInput', () => {
  it('leaves the controller to the game when no menu has been open', () => {
    expect(menuPadOwnsInput()).toBe(false);
  });
});
