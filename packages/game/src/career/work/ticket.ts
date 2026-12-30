/** Somebody who wants something, what could be said to them, and what comes of each. */

import type { SupportTicket } from '@upstart/engine';

import type { SupportTemplate } from './types.js';

type Answer = SupportTicket['answers'][number];
type Ticket = Omit<SupportTicket, 'id'>;

export const best = (say: string, after: string): Answer =>
  Object.freeze({ say, quality: 'best', after });
export const fine = (say: string, after: string): Answer =>
  Object.freeze({ say, quality: 'fine', after });
export const bad = (say: string, after: string): Answer =>
  Object.freeze({ say, quality: 'bad', after });

export const ticket = (from: string, text: string, ...answers: readonly Answer[]): Ticket => ({
  from,
  text,
  answers: Object.freeze(answers),
});

export const shift = (
  about: Omit<SupportTemplate, 'tickets'>,
  ...tickets: readonly Ticket[]
): SupportTemplate =>
  Object.freeze({
    ...about,
    tickets: Object.freeze(
      tickets.map((asked, i) => Object.freeze({ id: `${about.id}-${String(i + 1)}`, ...asked })),
    ),
  });
