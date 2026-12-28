/**
 * The bell of the mansion on the corner. It plays a music box somewhere inside, and with every note
 * another of the coloured windows lights up, from the door to the top of the tower. Whoever rings
 * again hears how the waltz goes on.
 */

import { VICTORIAN_UNIFORMS } from '../render/victorian-shader.js';

/** A note, and when it sounds after the bell is pulled. */
export interface Note {
  readonly hz: number;
  readonly atS: number;
}

const BEAT_S = 0.27;
/** Between the bell and the first note. */
const PULL_S = 0.75;
/** How long the windows stay lit after the last note, long enough to go down and look back, and how long they take to go out. */
const HOLD_S = 9;
const FADE_S = 2.5;
const RISE_S = 0.12;

/** As many notes as there are windows. Each a key of a piano, and the beat it comes on. */
const PHRASES: readonly (readonly (readonly [key: number, beat: number])[])[] = Object.freeze([
  [
    [79, 0],
    [83, 1],
    [86, 2],
    [91, 3],
    [90, 5],
    [88, 6],
    [86, 7],
    [83, 8],
    [84, 9],
    [81, 10],
    [83, 11],
    [79, 12],
  ],
  [
    [88, 0],
    [91, 1],
    [88, 2],
    [86, 3],
    [83, 5],
    [84, 6],
    [88, 7],
    [84, 8],
    [83, 9],
    [79, 11],
    [81, 12],
    [86, 13],
  ],
  [
    [74, 0],
    [79, 0.5],
    [83, 1],
    [86, 1.5],
    [91, 2],
    [95, 3],
    [93, 5],
    [91, 6],
    [88, 7],
    [86, 8],
    [90, 9],
    [91, 11],
  ],
]);

const pitchOf = (key: number): number => 440 * 2 ** ((key - 69) / 12);

export class Doorbell {
  private notes: readonly Note[] = [];
  private turn = 0;
  private sinceS = Infinity;
  private struck = 0;

  /** The tune is still playing, and nobody pulls the bell into the middle of it. */
  get isPlaying(): boolean {
    return this.sinceS < (this.notes.at(-1)?.atS ?? 0) + BEAT_S;
  }

  /** What is heard now, for the mixer. */
  ring(): readonly Note[] {
    const phrase = PHRASES[this.turn % PHRASES.length] ?? [];
    this.turn += 1;
    this.sinceS = 0;
    this.struck = 0;
    this.notes = phrase.map(([key, beat]) => ({ hz: pitchOf(key), atS: PULL_S + beat * BEAT_S }));
    return this.notes;
  }

  /** Lights the windows, and says whether one more has come on just now. */
  update(deltaS: number): boolean {
    const { show } = VICTORIAN_UNIFORMS;
    if (this.sinceS === Infinity) return false;
    this.sinceS += deltaS;
    const before = this.struck;
    while ((this.notes[this.struck]?.atS ?? Infinity) <= this.sinceS) this.struck += 1;
    const outS = this.sinceS - (this.notes.at(-1)?.atS ?? 0) - HOLD_S;
    if (outS > FADE_S) {
      this.darken();
      return false;
    }
    const last = this.notes[this.struck - 1]?.atS ?? 0;
    const rising = Math.min(1, (this.sinceS - last) / RISE_S);
    show.value.x = this.struck === 0 ? 0 : this.struck - 1 + rising;
    show.value.y = 1 - Math.max(0, outS / FADE_S);
    return this.struck > before;
  }

  darken(): void {
    this.sinceS = Infinity;
    VICTORIAN_UNIFORMS.show.value.x = 0;
    VICTORIAN_UNIFORMS.show.value.y = 0;
  }
}

/** One window to a note. */
