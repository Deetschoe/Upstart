/**
 * The laptop: pick somebody's project, review what the agent proposes, ship it, get paid.
 *
 * The rules are in `diff-run.ts`. This draws them and gives every decision a button of its own
 * on both a controller and a keyboard, because choosing between two buttons with a cursor is
 * not something to do against a clock.
 */

import { CLOSED_AT_NIGHT } from '@upstart/shared';

import type { ReviewJob, WorkResult } from '../career/contract.js';
import { browserPads } from '../input/gamepad.js';
import { touchMode } from '../input/touch-mode.js';
import type { StoryCompany } from '../gameplay/story.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import type { MenuPad } from '../ui/menu-pad.js';
import { PROJECTS, type Project, type ProjectId } from './diff-cards.js';
import {
  createDiffRun,
  createReviewRun,
  reviewResult,
  SHIP_AT,
  type DiffRun,
  type RunResult,
} from './diff-run.js';
import { createDesk, type DeskAct, type DeskOptions } from './laptop-desk.js';
import { isFirstReview, rememberReview } from './laptop-first.js';
import { createReceipt } from './laptop-receipt.js';
import { addLaptopStyle } from './laptop-style.js';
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
  /** The hours in which nobody pays: jobs with money in them cannot be begun. */
  readonly isClosed?: boolean;
  readonly onClose: () => void;
}

/** A job of his own, or a shift: whatever the screen is headed with, and the cards to play. */
interface Sitting {
  readonly heading: string;
  readonly pay: DeskOptions['pay'];
  start(): DiffRun;
  over(run: DiffRun, result: RunResult): void;
}

const SQUARE = 2;
const TRIANGLE = 3;
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;
const LOW = 0.25;
/** So the thumb that opened the laptop, or picked the project, is not also the first answer. */
const SETTLE_S = 0.35;
/** Leaving a shift takes a second press within this. */
const LEAVE_S = 4;
const LEVELS = 4;
const PICK = 'Check what the agent wrote';

const PICTURES: Readonly<Record<ProjectId, IconName>> = Object.freeze({
  gus: 'bike',
  own: 'spark',
  party: 'people',
  rent: 'bed',
  tickets: 'car',
  fog: 'eye',
  wrapper: 'parcel',
});

