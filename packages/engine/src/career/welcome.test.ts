import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PadLabels } from '../input/gamepad.js';
import { padLabels } from '../input/gamepad.js';
import { promptParts } from '../hud/prompt-text.js';
import { TOUCH_LABELS, touchKey } from '../ui/touch-labels.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { CareerCard } from './contract.js';
import {
  createWelcome,
  DONE_S,
  END_S,
  paired,
  welcomeSteps,
  type Welcome,
  type WelcomeStep,
} from './welcome.js';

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

const lasts = (steps: readonly WelcomeStep[]): number =>
  steps.reduce((sum, { s }) => sum + s, 0) + END_S;

describe('what the introduction says', () => {
  it('takes a minute at least, and no longer than a minute and a half with its end', () => {
    const wholeS = lasts(welcomeSteps(CARD, '1234', null, 'career', false));
    expect(wholeS).toBeGreaterThan(80);
    expect(wholeS).toBeLessThanOrEqual(90);
  });

  it.each(PADS)('has a line for every step that is read in the time it stands', (pad) => {
    for (const { line, s } of welcomeSteps(CARD, '1234', pad, 'career', false)) {
      // Four words a second is a fast reader; the keys want a look as well.
      expect(line.split(' ').length).toBeLessThanOrEqual(s * 2.4);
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
    expect(icons).toEqual(['person', 'run', 'talk', 'door', 'map', 'bag', 'phone']);
  });

  it('shows both keys that begin a line to somebody, and the one that says it', () => {
    const talk = welcomeSteps(CARD, '1234', null, 'free', false).find(
      ({ icon }) => icon === 'talk',
    );
    for (const name of ['T', '/', 'Enter']) expect(talk?.keys).toContain(`⟦${name}⟧`);
  });

  it('speaks of friends in Online Mode only, where they are', () => {
    const said = (kind: 'career' | 'free'): string =>
      welcomeSteps(CARD, '1234', null, kind, false)
        .map(({ line }) => line)
        .join(' ');
    expect(said('free')).toMatch(/friends/i);
    expect(said('career')).not.toMatch(/friends/i);
  });

  it('keeps a button with its word, and leaves what is no button alone', () => {
    vi.stubGlobal('document', { createElement: () => new FakeElement() });
    const node = (className: string): HTMLElement =>
      Object.assign(new FakeElement(), { className }) as unknown as HTMLElement;
    const [walk, look, door] = [node('up-key'), node('up-key'), node('up-icon')];
    const [walkWord, lookWord] = [node(''), node('')];
    const rows = paired([walk, walkWord, look, lookWord, door]);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.children).toEqual([walk, walkWord]);
    expect(rows[1]?.children).toEqual([look, lookWord]);
    expect(rows[2]).toBe(door);
    vi.unstubAllGlobals();
  });

  it('tells only what is new to somebody who had the keys in Online Mode', () => {
    const icons = welcomeSteps(CARD, '1234', null, 'career', true).map(({ icon }) => icon);
    expect(icons).toEqual(['coin', 'sun', 'rent', 'work']);
  });

  it('names no key of the keyboard to somebody with a controller', () => {
    const said = welcomeSteps(CARD, '1234', padLabels('dualsense'), 'career', false).map(
      ({ keys }) => keys,
    );
    for (const name of ['W', 'Shift', 'Space', 'E', 'P', 'M', 'T', '/', 'Tab']) {
      expect(said.join()).not.toContain(`⟦${name}⟧`);
    }
  });
});

