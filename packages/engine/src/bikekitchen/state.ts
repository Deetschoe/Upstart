/**
 * What the workshop remembers, and how the room asks the street for a bicycle: the room is one
 * layer's and the bicycle another's.
 */

import { defaultStoryStorage, type StoryStorage } from '../gameplay/story-save.js';
import { attempt } from '../vehicle/garage-save.js';

const KEYS = { story: 'upstart.kitchen.story', online: 'upstart.kitchen' };
const MOST = 999;

export interface KitchenBook {
  /** They have been here, so it is on the map. */
  readonly found: boolean;
  /** How many of the free ones they have ridden to the end. */
  readonly worn: number;
}

const NEW: KitchenBook = { found: false, worn: 0 };

export function parseBook(text: string | null): KitchenBook {
  const raw = attempt(() => JSON.parse(text ?? '') as Partial<KitchenBook> | null);
  const worn = Math.floor(Number(raw?.worn));
  return { found: raw?.found === true, worn: Math.min(MOST, Math.max(0, worn || 0)) };
}

let storage: StoryStorage | null = null;
let key: string = KEYS.online;
let book = NEW;
/** One has died since the last visit, and everybody in there can see it in their face. */
let isBack = false;
let isWanted = false;

export function openBook(
  isStory: boolean,
  from: StoryStorage | null = defaultStoryStorage(),
): void {
  storage = from;
  key = isStory ? KEYS.story : KEYS.online;
  isBack = false;
  isWanted = false;
  book = parseBook(attempt(() => storage?.getItem(key) ?? null));
}

export const kitchenBook = (): KitchenBook => book;

function write(next: KitchenBook): void {
  book = next;
  attempt(() => storage?.setItem(key, JSON.stringify(next)));
}

/** Somebody has begun again, and has never been here. */
export function newBook(): void {
  isBack = false;
  isWanted = false;
  write(NEW);
}

export function foundKitchen(): void {
  if (!book.found) write({ ...book, found: true });
}

export function wornOut(): void {
  isBack = true;
  write({ ...book, worn: Math.min(MOST, book.worn + 1) });
}

/** What the volunteer by the door says to whoever has just come in. */
export function welcome(): readonly string[] {
  if (!isBack) {
    return book.worn === 0
      ? ['The ones by the door are free. There is a reason they are by the door.']
      : ['Take another. We are not going to run out.'];
  }
  const lines = [
    'It made it that far? We had a bet on.',
    'You walked back. Everybody walks back.',
    'Was it the chain? It is always the chain, unless it is the wheel.',
    'We wrote its name on the board. Take another.',
    'That one had already died twice. You were not to know.',
  ];
  return [lines[(book.worn - 1) % lines.length] ?? 'Take another.'];
}

/** Somebody has looked them in the eye by now. */
export function saidHello(): void {
  isBack = false;
}

/** From inside: one of the free ones, please. */
export function askForBicycle(): void {
  isWanted = true;
}

/** Whether somebody asked. Asking is answered once. */
export function takeAsked(): boolean {
  const was = isWanted;
  isWanted = false;
  return was;
}
