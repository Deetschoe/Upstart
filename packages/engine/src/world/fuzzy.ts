/**
 * How well something typed in a hurry fits the name of a place. Used by the search on the map, by
 * the address book, and by whoever else has a list of names and somebody typing.
 */

/** The words of a text, without case, accents, apostrophes or signs. */
export function plainWords(text: string): readonly string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, ' ')
    .trim()
    .split(' ')
    .filter((word) => word !== '');
}

/**
 * How many letters are wrong, missing, too many or the wrong way round, up to `most`. One more than
 * that says only that there are more.
 */
export function mistakes(a: string, b: string, most: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const isSame = a[i - 1] === b[j - 1];
      let cost = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (isSame ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cost = Math.min(cost, before[j - 2]! + 1);
      }
      row.push(cost);
      least = Math.min(least, cost);
    }
    if (least > most) return most + 1;
    before = last;
    last = row;
  }
  return last[b.length]!;
}

/** Below this many letters a mistake makes another word of it. */
const ONE_MISTAKE_FROM = 4;
const TWO_MISTAKES_FROM = 8;

/** From 0, another word, to 1, the word. A beginning of it is nearly as good. */
export function wordFit(typed: string, word: string): number {
  if (typed === word) return 1;
  if (word.startsWith(typed)) return 0.8 + (0.15 * typed.length) / word.length;
  const most = typed.length >= TWO_MISTAKES_FROM ? 2 : typed.length >= ONE_MISTAKE_FROM ? 1 : 0;
  // House numbers and numbered streets are either right or another one.
  if (most > 0 && !/^\d/.test(typed)) {
    const wrong = mistakes(typed, word, most);
    if (wrong <= most) return 0.75 - 0.12 * wrong;
    for (const length of [typed.length, typed.length + 1, typed.length - 1]) {
      const begun = mistakes(typed, word.slice(0, length), most);
      if (begun <= most) return 0.62 - 0.12 * begun;
    }
  }
  return typed.length >= 3 && word.includes(typed) ? 0.4 : 0;
}

/**
 * The same for a whole name. Every word typed has to be in it somewhere, in any order; the words of
 * the name that nobody typed cost a little.
 */
export function nameFit(typed: readonly string[], name: readonly string[]): number {
  if (typed.length === 0 || name.length === 0) return 0;
  const left = [...name];
  let sum = 0;
  for (const word of typed) {
    let best = 0;
    let at = -1;
    left.forEach((other, i) => {
      const fit = wordFit(word, other);
      if (fit > best) [best, at] = [fit, i];
    });
    if (at < 0) {
      sum = 0;
      break;
    }
    left.splice(at, 1);
    sum += best;
  }
  const covered = 0.85 + (0.15 * typed.length) / Math.max(typed.length, name.length);
  const begins = wordFit(typed[0]!, name[0]!) > 0.4 ? 1 : 0.92;
  // "vanness" and "sales force" are the same names with the gap elsewhere.
  const joined = typed.length === name.length ? 0 : wordFit(typed.join(''), name.join('')) * 0.95;
  return Math.max((sum / typed.length) * covered * begins, joined);
}
