/**
 * Story mode, as a state machine and nothing else.
 *
 * One call a frame: the runtime hands over a {@link StoryFrame} (where the player is, what is
 * in the bag, what they just did) and gets back a {@link StoryStep} (what to show, and a short
 * list of things to do to the world). No three.js, no DOM, no clock of its own, so the tests
 * play the whole story in a few milliseconds.
 *
 * ## The one rule: nobody gets stuck
 *
 * Every step assumes the player has already lost whatever it needs. Items are topped up,
 * vehicles are put back, dying returns you to the last checkpoint, a missed deadline restarts
 * the step, and a wrong turn into the bay ends with being carried home. None of these ask the
 * player to open a menu. `retry` and `skipChapter` exist as well, for the case nobody thought of.
 *
 * ## Money
 *
 * The laptop only opens at a café table, and a table costs a latte. So whenever a step needs the
 * laptop and there is not enough for one, the step turns into earning it: `BROKE` in the script,
 * and whichever of the `JOBS` the player asks for. That can happen again and again. Being broke is
 * a detour and never the end.
 *
 * ## Two worlds
 *
 * Every coordinate in the script is in the Mission. The airport is in another world with another
 * map, so a step there has no coordinates at all: getting the player to it, or back to it, is one
 * `travel` command. A player who is in the wrong world pauses the story, and the card says how to
 * get back. Anything that would put something down in the Mission waits until they are in it.
 */

import type { PersonId } from '../people/cast-ids.js';
import type { StagedPerson, WorldKind } from '../runtime/world-layer.js';
import type { ProjectId } from '../places/diff-cards.js';
import {
  choiceOf,
  companyOf,
  fillCompany,
  formatWorth,
  holds,
  shareOf,
  withChoice,
  worthOf,
  type Choices,
} from './company.js';
import type { ItemKind } from './inventory.js';
import {
  defaultStoryStorage,
  loadStorySave,
  writeStorySave,
  type StorySave,
  type StoryStorage,
} from './story-save.js';
import { CAN_DOLLARS, LATTE_DOLLARS } from './wallet.js';
import { BROKE, CHAPTERS, JOBS, STORE } from './story-script.js';
import type {
  Chapter,
  Goal,
  Job,
  PartyStage,
  Pose,
  Spot,
  Step,
  StoryEventKind,
  StoryPerson,
} from './story-types.js';

export interface StoryEvent {
  readonly kind: StoryEventKind;
  readonly item?: ItemKind;
  readonly who?: PersonId;
  readonly place?: string;
  /** Which of the answers on offer a talk ended with. */
  readonly choice?: number;
}

export interface StoryFrame {
  readonly dtS: number;
  /** Where the player is now, whatever the step wants. */
  readonly world: WorldKind;
  /** In a room, where a light on the street outside would be nonsense. */
  readonly indoors: boolean;
  readonly x: number;
  readonly z: number;
  readonly travel: 'foot' | 'bike' | 'car' | 'passenger';
  /** What they are riding was taken off the street, and is not the one the story put there. */
  readonly borrowed?: boolean;
  readonly alive: boolean;
  /** 0..1. */
  readonly drunk: number;
  readonly bag: {
    readonly food: number;
    readonly drink: number;
    readonly building: number;
    readonly laptop?: number;
    readonly coffee?: number;
    readonly boardingPass?: number;
    readonly sushi?: number;
    /** Empty slots. */
    readonly free: number;
  };
  /** In the player's pocket. */
  readonly dollars: number;
  /** True while the bag is open: items in the crafting grid are not in the bag, and not lost. */
  readonly bagOpen: boolean;
  readonly bike: Spot | null;
  readonly car: Spot | null;
  readonly events: readonly StoryEvent[];
}

/** Things for the runtime to do, in order. */
export type StoryCommand =
  /** Leave any vehicle first, then stand the player here. */
  | { readonly kind: 'movePlayer'; readonly pose: Pose }
  | { readonly kind: 'placeCar'; readonly pose: Pose }
  | { readonly kind: 'placeBike'; readonly pose: Pose }
  | { readonly kind: 'grant'; readonly item: ItemKind; readonly count: number }
  /** Out of the bag, given to somebody. */
  | { readonly kind: 'take'; readonly item: ItemKind }
  | { readonly kind: 'pay'; readonly dollars: number }
  | { readonly kind: 'spawnBag'; readonly at: Spot }
  /** Full health and sober, at the start of a chapter the player was put into. */
  | { readonly kind: 'refresh' }
  /** The story's own pocket: exactly this much, or at least this much. */
  | { readonly kind: 'purse'; readonly dollars: number; readonly exact: boolean }
  /** To another part of the world, with a loading picture in between. */
  | { readonly kind: 'travel'; readonly to: 'mission' | 'airport' }
  | { readonly kind: 'chapterDone'; readonly id: string; readonly medal: boolean }
  | { readonly kind: 'storyDone' };

export interface StoryBanner {
  readonly title: string;
  readonly timeS: number;
  readonly medal: boolean;
  /** Faster than any earlier run. False on a first finish. */
  readonly newBest: boolean;
  /** What finishing it opened up, e.g. "The shops are open". */
  readonly unlocks?: string;
  readonly paidDollars?: number;
  /** What the company is worth now, e.g. "$2.2M". */
  readonly worth?: string;
}

/** The company, for whoever draws a screen it is on. */
export interface StoryCompany {
  readonly name: string;
  readonly worth: string;
  /** The player's part, e.g. "45%". */
  readonly share: string;
}

export interface StoryEnding {
  readonly id: string;
  readonly title: string;
  /** How many different ones this player has seen, this one included, and how many there are. */
  readonly seen: number;
  readonly count: number;
}

export interface StoryView {
  readonly active: boolean;
  /** True from the last step until the story is stopped. */
  readonly finished: boolean;
  readonly chapter: { readonly number: number; readonly count: number; readonly title: string };
  /** Contains tokens. Once finished it says so for a while, and is then empty. */
  readonly objective: string;
  /** One line of help or explanation, or `null`. Contains tokens. */
  readonly note: string | null;
  readonly progress: {
    readonly done: number;
    readonly total: number;
    readonly unit?: 'dollars';
  } | null;
  /** Seconds left, or `null` when the step has no limit. */
  readonly remainingS: number | null;
  readonly chapterS: number;
  readonly medalS: number;
  readonly marker: Spot | null;
  readonly distanceM: number | null;
  readonly banner: StoryBanner | null;
  /** Set while the current step wants a party standing in the lot. */
  readonly party?: PartyStage;
  /** Which world the current step happens in. Left out, the Mission. */
  readonly world?: WorldKind;
  /** Who the current step wants standing where. The same array until it changes. */
  readonly people?: readonly StagedPerson[];
  /** Once there is one. */
  readonly company?: StoryCompany;
  /** The piece of work the current step wants done on the laptop. */
  readonly job?: ProjectId;
  readonly ending?: StoryEnding;
}

