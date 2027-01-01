import { describe, expect, it } from 'vitest';

import { mergeIntents } from './gamepad.js';
import { STILL_INTENT } from './keyboard.js';
import { createTouchHands, isTouchButton, STICK_RADIUS_PX } from './touch.js';

const R = STICK_RADIUS_PX;

describe('the left thumb', () => {
  it('is a stick wherever it lands', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    expect(hands.sample('onFoot', 0).intent).toBe(STILL_INTENT);
    hands.move(1, 90, 300 - R * 0.5, 16);
    const { intent } = hands.sample('onFoot', 16);
    expect(intent.z).toBeGreaterThan(0.5);
    expect(intent.x).toBeCloseTo(0);
    expect(intent.sprint).toBe(false);
  });

  it('runs at the edge, and trembling there goes on running', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90, 300 - R, 16);
    expect(hands.sample('onFoot', 16).intent.sprint).toBe(true);
    hands.move(1, 90, 300 - R * 0.85, 32);
    expect(hands.sample('onFoot', 32).intent.sprint).toBe(true);
    hands.move(1, 90, 300 - R * 0.6, 48);
    expect(hands.sample('onFoot', 48).intent.sprint).toBe(false);
  });

  it('is never faster on the diagonal', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90 + R * 3, 300 - R * 3, 16);
    const { x, z } = hands.sample('onFoot', 16).intent;
    expect(Math.hypot(x, z)).toBeCloseTo(1);
  });

  it('comes along with a thumb that goes too far, so that turning back answers at once', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90 + R * 5, 300, 16);
    hands.move(1, 90 + R * 3, 300, 32);
    expect(hands.sample('onFoot', 32).intent.x).toBeLessThan(0);
  });

  it('steers sideways and is no pedal', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90 + R * 0.5, 300 - R * 0.8, 16);
    const { intent } = hands.sample('driving', 16);
    expect(intent.x).toBeGreaterThan(0.2);
    expect(intent.x).toBeLessThan(0.5);
    expect(intent.z).toBe(0);
  });

  it('does not mean "down" in the air when pushed to the edge', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90, 300 - R, 16);
    const { intent } = hands.sample('flying', 16);
    expect(intent.z).toBe(1);
    expect(intent.sprint).toBe(false);
  });
});

describe('the right thumb', () => {
  it('turns the camera while the left one walks', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.land(2, 600, 200, false, 0);
    hands.move(1, 90, 300 - R, 16);
    hands.move(2, 610, 200, 16);
    hands.move(2, 640, 210, 32);
    const { intent, yawRad, pitchRad } = hands.sample('onFoot', 32);
    expect(intent.z).toBe(1);
    expect(yawRad).toBeGreaterThan(0.1);
    expect(pitchRad).toBeGreaterThan(0);
    expect(hands.sample('onFoot', 48).yawRad).toBe(0);
  });

  it('does nothing at all with a tap', () => {
    const hands = createTouchHands();
    hands.land(2, 600, 200, false, 0);
    hands.move(2, 603, 202, 40);
    hands.lift(2, 90);
    expect(hands.sample('onFoot', 100)).toEqual({
      intent: STILL_INTENT,
      yawRad: 0,
      pitchRad: 0,
      spread: 1,
      pause: false,
      leavesBuilder: false,
    });
  });

  it('looks at whoever is ahead when it rests, and long enough to say hello', () => {
    const hands = createTouchHands();
    hands.land(2, 600, 200, false, 0);
    expect(hands.sample('onFoot', 200).intent.focusHeld).toBe(false);
    expect(hands.sample('onFoot', 500).intent.focusHeld).toBe(true);
    hands.lift(2, 520);
    hands.press('greet');
    const { intent } = hands.sample('onFoot', 1500);
    expect(intent.focusHeld).toBe(true);
    expect(intent.edges.greet).toBe(true);
    hands.release('greet');
    expect(hands.sample('onFoot', 9000).intent).toBe(STILL_INTENT);
  });

  it('spreads with a second finger', () => {
    const hands = createTouchHands();
    hands.land(2, 500, 200, false, 0);
    hands.land(3, 600, 200, false, 0);
    hands.move(3, 620, 200, 16);
    hands.move(3, 720, 200, 32);
    expect(hands.sample('builder', 32).spread).toBeCloseTo(220 / 120);
    expect(hands.sample('builder', 48).spread).toBe(1);
  });
});