/** What there is to do, in three pictures, with the buttons the player is holding. */
function howItGoes(keys: { readonly merge: string; readonly reject: string }): HTMLElement[] {
  const step = (...parts: (Element | string)[]): HTMLElement => {
    const node = el('li');
    node.append(...parts);
    return node;
  };
  return [
    step(
      keyCap(keys.reject),
      icon('cross', 24),
      'slop',
      keyCap(keys.merge),
      icon('check', 24),
      'good',
    ),
    step(icon('flag', 24), `${String(SHIP_AT)}% green, ship it`),
    step(icon('coin', 24), 'Paid on the spot'),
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

  addLaptopStyle();
  const lid = el('div', 'gfp-lid');
  const bar = el('div', 'gfp-bar');
  const name = el('strong', '', PICK);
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
  let act: DeskAct | null = null;
  /** Says something where the verdicts go. */
  let tell: (text: string) => void = () => undefined;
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
      tell(`Leave it unfinished? ${touchMode().active ? 'Tap' : 'Press'} again.`);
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
    name.textContent = PICK;
    battery.style.visibility = 'hidden';
    const pick = el('div', 'gfl-pick');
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
    const guide = el('ul', 'gfl-how');
    pick.append(guide);
    const wanted = PROJECTS.filter(({ id }) => id === options.job);
    const others = PROJECTS.filter(({ id, story }) => id !== options.job && story !== true);
    for (const project of [...wanted, ...others]) pick.append(jobButton(project));
    const keys = el('div', 'gfp-keys');
    keys.style.marginTop = '6px';
    pick.append(keys);
    relabel = (pad): void => {
      const onPad = pad.device === 'pad';
      const { labels } = pad;
      guide.replaceChildren(
        ...howItGoes({ merge: onPad ? labels.south : 'D', reject: onPad ? labels.west : 'A' }),
      );
      const canTake = pick.querySelector('button:enabled') !== null;
      keys.replaceChildren(
        ...(canTake ? [keyHint(onPad ? labels.south : 'Enter', 'Take the job')] : []),
        keyHint(onPad ? labels.east : 'Esc', 'Close the laptop'),
      );
    };
    page.replaceChildren(pick);
    relabel(frame.pad);
    frame.pad.focus(pick.querySelector('button'));
  };

  function jobButton(project: Project): HTMLElement {
    const { id, client, level, payDollars, pitch } = project;
    const button = el('button', 'gfl-job');
    button.type = 'button';
    const picture = el('i');
    picture.append(icon(PICTURES[id], 26));
    const heading = el('b', '', id === 'own' ? ownName() : project.name);
    heading.append(el('small', '', client));
    const pay = el('em', '', payDollars === 0 ? 'Unpaid' : `$${String(payDollars)}`);
    const dots = el('div', 'gfl-dots');
    dots.title = ['Chill', 'Fine', 'Spicy', 'Cracked'][level - 1] ?? '';
    for (let i = 0; i < LEVELS; i += 1) {
      const dot = el('i');
      if (i < level) dot.dataset['on'] = '';
      dots.append(dot);
    }
    pay.append(dots);
    const isShut = options.isClosed === true && payDollars > 0;
    if (isShut) {
      button.disabled = true;
      const moon = el('i', 'gfl-moon');
      moon.append(icon('moon', 24));
      button.append(moon, heading, el('span', '', CLOSED_AT_NIGHT), pay);
      return button;
    }
    button.append(picture, heading, el('span', '', pitch), pay);
    button.addEventListener('click', () => {
      startRun({
        heading: id === 'own' ? ownName() : `${project.name}, for ${midSentence(client)}`,
        pay: payDollars === 0 ? null : { kind: 'now', mostDollars: payDollars },
        start: () => createDiffRun(project),
        over: (_, result) => {
          showResult(project, result);
        },
      });
    });
    return button;
  }

  function startRun(sitting: Sitting): void {
    const { coffee } = options;
    const game = sitting.start();
    run = game;
    settleS = SETTLE_S;
    name.textContent = sitting.heading;
    battery.style.visibility = 'visible';

    const isFirst = isFirstReview();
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
        if (settled() && !game.ship()) haptics.play('menuMove');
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
    const desk = createDesk({ run: game, pay: sitting.pay, cups: coffee.count, isFirst, act });
    page.replaceChildren(desk.root);
    tell = desk.say;
    relabel = desk.relabel;
    relabel(frame.pad);

    stepRun = (deltaS): void => {
      settleS -= deltaS;
      // Reading time is not charged for until the first card can be answered, and on the first
      // review of all not until it has been.
      if (settleS <= 0 && !(isFirst && game.ruling === null)) game.step(deltaS);
      const ruled = desk.update();
      if (ruled !== null) {
        if (isFirst) rememberReview();
        if (ruled.isGood) {
          mixer.play('placeItem', { rate: Math.min(1.7, 1.05 + game.streak * 0.06), gain: 0.7 });
          haptics.play('slotTick');
        } else {
          if (!mixer.cue('laptopWrong')) mixer.play('impact1', { rate: 0.8, gain: 0.5 });
          haptics.play('menuConfirm');
        }
      }
      charged.style.transform = `scaleX(${game.battery.toFixed(3)})`;
      if (game.battery < LOW) battery.dataset['low'] = '';
      else delete battery.dataset['low'];
      // Cross always means accept. Whatever a direction did to the focus is undone here.
      if (frame.pad.device !== 'mouse' && document.activeElement !== desk.accept) {
        desk.accept.focus({ preventScroll: true });
      }
      if (game.result !== null) sitting.over(game, game.result);
    };
    frame.pad.focus(desk.accept);
    stepRun(0);
  }

  function showResult(project: Project, result: RunResult): void {
    act = null;
    run = null;
    const shipped = result.end === 'shipped';
    if (result.dollars > 0) wallet.earn(result.dollars);
    if (shipped) {
      host.emit({ kind: 'ship', place: project.id });
      if (!mixer.cue('shipped')) mixer.doorChime();
    } else {
      if (!mixer.cue('laptopWrong', { rate: 0.8 })) mixer.play('trashHit1', { gain: 0.6 });
    }
    haptics.play('menuConfirm');
    const receipt = createReceipt({
      work: project,
      result,
      says: shipped ? project.shipped : 'It works on your machine. Your machine does not.',
      isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    const end = el('div', 'gfl-end');
    const does = el('div');
    const again = el('button', '', 'Another job');
    const done = el('button', '', 'Close the laptop');
    again.type = 'button';
    done.type = 'button';
    again.addEventListener('click', showPick);
    done.addEventListener('click', () => {
      options.onClose();
    });
    does.append(again, done);
    end.append(receipt.root, does);
    relabel = (): void => undefined;
    page.replaceChildren(end);
    // The last answer may still be on its way down, and must not close or restart anything.
    does.inert = true;
    setTimeout(() => {
      does.inert = false;
      if (end.isConnected) frame.pad.focus(shipped ? done : again);
    }, 500);
    stepRun = (deltaS): void => {
      const news = receipt.step(deltaS);
      if (news === 'line') mixer.cue('uiMove');
      else if (news === 'total' && result.dollars > 0) {
        mixer.cue('coinsIn');
        haptics.play('objectiveDone');
      }
    };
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
      pay: { kind: 'later', mostDollars: review.job.payDollars },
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
      stepRun?.(deltaS);
    },
    dispose(): void {
      unwatch();
      frame.dispose();
    },
  };
}
