/**
 * What a chapter is made of. `story-script.ts` fills these in and `story.ts` runs them.
 *
 * Coordinates are local ENU metres (+x east, +z south), in the Mission.
 */

import type { PersonId } from '../people/cast-ids.js';
import type { ProjectId } from '../places/diff-cards.js';
import type { StagedPerson, WorldKind } from '../runtime/world-layer.js';
import type { ChoiceKey, ConditionKey } from './company.js';
import type { ItemKind } from './inventory.js';
import type { SiteId } from './place-sites.js';

export interface Spot {
  readonly x: number;
  readonly z: number;
  /** Shown in the objective when the spots of a step may be visited in any order. */
  readonly name?: string;
}

export interface Pose extends Spot {
  /** Forward is `(sin θ, cos θ)`: 0 faces south, π north, π/2 east. */
  readonly headingRad: number;
}

/** What the player did, as the story hears about it. */
export type StoryEventKind =
  /** Left the ground. */
  | 'jump'
  /** A punch landed on a bag or a city bin. */
  | 'binHit'
  /** A bag burst. */
  | 'binBroke'
  /** Something went into the bag from the street or a bin. */
  | 'pickup'
  /** Ate or drank. */
  | 'use'
  | 'craft'
  | 'place'
  | 'turn'
  | 'mapOpen'
  /** Heard somebody out. `who` says who, and `choice` which answer they were given. */
  | 'talk'
  /** Went through a door. `place` says which. */
  | 'enter'
  | 'leave'
  /** Paid for something. */
  | 'buy'
  /** Finished a piece of work on the laptop. `place` says which piece. */
  | 'ship'
  /** Stepped into a robotaxi. */
  | 'ride'
  /** Booked a flight, got through security, reached the gate. */
  | 'ticket'
  | 'security'
  | 'gate';

export type TravelBy = 'any' | 'foot' | 'bike' | 'car';

/** Only for players who decided this earlier. */
export interface When {
  readonly key: ConditionKey;
  readonly is: readonly string[];
}

export interface StoryPerson extends StagedPerson {
  readonly when?: When;
  /** Stands wherever the last person who was followed or chased stopped, instead of at `at`. */
  readonly stay?: boolean;
}

export interface Wanted {
  readonly id: PersonId;
  readonly name: string;
  /** Which of their replies convince them. Without it, hearing them out is enough. */
  readonly right?: readonly number[];
}

export type Goal =
  | {
      readonly kind: 'visit';
      readonly spots: readonly Spot[];
      readonly inOrder: boolean;
      readonly radiusM: number;
      readonly by: TravelBy;
    }
  | {
      readonly kind: 'count';
      readonly event: StoryEventKind;
      readonly item?: ItemKind;
      readonly who?: PersonId;
      readonly place?: string;
      readonly times: number;
      /** Count from the start of the chapter, so doing it a step early still counts. */
      readonly wholeChapter?: boolean;
      /** Counts only within this distance of the step's marker. */
      readonly withinM?: number;
      /** Having this already is as good as doing it. */
      readonly orHolding?: ItemKind;
    }
  /** Hear each of them out, in any order. They stand where the step's `people` puts them. */
  | {
      readonly kind: 'meet';
      readonly who: readonly Wanted[];
      /** Found by what the objective says about them: no light on them until this long has passed. */
      readonly hideS?: number;
    }
  /** Put a decision to somebody. Their replies stand in the order of `values`. */
  | {
      readonly kind: 'choose';
      readonly who: PersonId;
      readonly name: string;
      readonly key: ChoiceKey;
      readonly values: readonly string[];
    }
  | { readonly kind: 'have'; readonly item: ItemKind }
  /** Get to this much in the pocket, in any of the ways there are. */
  | { readonly kind: 'earn'; readonly dollars: number }
  /** Sit down in a café with a latte and finish this piece of work. */
  | { readonly kind: 'laptop'; readonly project: ProjectId }
  /** Walk behind somebody without being noticed and without losing them. */
  | {
      readonly kind: 'follow';
      readonly who: PersonId;
      readonly route: readonly Spot[];
      readonly paceMps: number;
      readonly nearM: number;
      readonly farM: number;
    }
  /** Run somebody down before they reach the end of the route. They stop for breath now and then. */
  | {
      readonly kind: 'catch';
      readonly who: PersonId;
      readonly route: readonly Spot[];
      readonly paceMps: number;
    }
  /**
   * Get to the airport's side of the world. Waiting at `from` is enough: a car comes. So is
   * having gone there in any other way.
   */
  | { readonly kind: 'arrive'; readonly from: Spot; readonly radiusM: number }
  | { readonly kind: 'board'; readonly vehicle: 'bike' | 'car' };

