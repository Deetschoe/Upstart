import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * Game rules, UI and progression.
 *
 * This package owns what the player does and what it costs them: the spawn path, the
 * in-game assistant, the economy loop, transit, rent and the tone. It consumes
 * GrandEngine through that package's public surface and **never reaches for Three.js
 * directly** — lint enforces this. If the game needs something from the renderer, the
 * answer is a new GrandEngine interface, not an import.
 *
 * Money, ownership and progression are server-authoritative. Nothing here computes a
 * balance the player could be charged against.
 *
 * ## Not built yet
 *
 * This package is a scaffold. No spawn, no economy, no assistant, no transit.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/game',
  role: 'Game rules, UI and progression',
  contractVersion: CONTRACT_VERSION,
});
