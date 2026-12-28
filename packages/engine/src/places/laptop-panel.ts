/**
 * The laptop: pick somebody's project, review what the agent proposes, ship it, get paid.
 *
 * The rules are in `diff-run.ts`. This draws them and gives every decision a button of its own
 * on both a controller and a keyboard, because choosing between two buttons with a cursor is
 * not something to do against a clock.
 */

import type { ReviewJob, WorkResult } from '../career/contract.js';
import { browserPads } from '../input/gamepad.js';
import type { StoryCompany } from '../gameplay/story.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { MenuPad } from '../ui/menu-pad.js';
import { PROJECTS, type DiffCard, type Project, type ProjectId } from './diff-cards.js';
import {
  createDiffRun,
  createReviewRun,
  payFor,
  reviewResult,
  SHIP_AT,
  type DiffRun,
  type Verdict,
} from './diff-run.js';
import { el, keyCap, keyHint, openPanel, type PlacePanel } from './panel.js';

export interface LaptopPanelOptions {
  readonly host: WorldHost;
  /** Coffee in the bag is a longer fuse, once what was on the desk is gone. */
  readonly coffee: {
    /** How many cups are in the bag. */
    count(): number;
    /** Takes one out to drink. False when there is none. */
    take(): boolean;
  };
  /** What the story wants done, and the company it is done for. Neither in Free Roam. */
  readonly job?: ProjectId;
  readonly company?: StoryCompany;
  /**
   * A shift at a company, in place of a job of the player's own. It starts at once, pays nothing
   * by itself and tells the story nothing: `done` is told once how it went, and closes the panel.
   */
  readonly review?: {
    readonly job: ReviewJob;
    readonly done: (result: WorkResult, shipped: boolean) => void;
  };
  readonly onClose: () => void;
}

/** A job of his own, or a shift: whatever the screen is headed with, and the cards to play. */
interface Sitting {
  readonly heading: string;
  start(): DiffRun;
  over(run: DiffRun, result: NonNullable<DiffRun['result']>): void;
}

const SQUARE = 2;
const TRIANGLE = 3;
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;
const TEST_CELLS = 50;
const LOW = 0.25;
/** So the thumb that opened the laptop, or picked the project, is not also the first answer. */
const SETTLE_S = 0.35;
/** Leaving a shift takes a second press within this. */
const LEAVE_S = 4;
/** Lines kept in the terminal log under the card: enough to see a pattern, few enough to read. */
const LOG_LINES = 4;
/** What a battery that dies before shipping still pays, as `diff-run.ts` has it. */
const FLAT_PERCENT = 20;

const VERDICTS: Readonly<
  Record<Verdict, { readonly text: string; readonly tone: 'good' | 'bad' }>
> = Object.freeze({
  'took-good': { text: 'Merged. Tests like it.', tone: 'good' },
  caught: { text: 'Refused. Good taste.', tone: 'good' },
  'took-slop': { text: 'You merged slop.', tone: 'bad' },
  missed: { text: 'You refused a good one.', tone: 'bad' },
  drifted: { text: 'Too slow. It merged itself, and got lucky.', tone: 'bad' },
  slipped: { text: 'Too slow. It merged its own slop.', tone: 'bad' },
});

