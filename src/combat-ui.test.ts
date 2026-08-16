import { describe, expect, it } from 'vitest';

import {
  HEALTH_BAR_LINGER_MS,
  healthBarColour,
  healthBarFill,
  healthBarVisible,
  killFeedLine,
} from './combat-ui.js';

describe('health bar rules', () => {
  it('hides a full bar with no recent combat, shows it while hurt', () => {
    expect(healthBarVisible(100, Number.NEGATIVE_INFINITY, 10_000)).toBe(false);
    expect(healthBarVisible(90, Number.NEGATIVE_INFINITY, 10_000)).toBe(true);
    expect(healthBarVisible(0, Number.NEGATIVE_INFINITY, 10_000)).toBe(true);
  });

  it('lingers for five seconds after combat, then fades', () => {
    const combatAtMs = 10_000;
    expect(healthBarVisible(100, combatAtMs, combatAtMs + HEALTH_BAR_LINGER_MS - 1)).toBe(true);
    expect(healthBarVisible(100, combatAtMs, combatAtMs + HEALTH_BAR_LINGER_MS)).toBe(false);
  });

  it('clamps the fill and steps the colour green/amber/red', () => {
    expect(healthBarFill(90)).toBeCloseTo(0.9);
    expect(healthBarFill(150)).toBe(1);
    expect(healthBarFill(-5)).toBe(0);
    expect(healthBarColour(90)).toBe('#5ec27a');
    expect(healthBarColour(50)).toBe('#d9a441');
    expect(healthBarColour(10)).toBe('#d9534f');
  });
});

describe('kill feed', () => {
  it('credits the attacker, by name', () => {
    expect(killFeedLine('Ada', 'Bob', false)).toBe('Ada knocked out Bob.');
  });

  it('credits nobody for a self-inflicted death, even between namesakes', () => {
    expect(killFeedLine('Bob', 'Bob', true)).toBe('Bob passed out.');
    // Two different players sharing a name are still a kill, not a suicide.
    expect(killFeedLine('Bob', 'Bob', false)).toBe('Bob knocked out Bob.');
  });
});
