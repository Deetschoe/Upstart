/**
 * When two company names are the same name.
 *
 * Exact after normalising, and never close enough: "Focal" and "Focal Systems" are two companies.
 */

/** What a company is in law, which nobody says out loud. Taken off the end only. */
const LEGAL_ENDINGS: ReadonlySet<string> = new Set([
  'inc',
  'incorporated',
  'llc',
  'ltd',
  'limited',
  'corp',
  'corporation',
  'co',
  'company',
  'pbc',
  'lp',
  'llp',
  'plc',
]);

/** Lower case, plain letters, no punctuation, no legal ending. Empty when nothing is left. */
export function normaliseName(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replaceAll("'", '')
    // "L.L.C." is one word, and "Acme.co" is two.
    .replace(/\b(?:[a-z]\.){2,}/g, (letters) => letters.replaceAll('.', ''))
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '');
  while (words.length > 1 && LEGAL_ENDINGS.has(words.at(-1) ?? '')) words.pop();
  return words.join(' ');
}
