/**
 * The page the reviewing happens on.
 *
 * Refuse is on the left and merge is on the right, as the keys, the pad and the way the paper
 * flies have it, and each says what it wins and what it costs. Above is the way to the flag.
 * This only draws: the rules are in `diff-run.ts` and the presses in `laptop-panel.ts`.
 */

import { icon } from '../ui/icons.js';
import type { MenuPad } from '../ui/menu-pad.js';
import { spoken } from '../ui/paper.js';
import type { DiffCard } from './diff-cards.js';
import { payFor, SHIP_AT, STAKES, type DiffRun, type Verdict } from './diff-run.js';
import { el, keyCap } from './panel.js';

const CELLS = 50;
const LOW = 0.25;
/** The stamp is read, and then the paper leaves. As long as `gfl-yes` and `gfl-no`. */
const GONE_MS = 460;

const VERDICTS: Readonly<
  Record<Verdict, { readonly stamp: string; readonly said: string; readonly isGood: boolean }>
> = Object.freeze({
  'took-good': { stamp: 'MERGED', said: 'Good one.', isGood: true },
  caught: { stamp: 'REJECTED', said: 'Slop, caught.', isGood: true },
  'took-slop': { stamp: 'SLOP', said: 'That was slop.', isGood: false },
  missed: { stamp: 'WAS GOOD', said: 'That one was good.', isGood: false },
  drifted: { stamp: 'TOO SLOW', said: 'It merged itself, and got lucky.', isGood: false },
  slipped: { stamp: 'TOO SLOW', said: 'It merged its own slop.', isGood: false },
});

export interface DeskAct {
  yes(): void;
  no(): void;
  ship(): void;
  sip(): void;
}

export interface DeskOptions {
  readonly run: DiffRun;
  /**
   * What the most of it pays, and when: a job of one's own is worth more with every merge and is
   * paid on the spot, a shift is paid afterwards, and one's own project by nobody.
   */
  readonly pay: { readonly kind: 'now' | 'later'; readonly mostDollars: number } | null;
  /** How many more cups there are in the bag. */
  readonly cups: () => number;
  /** The very first change anybody reviews: the answer to it is pointed out. */
  readonly isFirst: boolean;
  readonly act: DeskAct;
}

export interface Desk {
  readonly root: HTMLElement;
  /** Where the focus belongs. */
  readonly accept: HTMLElement;
  relabel(pad: MenuPad): void;
  say(text: string): void;
  /** @returns What has just been ruled, once. */
  update(): { readonly isGood: boolean } | null;
}

function drawCard(card: DiffCard): HTMLElement {
  const node = el('article', 'gfl-card');
  const fuse = el('div', 'gfl-fuse');
  fuse.append(el('span'));
  const top = el('header');
  top.append(icon('code', 18), card.file);
  const says = el('h3');
  says.append(icon('talk', 18), 'The agent says');
  const did = el('h3');
  did.append(icon('eye', 18), 'What it really did');
  node.append(fuse, top, says, el('p', '', card.says), did);
  for (const [sign, text] of [
    ['minus', card.minus],
    ['plus', card.plus],
  ] as const) {
    if (text === undefined) continue;
    const line = el('pre', '', `${sign === 'minus' ? '-' : '+'} ${text}`);
    line.dataset['sign'] = sign;
    node.append(line);
  }
  return node;
}

const signed = (by: number): string => (by < 0 ? `−${String(-by)}` : `+${String(by)}`);

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function flag(node: HTMLElement, key: string, on: boolean): void {
  if (on === (node.dataset[key] !== undefined)) return;
  if (on) node.dataset[key] = '';
  else delete node.dataset[key];
}

