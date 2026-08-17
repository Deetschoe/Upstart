/**
 * The pure half of the combat HUD: when a health bar shows, what colour it is, and what
 * the kill feed says. Split from `multiplayer.ts` so the rules are testable in Node —
 * the DOM half over there only positions elements and assigns `textContent`.
 */

import { PVP_MAX_HP } from '@grandfun/shared';

/** How long after dealing or taking damage a bar stays visible at full health, ms. */
export const HEALTH_BAR_LINGER_MS = 5000;

/**
 * A street of full green bars is noise; a brawl is where the bar earns its pixels. So:
 * visible while hurt, and for a linger after the player last dealt or took damage.
 */
export function healthBarVisible(hp: number, lastCombatAtMs: number, nowMs: number): boolean {
  return hp < PVP_MAX_HP || nowMs - lastCombatAtMs < HEALTH_BAR_LINGER_MS;
}

/** 0..1 fill fraction, clamped — a stray fact cannot draw a 110% bar. */
export function healthBarFill(hp: number): number {
  return Math.min(1, Math.max(0, hp / PVP_MAX_HP));
}

/**
 * Stepped rather than blended: three readable states beat a smooth gradient nobody can
 * name. The steps sit between punch counts — 60 is four hits in, 25 is "two more kill".
 */
export function healthBarColour(hp: number): string {
  if (hp > 60) return '#5ec27a';
  if (hp > 25) return '#d9a441';
  return '#d9534f';
}

/**
 * The kill feed line, from roster names only — both arrive relay-sanitised and are
 * rendered with `textContent`. `selfInflicted` is decided on player *ids*, never on names
 * (two players may share one), and a self-inflicted death — the drunk drain, a car — has
 * no second party to credit.
 */
export function killFeedLine(
  attackerName: string,
  victimName: string,
  selfInflicted: boolean,
): string {
  return selfInflicted ? `${victimName} passed out.` : `${attackerName} knocked out ${victimName}.`;
}
