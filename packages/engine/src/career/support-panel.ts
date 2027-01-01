/** The support queue on a company's laptop. `support-run.ts` has the rules; this draws them. */

import { formatClock } from '../hud/objective.js';
import { touchMode } from '../input/touch-mode.js';
import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon, iconMarkup } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import type { MenuPad } from '../ui/menu-pad.js';
import type { SupportJob, WorkResult } from './contract.js';
import { addCareerStyle, setText } from './screens-style.js';
import { createSupportRun, type Customer, type SupportEvent } from './support-run.js';

/** A press meant for the last customer is not an answer to this one. */
const SETTLE_S = 0.35;
/** Leaving takes a second press within this. */
const LEAVE_S = 4;
/** The clock is worth a colour from here. */
const HURRY_S = 20;

type Mood = 'calm' | 'restless' | 'leaving';
/** Said as well as coloured, for anybody who cannot tell the colours apart. */
const MOODS: Readonly<Record<Mood, string>> = Object.freeze({
  calm: 'Happy to wait',
  restless: 'Tapping the desk',
  leaving: 'About to go',
});

export function moodOf(patience: number): Mood {
  if (patience > 0.6) return 'calm';
  return patience > 0.28 ? 'restless' : 'leaving';
}

export interface SupportPanelOptions {
  readonly host: WorldHost;
  readonly job: SupportJob;
  readonly random?: () => number;
  /** Told once. The panel is then finished with and waits to be disposed of. */
  readonly onDone: (result: WorkResult) => void;
}

interface Who {
  readonly button: HTMLButtonElement;
  readonly mood: HTMLElement;
  readonly bar: HTMLElement;
}