describe('the introduction for fingers', () => {
  it('names nothing that is not on the glass', () => {
    for (const kind of ['career', 'free'] as const) {
      for (const { keys } of welcomeSteps(CARD, '1234', TOUCH_LABELS, kind, false)) {
        for (const part of promptParts(keys)) {
          if (part.kind === 'key') expect(touchKey(part.name)?.icon, keys).toBeTruthy();
        }
      }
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

  interface Doing {
    readonly speedMps?: number;
    readonly jumping?: boolean;
    readonly open?: 'map' | 'bag' | 'chat';
    readonly linesSaid?: number;
    readonly isPhoneUp?: boolean;
    readonly isInADoor?: boolean;
  }

  function run(welcome: Welcome, seconds: number, isInTheWay = false, doing: Doing = {}): void {
    const {
      speedMps = 0,
      jumping = false,
      open = null,
      linesSaid = 0,
      isPhoneUp = false,
      isInADoor = false,
    } = doing;
    const frame = {
      deltaS: 0.25,
      ride: null,
      open,
      linesSaid,
      player: { mode: 'onFoot', speedMps, jumping },
    } as unknown as WorldFrame;
    for (let s = 0; s < seconds; s += 0.25) {
      welcome.update({ frame, isPhoneUp, isInADoor }, isInTheWay);
    }
  }

  /** To the step with this picture, a press at a time. */
  function goTo(welcome: Welcome, icon: string, kind: 'career' | 'free' = 'free'): void {
    const steps = welcomeSteps(CARD, '1234', pad, kind, false);
    run(welcome, 0.25);
    for (let i = steps.findIndex((step) => step.icon === icon); i > 0; i -= 1) press(enter);
  }
  const lineOf = (icon: string): string =>
    welcomeSteps(CARD, '1234', pad, 'free', false).find((step) => step.icon === icon)?.line ?? '?';
  const isDoneNow = (): boolean => plate.attributes.has('data-done');
  const enter = { code: 'Enter', repeat: false, defaultPrevented: false, target: null };

  it('runs by itself to its end, says so, and is gone', () => {
    const welcome = start();
    const stepsS = lasts(welcomeSteps(CARD, '1234', null, 'career', false)) - END_S;
    run(welcome, stepsS - 1);
    expect(isDone).toBe(0);
    run(welcome, 4);
    expect(isDone).toBe(1);
    expect(plate.textContent).toContain('Achievement unlocked');
    run(welcome, END_S);
    expect(welcome.isOver).toBe(true);
    expect(plate.isGone).toBe(true);
    expect(isDone).toBe(1);
  });

  it('of Online Mode is over in under a minute, or in a few presses', () => {
    const steps = welcomeSteps(CARD, '1234', null, 'free', false);
    expect(lasts(steps)).toBeLessThan(60);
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

  it('says that something has been done, and goes on by itself', () => {
    const welcome = start('free');
    run(welcome, 1);
    expect(isDoneNow()).toBe(false);
    run(welcome, 0.25, false, { speedMps: 1.4 });
    expect(isDoneNow()).toBe(true);
    expect(plate.textContent).toContain('Done');
    run(welcome, DONE_S + 0.25);
    expect(isDoneNow()).toBe(false);
    expect(plate.textContent).toContain(lineOf('run'));
  });

  it.each([{ speedMps: 6 }, { jumping: true }])('takes %o for running and jumping', (doing) => {
    const welcome = start('free');
    goTo(welcome, 'run');
    run(welcome, 1);
    run(welcome, 0.25, false, doing);
    expect(isDoneNow()).toBe(true);
  });

  it('waits for somebody in the middle of a line, and goes on once it is said', () => {
    const welcome = start('free');
    goTo(welcome, 'talk');
    run(welcome, 60, false, { open: 'chat' });
    expect(plate.hidden).toBe(false);
    expect(plate.textContent).toContain(lineOf('talk'));
    run(welcome, 1, false, { linesSaid: 1 });
    expect(isDoneNow()).toBe(true);
  });

  it.each(['map', 'bag'] as const)('stands aside for the %s, and is done when it shuts', (open) => {
    const welcome = start('free');
    goTo(welcome, open);
    run(welcome, 1);
    run(welcome, 60, false, { open });
    expect(plate.hidden).toBe(true);
    run(welcome, 0.25);
    expect(plate.hidden).toBe(false);
    expect(isDoneNow()).toBe(true);
  });

  it('takes a door that has been tried for having found the key', () => {
    const welcome = start('free');
    goTo(welcome, 'door');
    run(welcome, 5, true, { isInADoor: true });
    expect(plate.hidden).toBe(true);
    run(welcome, 1);
    expect(isDoneNow()).toBe(true);
  });

  it('stays beside the phone, and is done when that is put away', () => {
    const welcome = start('free');
    goTo(welcome, 'phone');
    run(welcome, 3, false, { isPhoneUp: true });
    expect(plate.hidden).toBe(false);
    expect(isDoneNow()).toBe(false);
    run(welcome, 0.25);
    expect(isDoneNow()).toBe(true);
    run(welcome, DONE_S + 0.25);
    expect(plate.textContent).toContain('Achievement unlocked');
  });

  it('waits behind a phone that covers the glass, and loses no step to it', () => {
    const welcome = start();
    goTo(welcome, 'phone', 'career');
    pad = TOUCH_LABELS;
    run(welcome, 60, false, { isPhoneUp: true });
    expect(plate.hidden).toBe(true);
    run(welcome, 0.9);
    expect(plate.hidden).toBe(false);
    expect(isDoneNow()).toBe(true);
    run(welcome, DONE_S + 0.25);
    expect(plate.textContent).toContain('Your bed ends it');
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
