/**
 * The card at the top left: the day, the time, what is going on, and the money.
 *
 * It has no plate: pale letters stand straight on the city, so that the city is what is seen, and
 * they step back once they have been read. First the day, with a dot filled for every part of it
 * that is used up, and the sky as it is now. Under it the one thing to do next, with an arrow
 * towards it, and then what is in the bank against the next rent.
 *
 * It says little and a screen reader still hears all of it: the sentences the pictures stand for
 * are in the card, out of sight. Nothing anybody says is written here; that is over their heads.
 *
 * It is told everything on every frame, and writes only what has changed.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import { iconMarkup, type IconName } from '../ui/icons.js';
import type { CareerCard } from './contract.js';
import { dialFace } from './day-dial.js';
import { ON_STREET_BAD } from '../ui/paper.js';
import { addCareerStyle, dollarsText, setText } from './screens-style.js';

export interface CareerCardHud {
  /** Under the card, for whatever is on just now. */
  readonly below: HTMLElement;
  /**
   * `null` hides all of it. `distanceM` is to the card's target, `null` where it has none.
   * `turnDeg` is which way that is on screen, clockwise from straight ahead.
   */
  update(card: CareerCard | null, distanceM: number | null, turnDeg?: number | null): void;
  /** Read out, once, without being shown. */
  announce(text: string): void;
  dispose(): void;
}

export interface CareerCardOptions {
  /** The moment the sky is showing. */
  readonly skyMs?: () => number;
  /** For how long news stays up. */
  readonly nowMs?: () => number;
}

/** Long enough to read "Craft 0 → 1" twice. */
const NEWS_MS = 9000;
/** The dial looks again this often. Its clock counts minutes. */
const DIAL_MS = 1000;
/** How far the sun is from the middle of the dial at each end, and how high it climbs. */
const ARC_PX = 21;
const RISE_PX = 16;
const PARTS_OF_A_DAY = 3;

/** With nowhere to go, it is something on the phone. */
const GOAL_ICONS: Readonly<Record<NonNullable<CareerCard['target']>['kind'] | 'none', IconName>> =
  Object.freeze({
    company: 'company',
    home: 'bed',
    spot: 'talk',
    none: 'phone',
  });

function rentWhen(inDays: number): string {
  if (inDays === 0) return 'today';
  return inDays === 1 ? 'tomorrow' : `in ${String(inDays)} days`;
}

