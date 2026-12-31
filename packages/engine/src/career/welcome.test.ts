import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PadLabels } from '../input/gamepad.js';
import { padLabels } from '../input/gamepad.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { CareerCard } from './contract.js';
import { createWelcome, END_S, STEP_S, welcomeSteps, type Welcome } from './welcome.js';

/** As much of an element as the plate touches. */
class FakeElement {
  id = '';
  className = '';
  hidden = false;
  innerHTML = '';
  readonly style: Record<string, unknown> = {
    setProperty: (name: string, value: string): void => {
      this.style[name] = value;
    },
  };
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Set<string>();
  readonly classList = { add: (): void => undefined, toggle: (): void => undefined };
  children: FakeElement[] = [];
  isGone = false;
  private own = '';
  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    this.children = [];
    this.own = value;
  }
  append(...children: (FakeElement | string)[]): void {
    for (const child of children) {
      if (typeof child === 'string') this.own += child;
      else this.children.push(child);
    }
  }
  replaceChildren(...children: (FakeElement | string)[]): void {
    this.textContent = '';
    this.append(...children);
  }
  setAttribute(name: string): void {
    this.attributes.add(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, is: boolean): void {
    if (is) this.attributes.add(name);
    else this.attributes.delete(name);
  }
  closest(): null {
    return null;
  }
  remove(): void {
    this.isGone = true;
  }
}

const CARD = {
  short: 'Look for work',
  dollars: 240,
  rent: { dollars: 1000, inDays: 27, by: 'Sunday 31 January' },
} as unknown as CareerCard;
const PADS: readonly (PadLabels | null)[] = [null, padLabels('dualsense'), padLabels('xbox')];

describe('what the introduction says', () => {
  it('takes a minute at least, and no longer than a minute and a half with its end', () => {
    const wholeS = welcomeSteps(CARD, '1234', null, 'career', false).length * STEP_S + END_S;
    expect(wholeS).toBeGreaterThan(80);
    expect(wholeS).toBeLessThanOrEqual(90);
  });

  it.each(PADS)('has a line for every step that is read in the time it stands', (pad) => {
    for (const { line } of welcomeSteps(CARD, '1234', pad, 'career', false)) {
      // Four words a second is a fast reader; the keys want a look as well.
      expect(line.split(' ').length).toBeLessThanOrEqual(STEP_S * 2.4);
    }
  });

  it('says the code, the rent and the day it is due', () => {
    const home = welcomeSteps(CARD, '1234', null, 'career', false).find(
      ({ icon }) => icon === 'rent',
    );
    expect(home?.keys).toContain('1234');
    expect(home?.line).toContain('$1,000 by Sunday 31 January');
  });

  it('says nothing of rent or days in Online Mode, which has neither', () => {
    const icons = welcomeSteps(CARD, '1234', null, 'free', false).map(({ icon }) => icon);
    expect(icons).toEqual(['person', 'run', 'door', 'car', 'phone', 'map', 'bag']);
  });

  it('tells only what is new to somebody who had the keys in Online Mode', () => {
    const icons = welcomeSteps(CARD, '1234', null, 'career', true).map(({ icon }) => icon);
    expect(icons).toEqual(['coin', 'sun', 'rent', 'work']);
  });

  it('names no key of the keyboard to somebody with a controller', () => {
    const said = welcomeSteps(CARD, '1234', padLabels('dualsense'), 'career', false).map(
      ({ keys }) => keys,
    );
    for (const name of ['W', 'Shift', 'Space', 'E', 'P', 'M', 'Tab']) {
      expect(said.join()).not.toContain(`⟦${name}⟧`);
    }
  });
});

describe('the introduction', () => {
  let press: (event: object) => void = () => undefined;
  let plate: FakeElement;
  let isDone: number;
  let pad: PadLabels | null;

  beforeEach(() => {
    isDone = 0;
    pad = null;
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.stubGlobal('document', {
      createElement: () => new FakeElement(),
      createElementNS: () => new FakeElement(),
      createTextNode: (text: string) => Object.assign(new FakeElement(), { textContent: text }),
      getElementById: () => null,
      head: new FakeElement(),
    });
    vi.stubGlobal('window', {
      addEventListener: (_type: string, listener: typeof press) => {
        press = listener;
      },
      removeEventListener: () => {
        press = () => undefined;
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function start(kind: 'career' | 'free' = 'career', knowsKeys = false): Welcome {
    const host = {
      container: {
        append: (node: FakeElement) => {
          plate = node;
        },
      },
      mixer: { cue: () => undefined },
      haptics: { play: () => undefined },
      padLabels: () => pad,
    } as unknown as WorldHost;
    return createWelcome({
      host,
      card: () => CARD,
      code: '1234',
      kind,
      knowsKeys,
      onDone: () => {
        isDone += 1;
      },
    });
  }

  function run(welcome: Welcome, seconds: number, isInTheWay = false, speedMps = 0): void {
    const frame = {
      deltaS: 0.25,
      ride: null,
      player: { mode: 'onFoot', speedMps },
    } as unknown as WorldFrame;
    for (let s = 0; s < seconds; s += 0.25) {
      welcome.update({ frame, isPhoneUp: false }, isInTheWay);
    }
  }
  const enter = { code: 'Enter', repeat: false, defaultPrevented: false, target: null };

  it('runs by itself to its end, says so, and is gone', () => {
    const welcome = start();
    const stepsS = welcomeSteps(CARD, '1234', null, 'career', false).length * STEP_S;
    run(welcome, stepsS - 1);
    expect(isDone).toBe(0);
    run(welcome, 1.5);
    expect(isDone).toBe(1);
    expect(plate.textContent).toContain('Achievement unlocked');
    run(welcome, END_S);
    expect(welcome.isOver).toBe(true);
    expect(plate.isGone).toBe(true);
    expect(isDone).toBe(1);
  });

  it('of Online Mode is over in under a minute, or in a few presses', () => {
    const steps = welcomeSteps(CARD, '1234', null, 'free', false);
    expect(steps.length * STEP_S + END_S).toBeLessThan(60);
    const welcome = start('free');
    for (const _ of steps) {
      run(welcome, 0.25);
      press(enter);
    }
    expect(isDone).toBe(1);
    expect(plate.textContent).toContain('Achievement unlocked');
    press(enter);
    expect(welcome.isOver).toBe(true);
  });

  it('waits out of sight while something else has the screen, deaf to its key', () => {
    const welcome = start();
    run(welcome, 0.25);
    const before = plate.textContent;
    run(welcome, 60, true);
    expect(plate.hidden).toBe(true);
    press(enter);
    run(welcome, 0.25);
    expect(plate.hidden).toBe(false);
    expect(plate.textContent).toBe(before);
  });

  it('goes on once for a key that is held down', () => {
    const welcome = start();
    run(welcome, 0.25);
    press(enter);
    const second = plate.textContent;
    press({ ...enter, repeat: true });
    expect(plate.textContent).toBe(second);
  });

  it('ticks off what has been done', () => {
    const welcome = start();
    run(welcome, 0.25);
    press(enter);
    run(welcome, 0.5);
    expect(plate.attributes.has('data-done')).toBe(false);
    run(welcome, 0.5, false, 1.4);
    expect(plate.attributes.has('data-done')).toBe(true);
  });

  it('changes over to a controller that is picked up', () => {
    const welcome = start();
    run(welcome, 0.25);
    press(enter);
    expect(plate.textContent).toContain('W');
    pad = padLabels('dualsense');
    run(welcome, 0.25);
    expect(plate.textContent).not.toContain('mouse');
  });
});
