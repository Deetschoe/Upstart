/**
 * The story card: which chapter, what to do, and how far off it is. Nothing anybody says: that is
 * at the bottom of the screen, with whoever says it. See `people/dialogue-panel.ts`.
 *
 * Top left, because the health bar, the bag and the chat own the bottom left and the settings
 * own the top right. Draws a {@link StoryView} and decides nothing.
 *
 * The view arrives sixty times a second and is almost always the same as last time, so every
 * write goes through a check first. Rewriting text that has not changed is not free: it
 * invalidates layout, and in a live region it can make a screen reader start the sentence again.
 */

import { fillStoryText, storyTextParts, type StoryLabels } from '../gameplay/story-labels.js';
import type { StoryView } from '../gameplay/story.js';
import { BRIDGE, INK, INK_SOFT, PAPER, PARK, PLATE } from '../ui/paper.js';
import type { EdgeHint } from '../world/beacon.js';

export interface ObjectiveHud {
  /** `hint` is the off-screen arrow, or `null` while the marker is in view. */
  update(view: StoryView, labels: StoryLabels, hint: EdgeHint | null): void;
  dispose(): void;
}

/** Below this many seconds the clock changes colour. */
const HURRY_S = 30;

const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";
const PANEL = `${PLATE};padding:12px 15px`;

const CSS = `
.gf-story{position:absolute;top:16px;left:16px;width:min(320px,calc(100% - 96px));display:flex;flex-direction:column;gap:8px;pointer-events:none;font:500 14px/1.45 ${FONT};color:${INK}}
.gf-story[hidden],.gf-story [hidden],.gf-story-arrow[hidden]{display:none}
.gf-story-panel{${PANEL}}
.gf-story-small{font-size:12.5px;color:${INK_SOFT}}
.gf-story-row{display:flex;justify-content:space-between;gap:12px;font-variant-numeric:tabular-nums}
.gf-story-goal{font-size:15px;font-weight:700;margin:2px 0 6px}
.gf-story-note{margin-top:6px;color:${PARK};font-weight:600}
.gf-story-clock[data-hurry=true]{color:${BRIDGE};font-weight:700}
.gf-story-key{display:inline-block;padding:0 6px;border-radius:5px;background:${INK};color:${PAPER};font-size:0.9em;white-space:nowrap}
.gf-story-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.gf-story-arrow{position:absolute;left:0;top:0;display:flex;align-items:center;justify-content:center;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(10,14,22,0.78);box-shadow:inset 0 0 0 2px #ffb347;pointer-events:none}
.gf-story-arrow svg{display:block}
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

/** Where the card's own corner starts, and what the arrow needs around it: half of itself, and air. */
const CARD_INSET_PX = 16;
const ARROW_ROOM_PX = 28;
/** The bag, the bars and the lines of text above them, bottom left. See `hud/hud.ts`. */
const STATUS_WIDTH_PX = 268;
const STATUS_HEIGHT_PX = 176;

/**
 * Moves the arrow off the two corners that already say something: this card at the top left, the
 * health bar and the bag at the bottom left. By the shorter way out, and along the edge it is on.
 */
export function keepClear(
  spot: { readonly x: number; readonly y: number },
  heightPx: number,
  cardWidthPx: number,
  cardHeightPx: number,
): { readonly x: number; readonly y: number } {
  const cardRight = CARD_INSET_PX + cardWidthPx + ARROW_ROOM_PX;
  const cardBottom = CARD_INSET_PX + cardHeightPx + ARROW_ROOM_PX;
  const statusRight = STATUS_WIDTH_PX + ARROW_ROOM_PX;
  const statusTop = heightPx - STATUS_HEIGHT_PX - ARROW_ROOM_PX;
  if (cardHeightPx > 0 && spot.x < cardRight && spot.y < cardBottom) {
    return cardRight - spot.x < cardBottom - spot.y
      ? { x: cardRight, y: spot.y }
      : { x: spot.x, y: cardBottom };
  }
  if (spot.x < statusRight && spot.y > statusTop) {
    return statusRight - spot.x < spot.y - statusTop
      ? { x: statusRight, y: spot.y }
      : { x: spot.x, y: statusTop };
  }
  return spot;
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

  const arrow = make('div', 'gf-story-arrow');
  arrow.hidden = true;
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 2.5 15 9 4 15.5Z" fill="#ffb347"/></svg>';

  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  container.append(style, root, arrow);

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
    update(view, labels, hint) {
      root.hidden = !view.active;
      arrow.hidden = !view.active || hint === null;
      if (!view.active) {
        spokenGoal = '';
        spokenBanner = '';
        return;
      }
      if (hint !== null) {
        const spot = keepClear(hint, container.clientHeight, root.offsetWidth, root.offsetHeight);
        arrow.style.transform = `translate(${spot.x.toFixed(0)}px,${spot.y.toFixed(0)}px) rotate(${hint.angleRad.toFixed(2)}rad)`;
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
      writeRich(note, view.note ?? '', labels);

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
      style.remove();
      root.remove();
      arrow.remove();
    },
  };
}
