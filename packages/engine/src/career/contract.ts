/**
 * What a career looks like from the engine's side.
 *
 * The rules live in `@upstart/game`, which the engine must not import. So the engine says here
 * what it needs to be told and what it will report, the game implements it, and `src/career.ts`
 * introduces the two. Everything handed over is plain data that can be drawn as it stands: no
 * layer or panel decides who gets hired, what anything pays or whether a door is locked.
 */

import type { IconName } from '../ui/icons.js';
import type { CompanyCatalogue, CompanyRecord } from '@upstart/shared';

import type { PersonId } from '../people/cast-ids.js';

export type DaySlot = 'morning' | 'afternoon' | 'evening';

/** Somewhere the career can send the player. The layer knows where a company's door is. */
export type CareerTarget =
  | { readonly kind: 'company'; readonly companyId: string }
  | { readonly kind: 'home' }
  | {
      readonly kind: 'spot';
      readonly id: string;
      readonly name: string;
      readonly x: number;
      readonly z: number;
    };

/** The card at the top left. Words about what to do, never anything anybody says. */
export interface CareerCard {
  /** "Monday 4 January, morning". */
  readonly when: string;
  readonly goal: string;
  readonly note: string | null;
  readonly dollars: number;
  readonly target: CareerTarget | null;
  /** The goal in as few words as will do, for beside a picture of where it is. */
  readonly short?: string;
  /** `note` is what has just happened, and worth a moment on screen. */
  readonly isNews?: boolean;
  /** The leaf of the calendar. `slot` counts the parts of the day already used, up to three. */
  readonly day?: { readonly weekday: string; readonly date: number; readonly slot: number };
  /** What the next rent takes, food included, and in how many days. */
  readonly rent?: { readonly dollars: number; readonly inDays: number };
}

/** Somebody in an office, a lobby or on a pavement, and what they have to say just now. */
export interface CareerPerson {
  readonly id: PersonId;
  readonly name: string;
  readonly role: string;
  /**
   * Where they are: at the desk by the door, at a workstation, or in the corner with the sofa.
   * The room decides where that is.
   */
  readonly place: 'reception' | 'desk' | 'lounge';
  readonly says: readonly string[];
  readonly replies: readonly { readonly say: string; readonly answer: readonly string[] }[];
  /** Handed back by {@link CareerDirector.heard}, so the rules know which talk it was. */
  readonly talkId: string;
}

export interface CareerDoor {
  readonly open: boolean;
  /** What is still missing, ready to read: "Needs builder 2. You have 1." Empty when open. */
  readonly missing: readonly string[];
}

export type WorkKind = 'review' | 'support' | 'courier';

export interface SupportTicket {
  readonly id: string;
  readonly from: string;
  readonly text: string;
  /** Two to four answers. Exactly one is `best`. */
  readonly answers: readonly {
    readonly say: string;
    readonly quality: 'best' | 'fine' | 'bad';
    /** What came of it, said straight afterwards. */
    readonly after: string;
  }[];
}

export interface ReviewCard {
  readonly file: string;
  readonly minus?: string;
  readonly plus: string;
  readonly says: string;
  readonly good: boolean;
  readonly why: string;
}

export interface CourierDrop {
  readonly id: string;
  /** What is being carried: "two monitors". */
  readonly item: string;
  readonly target: CareerTarget;
  /** What to do there: "Set it up by the window." */
  readonly todo: string;
}

interface JobBase {
  /** One shift, once. Never the same id twice in a career. */
  readonly shiftId: string;
  readonly companyId: string;
  readonly title: string;
  readonly brief: string;
  /** For a perfect shift. What is really paid is up to the rules. */
  readonly payDollars: number;
}
export interface ReviewJob extends JobBase {
  readonly kind: 'review';
  readonly client: string;
  readonly batteryS: number;
  readonly cardS: readonly [number, number];
  readonly cards: readonly ReviewCard[];
  readonly shipped: string;
}
export interface SupportJob extends JobBase {
  readonly kind: 'support';
  readonly timeS: number;
  /** How long one customer waits before giving up. */
  readonly patienceS: number;
  readonly tickets: readonly SupportTicket[];
}
export interface CourierJob extends JobBase {
  readonly kind: 'courier';
  readonly timeS: number;
  readonly drops: readonly CourierDrop[];
}
export type WorkJob = ReviewJob | SupportJob | CourierJob;