export function createDesk(options: DeskOptions): Desk {
  const { run, pay, cups, isFirst, act } = options;

  const goal = el('div', 'gfl-goal');
  const paid = el('div', 'gfl-pay');
  const pays = el('span');
  if (pay !== null) {
    paid.append(icon('coin', 32), pays);
    if (pay.kind === 'later') {
      paid.prepend(el('small', '', 'up to'));
      pays.textContent = `$${String(pay.mostDollars)}`;
    } else paid.title = 'What it pays if you ship it now';
  }
  const track = el('div', 'gfl-track');
  const cellRow = el('div', 'gfl-cells');
  cellRow.setAttribute('aria-hidden', 'true');
  const cells = Array.from({ length: CELLS }, () => el('i'));
  cellRow.append(...cells);
  const green = el('div', 'gfl-green');
  const pole = el('div', 'gfl-flag');
  pole.style.left = `${String(SHIP_AT)}%`;
  pole.append(icon('flag', 17), 'Ship from here');
  track.append(green, pole, cellRow);
  const tally = el('div', 'gfl-tally');
  const count = (kind: string, name: Parameters<typeof icon>[0], what: string): HTMLElement => {
    const node = el('span');
    node.dataset['kind'] = kind;
    node.title = what;
    const number = el('b');
    node.append(icon(name, 21), number, spoken(what));
    tally.append(node);
    return number;
  };
  const streak = count('streak', 'spark', 'right in a row');
  const slop = count('slop', 'cross', 'slop merged');
  goal.append(paid, track, tally);

  const desk = el('div', 'gfl-desk');
  const pile = el('div', 'gfl-pile');
  const answer = (
    kind: 'no' | 'yes',
    word: string,
    stakes: readonly (readonly [string, string, 'good' | 'bad' | ''])[],
    onPress: () => void,
  ): { readonly node: HTMLButtonElement; readonly key: HTMLElement } => {
    const node = el('button', 'gfl-say');
    node.type = 'button';
    node.dataset['kind'] = kind;
    const key = el('span');
    const list = el('dl');
    for (const [what, by, tone] of stakes) {
      const worth = el('dd', '', by);
      worth.dataset['tone'] = tone;
      list.append(el('dt', '', what), worth);
    }
    node.append(icon(kind === 'yes' ? 'check' : 'cross', 46), word, key, list);
    node.addEventListener('click', onPress);
    return { node, key };
  };
  const fine = pay?.kind === 'now' ? ` −$${String(STAKES.slopDollars)}` : '';
  const no = answer(
    'no',
    'Reject',
    [
      ['Slop', `${signed(STAKES.refused)}%`, 'good'],
      ['Good', '0%', ''],
    ],
    () => {
      act.no();
    },
  );
  const yes = answer(
    'yes',
    'Merge',
    [
      ['Good', `${signed(STAKES.merged)}%`, 'good'],
      ['Slop', `${signed(-STAKES.slop)}%${fine}`, 'bad'],
    ],
    () => {
      act.yes();
    },
  );
  desk.append(no.node, pile, yes.node);

  const said = el('div', 'gfl-said');
  said.setAttribute('role', 'status');
  const say = (text: string, tone?: 'good' | 'bad'): void => {
    said.replaceChildren(
      ...(tone === undefined ? [] : [icon(tone === 'good' ? 'check' : 'cross', 21)]),
      el('span', '', text),
    );
    if (tone === undefined) delete said.dataset['tone'];
    else said.dataset['tone'] = tone;
  };

  const foot = el('div', 'gfl-foot');
  const footButton = (
    kind: string,
    onPress: () => void,
  ): {
    readonly node: HTMLButtonElement;
    readonly key: HTMLElement;
    readonly what: HTMLElement;
  } => {
    const node = el('button');
    node.type = 'button';
    node.dataset['kind'] = kind;
    const [key, what] = [el('span'), el('span')];
    node.append(key, icon(kind === 'ship' ? 'flag' : 'drink', 21), what);
    node.addEventListener('click', onPress);
    foot.append(node);
    return { node, key, what };
  };
  const sip = footButton('sip', () => {
    act.sip();
  });
  const ship = footButton('ship', () => {
    act.ship();
  });

  const root = el('div', 'gfl-run');
  root.append(goal, desk, said, foot);

  let top = drawCard(run.card);
  let under = drawCard(run.next);
  under.dataset['under'] = '';
  pile.append(under, top);
  if (isFirst) {
    (run.card.good ? yes : no).node.dataset['try'] = '';
    say(
      `${run.card.good ? 'It did what it said: merge it.' : 'That is slop: reject it.'} ${run.card.why}`,
    );
  } else say('Does it do what it says?');

  let shown = 0;
  let bestStreak = 0;
  let before = run.progress;

  function rule(): { readonly isGood: boolean } | null {
    const { ruling } = run;
    if (ruling === null || ruling.number === shown) return null;
    shown = ruling.number;
    const { stamp, said: words, isGood } = VERDICTS[ruling.verdict];
    const tone = isGood ? 'good' : 'bad';
    delete no.node.dataset['try'];
    delete yes.node.dataset['try'];
    for (const old of pile.querySelectorAll('[data-gone],.gfl-gain')) old.remove();

    const gone = top;
    const isRefused = ruling.verdict === 'caught' || ruling.verdict === 'missed';
    gone.dataset['gone'] = isRefused ? 'no' : 'yes';
    const mark = el('div', 'gfl-stamp', stamp);
    mark.dataset['tone'] = tone;
    gone.append(mark);
    setTimeout(() => {
      gone.remove();
    }, GONE_MS);
    top = under;
    delete top.dataset['under'];
    top.dataset['fresh'] = '';
    under = drawCard(run.next);
    under.dataset['under'] = '';
    pile.prepend(under);

    const by = Math.round(run.progress) - Math.round(before);
    const gain = el('div', 'gfl-gain', by === 0 ? '0%' : `${signed(by)}%`);
    if (fine !== '' && ruling.card.good === false && !isRefused) gain.append(el('span', '', fine));
    gain.dataset['tone'] = tone;
    gain.setAttribute('aria-hidden', 'true');
    pile.append(gone, gain);
    say(`${words} ${ruling.card.why}`, tone);
    return { isGood };
  }

  return {
    root,
    accept: yes.node,

    relabel(pad): void {
      const { labels } = pad;
      const onPad = pad.device === 'pad';
      no.key.replaceChildren(keyCap(onPad ? labels.west : 'A'));
      yes.key.replaceChildren(keyCap(onPad ? labels.south : 'D'));
      sip.key.replaceChildren(keyCap(onPad ? labels.leftShoulder : 'W'));
      ship.key.replaceChildren(keyCap(onPad ? labels.north : 'S'));
    },

    say(text): void {
      say(text);
    },

    update() {
      const ruled = rule();
      before = run.progress;
      bestStreak = Math.max(bestStreak, run.streak);
      const fuse = top.querySelector<HTMLElement>('.gfl-fuse');
      if (fuse !== null) {
        const left = fuse.firstElementChild;
        if (left instanceof HTMLElement)
          left.style.transform = `scaleX(${run.patience.toFixed(3)})`;
        flag(fuse, 'low', run.patience < LOW && run.calmS === 0);
        flag(fuse, 'calm', run.calmS > 0);
      }
      setText(green, `Tests ${String(Math.round(run.progress))}%`);
      const lit = Math.round((run.progress / 100) * CELLS);
      cells.forEach((cell, i) => {
        flag(cell, 'on', i < lit);
      });
      flag(pole, 'on', run.canShip);
      setText(streak, String(run.streak));
      setText(slop, String(run.debt));
      for (const [number, isNone] of [
        [streak, run.streak === 0],
        [slop, run.debt === 0],
      ] as const) {
        if (number.parentElement !== null) flag(number.parentElement, 'none', isNone);
      }
      let worth = '';
      if (pay?.kind === 'now') {
        const { progress, debt } = run;
        const now = payFor(
          { payDollars: pay.mostDollars },
          { end: 'shipped', progress, debt, bestStreak },
        );
        worth = `$${String(now)}`;
        setText(pays, worth);
      }
      setText(ship.what, run.canShip ? `Ship it ${worth}`.trim() : `Ship at ${String(SHIP_AT)}%`);
      ship.node.setAttribute('aria-disabled', String(!run.canShip));
      const left = run.sips + cups();
      setText(sip.what, run.calmS > 0 ? 'More time' : `Slow it down (${String(left)})`);
      sip.node.setAttribute('aria-disabled', String(left === 0 || run.calmS > 0));
      return ruled;
    },
  };
}
