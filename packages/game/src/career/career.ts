/**
 * A career that can be played: the state, the rules around it and the storage under it, behind
 * the one interface the engine asks (`CareerDirector`) and the few things the shell needs.
 *
 * Every change goes through `commit`, so whatever happened is saved, counted and told before
 * anybody can look at it.
 */

import type {
  CareerDirector,
  CareerPage,
  CareerPerson,
  OfficeState,
  WorkJob,
} from '@upstart/engine';
import {
  tradeOf,
  type CompanyCatalogue,
  type CompanyRecord,
  type CompanyTrade,
} from '@upstart/shared';

import { DAY_SPENT } from './calendar.js';
import { careerCard } from './card.js';
import { CAST, frontOf, isPersonaKey, OFFICE_CAST, type PersonaKey } from './cast.js';
import { pick, roll } from './chance.js';
import { BED_FACTS, moveUpDollars, betterBed, payDebt } from './economy.js';
import { COLIN_CAME } from './flags.js';
import { FOUNDER, type FounderStage } from './founder.js';
import {
  deskTalk,
  doorOf,
  isTurnedDown,
  openingsFor,
  wantsInterview,
  type DeskTalk,
} from './hiring.js';
import { TRADE_ASKS } from './invites.js';
import { newlyOpen, noWorkAt, settleShift, shiftAt, tradeAt, type WorkBook } from './jobs.js';
import { isLab, ROLE_IDS, type RoleId } from './ladder.js';
import {
  ANSWER,
  MOVE_UP,
  moveBlocked,
  PAY_ALL,
  PAY_SOME,
  PAY_SOME_DOLLARS,
  phonePages,
  PRACTISE,
  practiceBlocked,
  type PhoneContext,
  withDisclaimer,
} from './phone.js';
import { changed } from './reputation.js';
import {
  freeWorkStorage,
  loadCareer,
  summaryOf,
  writeCareer,
  type CareerStorage,
  type CareerSummary,
} from './save.js';
import {
  deliverMessages,
  openScenes,
  personOf,
  playScene,
  replyBlocked,
  replyLabel,
  type Scene,
} from './scenes.js';
import { learned, PRACTICE_POINTS, skillChanges } from './skills.js';
import {
  hasFlag,
  newCareer,
  spendSlot,
  withMessage,
  withMoney,
  withNotice,
  type CareerState,
} from './state.js';
import { startupOffers } from './startups.js';
import { DOOR_CODE, STORY } from './story.js';
import { GIVEN_BACK, sleepOn, sleepPromptOf } from './week.js';
import {
  courierShifts,
  labCourierShifts,
  labReviewShifts,
  labSupportShifts,
  reviewShifts,
  supportShifts,
} from './work/index.js';
import type { TradeText } from './work/trade-text.js';
import { createWorld, type World } from './world.js';

export interface CareerOptions {
  /** Where it is kept. `null` when the browser has none: it is then played from memory. */
  readonly storage: CareerStorage | null;
  readonly catalogue: CompanyCatalogue;
  /** For a new career only; one that is loaded brings its own. Any whole number. */
  readonly seed?: number;
  /** The story, the founder stage and the work, for a test that needs its own. */
  readonly scenes?: readonly Scene[];
  readonly founder?: FounderStage;
  readonly work?: WorkBook;
  /**
   * Fetches what one trade has to say and to do. Asked for when the player walks into a company of
   * it or works at one, and never before. Without it, or when it fails, everybody has the ordinary
   * work, and the next visit tries again.
   */
  readonly tradeText?: (trade: CompanyTrade) => Promise<TradeText>;
  /**
   * Work in Free Roam: the same companies, jobs, pay and locks, kept under a name of its own,
   * without days, rent, a story or a company to start.
   */
  readonly freeWork?: boolean;
  /**
   * Whether it is between midnight and the morning, for work in Free Roam, which has a clock.
   * A career has none: its night is what comes after the evening.
   */
  readonly isNight?: () => boolean;
  /** Writes nothing until {@link Career.keep}: a load can still be cancelled, or fail. */
  readonly held?: boolean;
}

export interface Career extends CareerDirector {
  /** The player is in. Whatever was held back is written, and everything after it. */
  keep(): void;
  /** For the menu. */
  summary(): CareerSummary;
  /** Everything from the first morning, with other luck. The old career is gone. */
  startOver(): void;
  /** Called after every change. Returns the way to stop listening. */
  watch(listener: () => void): () => void;
}

