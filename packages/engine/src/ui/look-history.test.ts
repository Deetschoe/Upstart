import { describe, expect, it } from 'vitest';

import { createHistory } from './look-history.js';

describe('createHistory', () => {
  it('goes back and forward', () => {
    const history = createHistory(0);
    history.set(1);
    history.set(2);
    expect(history.undo()).toBe(1);
    expect(history.undo()).toBe(0);
    expect(history.canUndo).toBe(false);
    expect(history.undo()).toBe(0);
    expect(history.redo()).toBe(1);
    history.set(5);
    expect(history.canRedo).toBe(false);
  });

  it('counts one gesture as one step', () => {
    const history = createHistory(0);
    for (let value = 1; value <= 60; value += 1) {
      history.set(value, 'slider');
    }
    history.seal();
    history.set(61, 'slider');
    expect(history.undo()).toBe(60);
    expect(history.undo()).toBe(0);
  });

  it('does not join a gesture onto what an undo brought back', () => {
    const history = createHistory(0);
    history.set(1, 'slider');
    history.undo();
    history.set(2, 'slider');
    expect(history.undo()).toBe(0);
  });

  it('forgets the oldest rather than growing for ever', () => {
    const history = createHistory(0);
    for (let value = 1; value <= 500; value += 1) {
      history.set(value);
    }
    while (history.canUndo) {
      history.undo();
    }
    expect(history.current).toBe(400);
  });
});
