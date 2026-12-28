/**
 * The way people in this city talk: cheerful nonsense, one steady voice each.
 *
 * Nothing is recorded. A line of text becomes a list of syllables ({@link planSpeech}), and the
 * syllables become samples ({@link renderSpeech}) the way a mouth does it: a buzz in the throat,
 * three resonances that move from vowel to vowel, and a little noise or a hum for the consonants.
 * Pure arithmetic with no `AudioContext`, so a test can measure every sample of it.
 *
 * The words are never in there. What survives of them is the length, where the pauses fall, and
 * whether it was asked, shouted or merely said.
 */

export interface SpeechVoice {
  /** The note they talk on. */
  readonly hz: number;
  /** Syllables a second. */
  readonly rate: number;
  /** The length of the throat, as resonances: below one is a big slow person. */
  readonly size: number;
  /** How far they wander from their note, 0..1. */
  readonly swing: number;
  /** 0..1. */
  readonly breath: number;
  /** A shake in the note, 0..1: old, cold or nervous. */
  readonly shake: number;
  /** A creak under it, 0..1. */
  readonly gruff: number;
}

export interface Syllable {
  readonly atS: number;
  readonly lengthS: number;
  readonly fromHz: number;
  readonly toHz: number;
  /** Indexes into the vowels. The mouth moves from one to the other. */
  readonly vowel: number;
  readonly glideTo: number;
  readonly onset: 'none' | 'hum' | 'pop' | 'glide' | 'hush';
  readonly loud: number;
}

export interface Speech {
  readonly syllables: readonly Syllable[];
  readonly durationS: number;
}

export interface SpeechPace {
  /** How fast the text appears, which is what the voice keeps up with. */
  readonly lettersPerS: number;
  /** Extra seconds after these, when a space follows. */
  readonly pauses: Readonly<Record<string, number>>;
}

/** Pace of the bubbles and shouts, where no text is typing itself out. */
export const STREET_PACE: SpeechPace = Object.freeze({
  lettersPerS: 32,
  pauses: Object.freeze({ ',': 0.1, '.': 0.2, '!': 0.2, '?': 0.22, '…': 0.25, ':': 0.12 }),
});

/** Resonances of an ordinary throat, in hertz: ah, eh, ee, oh, oo, uh, ay. */
const VOWELS: readonly (readonly [number, number, number])[] = Object.freeze([
  [760, 1250, 2550],
  [560, 1800, 2550],
  [330, 2250, 2950],
  [480, 900, 2450],
  [360, 850, 2300],
  [610, 1180, 2450],
  [470, 2050, 2700],
]);
const VOWEL_OF: Readonly<Record<string, number>> = Object.freeze({
  a: 0,
  e: 1,
  i: 2,
  o: 3,
  u: 4,
  y: 6,
});

