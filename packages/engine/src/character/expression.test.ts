import { describe, expect, it } from 'vitest';

import { createExpressionPlayer } from './expression.js';
import { DEFAULT_LOOK } from './look.js';

/** Fixed, so that blinks land on the same frames in every run. */
const steady = (): number => 0.5;
const FRAME_S = 1 / 60;

describe('createExpressionPlayer', () => {
  it('asks for a redraw on a handful of frames, not on all of them', () => {
    const player = createExpressionPlayer(steady);
    player.update(FRAME_S);
    let redraws = 0;
    for (let frame = 0; frame < 60 * 20; frame++) if (player.update(FRAME_S)) redraws++;
    expect(redraws).toBeGreaterThan(5);
    expect(redraws).toBeLessThan(120);
  });

  it('returns from a passing expression to the standing one', () => {
    const player = createExpressionPlayer(steady);
    player.update(FRAME_S);
    const before = player.face(DEFAULT_LOOK);
    player.set('hurt', 0.5);
    player.update(FRAME_S);
    expect(player.face(DEFAULT_LOOK).browScowl).not.toBe(before.browScowl);
    player.update(0.6);
    expect(player.face(DEFAULT_LOOK)).toMatchObject({
      browScowl: before.browScowl,
      browLift: before.browLift,
      mouth: before.mouth,
    });
  });

  it('does not let the dead react', () => {
    const player = createExpressionPlayer(steady);
    player.set('dead');
    player.set('happy', 2);
    player.update(FRAME_S);
    expect(player.face(DEFAULT_LOOK).knockedOut).toBe(true);
  });
});
