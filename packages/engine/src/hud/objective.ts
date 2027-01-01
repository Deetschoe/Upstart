/**
 * The story card: which chapter, what to do, and how far off it is. Nothing anybody says: that is
 * at the bottom of the screen, with whoever says it. See `people/dialogue-panel.ts`.
 *
 * Top left, because the health bar, the bag and the chat own the bottom left and the settings
 * own the top right. Draws a {@link StoryView} and decides nothing. Which way it is, is on the compass:
 * see `hud/compass-strip.ts`.
 *
 * Letters on the street and no card behind them, and once it has been read it steps back: it is
 * the picture the player is here for. Anything new on it brings it forward again.
 *
 * The view arrives sixty times a second and is almost always the same as last time, so every
 * write goes through a check first. Rewriting text that has not changed is not free: it
 * invalidates layout, and in a live region it can make a screen reader start the sentence again.
 */

import { fillStoryText, storyTextParts, type StoryLabels } from '../gameplay/story-labels.js';
import type { StoryView } from '../gameplay/story.js';
import { INK, ON_STREET_BAD, ON_STREET_GOOD, ON_STREET_SHADOW, PAPER } from '../ui/paper.js';

export interface ObjectiveHud {
  update(view: StoryView, labels: StoryLabels): void;
  dispose(): void;
}

/** Below this many seconds the clock changes colour. */
const HURRY_S = 30;

const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";
/** How long something new stays at full strength. */
const FRESH_MS = 9000;

const CSS = `
.gf-story{position:absolute;top:16px;left:16px;width:min(280px,calc(100% - 32px));display:flex;flex-direction:column;gap:6px;pointer-events:none;font:600 13px/1.4 ${FONT};color:${PAPER};text-shadow:${ON_STREET_SHADOW};transition:opacity .8s}
.gf-story[data-read=true]{opacity:.68}
@media (prefers-contrast:more){.gf-story[data-read=true]{opacity:1}}
.gf-story[hidden],.gf-story [hidden]{display:none}
[data-touch] .gf-story{top:calc(32px + var(--hud-l,0px) + var(--sa-t));left:calc(12px + var(--sa-l));width:min(272px,calc(100% - 96px));transform:scale(.85);transform-origin:0 0}
.gf-story-small{font-size:11.5px;opacity:.85}
.gf-story-row{display:flex;gap:14px;font-variant-numeric:tabular-nums}
.gf-story-goal{font-size:14px;font-weight:700;margin:1px 0 3px}
.gf-story-note{margin-top:4px;color:${ON_STREET_GOOD}}
.gf-story-clock[data-hurry=true]{color:${ON_STREET_BAD};font-weight:700}
.gf-story-key{display:inline-block;padding:0 6px;border-radius:5px;background:${PAPER};color:${INK};text-shadow:none;font-size:0.9em;white-space:nowrap}
.gf-story-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;

/** `1:05`. Rounded up, so a countdown reads zero only when it is over. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, '0')}`;
}

/** Whole metres when close, tens when far, so the number is not a flicker of digits. */
export function formatDistance(metres: number): string {
  // From here on it would be rounded up to 1000 m.
  if (metres >= 995) return `${(metres / 1000).toFixed(1)} km`;
  return metres < 50
    ? `${String(Math.round(metres))} m`
    : `${String(Math.round(metres / 10) * 10)} m`;
}

function progressText({ done, total, unit }: NonNullable<StoryView['progress']>): string {
  const sign = unit === 'dollars' ? '$' : '';
  return `${sign}${String(done)} of ${sign}${String(total)}`;
}

