import { describe, expect, it } from 'vitest';

import { createCombat, type Combat, type CombatStep, type SwingDurations } from './combat.js';

/** The male pack's measured lengths, rounded. The combo is a little over two jabs. */
const DURATIONS: SwingDurations = { punchS: 1.03, comboS: 2.23 };
const STEP_S = 1 / 60;

interface Trace {
  /** Clips started, in order. */
  readonly started: string[];
  /** How many hits landed. */
  contacts: number;
}

/**
 * Runs the machine forward, driving the key from a predicate.
 *
 * @param down Whether `Q` is down at that moment. The press edge is derived from it, exactly
 * as the keyboard derives it — which is what makes "tap" and "hold" expressible as one input.
 */
function run(
  combat: Combat,
  seconds: number,
  down: (elapsedS: number) => boolean,
  from = 0,
  durations = DURATIONS,
): Trace {
  const trace: Trace = { started: [], contacts: 0 };
  let wasDown = false;
  for (let elapsedS = from; elapsedS < from + seconds; elapsedS += STEP_S) {
    const held = down(elapsedS);
    const step: CombatStep = combat.step(elapsedS, held && !wasDown, held, durations);
    wasDown = held;
    if (step.started !== null) {
      trace.started.push(step.started.clip);
    }
    if (step.contact) {
      trace.contacts += 1;
    }
  }
  return trace;
}

/** Down for a tenth of a second at each of the given times. */
function taps(...atS: number[]): (elapsedS: number) => boolean {
  return (elapsedS) => atS.some((t) => elapsedS >= t && elapsedS < t + 0.1);
}