describe('buttons', () => {
  it('are heard even when they are up again before the next frame', () => {
    const hands = createTouchHands();
    hands.press('jump');
    hands.release('jump');
    expect(hands.sample('onFoot', 0).intent.edges.jump).toBe(true);
    expect(hands.sample('onFoot', 16).intent).toBe(STILL_INTENT);
  });

  it('give one edge and stay held', () => {
    const hands = createTouchHands();
    hands.press('hit');
    const first = hands.sample('onFoot', 0).intent;
    const second = hands.sample('onFoot', 16).intent;
    expect([first.edges.punch, first.punchHeld]).toEqual([true, true]);
    expect([second.edges.punch, second.punchHeld]).toEqual([false, true]);
  });

  it('are the pedals', () => {
    const hands = createTouchHands();
    hands.press('gas');
    expect(hands.sample('driving', 0).intent.z).toBe(1);
    hands.press('brake');
    const both = hands.sample('driving', 16).intent;
    expect([both.z, both.bothPedals]).toEqual([0, 1]);
    hands.release('gas');
    expect(hands.sample('driving', 32).intent.z).toBe(-1);
  });

  it('take off with one press, which is two taps of the jump', () => {
    const hands = createTouchHands();
    hands.press('fly');
    hands.release('fly');
    const jumps = [0, 16, 32].map((ms) => hands.sample('onFoot', ms).intent.edges.jump);
    expect(jumps).toEqual([true, true, false]);
  });

  it('go fast in the air for as long as they are held', () => {
    const hands = createTouchHands();
    hands.press('dash');
    const frames = [0, 16, 32].map((ms) => hands.sample('flying', ms).intent);
    expect(frames.map(({ edges }) => edges.forward)).toEqual([true, true, false]);
    expect(frames.map(({ z }) => z)).toEqual([1, 1, 1]);
  });

  it('look round for a moment from the sheet, where nothing can be held', () => {
    const hands = createTouchHands();
    hands.tap('lookBack', 0);
    expect(hands.sample('onFoot', 100).intent.lookBackHeld).toBe(true);
    expect(hands.sample('onFoot', 5000).intent.lookBackHeld).toBe(false);
  });

  it('pick what is in the hand', () => {
    const hands = createTouchHands();
    hands.pick(3);
    expect(hands.sample('onFoot', 0).intent.slot).toBe(3);
    expect(hands.sample('onFoot', 16).intent.slot).toBeNull();
  });

  it('are known by name', () => {
    expect(isTouchButton('use')).toBe(true);
    expect(isTouchButton('leaveBuilder')).toBe(true);
    expect(isTouchButton('toString')).toBe(false);
    expect(isTouchButton(undefined)).toBe(false);
  });
});

describe('letting go', () => {
  it('forgets every finger, also one that never comes back', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90, 200, 16);
    hands.press('gas');
    hands.letGo();
    expect(hands.sample('driving', 32).intent).toBe(STILL_INTENT);
    hands.move(1, 90, 100, 48);
    expect(hands.sample('onFoot', 48).intent).toBe(STILL_INTENT);
    expect(hands.stick.base).toBeNull();
  });

  it('happens by itself when a panel takes over', () => {
    const hands = createTouchHands();
    hands.land(1, 90, 300, true, 0);
    hands.move(1, 90, 200, 16);
    hands.sample('menu', 32);
    expect(hands.sample('onFoot', 48).intent).toBe(STILL_INTENT);
  });

  it('leaves the keyboard its own say', () => {
    const keys = { ...STILL_INTENT, z: 1 };
    expect(mergeIntents(keys, createTouchHands().sample('onFoot', 0).intent)).toBe(keys);
  });
});
