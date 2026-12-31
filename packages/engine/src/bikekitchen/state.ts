/**
 * What the workshop remembers, and how the room asks the street for a bicycle: the room is one
 * layer's and the bicycle another's.
 */

import { defaultStoryStorage, type StoryStorage } from '../gameplay/story-save.js';

const KEYS = Object.freeze({ story: 'upstart.kitchen.story', online: 'upstart.kitchen' });
const MOST = 999;

export interface KitchenBook {
  /** They have been here, so it is on the map. */
  readonly found: boolean;
  /** How many of the free ones they have ridden to the end. */
  readonly worn: number;
}

const NEW: KitchenBook = Object.freeze({ found: false, worn: 0 });

export function parseBook(text: string | null): KitchenBook {
  if (text === null) return NEW;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return NEW;
  }
  if (typeof raw !== 'object' || raw === null) return NEW;
  const worn = 'worn' in raw && typeof raw.worn === 'number' ? raw.worn : 0;
  return {
    found: 'found' in raw && raw.found === true,
    worn: Number.isFinite(worn) ? Math.min(MOST, Math.max(0, Math.floor(worn))) : 0,
  };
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
  try {
    book = parseBook(storage?.getItem(key) ?? null);
  } catch {
    book = NEW;
  }
}

export const kitchenBook = (): KitchenBook => book;

function write(next: KitchenBook): void {
  book = next;
  try {
    storage?.setItem(key, JSON.stringify(next));
  } catch {
    // Full or forbidden: it is remembered until the page is closed.
  }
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