describe('createCombat', () => {
  it('throws a plain jab on the first press, on the frame of the press', () => {
    const combat = createCombat();
    const trace = run(combat, 0.5, taps(0.1));

    expect(trace.started).toEqual(['punch']);
    expect(trace.contacts).toBe(1);
    expect(combat.swinging).toBe(true);
  });

  it('refuses to restart a swing however hard the key is mashed', () => {
    const combat = createCombat();
    // Eight presses inside one 1.03 s jab. Exactly one of them may be honoured, and that is
    // the first — the rest are the "spam Q to refresh the animation" this exists to stop.
    const trace = run(combat, 0.9, taps(0, 0.15, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8));

    expect(trace.started).toEqual(['punch']);
    expect(trace.contacts).toBe(1);
  });

  it('queues a press thrown mid-swing and spends it the moment the swing ends', () => {
    const combat = createCombat();
    // One press to start the jab, one late into it. The second is not lost and is not honoured
    // early: it fires at 1.03 s, when the first swing is over. "Late" matters — see the
    // expiry test below.
    const trace = run(combat, 1.6, taps(0, 0.75));

    expect(trace.started).toEqual(['punch', 'punch']);
    expect(trace.contacts).toBe(2);
  });

  it('forgets a press the player made a swing ago', () => {
    const combat = createCombat();
    // Two taps inside the first fifth of a second — the double-tap that started this. The
    // second one is a second old by the time the jab ends, and a punch thrown then is a punch
    // nobody asked for any more: the player has moved on and the character swings on his own.
    const trace = run(combat, 2.5, taps(0, 0.2));

    expect(trace.started).toEqual(['punch']);
  });

  it('drops a press made at the start of a combo rather than swinging after it', () => {
    const combat = createCombat();
    // Held to 1.4 s, so the jab rolls into the 2.23 s combo at 1.03 s; tapped again at 1.2 s,
    // early in that combo. The combo runs to 3.26 s, which is two full seconds after the tap.
    const trace = run(combat, 4.5, (elapsedS) => elapsedS < 1.4 || taps(1.2)(elapsedS));

    expect(trace.started).toEqual(['punch', 'punchCombo']);
  });

  it('remembers that you asked, not how many times', () => {
    const combat = createCombat();
    // Five presses inside the jab buy exactly one more jab. The buffer is one deep, so a
    // panicked mash cannot bank half a minute of punching. All of them are up again before
    // the jab ends at 1.03 s, so none of this is a hold.
    const trace = run(combat, 2.5, taps(0, 0.2, 0.4, 0.6, 0.8));

    expect(trace.started).toEqual(['punch', 'punch']);
  });

  it('chains jab into jab with no gap when the taps keep coming', () => {
    const combat = createCombat();
    // Each tap lands inside the last half-second of the swing it is buffered against, which is
    // what mashing looks like: a player who keeps pressing always has a live press waiting.
    const trace = run(combat, 4.2, taps(0, 0.75, 1.8, 2.8));

    expect(trace.started).toEqual(['punch', 'punch', 'punch', 'punch']);
    expect(trace.contacts).toBe(4);
  });

  it('rolls into the combo when the key is still down at the end of the jab', () => {
    const combat = createCombat();
    // Held from the start. The *first* swing is still a plain jab — the hold is only ever
    // read at a boundary, so a press cannot be pre-emptively guessed at as a hold.
    // Stopped before 3.26 s, where the combo ends and a second one would begin.
    const trace = run(combat, 3.2, () => true);

    expect(trace.started).toEqual(['punch', 'punchCombo']);
  });

  it('keeps rolling into combos for as long as the key is down', () => {
    const combat = createCombat();
    const trace = run(combat, 5.4, () => true);

    expect(trace.started).toEqual(['punch', 'punchCombo', 'punchCombo']);
  });

  it('lands one hit per jab-length inside the longer combo', () => {
    const combat = createCombat();
    // 2.23 s of combo at one contact per 1.03 s: on entry, at +1.03 and at +2.06. Holding
    // has to be worth doing, and a two-second clip that lands a single hit is not.
    const trace = run(combat, 3.2, () => true);

    expect(trace.started).toEqual(['punch', 'punchCombo']);
    expect(trace.contacts).toBe(4); // The jab's one, then the combo's three.
  });

  it('releases back to plain jabs once the key comes up', () => {
    const combat = createCombat();
    // Held through the first jab, so the combo starts; released during it, so what follows
    // is a jab rather than another combo.
    const trace = run(combat, 5, (elapsedS) => elapsedS < 1.5 || taps(3.5)(elapsedS));

    expect(trace.started).toEqual(['punch', 'punchCombo', 'punch']);
  });

  it('falls back to the jab for a character exported without a combo', () => {
    const combat = createCombat();
    // The female pack has no `punchCombo`. Holding `Q` as her still has to throw punches.
    const trace = run(combat, 2, () => true, 0, { punchS: 1.03, comboS: null });

    expect(trace.started).toEqual(['punch', 'punch']);
  });

  it('reports the length of the clip that will actually play', () => {
    const combat = createCombat();

    expect(combat.step(0, true, true, DURATIONS).started).toEqual({
      clip: 'punch',
      durationS: DURATIONS.punchS,
    });
    expect(combat.step(0.5, false, true, DURATIONS).started).toBeNull();
    // The commitment is sized from this, so a combo reporting the jab's length would set the
    // character free to sprint out of the second half of his own swing.
    expect(combat.step(1.03, false, true, DURATIONS).started).toEqual({
      clip: 'punchCombo',
      durationS: DURATIONS.comboS,
    });
  });

  it('reports the fallback length when there is no combo to fall back from', () => {
    const combat = createCombat();
    const durations: SwingDurations = { punchS: 1.03, comboS: null };

    combat.step(0, true, true, durations);

    expect(combat.step(1.03, false, true, durations).started).toEqual({
      clip: 'punch',
      durationS: 1.03,
    });
  });

  it('drops the swing and the queue when something else takes the body over', () => {
    const combat = createCombat();
    run(combat, 0.5, taps(0, 0.3));
    expect(combat.swinging).toBe(true);

    combat.cancel();

    expect(combat.swinging).toBe(false);
    // The queued press went with it: after a jump there is no swing on screen to continue,
    // and resuming one the player has stopped watching is worse than dropping it.
    const after = run(combat, 0.5, () => false, 0.5);
    expect(after.started).toEqual([]);
  });

  it('starts a fresh swing immediately after a cancel', () => {
    const combat = createCombat();
    run(combat, 0.2, () => true);
    combat.cancel();
    const after = run(combat, 0.2, taps(0.5), 0.5);

    expect(after.started).toEqual(['punch']);
  });
});
