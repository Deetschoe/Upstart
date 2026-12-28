import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHud, type Hud, type HudState } from './hud.js';
import { key, picture } from './prompt-text.js';

/** Counts every write a browser would have to look at. */
let writes = 0;

class FakeElement {
  className = '';
  children: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, unknown> = new Proxy<Record<string, unknown>>(
    { setProperty: () => undefined },
    {
      set(target, name, value): boolean {
        writes += 1;
        target[String(name)] = value;
        return true;
      },
    },
  );
  private own = '';

  constructor(readonly tag: string) {}
  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    writes += 1;
    this.children = [];
    this.own = value;
  }
  set innerHTML(_: string) {
    writes += 1;
  }
  setAttribute(name: string, value: string): void {
    writes += 1;
    this.attributes.set(name, value);
  }
  append(...children: FakeElement[]): void {
    writes += 1;
    this.children.push(...children);
  }
  insertBefore(child: FakeElement, before: FakeElement): void {
    writes += 1;
    this.children.splice(this.children.indexOf(before), 0, child);
  }
  replaceChildren(...children: FakeElement[]): void {
    writes += 1;
    this.own = '';
    this.children = children;
  }
  animate(): { cancel: () => void } {
    return { cancel: () => undefined };
  }
  remove(): void {
    writes += 1;
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

describe('the bars, the prompt and the slots', () => {
  let container: FakeElement;
  let hud: Hud;
  const STATE: HudState = {
    health: 1,
    drunk: 0,
    slots: [null, null, null, null, null],
    selected: 0,
    prompt: `${key('F')}${picture('car', 'get in')}`,
  } as HudState;

  beforeEach(() => {
    const head = new FakeElement('head');
    vi.stubGlobal('document', {
      head,
      createElement: (tag: string) => new FakeElement(tag),
      getElementById: () => null,
    });
    vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
    container = new FakeElement('div');
    hud = createHud(container as unknown as HTMLElement, { reduceMotion: () => true });
    hud.update(STATE);
    writes = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes nothing on a frame in which nothing changed', () => {
    for (let frame = 0; frame < 60; frame += 1) hud.update({ ...STATE });
    expect(writes).toBe(0);
  });

  it('writes what did change', () => {
    hud.update({ ...STATE, health: 0.4 });
    expect(writes).toBeGreaterThan(0);
    expect(container.all().some((node) => node.attributes.get('aria-label') === 'Health 40%')).toBe(
      true,
    );
    hud.update({ ...STATE, prompt: null });
    expect(container.textContent).not.toContain('get in');
  });

  it('says the prompt in words, and hides the pictures from a screen reader', () => {
    const said = container.all().find(({ className }) => className === 'up-sr');
    expect(said?.textContent).toBe('F get in');
    const cap = container.all().find(({ className }) => className === 'up-key');
    expect(cap?.attributes.get('aria-hidden')).toBe('true');
  });
});