/** The ones who had better sound like themselves. Everybody else is worked out from their name. */
const KNOWN: Readonly<Record<string, Partial<SpeechVoice>>> = Object.freeze({
  lupe: { hz: 236, rate: 7.6, size: 1.13, swing: 0.8, gruff: 0 },
  gus: { hz: 104, rate: 4.7, size: 0.9, swing: 0.35, shake: 0.35, gruff: 0.5 },
  infraEngineer: { hz: 188, rate: 6.4, size: 1.05, swing: 0.35, gruff: 0.1 },
  investor: { hz: 118, rate: 5.6, size: 0.93, swing: 0.45, gruff: 0.25 },
  wrapperFounder: { hz: 162, rate: 8.2, size: 1.02, swing: 0.85, shake: 0.1 },
  nightCoder: { hz: 150, rate: 5.2, size: 1, swing: 0.2, breath: 0.5 },
  nimby: { hz: 208, rate: 5.8, size: 1.08, swing: 0.6, shake: 0.3 },
  vinylSeller: { hz: 112, rate: 4.8, size: 0.9, swing: 0.3, breath: 0.35 },
  plantDealer: { hz: 218, rate: 5.6, size: 1.1, swing: 0.55, breath: 0.35 },
  promptPoet: { hz: 226, rate: 5.2, size: 1.12, swing: 0.95, breath: 0.4 },
  growthHacker: { hz: 172, rate: 8.4, size: 1.03, swing: 1, gruff: 0 },
  funemployed: { hz: 128, rate: 4.4, size: 0.94, swing: 0.3, breath: 0.35 },
  skater: { hz: 196, rate: 7, size: 1.08, swing: 0.6 },
  doomer: { hz: 122, rate: 4.8, size: 0.95, swing: 0.2, shake: 0.35 },
  optimist: { hz: 244, rate: 7.4, size: 1.15, swing: 1 },
});

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** A small repeatable dice: the same words from the same person always sound the same. */
function dice(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `id` is whatever stays the same about somebody: a name, or a number for a passer-by. */
export function voiceFor(id: string): SpeechVoice {
  const random = dice(hash(id));
  // High and low are two crowds rather than one long middle.
  const low = random() < 0.5;
  const hz = low ? 108 + random() * 50 : 178 + random() * 70;
  return {
    hz,
    rate: 5.2 + random() * 2.6,
    size: low ? 0.9 + random() * 0.12 : 1.04 + random() * 0.12,
    swing: 0.35 + random() * 0.55,
    breath: 0.12 + random() * 0.25,
    shake: random() < 0.2 ? 0.25 : 0.05,
    gruff: low ? random() * 0.35 : random() * 0.1,
    ...KNOWN[id],
  };
}

export function planSpeech(
  text: string,
  voice: SpeechVoice,
  options: { readonly pace?: SpeechPace; readonly loud?: boolean } = {},
): Speech {
  const { pace = STREET_PACE, loud = false } = options;
  const random = dice(hash(text) ^ Math.round(voice.hz * 97));
  const everyS = 1 / voice.rate;
  const drafts: { atS: number; vowel: number; onset: Syllable['onset']; sentence: number }[] = [];
  const ends: { asked: boolean; shouted: boolean }[] = [];
  let sentence = 0;
  let clockS = 0;
  let freeS = 0;
  let before = ' ';
  for (let i = 0; i < text.length; i += 1) {
    const letter = (text[i] ?? '').toLowerCase();
    const vowel = VOWEL_OF[letter];
    if (/[a-z0-9]/.test(letter) && clockS >= freeS) {
      drafts.push({
        atS: clockS,
        vowel: vowel ?? Math.floor(random() * VOWELS.length),
        onset: onsetOf(vowel === undefined ? letter : before),
        sentence,
      });
      freeS = clockS + everyS * (0.88 + random() * 0.24);
    }
    if (/[.!?…]/.test(letter) && !/[.!?…]/.test(text[i + 1] ?? ' ')) {
      ends[sentence] = { asked: letter === '?', shouted: letter === '!' };
      sentence += 1;
    }
    clockS += 1 / pace.lettersPerS + (text[i + 1] === ' ' ? (pace.pauses[letter] ?? 0) : 0);
    before = letter;
  }

  const wide = 0.05 + voice.swing * 0.13;
  const syllables = drafts.map((draft, index): Syllable => {
    const fellows = drafts.filter((one) => one.sentence === draft.sentence);
    const place = fellows.length < 2 ? 1 : fellows.indexOf(draft) / (fellows.length - 1);
    const next = drafts[index + 1];
    const end = ends[draft.sentence] ?? { asked: false, shouted: false };
    // Said: starts a little high and settles. Asked: up at the end. Shouted: high throughout.
    const tune = end.asked
      ? -0.03 + 0.3 * Math.max(0, place - 0.55) * 2.2
      : end.shouted
        ? 0.13 + 0.06 * Math.sin(place * Math.PI)
        : 0.07 - 0.15 * place;
    const wander = (random() * 2 - 1) * wide;
    const fromHz = voice.hz * (1 + tune + wander) * (loud ? 1.12 : 1);
    const isLast = place === 1;
    const bend = end.asked && isLast ? 0.2 : isLast ? -0.09 : (random() * 2 - 1) * wide * 0.6;
    const gapS = (next?.atS ?? draft.atS + everyS * 1.5) - draft.atS;
    return {
      atS: draft.atS,
      lengthS: Math.min(everyS * (isLast ? 1.35 : 1.02), gapS * 1.04),
      fromHz,
      toHz: fromHz * (1 + bend),
      vowel: draft.vowel,
      glideTo: random() < 0.4 ? Math.floor(random() * VOWELS.length) : draft.vowel,
      onset: draft.onset,
      loud: (loud || end.shouted ? 1 : 0.76) * (0.88 + random() * 0.16),
    };
  });
  const last = syllables[syllables.length - 1];
  return { syllables, durationS: last === undefined ? 0 : last.atS + last.lengthS + 0.03 };
}

function onsetOf(letter: string): Syllable['onset'] {
  if ('mnl'.includes(letter)) return 'hum';
  if ('bdgpt'.includes(letter)) return 'pop';
  if ('wrjy'.includes(letter)) return 'glide';
  if ('sfhzvcx'.includes(letter)) return 'hush';
  return 'none';
}

/** Enough for everything a small speaker plays of a voice. The mixer resamples. */
export const SPEECH_RATE = 24_000;
/** Loudest sample of any line. The rest of the mix is made with room for one of these. */
export const SPEECH_PEAK = 0.5;
/** Fades at both ends of a syllable. Any shorter and it is a click. */
const RISE_S = 0.018;
const FALL_S = 0.045;
const STRENGTHS = Object.freeze([1, 0.95, 0.5] as const);
const WIDTHS_HZ = Object.freeze([95, 130, 190] as const);
/** Sound leaves a mouth brighter than it was inside. How much of the last sample is taken off. */
const LIPS = 0.72;
/** The resonances move slowly, so they need not be worked out for every sample. */
const BLOCK = 32;

/** The whole line at once. */
export function renderSpeech(speech: Speech, voice: SpeechVoice): Float32Array {
  const work = renderingSpeech(speech, voice);
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

/**
 * Three resonators fed by a buzz, in one pass over the samples of each syllable.
 *
 * It stops for breath after every syllable. A line takes 5 to 15 ms, and the first one of a
 * session 40, which is two frames nobody sees if it is all done in one.
 */
export function* renderingSpeech(
  speech: Speech,
  voice: SpeechVoice,
): Generator<void, Float32Array> {
  const out = new Float32Array(Math.ceil((speech.durationS + 0.05) * SPEECH_RATE));
  const random = dice(Math.round(voice.hz * 1000) ^ speech.syllables.length);
  const one = new Float32Array(SPEECH_RATE);
  for (const syllable of speech.syllables) {
    const count = Math.min(one.length, Math.floor(syllable.lengthS * SPEECH_RATE));
    if (count < 200) continue;
    let energy = 0;
    let phase = random();
    let soft = 0;
    let hiss = 0;
    let before = 0;
    const y1 = [0, 0, 0];
    const y2 = [0, 0, 0];
    const gainOf = [0, 0, 0];
    const poleOf = [0, 0, 0];
    const widthOf = [0, 0, 0];
    const from = VOWELS[syllable.vowel] ?? [600, 1200, 2500];
    const to = VOWELS[syllable.glideTo] ?? from;
    // A consonant is where the mouth starts from: nearly shut, and opening.
    const closed = syllable.onset === 'none' ? 0 : syllable.onset === 'glide' ? 0.55 : 0.35;
    const openS = syllable.onset === 'glide' ? 0.07 : 0.04;
    for (let i = 0; i < count; i += 1) {
      const t = i / SPEECH_RATE;
      const along = i / count;
      if (i % BLOCK === 0) {
        const shut = closed * Math.max(0, 1 - t / openS);
        for (let k = 0; k < 3; k += 1) {
          const a = from[k] ?? 0;
          const b = to[k] ?? a;
          const hz = (a + (b - a) * along) * voice.size * (1 - shut * (k === 0 ? 1 : 0.35));
          const width = WIDTHS_HZ[k] ?? 100;
          const r = Math.exp((-Math.PI * width) / SPEECH_RATE);
          widthOf[k] = r * r;
          const turn = (2 * Math.PI * Math.min(hz, 9000)) / SPEECH_RATE;
          poleOf[k] = 2 * r * Math.cos(turn);
          // A resonator is louder the lower it is tuned. Without the sine it is all chest.
          gainOf[k] = (STRENGTHS[k] ?? 0) * (1 - r) * 2 * Math.sin(turn);
        }
      }
      const shake = 1 + voice.shake * 0.035 * Math.sin(2 * Math.PI * 6.2 * (syllable.atS + t));
      const hz = (syllable.fromHz + (syllable.toHz - syllable.fromHz) * along) * shake;
      const step = hz / SPEECH_RATE;
      phase += step;
      if (phase >= 1) phase -= 1;
      // A throat closes softly: a saw with its corner rounded off, and then rounded again.
      let buzz = 1 - 2 * phase;
      if (phase < step) buzz += (phase / step - 1) ** 2 * -1;
      else if (phase > 1 - step) buzz += ((phase - 1) / step + 1) ** 2;
      if (voice.gruff > 0)
        buzz *= 1 - voice.gruff * 0.45 * (Math.sin(Math.PI * hz * t) > 0 ? 1 : 0);
      soft += (buzz - soft) * 0.55;
      hiss += (random() * 2 - 1 - hiss) * 0.55;
      const breathy = voice.breath * 0.12 + (syllable.onset === 'hush' ? hushAt(t) : 0);
      const source = soft * voicedAt(syllable.onset, t) + hiss * breathy;
      let sum = 0;
      for (let k = 0; k < 3; k += 1) {
        const y =
          (gainOf[k] ?? 0) * source +
          (poleOf[k] ?? 0) * (y1[k] ?? 0) -
          (widthOf[k] ?? 0) * (y2[k] ?? 0);
        y2[k] = y1[k] ?? 0;
        y1[k] = y;
        sum += k === 1 ? -y : y;
      }
      const left = (count - i) / SPEECH_RATE;
      const value = (sum - before * LIPS) * ease(t / RISE_S) * ease(left / FALL_S);
      before = sum;
      one[i] = value;
      energy += value * value;
    }
    // Every syllable as loud as the last, whichever vowel it landed on.
    const level = (0.15 * syllable.loud) / Math.max(1e-6, Math.sqrt(energy / count));
    const start = Math.floor(syllable.atS * SPEECH_RATE);
    for (let i = 0; i < count && start + i < out.length; i += 1) {
      out[start + i] = (out[start + i] ?? 0) + (one[i] ?? 0) * level;
    }
    yield;
  }
  // Rounded off rather than cut off, whatever two overlapping syllables add up to.
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Math.tanh((out[i] ?? 0) / SPEECH_PEAK) * SPEECH_PEAK;
  }
  return out;
}

const ease = (x: number): number => (x >= 1 ? 1 : x <= 0 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * x));

const hushAt = (t: number): number => 0.5 * Math.max(0, 1 - t / 0.05);

function voicedAt(onset: Syllable['onset'], t: number): number {
  switch (onset) {
    case 'pop':
      return t < 0.012 ? 0.25 : 1;
    case 'hum':
      return 0.55 + 0.45 * ease(t / 0.05);
    case 'hush':
      return ease(t / 0.045);
    case 'glide':
    case 'none':
      return 1;
  }
}