/** How a shift went, as the thing that was played saw it. */
export interface WorkResult {
  readonly shiftId: string;
  readonly finished: boolean;
  /** `0`-`1`. */
  readonly score: number;
  /** For the feedback: "caught 4 of 5 bad changes". */
  readonly detail: string;
}

export interface WorkFeedback {
  readonly paidDollars: number;
  readonly says: string;
  /** "Builder 1 → 2", "Piano By Noon trusts you more". */
  readonly changes: readonly string[];
}

export type PhoneApp = 'messages' | 'jobs' | 'map' | 'bank' | 'calendar' | 'company';

export interface PhoneAction {
  readonly id: string;
  readonly label: string;
  /** Why it cannot be pressed, in words. `null` when it can. */
  readonly blocked: string | null;
  /** The same in pictures. `label` and `blocked` are then only spoken. */
  readonly look?: ActionLook;
}
export interface ActionLook {
  readonly icon: IconName;
  readonly short: string;
  /** What it moves and which way, what it costs, or what is still missing for it. */
  readonly marks: readonly {
    readonly icon: IconName;
    readonly way?: 'up' | 'down';
    readonly text?: string;
  }[];
}
export interface PhoneRow {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  /** Short, at the right: "$90", "Tue 5", "new". */
  readonly meta: string | null;
  readonly unread: boolean;
  /** Where "show me" leads. */
  readonly target: CareerTarget | null;
  readonly actions: readonly PhoneAction[];
  /** How it is drawn until it is opened. Left out, it is the title and a line of the text. */
  readonly look?: PhoneRowLook;
  /** A message: whose conversation it belongs to, and what was said in it. */
  readonly talk?: PhoneTalk;
  /** A job, or one there is to be had. */
  readonly job?: PhoneJob;
}
export interface PhoneTalk {
  /** The same for everything from the same person. */
  readonly id: string;
  readonly name: string;
  /** Whose looks to draw, or `null` for somebody nobody has seen. */
  readonly who: PersonId | null;
  /** The line under the name: where they are. */
  readonly role: string;
  readonly lines: readonly { readonly isMine: boolean; readonly text: string }[];
}
export type JobStamp = 'hired' | 'applied' | 'refused' | 'interview' | 'open' | 'locked';
export interface PhoneJob {
  readonly companyId: string;
  readonly role: string;
  /** What the work is. */
  readonly icon: IconName;
  readonly payDollars: number;
  /** How things stand between the two. */
  readonly stamp: JobStamp;
  /** What there is to do about it, in order. Exactly one is `now`. */
  readonly steps: readonly {
    readonly icon: IconName;
    readonly says: string;
    readonly state: 'done' | 'now' | 'next';
  }[];
  /** Theirs already, and closed until the morning. */
  readonly isNight?: boolean;
}
export interface PhoneRowLook {
  readonly icon: IconName;
  /** As few words as will do. The title itself when left out. */
  readonly short?: string;
  /** How far along it is, for whatever has a number to reach. */
  readonly bar?: { readonly has: number; readonly of: number };
}
export interface PhonePage {
  readonly app: PhoneApp;
  readonly title: string;
  /** One line under the title: the balance, the date. */
  readonly summary: string;
  /** Said when there are no rows. */
  readonly empty: string;
  readonly unread: number;
  readonly rows: readonly PhoneRow[];
}

/** A page of the story, or how a day, a week or a career ended. Closed with one of its buttons. */
export interface CareerPage {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly choices: readonly PhoneAction[];
  /** The numbers the choice is made with, each beside its picture. */
  readonly facts?: readonly PageFact[];
}
export interface PageFact {
  readonly icon: IconName;
  /** The whole of it in words, for whoever does not see the picture. */
  readonly says: string;
  readonly text?: string;
  readonly bar?: { readonly has: number; readonly of: number };
}

