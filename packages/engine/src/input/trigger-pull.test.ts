import { describe, expect, it } from 'vitest';

import { createTriggerPull } from './trigger-pull.js';

const pulls = (values: readonly number[]): number => {
  const trigger = createTriggerPull();
  trigger.step(0);
  return values.filter((value) => trigger.step(value)).length;
};

describe('a trigger as a button', () => {
  it('is one press from the first touch to letting go', () => {
    expect(pulls([0.1, 0.4, 0.7, 1, 1, 0.8, 0.2, 0])).toBe(1);
  });

  it('does not press again while a finger trembles at the edge', () => {
    expect(pulls([0.55, 0.45, 0.55, 0.4, 0.6])).toBe(1);
  });

  it('presses again once it was let go', () => {
    expect(pulls([1, 0.1, 1, 0, 1])).toBe(3);
  });

  it('is not pressed by a light touch', () => {
    expect(pulls([0.2, 0.45, 0.3])).toBe(0);
  });

  it('waits for a trigger that was down before', () => {
    const trigger = createTriggerPull();
    expect(trigger.step(1)).toBe(false);
    expect(trigger.step(0)).toBe(false);
    expect(trigger.step(1)).toBe(true);
    trigger.step(0);
    trigger.hold();
    expect(trigger.step(1)).toBe(false);
  });
});
