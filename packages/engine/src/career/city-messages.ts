/**
 * The city writes now and then: a startup somebody has been up to see, a café that sold them a
 * coffee. It never wants anything.
 *
 * One line, once from each of them, some time after they were there and never two close together.
 * Only the companies the game made up do it. Nobody real is made to say anything.
 */

import type { MapPin } from '../ui/map-pins.js';

/** Between two of them, whoever they are from. */
export const CITY_GAP_S = 300;
/** Long enough to be out of the door again. */
export const CITY_LATER_S = 25;
/** Somebody who runs through ten offices does not hear from all ten for an hour. */
const MOST_WAITING = 2;

const FROM_STARTUP = Object.freeze([
  'Good to meet you. The door is open.',
  'You left before the cake. There is always cake.',
  'The plant by the window likes you.',
  'Nice shoes, says the front desk.',
  'Thanks for coming up all those stairs.',
  'Same time tomorrow? We have chairs.',
]);
const FROM_CAFE = Object.freeze([
  'Thank you! Come back while it is hot.',
  'That was the good roast. Enjoy it.',
  'We know your order now.',
  'Thanks. The window seat is yours.',
]);

export interface CityLine {
  readonly from: string;
  readonly text: string;
  readonly kind: 'startup' | 'cafe';
  readonly place: MapPin;
}

export interface CityMessages {
  /** They were there. */
  met(kind: CityLine['kind'], place: MapPin, name?: string): void;
  /** What has come by now, once. */
  step(deltaS: number): CityLine | null;
}

export function createCityMessages(random: () => number = Math.random): CityMessages {
  const known = new Set<string>();
  const waiting: { readonly line: CityLine; atS: number }[] = [];
  let nowS = 0;
  let nextS = 0;
  return {
    met(kind, place, name = place.name): void {
      if (known.has(name) || waiting.length >= MOST_WAITING) return;
      known.add(name);
      const lines = kind === 'cafe' ? FROM_CAFE : FROM_STARTUP;
      const text = lines[Math.floor(random() * lines.length)] ?? lines[0] ?? '';
      waiting.push({ line: { from: name, text, kind, place }, atS: nowS + CITY_LATER_S });
    },
    step(deltaS): CityLine | null {
      nowS += deltaS;
      const [first] = waiting;
      if (first === undefined || nowS < first.atS || nowS < nextS) return null;
      waiting.shift();
      nextS = nowS + CITY_GAP_S;
      return first.line;
    },
  };
}
