/** What the player is good at. Points are kept, levels are shown. */

import type { WorkKind } from '@grandfun/engine';

export const SKILLS = Object.freeze(['builder', 'people', 'operations'] as const);
export type Skill = (typeof SKILLS)[number];
export type SkillPoints = Readonly<Record<Skill, number>>;

export const NO_SKILL: SkillPoints = Object.freeze({ builder: 0, people: 0, operations: 0 });

/** Points that each level starts at. The first is where everybody begins. */
const LEVELS: readonly number[] = Object.freeze([0, 8, 24, 50, 80, 120]);

export const SKILL_OF_WORK: Readonly<Record<WorkKind, Skill>> = Object.freeze({
  review: 'builder',
  support: 'people',
  courier: 'operations',
});

/** From here on a shift counts as a good one, for skill, trust and everything that opens. */
export const GOOD_SCORE = 0.6;
export const GREAT_SCORE = 0.85;

/** One evening with a tutorial and a laptop, in a room with a door. */
export const PRACTICE_POINTS = 1;

export function levelOf(points: number): number {
  let level = 0;
  for (const from of LEVELS) if (points >= from) level += 1;
  return level;
}

/** What a shift teaches. A bad one still teaches something, unless it was walked out of. */
export function pointsFor(score: number, finished: boolean): number {
  if (!finished) return 0;
  if (score >= GREAT_SCORE) return 3;
  return score >= GOOD_SCORE ? 2 : 1;
}

export function learned(skills: SkillPoints, skill: Skill, points: number): SkillPoints {
  return { ...skills, [skill]: Math.max(0, skills[skill] + points) };
}

/** "Builder 1 → 2" for every level that changed. */
export function skillChanges(before: SkillPoints, after: SkillPoints): readonly string[] {
  return SKILLS.flatMap((skill) => {
    const [from, to] = [levelOf(before[skill]), levelOf(after[skill])];
    return from === to ? [] : [`${skillName(skill)} ${from} → ${to}`];
  });
}

export function skillName(skill: Skill): string {
  return skill.charAt(0).toUpperCase() + skill.slice(1);
}
