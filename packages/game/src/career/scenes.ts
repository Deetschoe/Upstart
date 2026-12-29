/**
 * The story as data, and the small machine that plays it.
 *
 * A scene is one person with something to say: who, where, from when on, the lines, what can be
 * answered, and what comes of it. This file knows nothing about anybody in the story. Scenes are
 * written in `story.ts` and `founder.ts`; {@link sceneProblems} reads them for mistakes, and a
 * test keeps it at none.
 *
 * Rules of the machine:
 *
 *   - A scene happens once. It can happen as soon as `when` is met and stays until it was heard.
 *   - A scene with `follows` waits until another one names it in `next`. Being named there opens a
 *     scene again even if it is over, so one can name itself to be asked another day.
 *   - What takes part of the day says so on the button, in words this file adds itself.
 *   - Whoever listens to somebody with replies and walks away has not heard them out.
 */

import type { CareerPerson } from '@upstart/engine';

import { nudged, type Nudge } from './business.js';
import { DAY_SPENT, slotOf } from './calendar.js';
import { CAST, isPersonaKey, type Persona, type PersonaKey } from './cast.js';
import { ROLES, type RoleId } from './ladder.js';
import { isMet, money, type Need } from './needs.js';
import { changed, LOWEST_REPUTATION, HIGHEST_REPUTATION } from './reputation.js';
import { learned, skillChanges, SKILLS, type Skill } from './skills.js';
import {
  spendSlot,
  withFlag,
  withMessage,
  withMoney,
  withNotice,
  type CareerState,
} from './state.js';
import type { World } from './world.js';

export type SceneWhere =
  | {
      readonly at: 'company';
      readonly companyId: string;
      readonly place: CareerPerson['place'];
    }
  /** On the pavement beside a company's door. */
  | { readonly at: 'door'; readonly companyId: string }
  /** Anywhere outdoors, in local metres. */
  | { readonly at: 'spot'; readonly x: number; readonly z: number; readonly headingRad: number }
  /** A message on the phone. Replies are buttons under it. */
  | { readonly at: 'phone'; readonly to?: string }
  /** A page over the game. Without replies it has one button. */
  | { readonly at: 'page'; readonly title: string };

/** What comes of it. Everything is optional, and everything that shows is said afterwards. */
export interface Effects {
  readonly dollars?: number;
  /** For the bank page: "Lunch with Ines". */
  readonly dollarsFor?: string;
  /** Points, not levels. */
  readonly skills?: Readonly<Partial<Record<Skill, number>>>;
  readonly people?: Readonly<Record<string, number>>;
  readonly companies?: Readonly<Record<string, number>>;
  /** What the house thinks. */
  readonly home?: number;
  readonly flags?: readonly string[];
  readonly clear?: readonly string[];
  /** Morning, afternoon or evening is gone afterwards. Only a reply may do this. */
  readonly takesSlot?: boolean;
  readonly hire?: { readonly companyId: string; readonly role: RoleId };
  /** Loses the job there. */
  readonly leave?: string;
  /** Hands in every badge there is. */
  readonly leaveAll?: boolean;
  /** For the player's own company. Nothing happens without one. */
  readonly business?: Nudge;
  readonly message?: { readonly who: PersonaKey; readonly text: string; readonly to?: string };
  readonly page?: { readonly title: string; readonly lines: readonly string[] };
  /** Scenes that may begin from now on, in so many days. */
  readonly next?: readonly { readonly scene: string; readonly inDays: number }[];
}

export interface SceneReply {
  readonly say: string;
  readonly answer: readonly string[];
  readonly effects?: Effects;
}

export interface Scene {
  /** Stable for good: saves remember it. */
  readonly id: string;
  readonly who: PersonaKey;
  readonly where: SceneWhere;
  readonly when: Need;
  readonly follows?: boolean;
  readonly lines: readonly string[];
  /** None, or two to four. */
  readonly replies?: readonly SceneReply[];
  /** Whatever is answered. */
  readonly effects?: Effects;
  /** For the card at the top left while it waits: "Ines is still at Friday Leftovers. See her." */
  readonly goal?: string;
  /** The same in as few words as will do: "Ines, at Friday Leftovers". */
  readonly goalShort?: string;
}

