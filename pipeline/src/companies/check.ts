/**
 * Reads every page that vouches for an address again, and says which ones still name it.
 *
 * A page that cannot be read proves nothing either way, so this only reports. Whoever runs it
 * changes `curated.json` by hand: a move is news about a company, and not for a script to decide.
 */

import { addressKey } from './address.js';
import type { Curated } from './shortlist.js';
import { USER_AGENT } from './sources.js';

const PAGE_TIMEOUT_MS = 20_000;
const AT_ONCE = 6;
/** The longest street here is "Colin P Kelly Jr Street", and it has a number in front. */
const LONGEST_ADDRESS_WORDS = 7;

export type PageVerdict = 'named' | 'not named' | 'not readable';

export function plainText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|#160|#xa0);/gi, ' ')
    .replace(/\s+/g, ' ');
}

/** Whether an address is somewhere in a text, however either of them spells it. */
export function namesAddress(text: string, address: string): boolean {
  const key = addressKey(address);
  if (key === null) return false;
  // Pages without spaces between their lines: "Acme Inc.582 Market St".
  const words = text.replace(/([a-z])\.(?=\d)/gi, '$1 ').split(/[\s,;:|()"'\\<>]+/);
  return words.some((word, from) => {
    if (!/^(?:\d+[a-z]?|one|two|three|four|five)$/i.test(word)) return false;
    for (let count = 2; count <= LONGEST_ADDRESS_WORDS; count += 1) {
      if (addressKey(words.slice(from, from + count).join(' ')) === key) return true;
    }
    return false;
  });
}

async function readPage(url: string, address: string): Promise<PageVerdict> {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.includes('html')) return 'not readable';
    // The page as it is sent, scripts and all: many keep their text in one.
    const html = await response.text();
    return namesAddress(plainText(html), address) || namesAddress(html, address)
      ? 'named'
      : 'not named';
  } catch {
    return 'not readable';
  }
}

export interface CheckedPage {
  readonly id: string;
  readonly address: string;
  readonly url: string;
  readonly verdict: PageVerdict;
}

export async function checkEvidence(curated: Curated): Promise<readonly CheckedPage[]> {
  const waiting = curated.companies.flatMap(({ id, address, evidence }) =>
    evidence === null ? [] : [{ id, address, url: evidence }],
  );
  const done: CheckedPage[] = [];
  const work = async (): Promise<void> => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
      done.push({ ...next, verdict: await readPage(next.url, next.address) });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return done.sort((a, b) => (a.id < b.id ? -1 : 1));
}
