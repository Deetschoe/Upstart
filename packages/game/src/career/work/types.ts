/**
 * What a shift is made of before anybody has been hired for it.
 *
 * A template is the content alone: no company, no pay and no shift id. `jobs.ts` adds those when
 * the shift is offered, and turns a courier's destinations into doors near the employer. So the
 * same ticket reads the same wherever it turns up, and must not name the company it turns up at.
 */

import type { ReviewCard, SupportTicket, WorkKind } from '@grandfun/engine';

export type WorkLevel = 1 | 2 | 3 | 4 | 5;

interface TemplateBase {
  /** Stable for good: saves remember which ones were done. Lower case, digits and hyphens. */
  readonly id: string;
  readonly level: WorkLevel;
  readonly title: string;
  readonly brief: string;
}

export interface ReviewTemplate extends TemplateBase {
  readonly client: string;
  readonly batteryS: number;
  readonly cardS: readonly [number, number];
  readonly cards: readonly ReviewCard[];
  readonly shipped: string;
}

export interface SupportTemplate extends TemplateBase {
  readonly timeS: number;
  /** How long one customer waits before giving up. */
  readonly patienceS: number;
  readonly tickets: readonly SupportTicket[];
}

/**
 * Where a thing goes. `client` is another company nearby, `building` the front desk of a building
 * nearby, `home-office` back to the employer.
 */
export type DropPlace = 'client' | 'home-office' | 'building';

export interface CourierDropTemplate {
  /** What is being carried: "two monitors". */
  readonly item: string;
  /** What to do there: "Set it up by the window." */
  readonly todo: string;
  readonly to: DropPlace;
}

export interface CourierTemplate extends TemplateBase {
  readonly timeS: number;
  readonly drops: readonly CourierDropTemplate[];
}

/** Which template belongs to which kind of work. */
export interface TemplateOf {
  readonly review: ReviewTemplate;
  readonly support: SupportTemplate;
  readonly courier: CourierTemplate;
}
export type WorkTemplate = TemplateOf[WorkKind];