/** What sits at a door besides its company. */
export interface OfficeState {
  readonly people: readonly CareerPerson[];
  /** Waiting at the desk that is the player's today, or `null` if none is. */
  readonly work: WorkJob | null;
  /** Said at the desk when there is no work: "Come back tomorrow morning." */
  readonly noWork: string;
}

/** What one company on the map has for this player today. */
export interface StartupOffer {
  readonly companyId: string;
  /**
   * `mine` when the player works there and nothing better is open, `hiring` when the front desk
   * would say yes today or ask for an interview, `locked` when there is a job but not yet for
   * this player, `none` when nobody is wanted.
   */
  readonly state: 'mine' | 'hiring' | 'locked' | 'none';
  readonly role: string | null;
  readonly icon: IconName | null;
  /** For one shift done well. Nought where there is no job. */
  readonly payDollars: number;
  /** What it takes, or whom to ask. Ready to read. */
  readonly text: string;
}

export interface CareerDirector {
  /** Goes up whenever anything below may answer differently. Cheap: asked every frame. */
  readonly revision: number;
  /** What is in the bank. The same money as the wallet's. */
  readonly dollars: number;
  /** `null` while there is nothing worth a card: nobody in Free Roam has asked for work yet. */
  card(): CareerCard | null;
  /** Whether a street door, or an office up the elevator, opens for this player. */
  door(companyId: string): CareerDoor;
  office(companyId: string): OfficeState;
  /** People standing about outdoors, by the spot they are at. */
  outdoors(): readonly (CareerPerson & {
    readonly x: number;
    readonly z: number;
    readonly headingRad: number;
  })[];
  /** Heard somebody out. `choice` is an index into their replies, `null` when there were none. */
  heard(talkId: string, choice: number | null): void;
  /** The player walked in. */
  visited(companyId: string): void;
  begin(shiftId: string): void;
  finish(result: WorkResult): WorkFeedback;
  phone(): readonly PhonePage[];
  /** Every company on the map with what it offers. Left out, the phone has no app for them. */
  startups?(): readonly StartupOffer[];
  /** An action of a phone row or of {@link page}. */
  act(actionId: string): void;
  read(rowId: string): void;
  /** Something to be read before going on, or `null`. */
  page(): CareerPage | null;
  /** Between midnight and the morning, when nothing that pays can be begun. */
  isNight?(): boolean;
  /** The rest of the day is over: in the player's own bed, or in a cell for the night. */
  sleep(isInCell?: boolean): void;
  /** What sleeping now would mean, for the prompt: "to end Monday". */
  sleepPrompt(): string;
  /**
   * Money that changed hands where the career does not look: a coffee, a fare, a tow. It is the
   * same money, so the bank has to hear of it.
   * A refund is no income.
   */
  moved(dollars: number, text: string, isRefund?: boolean): void;
  /** Which bed the rent has paid for. Left out, it is the plain one. */
  bed?(): 'good' | 'plain' | 'bad';
}

/** What the layer is given. Without a director anybody may visit and nobody hires. */
export interface CompaniesOptions {
  readonly catalogue: () => Promise<CompanyCatalogue>;
  readonly director: CareerDirector | null;
  /** Whether the player has a room to sleep in. In Free Roam there is work but there are no days. */
  readonly home?: boolean;
  /** The player sat down at a desk where a shift was waiting. */
  readonly onWork?: (job: WorkJob) => void;
  /** The player has come out of the elevator at a company. */
  readonly onVisit?: (company: CompanyRecord) => void;
  /** A shift is on already, so the desk has nothing more to offer. */
  readonly isWorking?: () => boolean;
  /** The player goes to bed, before {@link CareerDirector.sleep} is told. */
  readonly beforeSleep?: () => void;
  /** The player went to bed, after {@link CareerDirector.sleep} was told. */
  readonly onSleep?: () => void;
}
