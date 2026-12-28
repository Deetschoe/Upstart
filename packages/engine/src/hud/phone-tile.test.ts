import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHud, type Hud, type HudState } from './hud.js';

class FakeElement {
  /** What a browser would have to look at. */
  writes = 0;
  children: FakeElement[] = [];
  type = '';
  className = '';
  tabIndex = 0;
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly handlers = new Map<string, (event: unknown) => void>();
  readonly style = new Proxy<Record<string, unknown>>(
    { setProperty: () => undefined },
    {
      set: (target, name, value): boolean => {
        this.writes += 1;
        target[String(name)] = value;
        return true;
      },
    },
  );
  private own = '';
  private parent: FakeElement | null = null;

  constructor(readonly tag: string) {}
  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    this.writes += 1;
    this.own = value;
  }
  set innerHTML(_: string) {
    this.writes += 1;
  }
  setAttribute(name: string, value: string): void {
    this.writes += 1;
    this.attributes.set(name, value);
  }
  addEventListener(type: string, handler: (event: unknown) => void): void {
    this.handlers.set(type, handler);
  }
  append(...children: FakeElement[]): void {
    this.writes += 1;
    for (const child of children) child.parent = this;
    this.children.push(...children);
  }
  insertBefore(child: FakeElement, before: FakeElement): void {
    this.writes += 1;
    child.parent = this;
    this.children.splice(this.children.indexOf(before), 0, child);
  }
  replaceChildren(...children: FakeElement[]): void {
    this.writes += 1;
    this.children = children;
  }
  remove(): void {
    this.writes += 1;
    if (this.parent !== null) {
      this.parent.children = this.parent.children.filter((one) => one !== this);
    }
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

const PHONE = { key: 'P', isHeld: false, isNew: false, isInHand: false };
const STATE: HudState = {
  health: 1,
  drunk: 0,
  slots: ['food', null, null, null, 'laptop', null, null],
  selected: 0,
  prompt: null,
  phone: PHONE,
};

describe('the phone at the end of the item bar', () => {
  let container: FakeElement;
  let hud: Hud;
  const onPhone = vi.fn();
  const tile = (): FakeElement | undefined => container.all().find(({ tag }) => tag === 'button');
  const rings = (): unknown[] =>
    container
      .all()
      .filter(({ attributes }) => attributes.get('aria-label')?.startsWith('Slot') === true)
      .map(({ style }) => style['boxShadow']);

  beforeEach(() => {
    vi.stubGlobal('document', {
      head: new FakeElement('head'),
      createElement: (tag: string) => new FakeElement(tag),
      getElementById: () => null,
    });
    vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
    onPhone.mockClear();
    container = new FakeElement('div');
    hud = createHud(container as unknown as HTMLElement, { reduceMotion: () => true, onPhone });
    hud.update(STATE);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is there with a phone, and there is nothing of it without one', () => {
    expect(tile()?.textContent).toBe('P');
    hud.update({ ...STATE, phone: null });
    expect(tile()).toBeUndefined();
    hud.update(STATE);
    expect(tile()).toBeDefined();
  });

  it('opens on a click, and does not take the keyboard for it', () => {
    const preventDefault = vi.fn();
    tile()?.handlers.get('mousedown')?.({ preventDefault });
    tile()?.handlers.get('click')?.({});
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onPhone).toHaveBeenCalledOnce();
    expect(tile()?.tabIndex).toBe(-1);
  });

  it('is lit instead of a slot, never beside one', () => {
    const [lit, waiting] = rings();
    expect(lit).not.toBe(waiting);
    expect(tile()?.style['boxShadow']).toBe(waiting);
    hud.update({ ...STATE, selected: 7, phone: { ...PHONE, isInHand: true } });
    expect(new Set(rings())).toEqual(new Set([waiting]));
    expect(tile()?.style['boxShadow']).toBe(lit);
  });

  it('is marked while something on it is unread, and says so', () => {
    expect(tile()?.attributes.get('aria-label')).toBe('Phone');
    hud.update({ ...STATE, phone: { ...PHONE, isNew: true } });
    expect(tile()?.attributes.get('aria-label')).toBe('Phone, something new');
    expect(tile()?.children[1]?.style['display']).toBe('block');
  });

  it('leaves the page alone in a frame where nothing changed', () => {
    const written = (): number => container.all().reduce((sum, node) => sum + node.writes, 0);
    const before = written();
    expect(before).toBeGreaterThan(0);
    hud.update({ ...STATE, phone: { ...PHONE } });
    expect(written()).toBe(before);
    hud.update({ ...STATE, phone: { ...PHONE, key: 'Create', isHeld: true } });
    expect(written()).toBeGreaterThan(before);
  });
});
