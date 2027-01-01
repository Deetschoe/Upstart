import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MenuPadOptions } from '../ui/menu-pad.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type {
  CareerDirector,
  CareerPage,
  CourierJob,
  PhonePage,
  SupportJob,
  WorkResult,
} from './contract.js';
import { createCareerScreens, type CareerScreens } from './screens.js';

/** As much of an element as the career's panels touch. */
class FakeElement {
  id = '';
  className = '';
  hidden = false;
  type = '';
  innerHTML = '';
  tabIndex = 0;
  scrollTop = 0;
  readonly style = {
    setProperty(name: string, value: string): void {
      Object.assign(this, { [name]: value });
    },
  };
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, (event: unknown) => void>();
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  private own = '';

  constructor(readonly tag: string) {}
  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    this.children = [];
    this.own = value;
  }
  get childElementCount(): number {
    return this.children.length;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  append(...children: (FakeElement | string)[]): void {
    for (const child of children) {
      if (typeof child === 'string') this.own += child;
      else {
        child.parent = this;
        this.children.push(child);
      }
    }
  }
  insertBefore(child: FakeElement, before: FakeElement): void {
    child.parent = this;
    this.children.splice(this.children.indexOf(before), 0, child);
  }
  replaceChildren(...children: FakeElement[]): void {
    this.own = '';
    this.children = [];
    this.append(...children);
  }
  remove(): void {
    if (this.parent !== null) {
      this.parent.children = this.parent.children.filter((child) => child !== this);
    }
  }
  addEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.set(type, listener);
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

const seen = vi.hoisted(() => ({ options: null as unknown }));
vi.mock('../ui/menu-pad.js', () => ({
  createMenuPad: (options: MenuPadOptions) => {
    seen.options = options;
    return {
      device: 'keyboard',
      connected: false,
      labels: { south: '✕', leftShoulder: 'L1', rightShoulder: 'R1' },
      focus: () => undefined,
      dispose: () => undefined,
    };
  },
}));
const pad = (): MenuPadOptions => seen.options as MenuPadOptions;

const SPOT = { kind: 'spot', id: 'pier', name: 'the pier', x: 100, z: 0 } as const;
const ROUND: CourierJob = {
  kind: 'courier',
  shiftId: 'round-1',
  companyId: 'parcel-theory',
  title: 'A round',
  brief: 'One door.',
  payDollars: 90,
  timeS: 100,
  drops: [{ id: 'a', item: 'two monitors', target: SPOT, todo: 'By the window.' }],
};
const QUEUE: SupportJob = {
  kind: 'support',
  shiftId: 'queue-1',
  companyId: 'second-ticket',
  title: 'The queue',
  brief: 'Answer it.',
  payDollars: 120,
  timeS: 60,
  patienceS: 30,
  tickets: [
    {
      id: 't',
      from: 'Dolores',
      text: 'It is broken.',
      answers: [
        { say: 'It is not.', quality: 'best', after: 'So it is not.' },
        { say: 'Is it?', quality: 'bad', after: 'Yes.' },
      ],
    },
  ],
};

describe('the career on the screen', () => {
  let container: FakeElement;
  let told: string[];
  let pages: PhonePage[];
  let page: CareerPage | null;
  let revision: number;
  let screens: CareerScreens;
  let shown: string[];
  let covered: boolean;
  let elevator: { x: number; z: number } | null;
  /** What the runtime lends a hand with a phone in it. */
  let lens: { mayBeOut: boolean; look(): void; push(): void };

  const frame = (over: {
    x?: number;
    mode?: 'onFoot' | 'driving';
    alive?: boolean;
    s?: number;
    speed?: number;
  }) =>
    ({
      deltaS: over.s ?? 0.5,
      held: false,
      detached: false,
      world: 'city',
      ride: over.mode === 'driving' ? { kind: 'car' } : null,
      player: {
        x: over.x ?? 0,
        y: 0,
        z: 0,
        headingRad: 0,
        speedMps: over.speed ?? 0,
        alive: over.alive ?? true,
        mode: over.mode ?? 'onFoot',
        flying: false,
      },
    }) as unknown as WorldFrame;
  const text = (): string => container.textContent;
  const press = (label: string): void => {
    const button = container
      .all()
      .find((node) => node.listeners.has('click') && node.textContent.includes(label));
    if (button === undefined) throw new Error(`nothing to press called ${label}`);
    button.listeners.get('click')?.({ type: 'click' });
  };

  beforeEach(() => {
    container = new FakeElement('div');
    told = [];
    shown = [];
    covered = false;
    elevator = null;
    lens = { mayBeOut: true, look: () => undefined, push: () => undefined };
    page = null;
    revision = 0;
    pages = [
      {
        app: 'messages',
        title: 'Messages',
        summary: 'Monday',
        empty: 'Nobody has written.',
        unread: 1,
        rows: [
          {
            id: 'm',
            title: 'Ines',
            text: 'Can you take a round?',
            meta: null,
            unread: true,
            target: SPOT,
            actions: [
              { id: 'take', label: 'Take it', blocked: null },
              { id: 'lead', label: 'Lead it', blocked: 'Needs people 3. You have 0.' },
            ],
          },
        ],
      },
      { app: 'bank', title: 'Bank', summary: '$240', empty: 'Nothing yet.', unread: 0, rows: [] },
    ];
    const head = new FakeElement('head');
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal('document', {
      head,
      activeElement: null,
      pointerLockElement: null,
      createElement: (tag: string) => new FakeElement(tag),
      getElementById: (id: string) => head.children.find((node) => node.id === id) ?? null,
    });
    const director: CareerDirector = {
      get revision() {
        return revision;
      },
      dollars: 1240,
      moved: () => undefined,
      card: () => ({
        when: 'Monday, morning',
        goal: 'Find a shift',
        note: null,
        dollars: 1240,
        target: { kind: 'home' },
      }),
      door: () => ({ open: true, missing: [] }),
      office: () => ({ people: [], work: null, noWork: '' }),
      outdoors: () => [],
      heard: () => undefined,
      visited: () => undefined,
      begin: (id) => told.push(`begin ${id}`),
      finish: (result: WorkResult) => {
        told.push(`finish ${result.shiftId} ${String(result.finished)} ${String(result.score)}`);
        return { paidDollars: 90, says: 'Good.', changes: ['Craft 0 → 1'] };
      },
      phone: () => pages,
      act: (id) => {
        told.push(`act ${id}`);
        revision += 1;
      },
      read: (id) => told.push(`read ${id}`),
      page: () => page,
      sleep: () => undefined,
      sleepPrompt: () => '',
    };
    screens = createCareerScreens({
      host: {
        container,
        room: () => null,
        phone: lens,
        note: () => undefined,
        emit: () => undefined,
        inventory: { slots: [] },
        mixer: { cue: () => true, play: () => undefined, doorChime: () => undefined },
        haptics: { play: () => undefined },
        materials: { get: () => undefined },
        budget: { addMergedStatic: () => undefined, remove: () => undefined },
      } as unknown as WorldHost,
      director,
      locate: (target) => (target.kind === 'spot' ? target : null),
      indoors: () => elevator,
      isCovered: () => covered,
      onTarget: (target) => shown.push(target.kind),
    });
    screens.update(frame({}));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens a message, reads it, and does what it offers', () => {
    expect(screens.openPhone()).toBe(true);
    expect(screens.openPhone()).toBe(false);
    expect(screens.busy).toBe(true);
    // Every app by its name, and how much of it is news.
    expect(text()).toContain('1Messages');
    expect(text()).not.toContain('Ines');
    press('Messages');
    expect(text()).not.toContain('Take it');
    press('Ines');
    expect(told).toEqual(['read m']);
    expect(text()).toContain('Needs people 3. You have 0.');
    // The one that is blocked says why, and cannot be pressed.
    expect(() => {
      press('Lead it');
    }).toThrow();
    press('Take it');
    expect(told).toEqual(['read m', 'act take']);
    press('Show me');
    expect(shown).toEqual(['spot']);
    screens.update(frame({}));
    expect(screens.busy).toBe(false);
  });

  it('goes home before it goes away, and into the pocket on its own key', () => {
    screens.openPhone();
    pad().onSection?.(-1);
    expect(text()).toContain('Nothing yet.');
    pad().onBack?.();
    screens.update(frame({}));
    expect(text()).not.toContain('Nothing yet.');
    expect(screens.busy).toBe(true);
    pad().onBack?.();
    screens.update(frame({}));
    expect(screens.busy).toBe(false);
    screens.openPhone();
    press('Bank');
    const [messages] = pages;
    if (messages !== undefined) pages[0] = { ...messages, unread: 0 };
    pad().onKey?.({ code: 'KeyP', repeat: true } as KeyboardEvent);
    screens.update(frame({}));
    expect(screens.busy).toBe(true);
    pad().onKey?.({ code: 'KeyP', repeat: false } as KeyboardEvent);
    screens.update(frame({}));
    expect(screens.busy).toBe(false);
    expect(screens.phoneOut).toBe(null);
    screens.openPhone();
    expect(screens.phoneOut?.view).toBe('phone');
    // Always where it can be found: on the home screen.
    expect(text()).toContain('Bank');
    expect(text()).not.toContain('Nothing yet.');
  });

  it('closes by itself when it is no time for a phone', () => {
    lens.mayBeOut = true;
    screens.openPhone();
    screens.update(frame({}));
    expect(screens.busy).toBe(true);
    lens.mayBeOut = false;
    screens.update(frame({}));
    expect(screens.busy).toBe(false);
  });

  it('turns the pages with the keyboard, by step and by number', () => {
    screens.openPhone();
    const key = (code: string) => pad().onKey?.({ code, repeat: false } as KeyboardEvent);
    expect(key('KeyE')).toBe(true);
    expect(text()).toContain('Ines');
    expect(key('KeyE')).toBe(true);
    expect(text()).toContain('Nothing yet.');
    expect(key('KeyE')).toBe(true);
    expect(text()).toContain('Ines');
    expect(key('Digit2')).toBe(true);
    expect(text()).toContain('Nothing yet.');
    expect(key('Digit7')).toBe(false);
    expect(key('Enter')).toBe(false);
  });

  it('is put away with its own button', () => {
    screens.openPhone();
    const cross = container.all().find(({ className }) => className === 'gfc-close');
    cross?.listeners.get('click')?.({ type: 'click' });
    screens.update(frame({}));
    expect(screens.busy).toBe(false);
  });

  it('hands over at the door on foot, and has it judged once', () => {
    const results: WorkResult[] = [];
    expect(screens.play(ROUND, (result) => results.push(result))).toBe(true);
    expect(screens.play(QUEUE)).toBe(false);
    expect(screens.busy).toBe(false);
    expect(screens.target).toEqual(SPOT);
    screens.update(frame({ x: 50 }));
    expect(screens.prompt()).toBeNull();
    expect(screens.interact()).toBe(false);
    screens.update(frame({ x: 99, mode: 'driving' }));
    expect(screens.prompt()).toBeNull();
    expect(text()).toContain('Get out first');
    screens.update(frame({ x: 99 }));
    expect(screens.prompt()).toBe('to hand over two monitors');
    expect(screens.interact()).toBe(true);
    screens.update(frame({ x: 99 }));
    expect(told).toEqual(['begin round-1', 'finish round-1 true 1']);
    expect(text()).toContain('Craft 0 → 1');
    expect(results).toEqual([]);
    screens.update(frame({ x: 99, s: 1 }));
    press('Done');
    screens.update(frame({ x: 99 }));
    expect(results).toHaveLength(1);
    expect([screens.busy, screens.working]).toEqual([false, false]);
    expect(told).toHaveLength(2);
  });

  it('shows the way out of a room, and how far the door itself still is', () => {
    screens.play(ROUND);
    elevator = { x: 7, z: 0 };
    screens.update(frame({ x: 0 }));
    expect(text()).toContain('7 m');
    expect(text()).toContain('100 m');
  });

  it('keeps a round waiting while the phone is out', () => {
    screens.play(ROUND);
    screens.openPhone();
    for (let i = 0; i < 400; i += 1) screens.update(frame({}));
    expect(screens.working).toBe(true);
    screens.closePhone();
    for (let i = 0; i < 400; i += 1) screens.update(frame({}));
    expect(told).toEqual(['begin round-1', 'finish round-1 false 0']);
  });

  it('keeps a round waiting while an elevator has the screen', () => {
    screens.play(ROUND);
    covered = true;
    for (let i = 0; i < 400; i += 1) screens.update(frame({}));
    expect(told).toEqual(['begin round-1']);
  });

  it('does not put the result over the windscreen of a moving car', () => {
    screens.play(ROUND);
    for (let i = 0; i < 400; i += 1) screens.update(frame({ mode: 'driving', speed: 12 }));
    expect(text()).toContain('Pull over');
    expect(screens.busy).toBe(false);
    screens.update(frame({ mode: 'driving' }));
    screens.update(frame({ mode: 'driving' }));
    expect(screens.busy).toBe(true);
    expect(text()).toContain('unfinished');
  });

  it('answers a customer, who answers back', () => {
    screens.play(QUEUE);
    expect(text()).toContain('It is broken.');
    // Too soon after it came up to have been meant.
    press('It is not.');
    expect(text()).not.toContain('So it is not.');
    screens.update(frame({}));
    press('It is not.');
    expect(text()).toContain('So it is not.');
    // Long enough to read it, and no longer.
    for (let i = 0; i < 12; i += 1) screens.update(frame({}));
    expect(told).toEqual(['begin queue-1', 'finish queue-1 true 1']);
    expect(text()).toContain('Helped 1 of 1 customers.');
  });

  it('asks twice before a shift is walked out of', () => {
    screens.play(QUEUE);
    pad().onBack?.();
    screens.update(frame({}));
    expect(told).toEqual(['begin queue-1']);
    expect(text()).toContain('Press again to leave');
    pad().onBack?.();
    screens.update(frame({}));
    expect(told[1]).toBe('finish queue-1 false 0');
    expect(text()).toContain('unfinished');
  });

  it('ends a desk shift with whoever sat at it, and not a round', () => {
    screens.play(QUEUE);
    screens.update(frame({ alive: false }));
    expect(told[1]).toBe('finish queue-1 false 0');
  });

  it('says how a stopped shift went even if the phone was closing', () => {
    screens.play(ROUND);
    screens.openPhone();
    pad().onBack?.();
    screens.stop();
    screens.update(frame({}));
    expect(told).toEqual(['begin round-1', 'finish round-1 false 0']);
    expect(text()).toContain('A round, unfinished');
  });

  it('keeps a page up until one of its buttons is used', () => {
    expect(screens.showPage()).toBe(false);
    page = {
      id: 'p',
      title: 'Friday',
      lines: ['Rent.'],
      choices: [{ id: 'pay', label: 'Pay it', blocked: null }],
    };
    expect(screens.showPage()).toBe(true);
    expect(screens.openPhone()).toBe(false);
    screens.update(frame({ s: 1 }));
    expect(pad().onBack).toBeUndefined();
    press('Pay it');
    press('Pay it');
    page = null;
    screens.update(frame({}));
    expect(told).toEqual(['act pay']);
    expect(screens.busy).toBe(false);
  });

  it('leaves nothing behind', () => {
    screens.play(ROUND);
    screens.openPhone();
    screens.dispose();
    expect(text()).toBe('');
    expect(told).toEqual(['begin round-1']);
    expect(screens.play(QUEUE)).toBe(false);
  });
});
