import { describe, expect, it } from 'vitest';

import { padLabels } from '../input/gamepad.js';
import { TOUCH_LABELS, touchKey } from '../ui/touch-labels.js';
import { createControlHints, drawHint, HINTS_KEY } from './control-hints.js';
import { gauge, key, picture, pressTo, promptParts, promptSpeech } from './prompt-text.js';

describe('a prompt in pictures', () => {
  it('comes apart into what it was put together from', () => {
    const line = `${key('F')}${picture('door', 'enter')}Piano By Noon`;
    expect(promptParts(line)).toEqual([
      { kind: 'key', name: 'F' },
      { kind: 'icon', name: 'door', says: 'enter' },
      { kind: 'words', text: 'Piano By Noon' },
    ]);
    expect(promptSpeech(line)).toBe('F enter Piano By Noon');
  });

  it('says the horn in the same words while it sounds', () => {
    const quiet = `${key('H')}${picture('carHorn', 'horn')}`;
    const loud = `${key('H')}${picture('carHornSounding', 'horn')}`;
    expect(loud).not.toBe(quiet);
    expect(promptSpeech(loud)).toBe('H horn');
    expect(promptSpeech(loud)).toBe(promptSpeech(quiet));
  });

  it('leaves plain words alone', () => {
    expect(promptParts('Your bag is full')).toEqual([{ kind: 'words', text: 'Your bag is full' }]);
    expect(promptParts('')).toEqual([]);
  });

  it('says several keys as a list, and a key pressed twice as one thing', () => {
    const boost = `${key('Space')}${picture('boost', 'boost')}${gauge(0.6)} ${key('F')}${picture('leave', 'get out')}`;
    expect(promptSpeech(boost)).toBe('Space boost 60%, F get out');
    expect(promptSpeech(`${key('Space')}${key('Space')}${picture('fly', 'fly')}`)).toBe(
      'Space Space fly',
    );
  });

  it('moves a gauge in steps, and never past its ends', () => {
    expect(gauge(0.601)).toBe(gauge(0.6));
    expect(gauge(4)).toBe(gauge(1));
    expect(gauge(-1)).toBe(gauge(0));
  });

  it('draws what a button does, and still says all of it', () => {
    expect(promptSpeech(pressTo('F', 'to enter Piano By Noon'))).toBe('F enter Piano By Noon');
    expect(promptSpeech(pressTo('F', 'to talk to Mara'))).toBe('F talk to Mara');
    expect(promptSpeech(pressTo('F', 'to get in'))).toBe('F Get in');
    expect(promptSpeech(pressTo('F', 'to go home'))).toBe('F go Home');
    // A bike under somebody else is still a bike, not a car.
    expect(pressTo('F', 'to take the bike')).toContain(picture('bike', 'take the'));
    expect(pressTo('F', 'to take the truck')).toContain(picture('car', 'take the'));
    // One without a picture is a key and the words.
    expect(promptParts(pressTo('F', 'to buy a ticket'))).toEqual([
      { kind: 'key', name: 'F' },
      { kind: 'words', text: 'Buy a ticket' },
    ]);
  });
});

describe('createControlHints', () => {
  function storage(first: string | null = null) {
    let kept = first;
    return {
      getItem: (name: string) => (name === HINTS_KEY ? kept : null),
      setItem: (_: string, value: string) => {
        kept = value;
      },
    };
  }

  it('shows each one twice ever, over any number of visits', () => {
    const kept = storage();
    expect(createControlHints(kept).take('fly', null)).toContain('Space');
    expect(createControlHints(kept).take('fly', null)).not.toBeNull();
    expect(createControlHints(kept).take('fly', null)).toBeNull();
    expect(createControlHints(kept).take('flying', null)).not.toBeNull();
  });

  it('mentions slowed time once ever, in the keys or the sticks', () => {
    const kept = storage();
    expect(promptSpeech(createControlHints(kept).take('slowTime', null) ?? '')).toBe(
      'F slow time down',
    );
    expect(createControlHints(kept).take('slowTime', null)).toBeNull();
    const sticks =
      createControlHints(null).take('slowTime', padLabels('DualSense Wireless Controller')) ?? '';
    expect(promptParts(sticks).filter((part) => part.kind === 'key')).toHaveLength(2);
  });

  it('says nothing about it to somebody who has already done it', () => {
    const kept = storage();
    createControlHints(kept).learnt('slowTime');
    expect(createControlHints(kept).take('slowTime', null)).toBeNull();
    expect(createControlHints(kept).take('fly', null)).not.toBeNull();
  });

  it('says so when a button has to be held', () => {
    expect(promptSpeech(createControlHints(null).take('lookBack', null) ?? '')).toBe(
      'Hold Z look behind',
    );
  });

  it('names a button on the glass to fingers, and never the same drawing twice', () => {
    const hints = createControlHints(null);
    for (const hint of ['fly', 'flying', 'drive', 'lookBack', 'slowTime'] as const) {
      const parts = promptParts(hints.take(hint, TOUCH_LABELS) ?? '');
      const keys = parts.filter((part) => part.kind === 'key');
      expect(keys.length).toBeGreaterThan(0);
      for (const { name } of keys) expect(touchKey(name)?.button, hint).toBeTruthy();
      expect(parts.some(({ kind }) => kind === 'icon')).toBe(false);
    }
  });

  it('shows fingers the two pedals by the pictures that are on them, once ever', () => {
    const kept = storage();
    const parts = promptParts(createControlHints(kept).take('drive', TOUCH_LABELS) ?? '');
    const keys = parts.flatMap((part) => (part.kind === 'key' ? [touchKey(part.name)?.icon] : []));
    expect(keys).toEqual(['pedal', 'reverse']);
    expect(createControlHints(kept).take('drive', TOUCH_LABELS)).toBeNull();
  });

  it('can be drawn again for other buttons without counting as another showing', () => {
    const hints = createControlHints(storage());
    expect(hints.take('fly', TOUCH_LABELS)).toBe(drawHint('fly', TOUCH_LABELS));
    expect(drawHint('fly', null)).toContain('Space');
    expect(hints.take('fly', null)).not.toBeNull();
  });

  it('works without storage, with blocked storage, and with nonsense in it', () => {
    const blocked = {
      getItem: (): string => {
        throw new Error('blocked');
      },
      setItem: (): void => {
        throw new Error('blocked');
      },
    };
    for (const one of [null, blocked, storage('nonsense'), storage('[]'), storage('{"fly":"x"}')]) {
      const hints = createControlHints(one);
      expect(hints.take('fly', null)).not.toBeNull();
      expect(hints.take('fly', null)).not.toBeNull();
      expect(hints.take('fly', null)).toBeNull();
    }
  });
});
