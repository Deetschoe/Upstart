import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEYBOARD_STORY_LABELS } from '../gameplay/story-labels.js';
import type { StoryView } from '../gameplay/story.js';
import { createObjectiveHud, formatClock, formatDistance, keepClear } from './objective.js';

/** As much of an element as the card touches. */
class FakeElement {
  className = '';
  hidden = false;
  type = '';
  innerHTML = '';
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, (event: unknown) => void>();
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  writes = 0;
  private own = '';

  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    this.writes += 1;
    this.children = [];
    this.own = value;
  }
  get childElementCount(): number {
    return this.children.length;
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  append(...children: FakeElement[]): void {
    for (const child of children) this.appendChild(child);
  }
  replaceChildren(...children: FakeElement[]): void {
    this.writes += 1;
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
  removeEventListener(type: string): void {
    this.listeners.delete(type);
  }
  blur(): void {
    this.dataset['blurred'] = 'yes';
  }
  find(className: string): FakeElement {
    const found = this.search(className);
    if (found === null) throw new Error(`no .${className}`);
    return found;
  }
  private search(className: string): FakeElement | null {
    if (this.className.split(' ').includes(className)) return this;
    for (const child of this.children) {
      const found = child.search(className);
      if (found !== null) return found;
    }
    return null;
  }
}

const VIEW: StoryView = {
  active: true,
  finished: false,
  chapter: { number: 2, count: 8, title: 'Fine dining' },
  objective: 'Punch bins with {punch}',
  note: null,
  progress: { done: 1, total: 4 },
  remainingS: null,
  chapterS: 12,
  medalS: 60,
  marker: { x: 0, z: 0 },
  distanceM: 213,
  banner: null,
};

describe('the story card', () => {
  let container: FakeElement;

  beforeEach(() => {
    container = new FakeElement();
    vi.stubGlobal('document', { createElement: () => new FakeElement() });
    vi.stubGlobal('getComputedStyle', () => ({ position: 'static' }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const create = (): ReturnType<typeof createObjectiveHud> =>
    createObjectiveHud(container as unknown as HTMLElement);

  it('names the control that is in the player’s hands', () => {
    const hud = create();
    hud.update(VIEW, KEYBOARD_STORY_LABELS, null);
    expect(container.find('gf-story-goal').textContent).toBe('Punch bins with Q');
    hud.update(VIEW, { ...KEYBOARD_STORY_LABELS, punch: 'R2' }, null);
    expect(container.find('gf-story-goal').textContent).toBe('Punch bins with R2');
    expect(container.find('gf-story-row').textContent).toBe('1 of 4210 m');
  });

  it('writes nothing when nothing changed', () => {
    const hud = create();
    hud.update(VIEW, KEYBOARD_STORY_LABELS, null);
    const goal = container.find('gf-story-goal');
    const live = container.find('gf-story-live');
    const before = [goal.writes, live.children.length];
    for (let frame = 0; frame < 60; frame += 1) hud.update(VIEW, KEYBOARD_STORY_LABELS, null);
    expect([goal.writes, live.children.length]).toEqual(before);
  });

  it('announces objectives politely, and never the distance', () => {
    const hud = create();
    hud.update(VIEW, KEYBOARD_STORY_LABELS, null);
    const live = container.find('gf-story-live');
    expect(live.attributes.get('aria-live')).toBe('polite');
    expect(live.children.map((child) => child.textContent)).toEqual([
      'Objective: Punch bins with Q',
    ]);
    hud.update({ ...VIEW, distanceM: 90 }, KEYBOARD_STORY_LABELS, null);
    expect(live.children).toHaveLength(1);
  });

  it('has the chapter, the objective and nothing anybody says', () => {
    create().update(VIEW, KEYBOARD_STORY_LABELS, null);
    expect(() => container.find('gf-story-message')).toThrow();
    expect(() => container.find('gf-story-next')).toThrow();
  });

  it('counts money as money', () => {
    create().update(
      { ...VIEW, progress: { done: 2, total: 6, unit: 'dollars' } },
      KEYBOARD_STORY_LABELS,
      null,
    );
    expect(container.find('gf-story-row').textContent).toContain('$2 of $6');
  });

  it('says what a finished chapter paid and what the company is worth now', () => {
    create().update(
      {
        ...VIEW,
        banner: {
          title: 'Six dollars',
          timeS: 40,
          medal: false,
          newBest: false,
          unlocks: 'You can afford one latte',
          paidDollars: 45,
          worth: '$25,000',
        },
      },
      KEYBOARD_STORY_LABELS,
      null,
    );
    const { textContent } = container;
    expect(textContent).toContain('$45 earned');
    expect(textContent).toContain('worth $25,000');
  });

  it('shows the arrow only when the marker is off screen', () => {
    const hud = create();
    hud.update(VIEW, KEYBOARD_STORY_LABELS, { x: 40, y: 300, angleRad: 0 });
    const arrow = container.find('gf-story-arrow');
    expect(arrow.hidden).toBe(false);
    expect(arrow.style['transform']).toContain('translate(40px,300px)');
    hud.update(VIEW, KEYBOARD_STORY_LABELS, null);
    expect(arrow.hidden).toBe(true);
  });

  it('keeps the arrow off the card and off the health bar', () => {
    // A 320 by 150 card on a screen 900 high.
    expect(keepClear({ x: 44, y: 500 }, 900, 320, 150)).toEqual({ x: 44, y: 500 });
    expect(keepClear({ x: 800, y: 44 }, 900, 320, 150)).toEqual({ x: 800, y: 44 });
    const underCard = keepClear({ x: 60, y: 44 }, 900, 320, 150);
    expect(underCard.x > 336 || underCard.y > 166).toBe(true);
    const offBar = keepClear({ x: 240, y: 780 }, 900, 320, 150);
    expect(offBar.x).toBeGreaterThan(268);
    expect(offBar.y).toBe(780);
    expect(keepClear({ x: 44, y: 780 }, 900, 320, 150).y).toBeLessThan(900 - 176);
  });

  it('ends on a card that says it is over, without a chapter number', () => {
    const hud = create();
    hud.update(
      { ...VIEW, finished: true, objective: 'Press {pause}.' },
      KEYBOARD_STORY_LABELS,
      null,
    );
    expect(container.find('gf-story-panel').children[0]?.textContent).toBe('The end');
    expect(container.find('gf-story-goal').textContent).toBe('Press Escape.');
  });

  it('hides with the story and cleans up after itself', () => {
    const hud = create();
    hud.update({ ...VIEW, active: false }, KEYBOARD_STORY_LABELS, null);
    expect(container.find('gf-story').hidden).toBe(true);
    hud.dispose();
    expect(container.children).toHaveLength(0);
  });

  it('formats clocks and distances', () => {
    expect([formatClock(0), formatClock(59.2), formatClock(125)]).toEqual(['0:00', '1:00', '2:05']);
    expect([formatDistance(7.4), formatDistance(213)]).toEqual(['7 m', '210 m']);
  });
});