export interface StoryStep {
  readonly view: StoryView;
  readonly commands: readonly StoryCommand[];
}

export interface StoryChapterInfo {
  readonly id: string;
  readonly title: string;
  readonly medalS: number;
  readonly bestS: number | null;
  readonly medal: boolean;
}

export interface Story {
  readonly active: boolean;
  readonly view: StoryView;
  readonly save: StorySave;
  /** For a menu: every chapter with its best time. */
  chapters(): readonly StoryChapterInfo[];
  /** `'resume'` picks up at the saved chapter; a number starts that chapter. */
  start(from: 'beginning' | 'resume' | number): void;
  /** Leaves the story. The current chapter stays saved. */
  stop(): void;
  step(frame: StoryFrame): StoryStep;
  /** Back to the start of the current step, vehicle and all. */
  retry(): void;
  /** On to the next chapter, without a time or a medal. */
  skipChapter(): void;
}

export interface StoryOptions {
  readonly storage?: StoryStorage | null;
  readonly chapters?: readonly Chapter[];
}

/** The baked city. Past this there is a flat grey plane and no way to know you are lost. */
export const STORY_BOUNDS = Object.freeze({ minX: -505, maxX: 256, minZ: 1245, maxZ: 2006 });

/** How long somebody may be missing something before it is replaced. */
const SUPPLY_WAIT_S = 1.5;
const LOST_VEHICLE_WAIT_S = 5;
const LOST_VEHICLE_M = 60;
/** After replacing a vehicle, so a world that cannot make one is not asked every few seconds. */
const VEHICLE_RETRY_S = 15;
const BAG_RESTOCK_S = 20;
const MAX_RESTOCKS = 8;
/** A bin that arrives any nearer than this arrives on top of somebody. */
const BAG_CLEAR_M = 3;
/** How long the last card stays. Long enough to walk away on. */
const CLOSING_CARD_S = 45;
export const CLOSING_OBJECTIVE =
  'Story finished. Keep exploring, or press {pause} for the main menu.';
const OUTSIDE_LIMIT_S = 12;
/** Standing at the kerb this long means it: walking past does not. */
const BOARDING_S = 1.2;
/** Only a player who is actually waiting there is let off waiting. */
const WAITING_M = 40;
/** Of what a step's shopping may cost: with less than this left, the player is broke. */
const BROKE_SHARE = 1 / 3;
/** Near enough that being on wheels is what stops the player from going in or saying hello. */
const DISMOUNT_M = 15;
/** Room a laptop may take without getting in the way of what the chapter hands out. */
const LAPTOP_ROOM = 6;
const HINT_AFTER_S = 30;
const RESTART_PAUSE_S = 3;
const BANNER_S = 6;
/** The last one before the end has more to say, and a trip across town going on behind it. */
const LONG_BANNER_S = 11;
const FLASH_S = 4;
/** Coming this near sets off somebody who is to be followed. */
const TAIL_START_M = 25;
const CHASE_START_M = 14;
/** How long somebody may be too near, or too far, before it counts. */
const NOTICED_S = 1.5;
const LOST_THEM_S = 5;
/** Said this much before it is too late. */
const NEAR_WARNING_M = 3;
const FAR_WARNING_M = 10;
const CAUGHT_M = 2.5;
/** The one being chased runs this long, then stands wheezing for this long. */
const RUN_S = 5;
const WHEEZE_S = 1.6;
/** A stalled tab must not read as thirty seconds of driving. */
const MAX_STEP_S = 0.25;

/** By the value of the `ending` choice. */
const ENDING_TITLES: Readonly<Record<string, string>> = Object.freeze({
  together: 'Same two chairs',
  split: 'Two companies',
  sell: 'In a very nice drawer',
  neighbors: 'Property of 16th Street',
});

/** Nothing to show. What a card is given while there is no story, or nowhere for one. */
export const EMPTY_VIEW: StoryView = Object.freeze({
  active: false,
  finished: false,
  chapter: Object.freeze({ number: 0, count: 0, title: '' }),
  objective: '',
  note: null,
  progress: null,
  remainingS: null,
  chapterS: 0,
  medalS: 0,
  marker: null,
  distanceM: null,
  banner: null,
});

const ELSEWHERE_OBJECTIVE: Readonly<Record<WorldKind, string>> = Object.freeze({
  mission: 'Go back to the Mission. The story waits there.',
  city: 'Go back to SFO. The story waits there.',
});
const ELSEWHERE_NOTE =
  'Take a Waymore. Or press {pause} and choose “Restart this step”, and we will send one.';

const SHOPS: readonly string[] = Object.freeze([
  'corner-store',
  'clothes-shop',
  'raw-data',
  'gus-market',
  'airport',
]);

/** Any café will do. They have names of their own, and there are more of them every year. */
function isCafe(place: string | null): boolean {
  return place !== null && !SHOPS.includes(place);
}

/** Commands that only mean something in the Mission. */
function isPlacement(command: StoryCommand): boolean {
  return (
    command.kind === 'movePlayer' ||
    command.kind === 'placeCar' ||
    command.kind === 'placeBike' ||
    command.kind === 'spawnBag'
  );
}

function distanceM(a: Spot, b: Spot): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function facing(from: Spot, to: Spot | null, fallbackRad: number): number {
  return to === null || distanceM(from, to) < 0.5
    ? fallbackRad
    : Math.atan2(to.x - from.x, to.z - from.z);
}

/** A spot `backM` behind a pose, for standing the player next to a vehicle rather than in it. */
export function behind(pose: Pose, backM: number): Pose {
  return {
    x: pose.x - Math.sin(pose.headingRad) * backM,
    z: pose.z - Math.cos(pose.headingRad) * backM,
    headingRad: pose.headingRad,
  };
}

/** Whether something that happened is what a step is counting. */
function matches(goal: Extract<Goal, { kind: 'count' }>, event: StoryEvent): boolean {
  return (
    event.kind === goal.event &&
    (goal.item === undefined || goal.item === event.item) &&
    (goal.who === undefined || goal.who === event.who) &&
    (goal.place === undefined || goal.place === event.place)
  );
}

/** Clear of a parked car's tail, and still a step away from its door. */
const BEHIND_CAR_M = 3.4;
const BEHIND_BIKE_M = 1.4;

