/** The one rule about the laptop: it opens at a café table, over a latte bought on this visit. */

export type LaptopAnswer = 'open' | 'needs-seat' | 'needs-latte';

export function canUseLaptop(now: {
  readonly seatedIndoors: boolean;
  readonly latteBoughtThisVisit: boolean;
}): LaptopAnswer {
  if (!now.seatedIndoors) return 'needs-seat';
  return now.latteBoughtThisVisit ? 'open' : 'needs-latte';
}