export function createSupportPanel(options: SupportPanelOptions): PlacePanel {
  const { host, job, onDone } = options;
  const { mixer, haptics } = host;
  addCareerStyle();
  const run = createSupportRun(job, options.random === undefined ? {} : { random: options.random });
  let settleS = SETTLE_S;
  let leavingS = 0;
  let isOver = false;
  let shownCustomer: Customer | null = null;
  let shownReply = run.reply;
  let shownTries = 0;

  const finish = (result: WorkResult): void => {
    if (isOver) return;
    isOver = true;
    onDone(result);
  };
  const answer = (index: number): void => {
    if (settleS > 0 || isOver) return;
    if (run.reply !== null) next();
    else if (run.answer(index)) refresh();
  };
  const next = (): void => {
    if (settleS > 0 || isOver) return;
    run.goOn();
    refresh();
  };
  const change = (step: -1 | 1): void => {
    if (!isOver && run.change(step)) refresh();
  };

  const frame = openPanel(host, job.title, 'gfp-laptop', {
    onBack: () => {
      if (leavingS > 0) finish(run.leave());
      else {
        leavingS = LEAVE_S;
        say(`Unfinished. ${touchMode().active ? 'Tap' : 'Press'} again to leave.`);
      }
    },
    onSection: change,
    onDeviceChange: (pad) => {
      relabel(pad);
    },
    onKey: ({ code, repeat }) => {
      const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
      if (number === undefined && code !== 'KeyQ' && code !== 'KeyE') return false;
      if (repeat) return true;
      if (number !== undefined) answer(Number(number) - 1);
      else change(code === 'KeyQ' ? -1 : 1);
      return true;
    },
  });

  const lid = el('div', 'gfp-lid');
  const bar = el('div', 'gfp-bar');
  const streak = el('span', 'gfp-money');
  const clock = el('span');
  const clockMark = el('span');
  clockMark.innerHTML = iconMarkup('clock', 20);
  clockMark.style.lineHeight = '0';
  const time = el('div', 'gfc-step');
  time.append(clockMark, clock);
  bar.append(el('strong', '', job.title), streak, time);
  const queue = el('div', 'gfc-queue');
  const lineUp = el('div', 'gfc-line-up');
  lineUp.setAttribute('role', 'group');
  lineUp.setAttribute('aria-label', 'Waiting');
  const coming = el('p', 'gfc-coming');
  const [comingCount, comingSaid] = [el('span'), el('span', 'gfc-sr')];
  comingCount.setAttribute('aria-hidden', 'true');
  coming.append(icon('person', 20), comingCount, comingSaid);
  lineUp.append(coming);
  const talk = el('div', 'gfc-talk');
  const from = el('h2');
  const words = el('div');
  words.style.display = 'contents';
  const answers = el('div', 'gfc-answers');
  answers.setAttribute('role', 'group');
  answers.setAttribute('aria-label', 'Your answer');
  const foot = el('div', 'gfc-foot');
  const status = el('b');
  const keys = el('div', 'gfc-step');
  keys.setAttribute('aria-hidden', 'true');
  foot.append(status, keys);
  talk.append(from, words, answers, foot);
  queue.append(lineUp, talk);
  lid.append(bar, queue);
  // One voice for the whole panel: who is speaking and what they said, never the clock.
  const live = el('div', 'gfc-sr');
  live.setAttribute('role', 'status');
  frame.root.append(lid, live);

  const people = new Map<string, Who>();
  let statusS = 0;

  function say(text: string): void {
    status.textContent = text;
    live.textContent = text;
    statusS = LEAVE_S;
  }

  function relabel(pad: MenuPad): void {
    const onPad = pad.device === 'pad';
    const { labels } = pad;
    keys.replaceChildren(
      keyPicture(onPad ? labels.leftShoulder : 'Q'),
      icon('person', 22),
      keyPicture(onPad ? labels.rightShoulder : 'E'),
    );
  }

  function drawPeople(): void {
    for (const [id, { button }] of people) {
      if (run.waiting.some(({ ticket }) => ticket.id === id)) continue;
      button.remove();
      people.delete(id);
    }
    for (const customer of run.waiting) {
      const { id, from: name } = customer.ticket;
      let who = people.get(id);
      if (who === undefined) {
        const button = el('button', 'gfc-who');
        button.type = 'button';
        const mood = el('small', 'gfc-sr');
        const track = el('span', 'gfc-mood');
        const level = el('i');
        track.append(level);
        button.append(el('b', '', name), mood, track);
        button.addEventListener('click', () => {
          if (!isOver && run.look(id)) refresh();
        });
        lineUp.insertBefore(button, coming);
        who = { button, mood, bar: level };
        people.set(id, who);
      }
      const mood = moodOf(customer.patience);
      if (who.button.dataset['mood'] !== mood) {
        who.button.dataset['mood'] = mood;
        who.mood.textContent = MOODS[mood];
      }
      who.bar.style.transform = `scaleX(${customer.patience.toFixed(3)})`;
      const current = String(customer === run.open);
      if (who.button.getAttribute('aria-current') !== current) {
        who.button.setAttribute('aria-current', current);
      }
    }
    setText(comingCount, String(run.coming));
    setText(
      comingSaid,
      run.coming === 0 ? 'Nobody else today' : `${String(run.coming)} more to come`,
    );
  }

  function drawTalk(): void {
    const { open, reply } = run;
    const tries = open?.tried.size ?? 0;
    if (open === shownCustomer && reply === shownReply && tries === shownTries) return;
    const isNew = open !== shownCustomer;
    shownCustomer = open;
    shownReply = reply;
    shownTries = tries;
    if (open === null) return;
    settleS = SETTLE_S;
    from.textContent = open.ticket.from;
    const question = el('p', 'gfc-bubble', open.ticket.text);
    if (reply !== null) {
      const mine = el('p', 'gfc-bubble', reply.said);
      mine.dataset['mine'] = '';
      const back = el('p', 'gfc-bubble', reply.text);
      back.dataset['tone'] = reply.tone;
      words.replaceChildren(question, mine, back);
      const go = el('button', 'gfc-do', reply.tone === 'wrong' ? 'Try again' : 'Next');
      go.type = 'button';
      go.addEventListener('click', next);
      answers.replaceChildren(go);
      live.textContent = `${open.ticket.from}: ${reply.text}`;
      frame.pad.focus(go);
      return;
    }
    words.replaceChildren(question);
    if (isNew) live.textContent = `${open.ticket.from}: ${open.ticket.text}`;
    const buttons = open.answers.map((one, index) => {
      const button = el('button', 'gfc-answer');
      button.type = 'button';
      button.append(el('span', 'gfp-key', String(index + 1)), el('span', '', one.say));
      if (open.tried.has(one)) button.setAttribute('aria-disabled', 'true');
      button.addEventListener('click', () => {
        answer(index);
      });
      return button;
    });
    answers.replaceChildren(...buttons);
    frame.pad.focus(buttons.find((button) => button.getAttribute('aria-disabled') !== 'true'));
  }

  function sound(event: SupportEvent): void {
    if (event.kind === 'arrived') {
      mixer.play('placeItem', { rate: 1.5, gain: 0.35 });
    } else if (event.kind === 'left') {
      const { ticket } = run.open ?? {};
      say(`${event.from} gave up waiting.`);
      // Whoever is up instead has just been read out, and that would be cut off by this.
      if (ticket !== undefined) live.textContent += ` ${ticket.from}: ${ticket.text}`;
      mixer.play('trashHit1', { gain: 0.5 });
      haptics.play('menuConfirm');
    } else if (event.tone === 'wrong') {
      if (!mixer.cue('laptopWrong')) mixer.play('impact1', { rate: 0.8, gain: 0.5 });
      haptics.play('menuConfirm');
    } else {
      mixer.cue('key');
      mixer.play('placeItem', { rate: Math.min(1.7, 1.05 + run.streak * 0.08), gain: 0.7 });
      haptics.play('slotTick');
    }
  }

  function refresh(): void {
    drawPeople();
    drawTalk();
    run.takeEvents().forEach(sound);
    setText(clock, formatClock(run.leftS));
    clock.className = run.leftS < HURRY_S ? 'gfc-hurry' : '';
    setText(streak, run.streak > 1 ? `${String(run.streak)} in a row` : '');
    if (run.result === null || isOver) return;
    if (!mixer.cue('shipped')) mixer.doorChime();
    finish(run.result);
  }

  relabel(frame.pad);
  refresh();

  return {
    update(deltaS): void {
      if (isOver) return;
      settleS -= deltaS;
      leavingS = Math.max(0, leavingS - deltaS);
      if (statusS > 0) {
        statusS -= deltaS;
        if (statusS <= 0) status.textContent = '';
      }
      run.step(deltaS);
      refresh();
    },
    dispose(): void {
      frame.dispose();
    },
  };
}