function drawCard(card: DiffCard): HTMLElement {
  const node = el('article', 'gfp-card');
  const top = el('header');
  top.append(el('span', '', `agent wants to merge ${card.file}`), el('span', '', 'diff'));
  const fuse = el('div', 'gfp-fuse');
  fuse.append(el('span'));
  node.append(top, fuse, el('p', '', `> ${card.says}`));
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

/** The rules of the laptop in four lines, with the buttons the player is holding. */
function howToGetPaid(keys: {
  readonly merge: string;
  readonly reject: string;
  readonly ship: string;
}): HTMLElement[] {
  const line = (n: string, ...parts: (string | HTMLElement)[]): HTMLElement => {
    const row = el('p');
    row.append(el('b', '', n), ...parts);
    return row;
  };
  return [
    line('1', 'Pick a job. The green number is the most it pays.'),
    line(
      '2',
      'An agent proposes changes one at a time. ',
      keyCap(keys.merge),
      'merge the good ones, ',
      keyCap(keys.reject),
      'reject the slop. Each good merge turns tests green; merged slop is tech debt off your pay.',
    ),
    line(
      '3',
      `At ${String(SHIP_AT)}% green, `,
      keyCap(keys.ship),
      'ship it and you are paid on the spot. More green, a longer streak and less debt pay more.',
    ),
    line(
      '4',
      `Answer before the orange fuse runs out. If the battery dies first you get ${String(FLAT_PERCENT)}%.`,
    ),
  ];
}

/** "A man on a roof" is a name on its own line, and "for a man on a roof" is a sentence. */
const midSentence = (client: string): string =>
  client.replace(/^(A|An|The) /, (article) => article.toLowerCase());

export function createLaptopPanel(options: LaptopPanelOptions): PlacePanel {
  const { host } = options;
  const { mixer, haptics, wallet } = host;

  let run: DiffRun | null = null;
  let stepRun: ((deltaS: number) => void) | null = null;
  let settleS = 0;
  /** What was down last frame, by pad button. All down to begin with: nothing is news yet. */
  const down = new Map<number, boolean>();

  const lid = el('div', 'gfp-lid gfp-term');
  const bar = el('div', 'gfp-bar');
  const name = el('strong', '', 'agent review');
  const battery = el('div', 'gfp-meter');
  const charge = el('span');
  const charged = el('span');
  charge.append(charged);
  battery.append('Battery', charge);
  const money = el('div', 'gfp-money');
  bar.append(name, battery, money);
  const page = el('div');
  page.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column';
  lid.append(bar, page);

  const showMoney = (): void => {
    money.textContent = `$${String(wallet.dollars)}`;
  };
  showMoney();
  const unwatch = wallet.watch(showMoney);

  /** Redrawn by each page, because the same button is called something else on every device. */
  let relabel: (pad: MenuPad) => void = () => undefined;
  /** What the four decisions do on the page that is up. */
  let act: { yes(): void; no(): void; ship(): void; sip(): void } | null = null;
  /** Says something where the verdicts go. */
  let tell: (title: string, text: string) => void = () => undefined;
  let leavingS = 0;

  const back = (): void => {
    const { review } = options;
    if (review === undefined) options.onClose();
    else if (run === null || run.result !== null) return;
    else if (leavingS > 0) {
      act = null;
      stepRun = null;
      review.done(reviewResult(review.job.shiftId, run), false);
    } else {
      leavingS = LEAVE_S;
      tell('Leave in the middle?', 'It counts as unfinished. Press again to leave.');
    }
  };

  const frame = openPanel(host, 'Laptop', 'gfp-laptop', {
    onBack: back,
    onSection: () => act?.sip(),
    onDeviceChange: (pad) => {
      relabel(pad);
    },
    onKey: (event): boolean => {
      if (act === null || event.repeat) return act !== null && /^Arrow/.test(event.code);
      switch (event.code) {
        case 'ArrowRight':
        case 'KeyD':
        case 'KeyY':
          act.yes();
          return true;
        case 'ArrowLeft':
        case 'KeyA':
        case 'KeyN':
          act.no();
          return true;
        case 'ArrowDown':
        case 'KeyS':
          act.ship();
          return true;
        case 'ArrowUp':
        case 'KeyW':
        case 'KeyC':
          act.sip();
          return true;
        default:
          return false;
      }
    },
  });
  frame.root.append(lid);

  /** The buttons a menu leaves alone, seen on the frame they go down. */
  const pressed = (button: number, held: boolean): boolean => {
    const before = down.get(button) ?? true;
    down.set(button, held);
    return held && !before;
  };
  const readPad = (): void => {
    const pad = browserPads().find((one) => one?.connected === true && one.mapping === 'standard');
    if (pad === undefined || pad === null) return;
    const held = (index: number): boolean => pad.buttons[index]?.pressed === true;
    const [no, left, yes, ship] = [
      pressed(SQUARE, held(SQUARE)),
      pressed(DPAD_LEFT, held(DPAD_LEFT)),
      pressed(DPAD_RIGHT, held(DPAD_RIGHT)),
      pressed(TRIANGLE, held(TRIANGLE)),
    ];
    if (no || left) act?.no();
    else if (yes) act?.yes();
    else if (ship) act?.ship();
  };

  const ownName = (): string => options.company?.name ?? 'Your own thing';

  const showPick = (): void => {
    run = null;
    stepRun = null;
    act = null;
    name.textContent = 'agent review';
    battery.style.visibility = 'hidden';
    const pick = el('div', 'gfp-pick');
    pick.dataset['menuScroll'] = '';
    const { company } = options;
    if (company !== undefined) {
      pick.append(
        el(
          'p',
          'gfp-muted',
          `${company.name}: worth ${company.worth}. Your share: ${company.share}.`,
        ),
      );
    }
    const guide = el('div', 'gfp-guide');
    pick.append(el('h2', '', '$ upstart jobs --open'), guide);
    const wanted = PROJECTS.filter(({ id }) => id === options.job);
    const others = PROJECTS.filter(({ id, story }) => id !== options.job && story !== true);
    for (const project of [...wanted, ...others]) {
      const button = el('button', 'gfp-project');
      button.type = 'button';
      const heading = el('b', '', project.id === 'own' ? ownName() : project.name);
      heading.append(el('small', '', project.client));
      const pay = el(
        'em',
        '',
        project.payDollars === 0 ? 'Unpaid' : `$${String(project.payDollars)}`,
      );
      pay.append(
        el('small', '', (['Chill', 'Fine', 'Spicy', 'Cracked'] as const)[project.level - 1]),
      );
      button.append(heading, el('span', '', project.pitch), pay);
      button.addEventListener('click', () => {
        startRun({
          heading:
            project.id === 'own'
              ? ownName()
              : `${project.name}, for ${midSentence(project.client)}`,
          start: () => createDiffRun(project),
          over: (_, result) => {
            showResult(project, result);
          },
        });
      });
      pick.append(button);
    }
    const keys = el('div', 'gfp-keys');
    keys.style.marginTop = '8px';
    pick.append(keys);
    relabel = (pad): void => {
      const onPad = pad.device === 'pad';
      const { labels } = pad;
      guide.replaceChildren(
        ...howToGetPaid({
          merge: onPad ? labels.south : 'D',
          reject: onPad ? labels.west : 'A',
          ship: onPad ? labels.north : 'S',
        }),
      );
      keys.replaceChildren(
        keyHint(onPad ? labels.south : 'Enter', 'Take the job'),
        keyHint(onPad ? labels.east : 'Esc', 'Close the laptop'),
      );
    };
    page.replaceChildren(pick);
    relabel(frame.pad);
    frame.pad.focus(pick.querySelector('button'));
  };

  function startRun(sitting: Sitting): void {
    const { coffee } = options;
    const game = sitting.start();
    run = game;
    settleS = SETTLE_S;
    name.textContent = sitting.heading;
    battery.style.visibility = 'visible';

    const work = el('div', 'gfp-work');
    const side = el('div', 'gfp-side');
    const percent = el('div', 'gfp-big', '0%');
    const tests = el('div', 'gfp-tests');
    tests.setAttribute('aria-hidden', 'true');
    const cells = Array.from({ length: TEST_CELLS }, () => el('i'));
    tests.append(...cells);
    const facts = el('dl');
    const [streak, debt, sips, payout] = [el('dd'), el('dd'), el('dd'), el('dd')];
    // A shift is paid afterwards by the company, and one's own project by nobody.
    const paid = options.review === undefined && game.project.payDollars > 0;
    if (paid) facts.append(el('dt', '', 'Pays if shipped now'), payout);
    facts.append(
      el('dt', '', 'In a row'),
      streak,
      el('dt', '', 'Tech debt'),
      debt,
      el('dt', '', 'Coffee left'),
      sips,
    );
    const gate = el('div', 'gfp-gate');
    side.append(percent, el('div', 'gfp-muted', 'of tests green'), tests, gate, facts);
    let bestStreak = 0;

    const main = el('div', 'gfp-main');
    const desk = el('div', 'gfp-desk');
    const said = el('div', 'gfp-said');
    said.setAttribute('role', 'status');
    /** One line of the terminal log; the oldest scrolls off. */
    const log = (title: string, text: string, tone?: 'good' | 'bad'): void => {
      const line = el('div');
      if (tone !== undefined) line.dataset['tone'] = tone;
      line.append(el('b', '', title), el('span', '', ` ${text}`));
      said.append(line);
      while (said.childElementCount > LOG_LINES) said.firstElementChild?.remove();
    };
    log('$', 'Read what it says. Then read what it did: the green line is what it really changed.');
    if (coffee.count() > 0) log('$', 'The coffee in your bag is next to the laptop. Careful.');
    tell = (title, text): void => {
      log(title, text);
    };
    const does = el('div', 'gfp-does');
    const button = (kind: string, run_: () => void): HTMLButtonElement => {
      const node = el('button', 'gfp-do');
      node.type = 'button';
      node.dataset['kind'] = kind;
      node.addEventListener('click', run_);
      does.append(node);
      return node;
    };
    main.append(desk, said, does);
    work.append(side, main);
    page.replaceChildren(work);

    let shownRuling = 0;
    let top = drawCard(game.card);
    let under = drawCard(game.next);
    under.dataset['under'] = '';
    desk.append(under, top);

    const settled = (): boolean => settleS <= 0 && game.result === null;
    act = {
      yes(): void {
        if (settled()) {
          mixer.cue('key');
          game.decide(true);
        }
      },
      no(): void {
        if (settled()) {
          mixer.cue('key');
          game.decide(false);
        }
      },
      ship(): void {
        if (!settled()) return;
        if (!game.ship()) haptics.play('menuMove');
      },
      sip(): void {
        if (!settled() || game.calmS > 0) return;
        // Only when it is wanted, because somebody may be waiting for the one in the bag.
        if (game.sips === 0 && coffee.take()) game.refill();
        if (game.sip()) {
          mixer.play('drink');
          haptics.play('drink');
        }
      },
    };
    const refuse = button('no', () => act?.no());
    const accept = button('yes', () => act?.yes());
    const sip = button('sip', () => act?.sip());
    const ship = button('ship', () => act?.ship());

    relabel = (pad): void => {
      const { labels } = pad;
      const onPad = pad.device === 'pad';
      const label = (node: HTMLElement, key: string, what: string): void => {
        node.replaceChildren(keyHint(key, what));
      };
      label(refuse, onPad ? labels.west : 'A', 'Reject: it is slop');
      label(accept, onPad ? labels.south : 'D', 'Merge: it is good');
      label(sip, onPad ? labels.leftShoulder : 'W', 'Sip coffee: more time per diff');
      label(ship, onPad ? labels.north : 'S', 'Ship it and get paid');
    };
    relabel(frame.pad);

    const showRuling = (): void => {
      const { ruling } = game;
      if (ruling === null || ruling.number === shownRuling) return;
      shownRuling = ruling.number;
      const { text, tone } = VERDICTS[ruling.verdict];
      const refused = ruling.verdict === 'caught' || ruling.verdict === 'missed';
      for (const old of desk.querySelectorAll('[data-gone]')) old.remove();
      const gone = top;
      gone.dataset['gone'] = refused ? 'no' : 'yes';
      setTimeout(() => {
        gone.remove();
      }, 280);
      top = under;
      delete top.dataset['under'];
      top.dataset['fresh'] = '';
      under = drawCard(game.next);
      under.dataset['under'] = '';
      desk.prepend(under);
      desk.append(gone);
      log(tone === 'good' ? '✓' : '✗', `${text} ${ruling.card.why}`, tone);
      if (tone === 'good') {
        mixer.play('placeItem', { rate: Math.min(1.7, 1.05 + game.streak * 0.06), gain: 0.7 });
        haptics.play('slotTick');
      } else {
        if (!mixer.cue('laptopWrong')) mixer.play('impact1', { rate: 0.8, gain: 0.5 });
        haptics.play('menuConfirm');
      }
    };

    const scaleOf = (node: Element | null, to: number): void => {
      if (node instanceof HTMLElement) node.style.transform = `scaleX(${to.toFixed(3)})`;
    };
    const setText = (node: HTMLElement, text: string): void => {
      if (node.textContent !== text) node.textContent = text;
    };
    const flag = (node: HTMLElement, key: string, on: boolean): void => {
      if (on === (node.dataset[key] !== undefined)) return;
      if (on) node.dataset[key] = '';
      else delete node.dataset[key];
    };

    stepRun = (deltaS): void => {
      settleS -= deltaS;
      // Reading time is not charged for until the first card can be answered.
      if (settleS <= 0) game.step(deltaS);
      showRuling();
      const fuse = top.querySelector<HTMLElement>('.gfp-fuse');
      if (fuse !== null) {
        scaleOf(fuse.firstElementChild, game.patience);
        flag(fuse, 'low', game.patience < LOW && game.calmS === 0);
        flag(fuse, 'calm', game.calmS > 0);
      }
      scaleOf(charged, game.battery);
      flag(battery, 'low', game.battery < LOW);
      setText(percent, `${String(Math.round(game.progress))}%`);
      const green = Math.round((game.progress / 100) * TEST_CELLS);
      cells.forEach((cell, i) => {
        flag(cell, 'on', i < green);
      });
      bestStreak = Math.max(bestStreak, game.streak);
      setText(streak, String(game.streak));
      if (paid) {
        const now = payFor(game.project, {
          end: 'shipped',
          progress: game.progress,
          debt: game.debt,
          bestStreak,
        });
        setText(payout, `$${String(now)}`);
      }
      setText(
        gate,
        game.canShip
          ? 'Ready to ship. Every merge from here still pays more.'
          : `Ship unlocks at ${String(SHIP_AT)}% green.`,
      );
      flag(gate, 'ready', game.canShip);
      setText(debt, String(game.debt));
      const cups = game.sips + coffee.count();
      setText(sips, String(cups));
      ship.setAttribute('aria-disabled', String(!game.canShip));
      ship.title = game.canShip ? '' : `Needs ${String(SHIP_AT)}% of tests green`;
      sip.setAttribute('aria-disabled', String(cups === 0 || game.calmS > 0));
      // Cross always means accept. Whatever a direction did to the focus is undone here.
      if (frame.pad.device !== 'mouse' && document.activeElement !== accept) {
        accept.focus({ preventScroll: true });
      }
      if (game.result !== null) sitting.over(game, game.result);
    };
    frame.pad.focus(accept);
    stepRun(0);
  }

  function showResult(project: Project, result: NonNullable<DiffRun['result']>): void {
    stepRun = null;
    act = null;
    const shipped = result.end === 'shipped';
    if (result.dollars > 0) {
      wallet.earn(result.dollars);
      mixer.cue('coinsIn', { delayS: 0.6 });
    }
    if (shipped) {
      host.emit({ kind: 'ship', place: project.id });
      if (!mixer.cue('shipped')) mixer.doorChime();
    } else {
      if (!mixer.cue('laptopWrong', { rate: 0.8 })) mixer.play('trashHit1', { gain: 0.6 });
    }
    haptics.play('menuConfirm');
    // Nobody pays for one's own. What it did for the company comes at the end of the chapter.
    const own = project.payDollars === 0;
    const end = el('div', 'gfp-end');
    end.append(
      el('h2', '', shipped ? 'Shipped' : 'Your battery died'),
      ...(own ? [] : [el('div', 'gfp-big', `+$${String(result.dollars)}`)]),
      el(
        'p',
        '',
        shipped
          ? project.shipped
          : 'It works on your machine. Your machine does not work. ' +
              (own
                ? ''
                : result.dollars > 0
                  ? 'They paid for the effort.'
                  : 'They kept the money.'),
      ),
      el(
        'p',
        'gfp-muted',
        `${String(Math.round(result.progress))}% green, ${String(result.bestStreak)} in a row, ` +
          (result.debt === 0
            ? 'no tech debt at all. Cracked.'
            : `${String(result.debt)} pieces of tech debt for somebody else.`),
      ),
    );
    const does = el('div', 'gfp-does');
    const again = el('button', 'gfp-do', 'Another job');
    const done = el('button', 'gfp-do', 'Close the laptop');
    again.type = 'button';
    done.type = 'button';
    again.addEventListener('click', showPick);
    done.addEventListener('click', () => {
      options.onClose();
    });
    does.append(again, done);
    end.append(does);
    relabel = (): void => undefined;
    page.replaceChildren(end);
    // The last answer may still be on its way down, and must not close or restart anything.
    end.inert = true;
    setTimeout(() => {
      end.inert = false;
      if (end.isConnected) frame.pad.focus(shipped ? done : again);
    }, 500);
  }

  /** The end of a shift. How it went is said by whoever asked for it, on a page of their own. */
  function endReview(run_: DiffRun, { job, done }: NonNullable<typeof options.review>): void {
    stepRun = null;
    act = null;
    const shipped = run_.result?.end === 'shipped';
    if (shipped) {
      if (!mixer.cue('shipped')) mixer.doorChime();
    } else if (!mixer.cue('laptopWrong', { rate: 0.8 })) mixer.play('trashHit1', { gain: 0.6 });
    haptics.play('menuConfirm');
    done(reviewResult(job.shiftId, run_), shipped);
  }

  const { review } = options;
  if (review === undefined) showPick();
  else {
    // What it pays is settled afterwards, so there is no till on this screen.
    money.hidden = true;
    startRun({
      heading: `${review.job.title}, for ${midSentence(review.job.client)}`,
      start: () => createReviewRun(review.job),
      over: (played) => {
        endReview(played, review);
      },
    });
  }

  return {
    update(deltaS): void {
      leavingS = Math.max(0, leavingS - deltaS);
      readPad();
      if (run !== null) stepRun?.(deltaS);
    },
    dispose(): void {
      unwatch();
      frame.dispose();
    },
  };
}
