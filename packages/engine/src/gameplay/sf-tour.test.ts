import { describe, expect, it } from 'vitest';

import { sfTourCommand, type SfTourStatus } from './sf-tour.js';

/** Counts the transitions the command asked for, and lets a test pin the status it sees. */
function harness(status: SfTourStatus = 'off') {
  const calls: string[] = [];
  const command = sfTourCommand({
    status: () => status,
    enter: () => calls.push('enter'),
    leave: () => calls.push('leave'),
  });
  return { calls, command };
}

describe('sfTourCommand', () => {
  it('enters when off, and says what is about to happen', () => {
    const { command, calls } = harness('off');
    const reply = command.run([]);

    expect(calls).toEqual(['enter']);
    expect(reply.tone).toBe('system');
    // The size, because a silent ten seconds otherwise reads as a hang.
    expect(reply.text).toContain('84 MB');
  });

  it('does not start a second download while one is running', () => {
    const { command, calls } = harness('loading');
    const reply = command.run([]);

    expect(calls).toEqual([]);
    expect(reply.text).toContain('Still downloading');
  });

  it('does not reload what is already on screen', () => {
    const { command, calls } = harness('on');

    expect(command.run([]).text).toContain('Already over San Francisco');
    expect(calls).toEqual([]);
  });

  it('leaves on every synonym a panicking player might type', () => {
    for (const word of ['off', 'out', 'exit', 'leave', 'stop', 'back', 'OFF']) {
      const { command, calls } = harness('on');
      command.run([word]);
      expect(calls, word).toEqual(['leave']);
    }
  });

  it('cancels a load in flight rather than waiting for it', () => {
    const { command, calls } = harness('loading');
    const reply = command.run(['off']);

    expect(calls).toEqual(['leave']);
    expect(reply.text).toContain('cancelled');
  });

  it('refuses to leave when it never entered', () => {
    const { command, calls } = harness('off');

    expect(command.run(['off']).tone).toBe('error');
    expect(calls).toEqual([]);
  });

  it('rejects an argument it does not understand instead of entering', () => {
    const { command, calls } = harness('off');
    const reply = command.run(['on']);

    // The failure that matters: `/sf on` must not silently do nothing *and* must not be read
    // as "enter", or a typo becomes an 84 MB download the player did not ask for.
    expect(reply.tone).toBe('error');
    expect(reply.text).toContain('/sf off');
    expect(calls).toEqual([]);
  });
});
