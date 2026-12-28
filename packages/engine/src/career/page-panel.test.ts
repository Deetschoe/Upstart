import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { actionButton, factOf } from './page-panel.js';

/** As much of an element as a button and a number touch. */
class FakeElement {
  className = '';
  innerHTML = '';
  type = '';
  textContent = '';
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  pressed: (() => void) | null = null;

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: FakeElement[]): void {
    this.children.push(...children);
  }
  addEventListener(_type: string, listener: () => void): void {
    this.pressed = listener;
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}
const fake = (node: HTMLElement): FakeElement => node as unknown as FakeElement;
const words = (node: FakeElement): string[] =>
  node.all().flatMap(({ textContent }) => (textContent === '' ? [] : [textContent]));

describe('a page drawn in pictures', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: () => new FakeElement() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const SELL = {
    id: 'sell',
    label: 'Sell. More customers.',
    look: { icon: 'phone', short: 'Sell', marks: [{ icon: 'laptop', text: '0/20' }] },
  } as const;

  it('says a button in full to whoever does not see it', () => {
    const button = fake(actionButton({ ...SELL, blocked: null }, true, () => undefined));
    expect(words(button)).toEqual(['Sell', '0/20']);
    expect(button.attributes.get('aria-label')).toBe('Sell. More customers.');
    expect(button.pressed).not.toBeNull();
  });

  it('adds what is in the way of a blocked one, and does not let it be pressed', () => {
    const blocked = 'The product is at 0 of 20.';
    const button = fake(actionButton({ ...SELL, blocked }, true, () => undefined));
    expect(button.attributes.get('aria-label')).toBe(`Sell. More customers. ${blocked}`);
    expect(button.attributes.get('aria-disabled')).toBe('true');
    expect(button.pressed).toBeNull();
  });

  it('writes the reason out where there is no picture of it', () => {
    const button = fake(
      actionButton({ id: 'a', label: 'Hire', blocked: 'No chair left.' }, false, () => undefined),
    );
    expect(words(button)).toEqual(['Hire', 'No chair left.']);
  });

  it('keeps a bar inside its track, and its sentence beside it', () => {
    const fact = fake(factOf({ icon: 'heart', says: 'Morale 120.', bar: { has: 120, of: 100 } }));
    expect(words(fact)).toEqual(['Morale 120.']);
    expect(fact.all().at(-1)?.style['transform']).toBe('scaleX(1)');
  });
});