export function createStory(options: StoryOptions = {}): Story {
  const storage = options.storage === undefined ? defaultStoryStorage() : options.storage;
  const chapters = options.chapters ?? CHAPTERS;
  const ids = chapters.map((chapter) => chapter.id);

  let save = loadStorySave(storage, ids);
  let active = false;
  let finished = false;
  let view: StoryView = EMPTY_VIEW;
  let choices: Choices = save.choices;

  let chapterIndex = 0;
  let stepIndex = 0;
  let chapterS = 0;
  /** Cleared by skipping, so a skipped chapter never sets a time. */
  let timed = true;
  let commands: StoryCommand[] = [];
  /** The step in hand with the company's name written in and the right people in it. */
  let live: Step | null = null;
  /** Earning a latte, or doing somebody's job for it, instead of the step in the script. */
  let detour: { readonly step: Step; readonly job: Job | null } | null = null;
  /** Bought in the café the player is still in. */
  let latte = false;

  /** Where dying or getting lost puts the player: the last place they were known to be fine. */
  let anchor: Pose = { x: 0, z: 0, headingRad: 0 };
  /** And where the current step began, for starting it over. */
  let stepStart: Pose = anchor;

  let visited: boolean[] = [];
  let done = 0;
  /** Everything done since the chapter began, one entry per kind of thing. */
  let chapterEvents: { readonly event: StoryEvent; times: number }[] = [];
  let clockS = 0;
  let restartInS: number | null = null;
  let failedBecause = '';
  let stepS = 0;
  /** Where somebody who is followed or chased is. The people layer walks them after it. */
  let lead: { x: number; z: number; headingRad: number } | null = null;
  let leg = 1;
  let running = false;
  let ranS = 0;
  let tooNearS = 0;
  let tooFarS = 0;
  let flash: { readonly text: string; leftS: number } | null = null;
  let idleS = 0;
  /** How long the player has stood about where somebody was supposed to be. */
  let waitedS = 0;
  let missingItemS = 0;
  let missingVehicleS = 0;
  let vehicleCooldownS = 0;
  let restocks = 0;
  let brokeS = 0;
  let closingS = 0;
  let nextBag = 0;
  let outsideS = 0;
  let wasAlive = true;
  /** One travel at a time, until the player asks again. A failed one is not retried in a loop. */
  let travelAsked = false;
  let boardingS = 0;
  /** The place the player last went into and has not left. */
  let inside: string | null = null;
  let lastWorld: WorldKind | null = null;
  /** Set on entering a step, acted on by the first frame that sees it. */
  let entering = false;

  let banner: { value: StoryBanner; leftS: number } | null = null;

  function currentChapter(): Chapter {
    const chapter = chapters[chapterIndex];
    if (chapter === undefined) {
      throw new Error(`No story chapter ${String(chapterIndex)}.`);
    }
    return chapter;
  }

  function scriptStep(): Step {
    const step = currentChapter().steps[stepIndex];
    if (step === undefined) {
      throw new Error(`No step ${String(stepIndex)} in "${currentChapter().id}".`);
    }
    return step;
  }

  function currentStep(): Step {
    live ??= bringToLife(detour?.step ?? scriptStep());
    return live;
  }

  function fill(text: string): string {
    return fillCompany(text, choices, currentChapter().worth);
  }

  function personNow(one: StoryPerson, goal: Goal): StagedPerson {
    const walked = (goal.kind === 'follow' || goal.kind === 'catch') && goal.who === one.id;
    return {
      id: one.id,
      at: one.stay === true && lead !== null ? { ...lead } : one.at,
      ...(one.y === undefined ? {} : { y: one.y }),
      ...(one.seated === undefined ? {} : { seated: one.seated }),
      ...(one.says === undefined ? {} : { says: one.says.map(fill) }),
      ...(one.replies === undefined ? {} : { replies: one.replies }),
      ...(walked && lead !== null ? { lead } : {}),
    };
  }

  /** Done once per step, so what the people layer is given stays the same array until it ends. */
  function bringToLife(step: Step): Step {
    const { goal } = step;
    if (goal.kind === 'follow' || goal.kind === 'catch') {
      const [first, second] = goal.route;
      if (first !== undefined) {
        lead = { x: first.x, z: first.z, headingRad: facing(first, second ?? null, 0) };
      }
    }
    return {
      ...step,
      objective: fill(step.objective),
      ...(goal.kind === 'laptop' ? { supply: { item: 'laptop', count: 1 } as const } : {}),
      ...(step.people === undefined
        ? {}
        : {
            people: step.people
              .filter((one) => one.when === undefined || holds(choices, one.when))
              .map((one) => personNow(one, goal)),
          }),
    };
  }

  function say(text: string): void {
    flash = { text, leftS: FLASH_S };
  }

  function writeSave(next: StorySave): void {
    save = next;
    writeStorySave(storage, save, ids);
  }

  function decide(key: Parameters<typeof withChoice>[1], value: string): void {
    choices = withChoice(choices, key, value);
    writeSave({ ...save, choices });
  }

  function resetAttempt(): void {
    live = null;
    const goal = currentStep().goal;
    visited =
      goal.kind === 'visit'
        ? goal.spots.map(() => false)
        : goal.kind === 'meet'
          ? goal.who.map(() => false)
          : [];
    travelAsked = false;
    boardingS = 0;
    done = 0;
    clockS = 0;
    restartInS = null;
    stepS = 0;
    leg = 1;
    running = false;
    ranS = 0;
    tooNearS = 0;
    tooFarS = 0;
    idleS = 0;
    waitedS = 0;
    missingItemS = 0;
    missingVehicleS = 0;
    vehicleCooldownS = 0;
    restocks = 0;
    brokeS = 0;
  }

  function enterStep(index: number): void {
    stepIndex = index;
    stepStart = anchor;
    detour = null;
    resetAttempt();
    nextBag = 0;
    entering = true;
  }

  /** The first step from `index` on that is for a player who decided what this one did. */
  function stepFrom(index: number): number | null {
    const { steps } = currentChapter();
    for (let at = index; at < steps.length; at += 1) {
      const condition = steps[at]?.when;
      if (condition === undefined || holds(choices, condition)) return at;
    }
    return null;
  }

  /** Off to earn something, or back from it. The step in the script is where it was. */
  function takeDetour(next: typeof detour): void {
    detour = next;
    resetAttempt();
    nextBag = 0;
    entering = true;
  }

  /** Fills in what was never decided, because its chapter was skipped or its people were missing. */
  function assume(chapterCount: number): void {
    for (const { steps } of chapters.slice(0, chapterCount)) {
      for (const { goal } of steps) {
        if (goal.kind === 'choose' && choices[goal.key] === undefined) {
          choices = withChoice(choices, goal.key, choiceOf(choices, goal.key));
        }
      }
    }
  }

  function enterChapter(index: number, movePlayer: boolean): void {
    assume(index);
    chapterIndex = index;
    chapterS = 0;
    timed = true;
    chapterEvents = [];
    const { start } = currentChapter();
    anchor = start;
    if (movePlayer) {
      inside = null;
      commands.push({ kind: 'refresh' }, { kind: 'movePlayer', pose: start });
    }
    enterStep(stepFrom(0) ?? 0);
    writeSave({ ...save, chapter: index, choices, migrated: false });
  }

  function vehicleNeeded(goal: Goal): 'bike' | 'car' | null {
    if (goal.kind === 'board') {
      return goal.vehicle;
    }
    return goal.kind === 'visit' && (goal.by === 'bike' || goal.by === 'car') ? goal.by : null;
  }

  /**
   * Whether the player is in what the goal asks for. Something taken off the street does for
   * getting about and for carrying a parcel, but not where the script means one vehicle: the
   * server is in the trunk of Lupe's car, and stealing another one leaves it there.
   */
  function isInRide(goal: Goal, frame: StoryFrame): boolean {
    const vehicle = vehicleNeeded(goal);
    if (vehicle === null || frame.travel !== vehicle) return false;
    return frame.borrowed !== true || (goal.kind === 'visit' && vehicle === 'bike');
  }

  function placeVehicle(vehicle: 'bike' | 'car', pose: Pose): void {
    commands.push({ kind: vehicle === 'car' ? 'placeCar' : 'placeBike', pose });
    vehicleCooldownS = VEHICLE_RETRY_S;
    missingVehicleS = 0;
  }

  /** Puts the player at `pose`, with the step's vehicle in front of them if it has one. */
  function carryTo(pose: Pose): void {
    inside = null;
    if (currentStep().world === 'city') {
      // Even from the next desk along: the airport knows where people arrive, and this does not.
      commands.push({ kind: 'travel', to: 'airport' });
      return;
    }
    const vehicle = vehicleNeeded(currentStep().goal);
    if (vehicle === null) {
      commands.push({ kind: 'movePlayer', pose });
      return;
    }
    // The player first: moving them is what gets them out of a vehicle about to be moved.
    commands.push({
      kind: 'movePlayer',
      pose: behind(pose, vehicle === 'car' ? BEHIND_CAR_M : BEHIND_BIKE_M),
    });
    placeVehicle(vehicle, pose);
  }

  function restartStep(): void {
    detour = null;
    resetAttempt();
    entering = true;
    anchor = currentStep().vehicleAt ?? stepStart;
    carryTo(anchor);
  }

  /** The next place to go for a visit goal: in order, or whichever is closest. */
  function nextSpot(goal: Goal, frame: Spot): { spot: Spot; index: number } | null {
    if (goal.kind !== 'visit') {
      return null;
    }
    let best: { spot: Spot; index: number } | null = null;
    for (const [index, spot] of goal.spots.entries()) {
      if (visited[index] === true) {
        continue;
      }
      if (goal.inOrder) {
        return { spot, index };
      }
      if (best === null || distanceM(frame, spot) < distanceM(frame, best.spot)) {
        best = { spot, index };
      }
    }
    return best;
  }

  function progress(amount: number): void {
    done += amount;
    idleS = 0;
    waitedS = 0;
  }

  /** Through a door and out again. Whatever moves the player any other way is out as well. */
  function followDoors(frame: StoryFrame): void {
    if (frame.world !== lastWorld || frame.travel !== 'foot') {
      inside = null;
      lastWorld = frame.world;
    }
    for (const { kind, place, item } of frame.events) {
      if (kind === 'enter' && place !== undefined) {
        inside = place;
        latte = false;
      } else if (kind === 'leave' && (place === undefined || place === inside)) {
        inside = null;
      } else if (kind === 'buy' && item === 'coffee' && isCafe(inside)) {
        latte = true;
      }
    }
    if (inside === null) {
      latte = false;
    }
  }

  function remember(event: StoryEvent): void {
    const same = chapterEvents.find(
      (kept) =>
        kept.event.kind === event.kind &&
        kept.event.item === event.item &&
        kept.event.who === event.who &&
        kept.event.place === event.place,
    );
    if (same === undefined) {
      chapterEvents.push({ event: { ...event }, times: 1 });
    } else {
      same.times += 1;
    }
  }

  /** The nearest of the people a step still wants to hear from. */
  function nextPerson(step: Step, frame: Spot): { spot: Spot; name: string } | null {
    const { goal } = step;
    if (goal.kind !== 'meet' && goal.kind !== 'choose') {
      return null;
    }
    if (goal.kind === 'meet' && goal.hideS !== undefined && stepS < goal.hideS) {
      return null;
    }
    const wanted = goal.kind === 'meet' ? goal.who : [{ id: goal.who, name: goal.name }];
    let best: { spot: Spot; name: string } | null = null;
    for (const [index, { id, name }] of wanted.entries()) {
      const at = step.people?.find((person) => person.id === id)?.at;
      if (visited[index] === true || at === undefined) {
        continue;
      }
      if (best === null || distanceM(frame, at) < distanceM(frame, best.spot)) {
        best = { spot: at, name };
      }
    }
    return best;
  }

  /** Coming back here is as good as having stayed. */
  function stoodHere(frame: StoryFrame): void {
    if (!frame.indoors && frame.world === 'mission') {
      anchor = { x: frame.x, z: frame.z, headingRad: anchor.headingRad };
    }
  }

  function fail(because: string): void {
    failedBecause = because;
    restartInS = RESTART_PAUSE_S;
  }

  /** Moves the lead on by `meters`. True at the end of the route. */
  function moveLead(route: readonly Spot[], meters: number): boolean {
    let left = meters;
    while (lead !== null && left > 0) {
      const to = route[leg];
      if (to === undefined) return true;
      const off = distanceM(lead, to);
      lead.headingRad = facing(lead, to, lead.headingRad);
      const share = off <= left ? 1 : left / off;
      lead.x += (to.x - lead.x) * share;
      lead.z += (to.z - lead.z) * share;
      if (share === 1) leg += 1;
      left -= off;
    }
    return route[leg] === undefined;
  }

  function updateTail(
    goal: Extract<Goal, { kind: 'follow' }>,
    frame: StoryFrame,
    dtS: number,
  ): boolean {
    if (lead === null) return true;
    const off = distanceM(lead, frame);
    if (!running) {
      running = off <= TAIL_START_M;
      return false;
    }
    const arrived = moveLead(goal.route, goal.paceMps * dtS);
    idleS = 0;
    tooNearS = off < goal.nearM ? tooNearS + dtS : 0;
    tooFarS = off > goal.farM ? tooFarS + dtS : 0;
    if (tooNearS >= NOTICED_S) fail('You were noticed. Starting again.');
    else if (tooFarS >= LOST_THEM_S) fail('You lost them. Starting again.');
    else if (arrived) {
      stoodHere(frame);
      return true;
    }
    return false;
  }

  function updateChase(
    goal: Extract<Goal, { kind: 'catch' }>,
    frame: StoryFrame,
    dtS: number,
  ): boolean {
    if (lead === null) return true;
    const off = distanceM(lead, frame);
    if (!running) {
      running = off <= CHASE_START_M;
      return false;
    }
    idleS = 0;
    ranS += dtS;
    if (ranS > NOTICED_S && off <= CAUGHT_M) {
      stoodHere(frame);
      return true;
    }
    const wheezing = ranS % (RUN_S + WHEEZE_S) > RUN_S;
    if (!wheezing && moveLead(goal.route, goal.paceMps * dtS)) {
      fail('They got away. Starting again.');
    }
    return false;
  }

  function updateGoal(step: Step, frame: StoryFrame, dtS: number): boolean {
    const { goal } = step;
    switch (goal.kind) {
      case 'visit': {
        const target = nextSpot(goal, frame);
        if (target === null) {
          return true;
        }
        const allowed =
          goal.by === 'any' ||
          (goal.by === 'foot' ? frame.travel === 'foot' : isInRide(goal, frame));
        if (allowed && distanceM(frame, target.spot) <= goal.radiusM) {
          visited[target.index] = true;
          progress(1);
          const following = nextSpot(goal, target.spot)?.spot ?? null;
          anchor = {
            x: target.spot.x,
            z: target.spot.z,
            headingRad: facing(target.spot, following, anchor.headingRad),
          };
        }
        return done >= goal.spots.length;
      }
      case 'count': {
        if (goal.orHolding !== undefined && (frame.bag[goal.orHolding] ?? 0) > 0) {
          return true;
        }
        if (goal.event === 'enter' && goal.place !== undefined && inside === goal.place) {
          // Went in before being asked to. Nobody is sent out to come in again.
          return true;
        }
        if (goal.wholeChapter === true) {
          const total = chapterEvents.reduce(
            (sum, { event, times }) => (matches(goal, event) ? sum + times : sum),
            0,
          );
          if (total > done) {
            progress(total - done);
          }
          return done >= goal.times;
        }
        for (const event of frame.events) {
          const near =
            goal.withinM === undefined ||
            step.marker === undefined ||
            distanceM(frame, step.marker) <= goal.withinM;
          if (near && matches(goal, event)) {
            progress(1);
          }
        }
        return done >= goal.times;
      }
      case 'meet': {
        for (const event of frame.events) {
          const index = goal.who.findIndex(({ id }) => id === event.who);
          const right = goal.who[index]?.right;
          if (event.kind !== 'talk' || visited[index] !== false) {
            continue;
          }
          if (right !== undefined && !right.includes(event.choice ?? -1)) {
            // Walked off in the middle is not a wrong answer, just not one yet.
            if (event.choice !== undefined) say('Not convinced. Ask again and try another answer.');
            continue;
          }
          visited[index] = true;
          stoodHere(frame);
          progress(1);
        }
        return done >= goal.who.length;
      }
      case 'choose': {
        for (const event of frame.events) {
          const value = goal.values[event.choice ?? -1];
          if (event.kind === 'talk' && event.who === goal.who && value !== undefined) {
            decide(goal.key, value);
            stoodHere(frame);
            return true;
          }
        }
        return false;
      }
      case 'earn':
        done = Math.min(goal.dollars, frame.dollars);
        return done >= goal.dollars;
      case 'laptop': {
        const shipped = frame.events.some(
          ({ kind, place }) => kind === 'ship' && place === goal.project,
        );
        if (shipped && step.marker !== undefined) {
          anchor = { x: step.marker.x, z: step.marker.z, headingRad: Math.PI };
        }
        return shipped;
      }
      case 'follow':
        return updateTail(goal, frame, dtS);
      case 'catch':
        return updateChase(goal, frame, dtS);
      case 'have':
        return (frame.bag[goal.item] ?? 0) > 0;
      case 'arrive': {
        if (frame.world === 'city') {
          return true;
        }
        if (distanceM(frame, goal.from) > goal.radiusM) {
          boardingS = 0;
          travelAsked = false;
        } else if (!travelAsked) {
          boardingS += dtS;
          if (boardingS >= BOARDING_S) {
            travelAsked = true;
            commands.push({ kind: 'travel', to: 'airport' });
          }
        }
        return false;
      }
      case 'board':
        return isInRide(goal, frame);
    }
  }

  /** Some steps wait for somebody else to turn up. If nobody does, the story moves on. */
  function letGo(step: Step, frame: StoryFrame, dtS: number): boolean {
    if (step.letGo === undefined) {
      return false;
    }
    const at = markerFor(step, frame);
    if (at !== null && distanceM(at, frame) > WAITING_M) {
      // Time spent on the way there is not time spent waiting there.
      return false;
    }
    waitedS += dtS;
    return waitedS >= step.letGo.afterS;
  }

  /** A laptop in the backpack and enough for the till, for the steps that need them. */
  function updatePocket(step: Step, frame: StoryFrame, dtS: number): void {
    if (entering && stepIndex === 0 && !frame.bagOpen && frame.bag.free >= LAPTOP_ROOM) {
      if ((frame.bag.laptop ?? 0) === 0) {
        commands.push({ kind: 'grant', item: 'laptop', count: 1 });
      }
    }
    // Enough to begin with, and after that only when there is next to nothing left: topping up
    // every purchase would make the company card a cash machine.
    const enough = (step.dollars ?? 0) * (entering ? 1 : BROKE_SHARE);
    if (step.dollars === undefined || frame.dollars >= enough) {
      brokeS = 0;
      return;
    }
    brokeS += dtS;
    if (entering || brokeS >= SUPPLY_WAIT_S) {
      brokeS = 0;
      commands.push({ kind: 'pay', dollars: step.dollars - frame.dollars });
      say('Company card topped up.');
    }
  }

  /** Tops the bag up. Returns true when it cannot, because there is no room. */
  function updateSupply(step: Step, frame: StoryFrame, dtS: number): boolean {
    const { supply } = step;
    if (supply === undefined || frame.bagOpen) {
      missingItemS = 0;
      return false;
    }
    const missing = supply.count - (frame.bag[supply.item] ?? 0);
    if (missing <= 0) {
      missingItemS = 0;
      return false;
    }
    if (frame.bag.free === 0) {
      return true;
    }
    missingItemS += dtS;
    if (missingItemS >= (supply.afterS ?? SUPPLY_WAIT_S)) {
      missingItemS = 0;
      commands.push({
        kind: 'grant',
        item: supply.item,
        count: Math.min(missing, frame.bag.free),
      });
    }
    return false;
  }

  function updateBags(step: Step, frame: Spot): void {
    const { bags } = step;
    if (bags === undefined || bags.spots.length === 0) {
      return;
    }
    let wanted = entering ? bags.start : 0;
    if (idleS >= BAG_RESTOCK_S && restocks < MAX_RESTOCKS) {
      restocks += 1;
      idleS = 0;
      wanted += 1;
    }
    for (; wanted > 0; wanted -= 1) {
      let at = bags.spots[nextBag % bags.spots.length];
      nextBag += 1;
      for (let tries = 1; tries < bags.spots.length; tries += 1) {
        if (at === undefined || distanceM(at, frame) > BAG_CLEAR_M) {
          break;
        }
        at = bags.spots[nextBag % bags.spots.length];
        nextBag += 1;
      }
      if (at !== undefined) {
        commands.push({ kind: 'spawnBag', at });
      }
    }
  }

  function updateVehicle(step: Step, frame: StoryFrame, dtS: number): void {
    vehicleCooldownS = Math.max(0, vehicleCooldownS - dtS);
    const vehicle = vehicleNeeded(step.goal);
    if (vehicle === null || isInRide(step.goal, frame)) {
      missingVehicleS = 0;
      return;
    }
    const at = vehicle === 'car' ? frame.car : frame.bike;
    const pose = done === 0 ? (step.vehicleAt ?? anchor) : anchor;
    if (entering && (step.goal.kind === 'board' || step.vehicleAt !== undefined)) {
      // The script says where it is parked, so it had better be parked there.
      if (at === null || distanceM(at, pose) > LOST_VEHICLE_M / 2) {
        placeVehicle(vehicle, pose);
      }
      return;
    }
    if (at !== null && distanceM(at, frame) <= LOST_VEHICLE_M) {
      missingVehicleS = 0;
      return;
    }
    missingVehicleS += dtS;
    // A player walking towards a vehicle that is where the marker says is not missing it.
    const parked = at !== null && distanceM(at, pose) < 5;
    if (missingVehicleS >= LOST_VEHICLE_WAIT_S && vehicleCooldownS === 0 && !parked) {
      placeVehicle(vehicle, pose);
    }
  }

  function finishStep(): void {
    const chapter = currentChapter();
    const ended = currentStep();
    if (detour !== null) {
      if (detour.job !== null) {
        commands.push({ kind: 'pay', dollars: detour.job.pays });
        say(`Paid $${String(detour.job.pays)}.`);
      }
      takeDetour(null);
      return;
    }
    flash = null;
    if (ended.pays !== undefined) {
      commands.push({ kind: 'pay', dollars: ended.pays });
    }
    if (ended.gives !== undefined) {
      commands.push({ kind: 'take', item: ended.gives });
    }
    const following = stepFrom(stepIndex + 1);
    if (following !== null) {
      enterStep(following);
      return;
    }
    if (chapter.pays !== undefined) {
      commands.push({ kind: 'pay', dollars: chapter.pays });
    }
    const before = save.best[chapter.id];
    const medal = timed && chapterS <= chapter.medalS;
    if (timed) {
      banner = {
        value: {
          title: chapter.title,
          timeS: chapterS,
          medal,
          newBest: before !== undefined && chapterS < before,
          ...(chapter.unlocks === undefined ? {} : { unlocks: fill(chapter.unlocks) }),
          ...(chapter.pays === undefined ? {} : { paidDollars: chapter.pays }),
          ...(choices.product === undefined
            ? {}
            : { worth: formatWorth(worthOf(chapter.worth, choices)) }),
        },
        leftS: chapters[chapterIndex + 1]?.carry === true ? LONG_BANNER_S : BANNER_S,
      };
      writeSave({
        ...save,
        best: { ...save.best, [chapter.id]: Math.min(before ?? Infinity, chapterS) },
      });
    }
    commands.push({ kind: 'chapterDone', id: chapter.id, medal });
    advanceChapter(false);
  }

  function advanceChapter(movePlayer: boolean): void {
    const next = chapters[chapterIndex + 1];
    if (next !== undefined) {
      if (movePlayer) commands.push({ kind: 'purse', dollars: next.purse, exact: false });
      enterChapter(chapterIndex + 1, movePlayer || next.carry === true);
      return;
    }
    finished = true;
    closingS = CLOSING_CARD_S;
    assume(chapters.length);
    const { ending } = choices;
    // Resuming offers the last decision again, because the other endings are one answer away.
    writeSave({
      ...save,
      choices,
      finished: true,
      endings:
        ending === undefined || save.endings.includes(ending)
          ? save.endings
          : [...save.endings, ending],
    });
    commands.push({ kind: 'storyDone' });
  }

  function updateNotes(dtS: number): void {
    if (banner !== null) {
      banner.leftS -= dtS;
      if (banner.leftS <= 0) {
        banner = null;
      }
    }
    if (flash !== null) {
      flash.leftS -= dtS;
      if (flash.leftS <= 0) {
        flash = null;
      }
    }
  }

  /** What it takes to get the laptop open, one thing at a time. */
  function objectiveOf(step: Step): string {
    if (step.goal.kind !== 'laptop') {
      return step.objective;
    }
    if (!isCafe(inside)) {
      return `${step.objective}: go into a café`;
    }
    return latte
      ? `${step.objective}: sit down at a table and open the laptop`
      : `${step.objective}: buy a latte at the counter, $${String(LATTE_DOLLARS)}`;
  }

  function noteFor(
    step: Step,
    frame: StoryFrame,
    bagFull: boolean,
    outside: boolean,
  ): string | null {
    const { goal } = step;
    if (restartInS !== null) {
      return failedBecause;
    }
    if (outside) {
      return 'You are leaving the neighborhood. Turn back.';
    }
    if (bagFull) {
      return 'Your bag is full. Eat, drink or place something to make room.';
    }
    if (flash !== null) {
      return flash.text;
    }
    if ((goal.kind === 'follow' || goal.kind === 'catch') && lead !== null && running) {
      const off = distanceM(lead, frame);
      if (goal.kind === 'follow' && off < goal.nearM + NEAR_WARNING_M)
        return 'Too close. Hang back.';
      if (goal.kind === 'follow' && off > goal.farM - FAR_WARNING_M) return 'You are losing them.';
      return step.hint ?? null;
    }
    if (frame.borrowed === true && vehicleNeeded(goal) === frame.travel && !isInRide(goal, frame)) {
      return frame.travel === 'car'
        ? 'Wrong car. Get out with {vehicle} and take the one under the light.'
        : 'Wrong bike. Get off with {vehicle} and take the one under the light.';
    }
    if (goal.kind === 'board' && frame.travel !== 'foot' && frame.travel !== goal.vehicle) {
      return 'Get out first with {vehicle}.';
    }
    const wrongRoom =
      inside !== null &&
      step.inside !== inside &&
      !(isCafe(inside) && (step.inside === 'cafe' || goal.kind === 'laptop')) &&
      // Selling cans at the till is one of the ways to earn it.
      !(goal.kind === 'earn' && inside === 'corner-store');
    if (wrongRoom && markerFor(step, frame) !== null) {
      return 'That is outside. Leave through the door first.';
    }
    if (
      goal.kind === 'meet' ||
      goal.kind === 'choose' ||
      (goal.kind === 'count' && goal.event === 'enter')
    ) {
      const at = markerFor(step, frame);
      const riding = frame.travel === 'bike' || frame.travel === 'car';
      if (riding && at !== null && distanceM(at, frame) <= DISMOUNT_M) {
        return 'Get out first with {vehicle}.';
      }
    }
    if (goal.kind === 'visit') {
      if (goal.by === 'foot' && frame.travel !== 'foot') {
        return 'This one is on foot. {vehicle} gets you out.';
      }
      if (goal.by === 'bike' && frame.travel !== 'bike') {
        return 'This one is by bike. {vehicle} gets you on.';
      }
      if (goal.by === 'car' && frame.travel !== 'car') {
        return 'This one is by car. {vehicle} gets you in.';
      }
    }
    return step.hint !== undefined && idleS >= HINT_AFTER_S ? step.hint : null;
  }

  function markerFor(step: Step, frame: StoryFrame): Spot | null {
    const vehicle = vehicleNeeded(step.goal);
    if (vehicle !== null && !isInRide(step.goal, frame)) {
      return (vehicle === 'car' ? frame.car : frame.bike) ?? step.vehicleAt ?? anchor;
    }
    const { goal } = step;
    if (goal.kind === 'arrive') {
      return goal.from;
    }
    if (goal.kind === 'follow' || goal.kind === 'catch') {
      return lead === null ? null : { x: lead.x, z: lead.z };
    }
    if (goal.kind === 'earn') {
      if (frame.dollars + frame.bag.drink * CAN_DOLLARS >= goal.dollars) return STORE;
      const [first, ...others] = step.people ?? [];
      if (first === undefined) return null;
      return others.reduce(
        (best: Spot, { at }) => (distanceM(frame, at) < distanceM(frame, best) ? at : best),
        first.at,
      );
    }
    return nextSpot(step.goal, frame)?.spot ?? nextPerson(step, frame)?.spot ?? step.marker ?? null;
  }

  /** What the company is worth while the current step is going on, or nothing before there is one. */
  function companyNow(): StoryCompany | null {
    if (choices.product === undefined) {
      return null;
    }
    const base = finished
      ? currentChapter().worth
      : (currentStep().worth ?? chapters[chapterIndex - 1]?.worth ?? 0);
    return {
      name: companyOf(choices).name,
      worth: formatWorth(worthOf(base, choices)),
      share: `${String(shareOf(choices))}%`,
    };
  }

  function endingNow(): StoryEnding | null {
    if (choices.ending === undefined) {
      return null;
    }
    const id = choiceOf(choices, 'ending');
    return {
      id,
      title: ENDING_TITLES[id] ?? '',
      seen: save.endings.length,
      count: Object.keys(ENDING_TITLES).length,
    };
  }

  function buildView(frame: StoryFrame, bagFull: boolean, outside: boolean): StoryView {
    const chapter = currentChapter();
    const heading = { number: chapterIndex + 1, count: chapters.length, title: chapter.title };
    const company = companyNow();
    const about = company === null ? {} : { company };
    if (finished) {
      const ending = endingNow();
      return {
        ...EMPTY_VIEW,
        active: true,
        finished: true,
        chapter: heading,
        objective: closingS > 0 ? CLOSING_OBJECTIVE : '',
        note:
          closingS <= 0 || ending === null || company === null
            ? null
            : `Ending “${ending.title}”, ${String(ending.seen)} of ${String(ending.count)} seen. ` +
              `${company.name}: ${company.worth}.`,
        banner: banner?.value ?? null,
        ...about,
        ...(ending === null ? {} : { ending }),
      };
    }
    const step = currentStep();
    const { goal } = step;
    const wanted = worldOf(step);
    if (isElsewhere(step, frame)) {
      return {
        ...EMPTY_VIEW,
        active: true,
        chapter: heading,
        objective: ELSEWHERE_OBJECTIVE[wanted],
        note: ELSEWHERE_NOTE,
        chapterS,
        medalS: chapter.medalS,
        banner: banner?.value ?? null,
        world: wanted,
        ...about,
      };
    }
    const total =
      goal.kind === 'visit'
        ? goal.spots.length
        : goal.kind === 'count'
          ? goal.times
          : goal.kind === 'meet'
            ? goal.who.length
            : goal.kind === 'earn'
              ? goal.dollars
              : 1;
    // In the city, for a step that may be done anywhere, a spot in the Mission is nonsense.
    const marker = frame.world === 'mission' && !frame.indoors ? markerFor(step, frame) : null;
    const named =
      goal.kind === 'visit' && !goal.inOrder
        ? nextSpot(goal, frame)?.spot.name
        : goal.kind === 'meet' && total > 1
          ? nextPerson(step, frame)?.name
          : null;
    return {
      active: true,
      finished: false,
      chapter: heading,
      objective: objectiveOf(step),
      note:
        noteFor(step, frame, bagFull, outside) ??
        (named === undefined || named === null ? null : `Nearest: ${named}`),
      progress:
        total > 1
          ? {
              done: Math.min(done, total),
              total,
              ...(goal.kind === 'earn' ? { unit: 'dollars' as const } : {}),
            }
          : null,
      remainingS: step.limitS === undefined ? null : Math.max(0, step.limitS - clockS),
      chapterS,
      medalS: chapter.medalS,
      marker,
      distanceM: marker === null ? null : distanceM(marker, frame),
      banner: banner?.value ?? null,
      world: wanted,
      ...about,
      ...(goal.kind === 'laptop' ? { job: goal.project } : {}),
      ...(step.party === undefined ? {} : { party: step.party }),
      ...(step.people === undefined || frame.world !== 'mission' ? {} : { people: step.people }),
    };
  }

  function worldOf(step: Step): WorldKind {
    return step.world === 'city' ? 'city' : 'mission';
  }

  function isElsewhere(step: Step, frame: StoryFrame): boolean {
    return step.world !== 'any' && frame.world !== worldOf(step);
  }

  /** Hands the commands over, keeping back what has to wait until the player is in the Mission. */
  function take(world: WorldKind): readonly StoryCommand[] {
    const taken = commands;
    if (world === 'mission' || !taken.some(isPlacement)) {
      commands = [];
      return taken;
    }
    commands = taken.filter(isPlacement);
    const now = taken.filter((command) => !isPlacement(command));
    if (!travelAsked) {
      travelAsked = true;
      now.push({ kind: 'travel', to: 'mission' });
    }
    return now;
  }

  function outOfBounds(frame: StoryFrame): boolean {
    if (frame.world !== 'mission') {
      return false;
    }
    return (
      frame.x < STORY_BOUNDS.minX ||
      frame.x > STORY_BOUNDS.maxX ||
      frame.z < STORY_BOUNDS.minZ ||
      frame.z > STORY_BOUNDS.maxZ
    );
  }

  /** Out of money, or asked for work. True when what the player is doing has just changed. */
  function updateDetour(step: Step, frame: StoryFrame): boolean {
    if (step.goal.kind === 'earn') {
      const job = JOBS.find(({ giver }) =>
        frame.events.some(({ kind, who }) => kind === 'talk' && who === giver),
      );
      if (job !== undefined) {
        stoodHere(frame);
        takeDetour({ step: job.step, job });
        return true;
      }
    }
    if (detour === null && step.goal.kind === 'laptop' && !latte && frame.dollars < LATTE_DOLLARS) {
      takeDetour({ step: BROKE, job: null });
      return true;
    }
    return false;
  }

  function play(frame: StoryFrame, dtS: number): { bagFull: boolean; outside: boolean } {
    const quiet = { bagFull: false, outside: false };
    if (!frame.alive) {
      wasAlive = false;
      return quiet;
    }
    const step = currentStep();
    if (isElsewhere(step, frame)) {
      wasAlive = true;
      outsideS = 0;
      return quiet;
    }
    if (step.untimed !== true) {
      chapterS += dtS;
    }
    if (!wasAlive) {
      wasAlive = true;
      if (step.world === 'any' && frame.world === 'city') {
        // Already put back on their feet by the game, and in no place this story knows.
        return quiet;
      }
      // A race against the clock starts over; anything else carries on from the last checkpoint.
      if (step.limitS !== undefined || step.goal.kind === 'follow' || step.goal.kind === 'catch') {
        restartStep();
      } else {
        carryTo(anchor);
      }
      return quiet;
    }
    if (restartInS !== null) {
      restartInS -= dtS;
      if (restartInS <= 0) {
        restartStep();
      }
      return quiet;
    }
    if (commands.some((command) => command.kind === 'movePlayer')) {
      // This frame was measured before the move it is about to be told of. Judging it would
      // finish a checkpoint from wherever the player used to be.
      return quiet;
    }

    for (const event of frame.events) {
      remember(event);
    }
    idleS += dtS;
    stepS += dtS;
    if (updateDetour(step, frame)) {
      return quiet;
    }
    if (updateGoal(step, frame, dtS) || letGo(step, frame, dtS)) {
      finishStep();
      return quiet;
    }

    updateBags(step, frame);
    updateVehicle(step, frame, dtS);
    updatePocket(step, frame, dtS);
    entering = false;
    const bagFull = updateSupply(step, frame, dtS);

    if (step.limitS !== undefined) {
      clockS += dtS;
      if (clockS >= step.limitS) {
        fail('Out of time. Starting again.');
      }
    }

    const outside = outOfBounds(frame);
    outsideS = outside ? outsideS + dtS : 0;
    if (outsideS >= OUTSIDE_LIMIT_S) {
      outsideS = 0;
      carryTo(anchor);
    }
    return { bagFull, outside };
  }

  function clearNotes(): void {
    flash = null;
    banner = null;
  }

  return {
    get active() {
      return active;
    },
    get view() {
      return view;
    },
    get save() {
      return save;
    },
    chapters: () =>
      chapters.map(({ id, title, medalS }) => {
        const bestS = save.best[id] ?? null;
        return { id, title, medalS, bestS, medal: bestS !== null && bestS <= medalS };
      }),
    start(from) {
      const wanted = from === 'beginning' ? 0 : from === 'resume' ? save.chapter : from;
      const index = Number.isInteger(wanted) && chapters[wanted] !== undefined ? wanted : 0;
      // Decided again when it comes up again, and until then it has not happened.
      const { ending: _seen, ...before } = save.choices;
      choices = from === 'beginning' ? {} : before;
      active = true;
      finished = false;
      wasAlive = true;
      outsideS = 0;
      inside = null;
      lastWorld = null;
      latte = false;
      lead = null;
      clearNotes();
      commands = [];
      if (from === 'beginning') {
        commands.push({ kind: 'purse', dollars: 0, exact: true });
      } else if (from !== 'resume' || save.migrated === true) {
        commands.push({ kind: 'purse', dollars: chapters[index]?.purse ?? 0, exact: false });
      }
      enterChapter(index, true);
    },
    stop() {
      active = false;
      finished = false;
      commands = [];
      clearNotes();
      view = EMPTY_VIEW;
    },
    step(frame) {
      if (!active) {
        return { view, commands: [] };
      }
      const dtS = Math.min(MAX_STEP_S, Math.max(0, frame.dtS));
      followDoors(frame);
      const { bagFull, outside } = finished ? { bagFull: false, outside: false } : play(frame, dtS);
      updateNotes(dtS);
      if (finished) {
        closingS = Math.max(0, closingS - dtS);
      }
      view = buildView(frame, bagFull, outside);
      return { view, commands: take(frame.world) };
    },
    retry() {
      if (active && !finished) {
        commands = commands.filter((command) => !isPlacement(command));
        restartStep();
      }
    },
    skipChapter() {
      if (!active || finished) {
        return;
      }
      clearNotes();
      timed = false;
      advanceChapter(true);
    },
  };
}
