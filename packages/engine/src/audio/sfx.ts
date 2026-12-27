/**
 * Every sound the game owns, and the two rules that decide how one is chosen.
 *
 * A catalogue rather than a pile of string literals: a name is checked by the compiler, a URL
 * appears once, and the per-sound gain sits next to the file it corrects. The files are served
 * from `public/sfx/`, or the one long one from `content/`, rather than imported, for the same reason the San Francisco model is —
 * putting 2 MB of audio through the bundler would spend the payload budget on bytes that are
 * only fetched if you actually play.
 *
 * No Web Audio here, and no DOM: this file is data and arithmetic, so the parts of the sound
 * design that can be wrong — which variant, how loud — are testable in Node. The adapter that
 * decodes and schedules is `mixer.ts`.
 */

/** Gain is a multiplier on the master bus, applied per sound. `1` is the file as authored. */
export interface SoundDef {
  readonly url: string;
  /**
   * Levelled by ear against `walking`, which is the sound that is on the longest and so is
   * the one everything else has to sit under rather than over.
   */
  readonly gain: number;
}

export type SoundName =
  | 'placeItem'
  | 'impact1'
  | 'impact2'
  | 'impact3'
  | 'trashHit1'
  | 'trashHit2'
  | 'trashBreak'
  | 'drink'
  | 'eat'
  | 'walking'
  | 'carEnter'
  | 'carExit'
  | 'carDriving'
  | 'carHandbrake';

const BASE = '/sfx/';

export const SFX: Readonly<Record<SoundName, SoundDef>> = Object.freeze({
  placeItem: { url: `${BASE}placeitem.wav`, gain: 0.7 },
  // The three impacts are one sound with three takes; they share a level so which one you get
  // is a difference in timbre rather than in volume.
  impact1: { url: `${BASE}impact1.mp3`, gain: 0.65 },
  impact2: { url: `${BASE}impact2.mp3`, gain: 0.65 },
  impact3: { url: `${BASE}impact3.mp3`, gain: 0.65 },
  trashHit1: { url: `${BASE}punchingtrash1.mp3`, gain: 0.8 },
  trashHit2: { url: `${BASE}punchingtrash2.mp3`, gain: 0.8 },
  trashBreak: { url: `${BASE}trashbagbreaks.mp3`, gain: 0.85 },
  drink: { url: `${BASE}drink.mp3`, gain: 0.9 },
  eat: { url: `${BASE}eat.mp3`, gain: 0.9 },
  // Loops for as long as you are moving, so it is mixed under everything else on purpose.
  walking: { url: `${BASE}walking.mp3`, gain: 0.45 },
  carEnter: { url: `${BASE}car-enter.mp3`, gain: 0.8 },
  carExit: { url: `${BASE}cargetout.mp3`, gain: 0.8 },
  carDriving: { url: '/content/sounds/early/car-driving.mp3', gain: 0.5 },
  carHandbrake: { url: `${BASE}carhandbreak.mp3`, gain: 0.7 },
});

/** More than half of all the bytes here, so it is fetched when the first car is near. */
export const FETCHED_LATE: SoundName = 'carDriving';

export const SOUND_NAMES: readonly SoundName[] = Object.freeze(
  Object.keys(SFX) as SoundName[],
) as readonly SoundName[];

/** The three punch impacts, in the order they are picked from. */
export const IMPACTS: readonly SoundName[] = Object.freeze(['impact1', 'impact2', 'impact3']);

/** The two "fist meets bag" takes. The bag bursting is `trashBreak`, which is not a variant. */
export const TRASH_HITS: readonly SoundName[] = Object.freeze(['trashHit1', 'trashHit2']);

/**
 * How long after the key the fist is treated as having landed, in seconds.
 *
 * The swing plays from frame one and the contact frame is about a third of the way into it.
 * Nothing else in the game reads hit timing — the bag bursts on the frame the swing starts,
 * which is documented in `runtime.ts` as a simplification — but a *sound* on that frame is a
 * punch that connects before the arm moves, and the ear notices what the eye forgives. So the
 * audio is delayed to meet the fist rather than the mechanic being moved to meet the audio.
 */
export const IMPACT_DELAY_S = 0.3;

/**
 * Picks one of a set, never the same one twice running.
 *
 * Plain random repeats about a third of the time with three variants, and a repeat is the one
 * outcome that sounds *less* varied than a single sample — it draws attention to the fact that
 * there is a sample at all. `last` is the caller's memory of what it played; pass `null` the
 * first time.
 *
 * @param roll `[0, 1)`, from the caller's generator so a test can pin it.
 */
export function pickVariant<T>(variants: readonly T[], last: T | null, roll: number): T | null {
  if (variants.length === 0) {
    return null;
  }
  const first = variants[0];
  if (variants.length === 1 || first === undefined) {
    return first ?? null;
  }
  const choices = last === null ? variants : variants.filter((variant) => variant !== last);
  // `filter` can empty the list if every entry is the same value; falling back to the whole
  // set is better than returning null for a set that plainly has something in it.
  const pool = choices.length === 0 ? variants : choices;
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(roll * pool.length)));
  return pool[index] ?? null;
}
