import { describe, expect, it } from 'vitest';
import { CAST } from '../people/cast.js';
import {
  planSpeech,
  renderSpeech,
  SPEECH_PEAK,
  SPEECH_RATE,
  STREET_PACE,
  voiceFor,
} from './gibberish.js';

const LINE = 'It works on my machine. Would you like to see my machine?';

describe('a voice', () => {
  it('is the same every time, and not the same as the next person’s', () => {
    expect(voiceFor('gus')).toEqual(voiceFor('gus'));
    const all = CAST.map(({ id }) => JSON.stringify(voiceFor(id)));
    expect(new Set(all).size).toBe(all.length);
  });

  it('talks for longer when there is more to say, and never for long', () => {
    const voice = voiceFor('lupe');
    const short = planSpeech('Hi.', voice);
    const long = planSpeech(LINE, voice);
    expect(short.syllables.length).toBeGreaterThan(0);
    expect(long.durationS).toBeGreaterThan(short.durationS * 2);
    expect(planSpeech('x'.repeat(110), voice).durationS).toBeLessThan(6);
    expect(planSpeech('', voice).syllables).toHaveLength(0);
    const { syllables } = long;
    for (const [index, { atS, lengthS }] of syllables.entries()) {
      expect(atS + lengthS).toBeLessThanOrEqual((syllables[index + 1]?.atS ?? Infinity) + 0.05);
    }
  });

  it('says a line the same way twice', () => {
    const voice = voiceFor('lupe');
    expect(planSpeech(LINE, voice)).toEqual(planSpeech(LINE, voice));
  });

  it('goes up at the end of a question, and louder for an exclamation', () => {
    const voice = voiceFor('infraEngineer');
    const lastOf = (text: string) =>
      planSpeech(text, voice, { pace: STREET_PACE }).syllables.at(-1);
    const asked = lastOf('You own a bike?');
    const said = lastOf('You own a bike.');
    expect(asked?.toHz ?? 0).toBeGreaterThan(said?.toHz ?? Infinity);
    expect(lastOf('You own a bike!')?.loud ?? 0).toBeGreaterThan(said?.loud ?? Infinity);
  });

  it('never clips, clicks or leaves an offset, for anybody in the cast', () => {
    for (const { id } of CAST.slice(0, 12)) {
      const voice = voiceFor(id);
      const samples = renderSpeech(planSpeech('Hey! Is that a bike? Regards.', voice), voice);
      let peak = 0;
      let sum = 0;
      let step = 0;
      for (const [index, sample] of samples.entries()) {
        peak = Math.max(peak, Math.abs(sample));
        sum += sample;
        step = Math.max(step, Math.abs(sample - (samples[index - 1] ?? 0)));
      }
      expect(peak, id).toBeLessThanOrEqual(SPEECH_PEAK);
      expect(peak, id).toBeGreaterThan(0.1);
      expect(Math.abs(sum / samples.length), id).toBeLessThan(0.01);
      expect(step, id).toBeLessThan(0.3);
      expect(Math.abs(samples[0] ?? 1), id).toBeLessThan(0.01);
      expect(Math.abs(samples.at(-1) ?? 1), id).toBeLessThan(0.01);
      expect(samples.length / SPEECH_RATE).toBeLessThan(5);
    }
  });
});
