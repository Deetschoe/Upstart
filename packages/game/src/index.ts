import { CONTRACT_VERSION } from '@upstart/shared';

/**
 * Game rules, UI and progression.
 *
 * This package owns what the player does and what it costs them. It consumes UpstartEngine
 * through that package's public surface and **never reaches for Three.js directly** — lint
 * enforces this. If the game needs something from the renderer, the answer is a new UpstartEngine
 * interface, not an import.
 *
 * ## What is here
 *
 * The career, in `career/`: days, money, jobs, skills, reputation, the story, the phone and the
 * save. All of it is pure. It has no clock, no randomness but a seed in the save, and no storage
 * but the one handed in, and it answers the engine's `CareerDirector` with plain data. From the
 * engine it takes types and nothing that runs. `docs/CAREER.md` is the design.
 *
 * It is one player's own save in their own browser. Money, ownership and progression that
 * others can see are server-authoritative, and none of that is computed here.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@upstart/game',
  role: 'Game rules, UI and progression',
  contractVersion: CONTRACT_VERSION,
});

export { createCareer } from './career/career.js';
export type { Career, CareerOptions } from './career/career.js';
export { shortDateOf } from './career/calendar.js';
export { CAREER_SAVE_KEY, hasAnyCareer, loadCareerSummary } from './career/save.js';
export type { CareerStorage, CareerSummary } from './career/save.js';
export { readTradeText } from './career/work/trade-text.js';
export type { TradeText } from './career/work/trade-text.js';