export interface Played {
  readonly state: CareerState;
  /** "Ines thinks better of you", "Builder 1 → 2". */
  readonly changes: readonly string[];
}

export const personOf = (scene: Scene): Persona => CAST[scene.who];

/** Everything that can happen right now, in the order it was written. */
export function openScenes(state: CareerState, scenes: readonly Scene[]): readonly Scene[] {
  return scenes.filter((scene) => {
    if (state.scenes[scene.id] !== undefined) return false;
    // The phone waits for an answer until there is time for it. Nobody else stands about at night.
    if (scene.where.at !== 'phone' && takesSlot(scene) && state.slot >= DAY_SPENT) return false;
    const from = state.coming[scene.id];
    if (from === undefined ? scene.follows === true : state.day < from) return false;
    return isMet(state, scene.when);
  });
}

function takesSlot(scene: Scene): boolean {
  return (scene.replies ?? []).some(({ effects }) => effects?.takesSlot === true);
}

/** What the button says, with what it costs. */
export function replyLabel(state: CareerState, reply: SceneReply): string {
  const slot = slotOf(state.slot);
  return reply.effects?.takesSlot && slot ? `${reply.say} (takes the ${slot})` : reply.say;
}

/** Why a reply cannot be given now, or `null`. */
export function replyBlocked(state: CareerState, reply: SceneReply): string | null {
  if (reply.effects?.takesSlot && state.slot >= DAY_SPENT) {
    return 'The day is used up. Sleep first.';
  }
  const cost = -(reply.effects?.dollars ?? 0);
  return cost > state.dollars ? `Costs ${money(cost)}. You have ${money(state.dollars)}.` : null;
}

/** Plays a scene to its end. `null`, and nothing changed, when that answer cannot be given. */
export function playScene(
  state: CareerState,
  world: World,
  scene: Scene,
  choice: number | null,
): Played | null {
  if (state.scenes[scene.id] !== undefined) return null;
  const replies = scene.replies ?? [];
  const reply = choice === null ? undefined : replies[choice];
  if (replies.length > 0 && !reply) return null;
  if (reply && replyBlocked(state, reply) !== null) return null;
  const { [scene.id]: _, ...coming } = state.coming;
  let next: CareerState = {
    ...state,
    coming,
    scenes: { ...state.scenes, [scene.id]: state.day },
    messages: state.messages.map((message) =>
      message.scene === scene.id && message.answer === null
        ? { ...message, answer: choice, read: true }
        : message,
    ),
  };
  const changes: string[] = [];
  for (const effects of [scene.effects, reply?.effects]) {
    if (!effects) continue;
    const played = applyEffects(next, world, effects);
    next = played.state;
    changes.push(...played.changes);
  }
  return { state: next, changes };
}

export function applyEffects(state: CareerState, world: World, effects: Effects): Played {
  let next = state;
  const changes: string[] = [];
  if (effects.dollars) {
    next = withMoney(next, effects.dollars, effects.dollarsFor ?? 'Something small');
  }
  for (const skill of SKILLS) {
    const points = effects.skills?.[skill];
    if (points) next = { ...next, skills: learned(next.skills, skill, points) };
  }
  changes.push(...skillChanges(state.skills, next.skills));
  for (const [id, by] of Object.entries(effects.people ?? {})) {
    next = { ...next, people: changed(next.people, id, by) };
    changes.push(`${world.nameOf(id)} thinks ${by > 0 ? 'better' : 'less'} of you`);
  }
  for (const [id, by] of Object.entries(effects.companies ?? {})) {
    next = { ...next, companies: changed(next.companies, id, by) };
    changes.push(`${world.nameOf(id)} trusts you ${by > 0 ? 'more' : 'less'}`);
  }
  if (effects.home) {
    const home = next.home + effects.home;
    next = { ...next, home: Math.min(HIGHEST_REPUTATION, Math.max(LOWEST_REPUTATION, home)) };
  }
  for (const flag of effects.flags ?? []) next = withFlag(next, flag);
  const { clear, hire, leave, message, page, business } = effects;
  if (clear) next = { ...next, flags: next.flags.filter((flag) => !clear.includes(flag)) };
  if (hire) {
    const company = world.company(hire.companyId) ?? world.standIn(hire.role);
    const now = company && next.jobs[company.id];
    // An offer made to a beginner does not take anything away from somebody who got there alone.
    if (company && (!now || ROLES[now].level < ROLES[hire.role].level)) {
      next = { ...next, jobs: { ...next.jobs, [company.id]: hire.role } };
    }
  }
  if (leave !== undefined) {
    const { [leave]: _, ...jobs } = next.jobs;
    next = { ...next, jobs };
  }
  if (effects.leaveAll) next = { ...next, jobs: {} };
  if (business && next.founded) {
    const { founded, words } = nudged(next.founded, business);
    next = { ...next, founded };
    changes.push(...words);
  }
  if (message) {
    next = withMessage(next, {
      from: CAST[message.who].name,
      text: message.text,
      to: message.to ?? null,
    });
  }
  if (page) {
    next = withNotice(next, page);
  }
  for (const { scene, inDays } of effects.next ?? []) {
    const { [scene]: _, ...scenes } = next.scenes;
    next = { ...next, scenes, coming: { ...next.coming, [scene]: next.day + inDays } };
  }
  if (effects.takesSlot) next = spendSlot(next);
  return { state: next, changes };
}

