/**
 * Whose turn it is among lines that all fit: the one that was heard longest ago, and any that was
 * never heard before that. With two or more to choose from, none is ever heard twice in a row.
 */
export function leastHeard(
  lines: readonly string[],
  /** When each was last heard, as a number that only grows. */
  heard: ReadonlyMap<string, number>,
  /** Decides between two that are as new. */
  tie: (line: string) => number,
): string | undefined {
  let best: { readonly line: string; readonly at: number; readonly tie: number } | undefined;
  for (const line of lines) {
    const one = { line, at: heard.get(line) ?? -1, tie: tie(line) };
    if (!best || one.at < best.at || (one.at === best.at && one.tie < best.tie)) best = one;
  }
  return best?.line;
}