export function createObjectiveHud(container: HTMLElement): ObjectiveHud {
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    parent?: HTMLElement,
  ): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    node.className = className;
    parent?.appendChild(node);
    return node;
  };

  const style = document.createElement('style');
  style.textContent = CSS;
  const root = make('section', 'gf-story');
  root.setAttribute('aria-label', 'Story');
  root.hidden = true;

  const card = make('div', 'gf-story-panel', root);
  const heading = make('div', 'gf-story-small', card);
  const goal = make('div', 'gf-story-goal', card);
  const row = make('div', 'gf-story-row', card);
  const progress = make('span', '', row);
  const distance = make('span', '', row);
  const clock = make('span', 'gf-story-clock', row);
  const note = make('div', 'gf-story-note', card);

  const banner = make('div', 'gf-story-panel', root);

  // Results and new objectives are spoken; distance and clocks are not, or a screen reader
  // would do nothing else.
  const live = make('div', 'gf-story-live', root);
  live.setAttribute('aria-live', 'polite');

  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  container.append(style, root);

  const written = new Map<HTMLElement, string>();
  /** True when the element's content changed. An empty string hides it. */
  function changed(node: HTMLElement, value: string): boolean {
    if (written.get(node) === value) {
      return false;
    }
    written.set(node, value);
    node.hidden = value === '';
    return true;
  }

  function write(node: HTMLElement, value: string): void {
    if (changed(node, value)) {
      node.textContent = value;
    }
  }

  /** Like {@link write}, with control names drawn as keys. */
  function writeRich(node: HTMLElement, template: string, labels: StoryLabels): void {
    if (!changed(node, fillStoryText(template, labels))) {
      return;
    }
    node.replaceChildren(
      ...storyTextParts(template, labels).map((part) => {
        const span = document.createElement('span');
        span.className = part.key ? 'gf-story-key' : '';
        span.textContent = part.text;
        return span;
      }),
    );
  }

  let spokenGoal = '';
  let spokenBanner = '';
  let noteDrawn = '';
  let reading: ReturnType<typeof setTimeout> | null = null;

  /** Full strength for as long as it takes to read. Distance and clocks are not news. */
  function bringForward(): void {
    root.dataset['read'] = 'false';
    if (reading !== null) clearTimeout(reading);
    reading = setTimeout(() => {
      reading = null;
      root.dataset['read'] = 'true';
    }, FRESH_MS);
  }

  function speak(line: string): void {
    const node = document.createElement('div');
    node.textContent = line;
    live.appendChild(node);
    // Two lines can land in one frame, so the last few stay until they have been read.
    while (live.childElementCount > 3) {
      live.firstElementChild?.remove();
    }
  }

  return {
    update(view, labels) {
      root.hidden = !view.active;
      if (!view.active) {
        spokenGoal = '';
        spokenBanner = '';
        return;
      }
      const noteText = view.note ?? '';
      if (view.objective !== spokenGoal || noteText !== noteDrawn) {
        noteDrawn = noteText;
        bringForward();
      }
      card.hidden = view.objective === '';
      const { chapter } = view;
      write(
        heading,
        view.finished
          ? 'The end'
          : `Chapter ${String(chapter.number)} of ${String(chapter.count)} · ${chapter.title}`,
      );
      writeRich(goal, view.objective, labels);
      write(progress, view.progress === null ? '' : progressText(view.progress));
      write(distance, view.distanceM === null ? '' : formatDistance(view.distanceM));
      write(clock, view.remainingS === null ? '' : `${formatClock(view.remainingS)} left`);
      clock.dataset['hurry'] = String(view.remainingS !== null && view.remainingS < HURRY_S);
      writeRich(note, noteText, labels);

      const result =
        view.banner === null
          ? ''
          : [
              `${view.banner.title}: done in ${formatClock(view.banner.timeS)}`,
              ...(view.banner.medal ? ['Medal time'] : []),
              ...(view.banner.newBest ? ['New best'] : []),
              ...(view.banner.paidDollars === undefined
                ? []
                : [`$${String(view.banner.paidDollars)} earned`]),
              ...(view.banner.worth === undefined
                ? []
                : [`The company is worth ${view.banner.worth}`]),
              ...(view.banner.unlocks === undefined ? [] : [view.banner.unlocks]),
            ].join(' · ');
      write(banner, result);
      if (result !== spokenBanner) {
        spokenBanner = result;
        if (result !== '') {
          bringForward();
          speak(result);
        }
      }

      // Compared before the control names go in, so picking up the controller is not news.
      if (view.objective !== spokenGoal) {
        spokenGoal = view.objective;
        if (view.objective !== '') {
          speak(`Objective: ${fillStoryText(view.objective, labels)}`);
        }
      }
    },
    dispose() {
      if (reading !== null) clearTimeout(reading);
      style.remove();
      root.remove();
    },
  };
}