/** Hands over the messages that are due. One without replies is over as soon as it has arrived. */
export function deliverMessages(
  state: CareerState,
  world: World,
  scenes: readonly Scene[],
): CareerState {
  let next = state;
  // One pass is enough: what a message sets off arrives with the next thing that happens.
  for (const scene of openScenes(state, scenes)) {
    if (scene.where.at !== 'phone') continue;
    if (next.messages.some((message) => message.scene === scene.id)) continue;
    // One message can close the way to another that was due at the same moment.
    if (!isMet(next, scene.when)) continue;
    const asks = (scene.replies ?? []).length > 0;
    next = withMessage(next, {
      from: personOf(scene).name,
      text: scene.lines.join(' '),
      scene: asks ? scene.id : null,
      to: scene.where.to ?? null,
    });
    if (!asks) next = playScene(next, world, scene, null)?.state ?? next;
  }
  return next;
}

/** Mistakes a type cannot catch, in words. `known` are flags that something else sets. */
export function sceneProblems(
  scenes: readonly Scene[],
  known: readonly string[] = [],
): readonly string[] {
  const problems: string[] = [];
  const ids = new Set(scenes.map(({ id }) => id));
  const every = scenes.flatMap((scene) => [
    scene.effects,
    ...(scene.replies ?? []).map(({ effects }) => effects),
  ]);
  const named = new Set(every.flatMap((effects) => (effects?.next ?? []).map((one) => one.scene)));
  const set = new Set([...known, ...every.flatMap((effects) => effects?.flags ?? [])]);
  if (ids.size !== scenes.length) problems.push('Two scenes have the same id.');
  for (const id of named) if (!ids.has(id)) problems.push(`Nobody wrote the scene ${id}.`);
  for (const scene of scenes) {
    const say = (what: string): void => void problems.push(`${scene.id}: ${what}`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scene.id)) say('ids are lower case with hyphens.');
    if (scene.lines.length === 0) say('has nothing to say.');
    if (scene.replies?.length === 0) say('has an empty list of replies.');
    if ((scene.replies ?? []).some(({ say: words }) => words === '')) say('has an empty reply.');
    if (scene.effects?.takesSlot) say('takes time without saying so. Put that on a reply.');
    if (scene.follows && !named.has(scene.id)) say('follows, but nothing leads to it.');
    // A price nobody can walk away from would leave a broke player in front of it for good.
    const blocks = (scene.replies ?? []).filter(
      ({ effects }) => effects?.takesSlot || (effects?.dollars ?? 0) < 0,
    );
    if (blocks.length > 0 && blocks.length === scene.replies?.length) {
      say('every reply costs time or money. One has to be free.');
    }
    for (const id of scene.when.after ?? []) if (!ids.has(id)) say(`waits for unknown ${id}.`);
    for (const flag of scene.when.flags ?? []) if (!set.has(flag)) say(`nothing sets ${flag}.`);
    for (const effects of [scene.effects, ...(scene.replies ?? []).map((one) => one.effects)]) {
      for (const id of Object.keys(effects?.people ?? {})) {
        if (!isPersonaKey(id)) say(`there is nobody called ${id}.`);
      }
      if (effects?.message && effects.message.text === '') say('sends an empty message.');
    }
  }
  return problems;
}