const NO_FOUNDER: FounderStage = Object.freeze({
  scenes: Object.freeze([]),
  offer: () => null,
  page: () => null,
  ask: () => null,
  act: () => null,
  endDay: same,
  endWeek: same,
});

const WORK: WorkBook = Object.freeze({
  lab: { review: labReviewShifts, support: labSupportShifts, courier: labCourierShifts },
  review: reviewShifts,
  support: supportShifts,
  courier: courierShifts,
});

const PRINTING = "Today's work is still coming off the printer. One moment.";
const NOTICE = 'notice:';
const SCENE_PAGE = 'page:';
const MEMORY_ONLY = 'memory-only';
/** Beside a door: far enough out for somebody to walk past, and not in the way of it. */
const DOOR_OUT_M = 2.4;
const DOOR_ASIDE_M = 1.8;

/** What people say who have nothing in particular to say. */
const CHAT: Readonly<Partial<Record<PersonaKey, readonly string[]>>> = Object.freeze({
  desmond: [
    'I have the keys. All of them. Nobody knows what half of them open.',
    'Took a piano up four floors once. Wrong piano.',
    "Hills are fine. It's the flat bits I don't trust.",
  ],
  colin: [
    'Somebody asked if we are a robot. I said no. They said that is what one would say.',
    'This is my second coffee. It has been my second coffee since eight.',
    'I have a template for "sorry". It has a blank in it. That is the sorry part.',
  ],
  ines: [
    'I am only here until the project is done. That was in spring.',
    'Priya finishes things. I find out what they were.',
  ],
});

/** A first job, and what the company says that offers it. */
const INVITES: Readonly<Record<RoleId, string>> = Object.freeze({
  errands: 'There is always something to carry here. Come by.',
  support: 'I hear you turn up. We could use somebody for the mail. $130 a shift.',
  trial: 'I hear you turn up. We have small changes that nobody has read. $130 a shift.',
  junior: 'You read code like somebody who has been hurt by it. Come in for an interview.',
  senior: 'Your name came up. Twice, and both times nicely. We need a senior builder.',
  lead: 'We need somebody to lead. I asked around, and it kept being you.',
});

/** Nobody in a lab has seen the player's code. They have heard about the hands. */
const LAB_INVITES: Readonly<Record<RoleId, string>> = Object.freeze({
  ...INVITES,
  errands: 'The ice is here and nobody to carry it. Come by before it is gone.',
  support: 'I hear you turn up. The lab desk needs that more than it needs a degree. $130 a shift.',
  trial: 'I hear that nothing you carry gets shaken. We have a bench for people like that.',
  junior:
    'You read to the last line before you start. Come in for an interview. Wear closed shoes.',
  senior: 'Your name came up. Twice, and both times nicely. We need a scientist.',
});

const PRACTICE: readonly string[] = Object.freeze([
  'You wrote a program that sorts your receipts. There are four receipts.',
  'It did not work, and then it did, and you know why. That is the good kind.',
  'You deleted more than you wrote. It is faster now.',
  'You read somebody else’s code until it stopped looking like weather.',
]);

