/** The shape of what is said at the companies of one trade. The texts are the files next to this. */

import type { CompanyTrade } from '@upstart/shared';

/** What the player can ask, and what comes back, a line at a time. */
export type Exchange = readonly [ask: string, ...answer: string[]];
/** Who somebody at a desk is here, and what they say when you stop next to them. */
export type Desk = readonly [role: string, ...says: string[]];

export interface TradeTalk {
  /** What the front desk opens with. */
  readonly greets: readonly string[];
  readonly asks: readonly Exchange[];
  readonly desks: readonly Desk[];
  /** By company id: its own opening, and what can only be asked there. */
  readonly own: Readonly<Record<string, readonly [greet: string, ...asks: Exchange[]]>>;
}

type Load = () => Promise<{ readonly TALK: TradeTalk }>;

/** One file each, so that nobody waits for the talk of a trade before standing in front of it. */
export const TRADE_TALKS: Readonly<Record<CompanyTrade, Load>> = Object.freeze({
  games: () => import('./games.js'),
  creative: () => import('./creative.js'),
  code: () => import('./code.js'),
  cloud: () => import('./cloud.js'),
  ai: () => import('./ai.js'),
  data: () => import('./data.js'),
  security: () => import('./security.js'),
  money: () => import('./money.js'),
  health: () => import('./health.js'),
  lab: () => import('./lab.js'),
  robots: () => import('./robots.js'),
  sky: () => import('./sky.js'),
  building: () => import('./building.js'),
  delivery: () => import('./delivery.js'),
  travel: () => import('./travel.js'),
  food: () => import('./food.js'),
  style: () => import('./style.js'),
  energy: () => import('./energy.js'),
  learning: () => import('./learning.js'),
  desk: () => import('./desk.js'),
  sales: () => import('./sales.js'),
  support: () => import('./support.js'),
  hiring: () => import('./hiring.js'),
});
