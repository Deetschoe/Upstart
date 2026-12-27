/**
 * Luck that can be looked up. Every roll is named, and the same name in the same career always
 * comes out the same, so loading a save never deals different cards.
 */

/** `0`-`1`, from a career's seed and what the roll is for. */
export function roll(seed: number, ...what: readonly (string | number)[]): number {
  // FNV-1a over the words, then one avalanche: neighbouring names must not give neighbouring rolls.
  let hash = 2166136261;
  const words = `${seed}|${what.join('|')}`;
  for (let i = 0; i < words.length; i += 1) {
    hash = Math.imul(hash ^ words.charCodeAt(i), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function pick<T>(
  list: readonly T[],
  seed: number,
  ...what: readonly (string | number)[]
): T | undefined {
  return list[Math.floor(roll(seed, ...what) * list.length)];
}

/** The same things in an order of their own. */
export function shuffled<T>(
  list: readonly T[],
  seed: number,
  ...what: readonly (string | number)[]
): readonly T[] {
  return list
    .map((item, index) => ({ item, at: roll(seed, ...what, index) }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}
