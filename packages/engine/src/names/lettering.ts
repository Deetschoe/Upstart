/**
 * How a street name is written on a sign here, which is not how it stands in a list.
 *
 * A named street has its name and nothing else: MISSION, HAIGHT. Everything that is not a street
 * says what it is in small letters, because 25th Avenue and 25th Street are miles apart, and a
 * number has its ending raised: 16TH ST.
 */

export interface Lettering {
  /** In capitals. */
  readonly big: string;
  /** Raised after a number. */
  readonly raised: string;
  /** After it, small. */
  readonly small: string;
}

const KINDS = new Set(
  'St Ave Blvd Dr Ln Pl Ct Ter Way Rd Aly Cir Plz Hwy Pkwy Loop Row Park Walk Sq Stps Hl Path Expy'.split(
    ' ',
  ),
);
const cache = new Map<string, Lettering>();

export function letteringOf(name: string): Lettering {
  const known = cache.get(name);
  if (known !== undefined) return known;
  const words = name.split(' ');
  const last = words.at(-1) ?? '';
  const kind = words.length > 1 && KINDS.has(last) ? last : '';
  const rest = kind === '' ? name : words.slice(0, -1).join(' ');
  const number = /^(\d+)(st|nd|rd|th)$/i.exec(rest);
  const lettering = Object.freeze({
    big: (number?.[1] ?? rest).toUpperCase(),
    raised: (number?.[2] ?? '').toUpperCase(),
    small: kind === 'St' && number === null ? '' : kind.toUpperCase(),
  });
  cache.set(name, lettering);
  return lettering;
}