export function createCareer(options: CareerOptions): Career {
  const { catalogue, seed = 1, freeWork = false, held = false, tradeText } = options;
  const { scenes: story = freeWork ? [DOOR_CODE] : STORY } = options;
  const { founder = freeWork ? NO_FOUNDER : FOUNDER, isNight = () => false } = options;
  const storage = freeWork && options.storage ? freeWorkStorage(options.storage) : options.storage;
  const world = createWorld(catalogue);
  const scenes = [...story, ...founder.scenes];
  const listeners = new Set<() => void>();
  let revision = 0;
  /** `null` while it is on its way. */
  const texts = new Map<CompanyTrade, TradeText | null>();
  const book: WorkBook = {
    ...(options.work ?? WORK),
    trade: (company) => texts.get(tradeOf(company)) ?? null,
  };
  /** What was said at the front desks and after work since the page was opened, and in which order. */
  const said = new Map<string, number>();
  let talks = 0;
  /** What the last talk changed, for the card. */
  let lately: string | null = null;
  let playing: WorkJob | null = null;
  let wasNight = freeWork && isNight();
  /** `told` once the player knows that nothing is kept. */
  // Free Roam's wallet says nothing about it either, and there is little to lose.
  let memoryOnly: 'no' | 'say' | 'told' = freeWork ? 'told' : 'no';

  const loaded = loadCareer(storage);
  let isHeld = held;
  // One that could be neither read nor moved is still there, and is not written over.
  const isStuck = loaded.found === 'stuck';
  let state = loaded.state ?? newCareer(Math.trunc(seed), freeWork);
  if (isStuck) {
    state = withNotice(state, {
      title: 'Nothing is being saved',
      lines: [
        'The saved game could not be read, and there was no room to put it aside.',
        'It was left alone. This one lasts until the tab closes.',
      ],
    });
  }
  if (loaded.found === 'broken') {
    state = withNotice(state, {
      title: 'A new start',
      lines: [
        freeWork
          ? 'What you had worked up to could not be read. You start again from errands.'
          : 'Your saved story could not be read, so this is a new one.',
        'The old one was put aside in this browser, not deleted.',
      ],
    });
  }
  commit(moveOut(state, world, catalogue));

  function commit(next: CareerState): void {
    state = deliverMessages(next, world, scenes);
    revision += 1;
    write();
    for (const listener of listeners) listener();
  }

  function write(): void {
    if (isHeld || isStuck) return;
    if (!writeCareer(storage, state) && memoryOnly === 'no') memoryOnly = 'say';
  }

  function fetchText(company: CompanyRecord): void {
    const trade = tradeOf(company);
    if (!tradeText || isLab(company) || texts.has(trade)) return;
    texts.set(trade, null);
    void tradeText(trade)
      .then(
        (text) => texts.set(trade, text),
        () => texts.delete(trade),
      )
      .then(() => {
        // Everybody in the office has something else to say now.
        revision += 1;
      });
  }
  function fetchTexts(): void {
    for (const id of Object.keys(state.jobs)) {
      const company = world.company(id);
      if (company) fetchText(company);
    }
  }

  const deskAt = (company: CompanyRecord): DeskTalk =>
    deskTalk(byNow(), company, world.nameOf, {
      trade: tradeAt(book, company),
      job: shiftAt(byNow(), world, book, company),
      said,
    });

  /** The clock may have struck since anybody last asked. */
  function clocked(): number {
    if (freeWork && isNight() !== wasNight) {
      wasNight = !wasNight;
      revision += 1;
    }
    return revision;
  }
  /** What the hours are read from. Free Roam's one day is spent for as long as it is night. */
  const byNow = (): CareerState =>
    clocked() >= 0 && wasNight ? { ...state, slot: DAY_SPENT } : state;

  const context = (): PhoneContext => ({ state: byNow(), world, book, scenes, founder });
  // The card and the phone are asked for every frame and change with the revision only.
  const cardNow = sinceChange(() => careerCard(context(), lately));
  const phoneNow = sinceChange(() => phonePages(context()));
  const startupsNow = sinceChange(() => startupOffers(state, world));

  function sinceChange<T>(make: () => T): () => T {
    let kept: { readonly at: number; readonly value: T } | null = null;
    return () => {
      const at = clocked();
      if (kept?.at !== at) kept = { at, value: make() };
      return kept.value;
    };
  }

  /** Who has a scene to play here, as people. */
  function sceneAt(scene: Scene, place: CareerPerson['place']): CareerPerson {
    const { id, name, role } = personOf(scene);
    return {
      id,
      name,
      role,
      place,
      says: scene.lines,
      replies: (scene.replies ?? []).map((reply) => ({
        say: replyLabel(state, reply),
        answer:
          replyBlocked(state, reply) === null ? reply.answer : [replyBlocked(state, reply) ?? ''],
      })),
      talkId: `scene:${scene.id}`,
    };
  }

  /** The company a scene is at, or the invented one that stands in for it. */
  const placeOf = (companyId: string): CompanyRecord | null =>
    world.company(companyId) ?? world.standIn();

  function peopleAt(company: CompanyRecord): readonly CareerPerson[] {
    const people: CareerPerson[] = [];
    for (const scene of openScenes(state, scenes)) {
      const { where } = scene;
      if (where.at !== 'company' || placeOf(where.companyId)?.id !== company.id) continue;
      // One thing at a time: whoever has two scenes open plays the first.
      if (people.some(({ id }) => id === personOf(scene).id)) continue;
      people.push(sceneAt(scene, where.place));
    }
    const front = frontOf(company);
    if (!people.some(({ id }) => id === front.id)) {
      const { id, says, replies } = deskAt(company);
      people.push({
        id: front.id,
        name: front.name,
        role: front.role,
        place: 'reception',
        says,
        replies: replies.map(({ say, answer }) => ({ say, answer })),
        talkId: id,
      });
    }
    const desk = OFFICE_CAST[company.id]?.desk;
    const line = desk && pick(CHAT[desk] ?? [], state.seed, 'chat', desk, state.day, state.slot);
    // Not at his old desk once he works for the player.
    const hasLeft = desk === 'colin' && hasFlag(state, COLIN_CAME);
    if (desk && !hasLeft && line !== undefined && !people.some(({ id }) => id === CAST[desk].id)) {
      people.push({
        ...CAST[desk],
        place: 'desk',
        says: [line],
        replies: [],
        talkId: `chat:${desk}`,
      });
    }
    return people;
  }

  function standingAt(company: CompanyRecord): NonNullable<OfficeState['standing']> {
    if (Object.hasOwn(state.jobs, company.id)) return 'works';
    if (isTurnedDown(state, company.id)) return 'turned-down';
    return Object.hasOwn(state.people, frontOf(company).key) ? 'known' : 'new';
  }

  /** The desk asks for it every frame that somebody stands at it. */
  let lastOffice: { readonly at: number; readonly id: string; readonly is: OfficeState } | null =
    null;
  function office(companyId: string): OfficeState {
    const at = clocked();
    if (lastOffice?.at !== at || lastOffice.id !== companyId) {
      lastOffice = { at, id: companyId, is: officeNow(companyId) };
    }
    return lastOffice.is;
  }

  function officeNow(companyId: string): OfficeState {
    const company = world.company(companyId);
    if (!company) return { people: [], work: null, noWork: 'There is nobody here.' };
    const isPrinting = !isLab(company) && texts.get(tradeOf(company)) === null;
    return {
      people: peopleAt(company),
      work: isPrinting ? null : shiftAt(byNow(), world, book, company),
      noWork: noWorkAt(byNow(), company) ?? (isPrinting ? PRINTING : 'The desk is empty today.'),
      standing: standingAt(company),
    };
  }

  function play(sceneId: string, choice: number | null): boolean {
    const scene = openScenes(state, scenes).find(({ id }) => id === sceneId);
    const played = scene && playScene(state, world, scene, choice);
    if (!scene || !played) return false;
    lately = played.changes.length > 0 ? `${played.changes.join('. ')}.` : null;
    let next = played.state;
    const answer = choice === null ? undefined : scene.replies?.[choice]?.answer;
    // On a page there is nobody to say the answer, so it gets a page as well.
    if (scene.where.at === 'page' && answer && answer.length > 0) {
      next = withNotice(next, { title: scene.where.title, lines: answer });
    }
    commit(next);
    return true;
  }

  function heard(talkId: string, choice: number | null): void {
    const [kind = '', id = ''] = talkId.split(':');
    if (kind === 'scene') {
      play(id, choice);
      return;
    }
    if (kind === 'chat') {
      // Worth a little the first time: they know the player's name now.
      if (isPersonaKey(id) && state.people[id] === undefined) {
        lately = `${CAST[id].name} knows your name now.`;
        commit({ ...state, people: changed(state.people, id, 1) });
      }
      return;
    }
    const company = world.company(id);
    if (!company) return;
    const talk = deskAt(company);
    const reply = choice === null ? undefined : talk.replies[choice];
    if (talk.id !== talkId || (talk.replies.length > 0 && !reply)) return;
    talks += 1;
    for (const line of [...talk.says, ...(reply?.answer ?? [])]) said.set(line, talks);
    const { key } = frontOf(company);
    const known = Object.hasOwn(state.people, key) ? state : withPerson(state, key);
    const next = reply ? reply.then(known) : known;
    lately = null;
    if (Object.hasOwn(next.jobs, id)) fetchText(company);
    // Even when nothing came of it: the card may still show what the last talk changed.
    commit(next);
  }

  function shiftById(shiftId: string): WorkJob | null {
    for (const id of Object.keys(state.jobs)) {
      if (!shiftId.startsWith(`${state.shifts + 1}-${id}-`)) continue;
      const company = world.company(id);
      const job = company && shiftAt(byNow(), world, book, company);
      if (job?.shiftId === shiftId) return job;
    }
    return null;
  }

  function page(): CareerPage | null {
    if (memoryOnly === 'say') {
      return {
        id: MEMORY_ONLY,
        title: 'Nothing is being saved',
        lines: [
          'This browser does not let the game keep anything.',
          'You can play on. When this tab closes, this story is over.',
        ],
        choices: [{ id: `${NOTICE}${MEMORY_ONLY}`, label: 'Play on', blocked: null }],
      };
    }
    const [notice] = state.notices;
    if (notice) {
      const { id, title, lines, button } = notice;
      return {
        id,
        title,
        lines,
        choices: [{ id: `${NOTICE}${id}`, label: button, blocked: null }],
      };
    }
    for (const scene of openScenes(state, scenes)) {
      if (scene.where.at !== 'page') continue;
      const replies = scene.replies ?? [];
      return {
        id: scene.id,
        title: scene.where.title,
        lines: scene.lines,
        choices:
          replies.length === 0
            ? [{ id: `${SCENE_PAGE}${scene.id}:`, label: 'Go on', blocked: null }]
            : replies.map((reply, index) => ({
                id: `${SCENE_PAGE}${scene.id}:${index}`,
                label: replyLabel(state, reply),
                blocked: replyBlocked(state, reply),
              })),
      };
    }
    return founder.ask(state, world);
  }

  function closeNotice(id: string): void {
    if (id === MEMORY_ONLY) {
      memoryOnly = 'told';
      commit(state);
    } else if (state.notices.some((notice) => notice.id === id)) {
      commit({ ...state, notices: state.notices.filter((notice) => notice.id !== id) });
    }
  }

  function practise(): void {
    if (practiceBlocked(state) !== null) return;
    const points = PRACTICE_POINTS * BED_FACTS[state.bed].practice;
    const skills = learned(state.skills, 'builder', points);
    const line = pick(PRACTICE, state.seed, 'practice', state.day, state.slot) ?? '';
    commit(
      withNotice(spendSlot({ ...state, skills }), {
        title: 'Practice',
        lines: [line, ...skillChanges(state.skills, skills)],
      }),
    );
  }

  function pay(dollars: number): void {
    const { paid, owed } = payDebt(state, dollars);
    if (paid > 0) commit({ ...withMoney(state, -paid, 'Paid back to the house'), owed });
  }

  function moveUp(): void {
    const bed = betterBed(state.bed);
    if (!bed || moveBlocked(state) !== null) return;
    const text = `Moved to ${BED_FACTS[bed].name}`;
    commit({ ...withMoney(state, -moveUpDollars(state.bed), text), bed });
  }

  function act(actionId: string): void {
    if (actionId.startsWith(NOTICE)) return closeNotice(actionId.slice(NOTICE.length));
    for (const prefix of [SCENE_PAGE, ANSWER]) {
      if (!actionId.startsWith(prefix)) continue;
      const [scene = '', choice = ''] = actionId.slice(prefix.length).split(':');
      play(scene, choice === '' ? null : Number(choice));
      return;
    }
    if (actionId === PRACTISE) return practise();
    if (actionId === PAY_SOME) return pay(PAY_SOME_DOLLARS);
    // Its button is blocked until there is enough for all of it.
    if (actionId === PAY_ALL) return state.dollars >= state.owed ? pay(state.owed) : undefined;
    if (actionId === MOVE_UP) return moveUp();
    const next = founder.act(state, world, actionId);
    if (next) commit(next);
  }

  return {
    get revision() {
      return clocked();
    },
    get dollars() {
      return state.dollars;
    },
    card: cardNow,
    door(companyId) {
      const company = world.company(companyId);
      return company
        ? doorOf(state, company, world.nameOf)
        : { open: false, missing: ['Nobody by that name is here any more.'] };
    },
    office,
    outdoors() {
      const taken = new Map<string, number>();
      return openScenes(state, scenes).flatMap((scene) => {
        const { where } = scene;
        const person = sceneAt(scene, 'desk');
        if (where.at === 'spot') {
          return [{ ...person, x: where.x, z: where.z, headingRad: where.headingRad }];
        }
        if (where.at !== 'door') return [];
        const company = placeOf(where.companyId);
        const door = company && world.doorOf(company);
        if (!company || !door) return [];
        // Left of the door, then right of it, then further out: nobody inside anybody else.
        const count = taken.get(company.buildingId) ?? 0;
        taken.set(company.buildingId, count + 1);
        const aside = DOOR_ASIDE_M * (count % 2 === 0 ? 1 : -1);
        const out = DOOR_OUT_M + Math.floor(count / 2) * DOOR_ASIDE_M;
        const [sin, cos] = [Math.sin(door.headingRad), Math.cos(door.headingRad)];
        return [
          {
            ...person,
            x: door.x + sin * out + cos * aside,
            z: door.z + cos * out - sin * aside,
            headingRad: door.headingRad,
          },
        ];
      });
    },
    heard,
    visited(companyId) {
      const company = world.company(companyId);
      if (company) fetchText(company);
      if (!company || state.visited.includes(companyId)) return;
      commit({ ...state, visited: [...state.visited, companyId] });
    },
    begin(shiftId) {
      playing = shiftById(shiftId);
    },
    finish(result) {
      const job = playing?.shiftId === result.shiftId ? playing : shiftById(result.shiftId);
      playing = null;
      if (!job) return { paidDollars: 0, says: 'That shift is already settled.', changes: [] };
      const before = state;
      const company = world.company(job.companyId);
      const trade = company && tradeAt(book, company);
      const {
        state: after,
        feedback,
        said: line,
      } = settleShift(state, world, job, result, trade, said);
      talks += 1;
      said.set(line, talks);
      lately = null;
      commit(withInvites(before, after, world));
      return feedback;
    },
    moved(dollars, text, isRefund = false) {
      const next = withMoney(state, dollars, isRefund ? GIVEN_BACK : text, true);
      if (next !== state) commit(next);
    },
    bed: () => BED_FACTS[state.bed].looks,
    phone: phoneNow,
    startups: startupsNow,
    act,
    read(rowId) {
      const message = state.messages.find(({ id }) => id === rowId);
      if (!message || message.read) return;
      commit({
        ...state,
        messages: state.messages.map((one) => (one === message ? { ...one, read: true } : one)),
      });
    },
    page,
    isNight: () => byNow().slot >= DAY_SPENT,
    sleep(isInCell) {
      lately = null;
      playing = null;
      commit(sleepOn(state, world, founder, isInCell));
    },
    sleepPrompt: () => sleepPromptOf(state),
    summary: () => summaryOf(state),
    keep() {
      isHeld = false;
      write();
      fetchTexts();
    },
    startOver() {
      lately = null;
      playing = null;
      commit(
        newCareer(Math.floor(roll(state.seed, 'again', state.day, state.sent) * 2 ** 31), freeWork),
      );
    },
    watch(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function same(state: CareerState): CareerState {
  return state;
}

function withPerson(state: CareerState, key: string): CareerState {
  return { ...state, people: { ...state.people, [key]: 0 } };
}

/** Whoever hires for what has just opened writes to say so. */
function withInvites(before: CareerState, after: CareerState, world: World): CareerState {
  const opened = new Set(newlyOpen(before, after));
  for (const role of ROLE_IDS) {
    if (wantsInterview(after, role, world.nameOf) && !wantsInterview(before, role, world.nameOf)) {
      opened.add(role);
    }
  }
  let next = after;
  for (const role of opened) {
    const openings = openingsFor(after, world, role);
    const from =
      openings.find(({ company }) => !Object.hasOwn(after.jobs, company.id)) ?? openings[0];
    if (!from) continue;
    const { company } = from;
    next = withMessage(next, {
      from: `${frontOf(company).name}, ${company.name}`,
      text: withDisclaimer(
        isLab(company) ? LAB_INVITES[role] : `${TRADE_ASKS[tradeOf(company)]} ${INVITES[role]}`,
        company,
      ),
      to: company.id,
    });
  }
  return next;
}

/** A company that left the map takes nobody's job with it: an invented one takes it over. */
function moveOut(state: CareerState, world: World, catalogue: CompanyCatalogue): CareerState {
  const gone = Object.entries(state.jobs).filter(([id]) => !world.company(id));
  const interview = state.interview && world.company(state.interview.companyId);
  let next: CareerState = interview ? state : { ...state, interview: null };
  for (const [id, role] of gone) {
    const { [id]: _, ...jobs } = next.jobs;
    const to = world.standIn(role);
    const current = to ? jobs[to.id] : undefined;
    const better =
      current !== undefined && ROLE_IDS.indexOf(current) > ROLE_IDS.indexOf(role) ? current : role;
    const name = catalogue.companies.find((company) => company.id === id)?.name ?? 'Your employer';
    next = withNotice(
      { ...next, jobs: to ? { ...jobs, [to.id]: better } : jobs },
      {
        title: 'A change of address',
        lines: [
          `${name} is no longer on this map.`,
          to
            ? `Your job moved to ${to.name}. Same work, same pay.`
            : 'Somebody else will need the same work done.',
        ],
      },
    );
  }
  return next;
}