export interface Step {
  readonly id: string;
  /** Everything the player has to know: nothing else is going to tell them. */
  readonly objective: string;
  readonly goal: Goal;
  /** Left out for players who decided otherwise. */
  readonly when?: When;
  readonly marker?: Spot;
  /** Kept in the bag until the goal has used them. */
  readonly supply?: {
    readonly item: ItemKind;
    readonly count: number;
    /** Wait this long without progress before topping up. Short by default. */
    readonly afterS?: number;
  };
  /** Bags put out when the step begins, and one more whenever nothing has happened for a while. */
  readonly bags?: { readonly start: number; readonly spots: readonly Spot[] };
  /** Where the step's vehicle is put if the player has none within reach. */
  readonly vehicleAt?: Pose;
  readonly limitS?: number;
  /** Topped up to this many dollars, so nobody is turned away at a till the story sent them to. */
  readonly dollars?: number;
  /** Paid out when the step ends. */
  readonly pays?: number;
  /** The shop the step is done in, whose own door is therefore not worth pointing at. */
  readonly inside?: SiteId;
  /** Off the clock: there is no medal for leaving a party early. */
  readonly untimed?: boolean;
  /** Who is standing where. The people layer draws them and does the talking. */
  readonly people?: readonly StoryPerson[];
  /** Handed over when the step ends. */
  readonly gives?: ItemKind;
  /** What the company is worth meanwhile, when that is not what the last chapter left it at. */
  readonly worth?: number;
  /**
   * Where the step happens: the Mission unless it says otherwise. `any` is for the steps that
   * end with being driven off. A step in the city cannot have spots, markers or a vehicle.
   */
  readonly world?: WorldKind | 'any';
  /** Moves on by itself after this long without progress, for steps that wait on somebody. */
  readonly letGo?: { readonly afterS: number };
  /** Shown on the card once the player has been at it for a while. */
  readonly hint?: string;
  /** How much of the party is standing in the lot. See `story-party.ts`. */
  readonly party?: PartyStage;
}

/** `gathering` is guests and lights; `on` adds what the player was sent to fetch. */
export type PartyStage = 'gathering' | 'on';

export interface Chapter {
  /** Stable: best times are saved under it. */
  readonly id: string;
  readonly title: string;
  /** Where a resumed chapter puts the player. */
  readonly start: Pose;
  /** Finishing within this many seconds earns the medal. */
  readonly medalS: number;
  /** Shown with the finishing time: what came of it. */
  readonly unlocks?: string;
  /** What finishing it pays. */
  readonly pays?: number;
  /** What the company is worth once it is finished, before `company.ts` adds what was decided. */
  readonly worth: number;
  /** The least a player arrives with when the chapter is started from a menu or an older save. */
  readonly purse: number;
  /** Puts the player at `start` even when they have just finished the chapter before. */
  readonly carry?: boolean;
  readonly steps: readonly Step[];
}

/** Something somebody pays for, on the side. Asking them starts it. */
export interface Job {
  readonly giver: PersonId;
  readonly pays: number;
  readonly step: Step;
}