/** Hidden from a screen reader, which hears the sentence instead. */
function drawn(tag: 'div' | 'span' | 'i', className: string): HTMLElement {
  const node = el(tag, className);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

export function createCareerCard(
  container: HTMLElement,
  options: CareerCardOptions = {},
): CareerCardHud {
  const { skyMs = Date.now, nowMs = Date.now } = options;
  addCareerStyle();
  const root = el('section', 'gfc-hud');
  root.setAttribute('aria-label', 'Story Mode');
  root.hidden = true;
  const card = el('div', 'gfc-ticket');

  const top = drawn('div', 'gfc-today');
  const stub = drawn('div', 'gfc-stub');
  const [weekday, date, punches] = [el('b'), el('strong'), el('span', 'gfc-punches')];
  const punched = Array.from({ length: PARTS_OF_A_DAY }, () => el('i'));
  punches.append(...punched);
  stub.append(weekday, date, punches);
  const dial = drawn('div', 'gfc-dial');
  const orb = drawn('i', 'gfc-orb');
  dial.append(orb);
  const clock = drawn('span', 'gfc-clock');
  top.append(stub, dial, clock);

  const todo = drawn('div', 'gfc-todo');
  const what = drawn('span', 'gfc-what');
  const goalShort = el('span', 'gfc-goal');
  const way = drawn('span', 'gfc-way');
  const arrow = drawn('span', 'gfc-arrow');
  arrow.innerHTML = iconMarkup('arrow', 18);
  const distance = el('span');
  way.append(arrow, distance);
  todo.append(what, goalShort, way);

  const news = drawn('div', 'gfc-news');
  const purse = drawn('div', 'gfc-purse');
  const coin = drawn('span', 'gfc-coin');
  coin.innerHTML = iconMarkup('coin', 20);
  const cash = el('b');
  const due = drawn('span', 'gfc-due');
  const house = drawn('span', 'gfc-house');
  house.innerHTML = iconMarkup('rent', 18);
  const bar = drawn('span', 'gfc-saved');
  const saved = el('i');
  bar.append(saved);
  const dueText = el('span');
  due.append(house, bar, dueText);
  purse.append(coin, cash, due);

  // What the pictures say, for whoever cannot see them.
  const words = el('div', 'gfc-sr');
  const [when, goal, note, wealth] = [el('p'), el('p'), el('p'), el('p')];
  words.append(when, goal, note, wealth);
  card.append(top, todo, news, purse, words);

  const below = el('div');
  // The goal is spoken when it changes. The distance is not, or nothing else ever would be.
  const live = el('div', 'gfc-sr');
  live.setAttribute('aria-live', 'polite');
  root.append(card, below, live);
  container.append(root);

  let spoken = '';
  let drawnCard: CareerCard | null = null;
  let isShown = false;
  let newsText = '';
  let newsUntil = 0;
  let readAt = 0;
  let dialAt = -Infinity;
  let dialKey = '';
  let turned: number | null | undefined;

  function show(node: HTMLElement, isWanted: boolean): void {
    if (node.hidden === isWanted) node.hidden = !isWanted;
  }

  function drawDial(now: number): void {
    // A clock set back would otherwise stop the dial until it had caught up.
    if (now >= dialAt && now < dialAt + DIAL_MS) return;
    dialAt = now;
    const face = dialFace(skyMs());
    setText(clock, face.clock);
    const key = `${String(face.isNight)} ${String(face.along)}`;
    if (key === dialKey) return;
    dialKey = key;
    dial.dataset['sky'] = face.isNight ? 'night' : 'day';
    orb.innerHTML = iconMarkup(face.isNight ? 'moon' : 'sun', 16);
    const angle = Math.PI * face.along;
    const x = -Math.cos(angle) * ARC_PX;
    const y = -Math.sin(angle) * RISE_PX;
    orb.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  /** Everything that only changes with the card itself. */
  function drawCard(shown: CareerCard): void {
    const { day, rent } = shown;
    setText(weekday, day === undefined ? '' : day.weekday.slice(0, 3));
    setText(date, day === undefined ? '' : String(day.date));
    show(stub, day !== undefined);
    punched.forEach((hole, index) => {
      hole.dataset['used'] = String(day !== undefined && index < day.slot);
    });
    what.innerHTML = iconMarkup(GOAL_ICONS[shown.target?.kind ?? 'none'], 22);
    setText(goalShort, shown.short ?? shown.goal);
    setText(cash, dollarsText(shown.dollars));
    cash.style.color = shown.dollars < 0 ? ON_STREET_BAD : '';
    show(due, rent !== undefined);
    if (rent !== undefined) {
      const share = Math.min(1, Math.max(0, shown.dollars / Math.max(1, rent.dollars)));
      saved.style.transform = `scaleX(${share.toFixed(2)})`;
      due.dataset['state'] = share >= 1 ? 'covered' : rent.inDays === 0 ? 'late' : 'short';
      setText(dueText, `${dollarsText(rent.dollars)} ${rentWhen(rent.inDays)}`);
    }
    setText(when, shown.when);
    setText(goal, shown.goal);
    setText(note, shown.note ?? '');
    setText(
      wealth,
      rent === undefined
        ? `${dollarsText(shown.dollars)} in the bank.`
        : `${dollarsText(shown.dollars)} in the bank. ${dollarsText(rent.dollars)} for rent ${rentWhen(rent.inDays)}.`,
    );
    const speech = [shown.goal, shown.note ?? ''].join(' ').trim();
    if (speech !== spoken) {
      spoken = speech;
      readAt = nowMs() + NEWS_MS;
      live.textContent = speech;
    }
  }

  return {
    below,
    update(shown, distanceM, turnDeg = null): void {
      if ((shown !== null) !== isShown) {
        isShown = shown !== null;
        root.hidden = !isShown;
      }
      if (shown === null) return;
      const now = nowMs();
      drawDial(now);
      if (shown !== drawnCard) {
        drawnCard = shown;
        drawCard(shown);
        const fresh = shown.isNews === true ? (shown.note ?? '') : '';
        if (fresh !== newsText) {
          newsText = fresh;
          newsUntil = now + NEWS_MS;
          setText(news, fresh);
        }
      }
      show(news, newsText !== '' && now < newsUntil);
      const isRead = String(now >= readAt);
      if (root.dataset['read'] !== isRead) root.dataset['read'] = isRead;
      show(way, distanceM !== null);
      setText(distance, distanceM === null ? '' : formatDistance(distanceM));
      if (turnDeg !== turned) {
        turned = turnDeg;
        show(arrow, turnDeg !== null);
        if (turnDeg !== null) arrow.style.transform = `rotate(${String(turnDeg)}deg)`;
      }
    },
    announce(text): void {
      live.textContent = text;
    },
    dispose(): void {
      root.remove();
    },
  };
}
