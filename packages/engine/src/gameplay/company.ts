/**
 * The startup, as numbers: what the player decided, what the company is called because of it,
 * and what somebody would pay for it today.
 *
 * Pure. Every bonus is zero or more, which is what guarantees the one promise the story makes:
 * whatever was decided on the way, the company is worth a hundred million before the last choice.
 */

/** Every decision in the story and what it can be. */
export const CHOICE_VALUES = Object.freeze({
  /** What the company does. */
  product: ['openish', 'whichfog', 'regards'],
  /** Who owns it. */
  split: ['equal', 'mine'],
  /** What happens to the person who copied it. */
  rival: ['hire', 'shame'],
  /** Whose money. */
  money: ['graham', 'neighbors', 'nobody'],
  /** How it goes out of the door. */
  ship: ['fast', 'careful'],
  /** Who joins first. */
  hire: ['dash', 'juniper', 'tomas'],
  /** Whose fault the outage was. */
  blame: ['own', 'ingrid', 'fog'],
  ending: ['together', 'split', 'sell', 'neighbors'],
} as const);

export type ChoiceKey = keyof typeof CHOICE_VALUES;
type Decided = { readonly [K in ChoiceKey]: (typeof CHOICE_VALUES)[K][number] };
export type Choices = Partial<Decided>;
/** `trust` is not chosen. It is how the co-founder feels about what was. */
export type ConditionKey = ChoiceKey | 'trust';

/** For chapters started from a menu, with nothing decided yet. */
const USUAL: Decided = Object.freeze({
  product: 'openish',
  split: 'equal',
  rival: 'hire',
  money: 'nobody',
  ship: 'careful',
  hire: 'tomas',
  blame: 'own',
  ending: 'together',
});

const COMPANIES = Object.freeze({
  openish: { name: 'Openish', does: 'it tells you which shops are actually open' },
  whichfog: { name: 'Whichfog', does: 'it tells you which block has the sun' },
  regards: { name: 'Regards', does: 'it writes your polite letters, in the style of Gus' },
});

const EQUAL_SHARE = 50;
const GREEDY_SHARE = 80;

export function choiceOf<K extends ChoiceKey>(choices: Choices, key: K): Decided[K] {
  const decided: Partial<Decided>[K] = choices[key];
  return decided ?? USUAL[key];
}

/** Whether the co-founder still likes the player. */
export function trustOf(choices: Choices): 'warm' | 'cold' {
  const split = choiceOf(choices, 'split') === 'equal' ? 1 : -1;
  const ship = choiceOf(choices, 'ship') === 'careful' ? 1 : -1;
  const blame = choiceOf(choices, 'blame');
  return split + ship + (blame === 'own' ? 1 : blame === 'ingrid' ? -2 : 0) >= 0 ? 'warm' : 'cold';
}

export function holds(
  choices: Choices,
  when: { readonly key: ConditionKey; readonly is: readonly string[] },
): boolean {
  const value = when.key === 'trust' ? trustOf(choices) : choiceOf(choices, when.key);
  return when.is.includes(value);
}

/** True when `value` is something `key` can be. For reading saves, which can say anything. */
export function isChoice(key: ChoiceKey, value: unknown): value is string {
  const allowed: readonly string[] = CHOICE_VALUES[key];
  return typeof value === 'string' && allowed.includes(value);
}

/** Leaves the choices as they were when `value` is not one `key` can have. */
export function withChoice(choices: Choices, key: ChoiceKey, value: unknown): Choices {
  return isChoice(key, value) ? { ...choices, [key]: value } : choices;
}

export function companyOf(choices: Choices): { readonly name: string; readonly does: string } {
  return choices.product === undefined
    ? { name: 'your company', does: 'nobody knows yet' }
    : COMPANIES[choices.product];
}

/** What the decisions so far add to a plain valuation. Never takes anything away. */
export function worthOf(baseDollars: number, choices: Choices): number {
  const bonus =
    (choices.money === 'graham' ? 0.1 : choices.money === 'neighbors' ? 0.04 : 0) +
    (choices.ship === 'fast' ? 0.05 : choices.ship === 'careful' ? 0.02 : 0) +
    (choices.hire === 'dash' ? 0.07 : choices.hire === 'juniper' ? 0.04 : 0) +
    (choices.rival === 'hire' ? 0.03 : 0);
  return Math.round(baseDollars * (1 + bonus));
}

/** The player's part of it, in whole per cent. Everybody who was let in took some. */
export function shareOf(choices: Choices): number {
  const given =
    (choices.money === 'graham' ? 20 : choices.money === 'neighbors' ? 10 : 0) +
    (choices.rival === 'hire' ? 2 : 0) +
    (choices.hire === undefined ? 0 : 3);
  return (choiceOf(choices, 'split') === 'equal' ? EQUAL_SHARE : GREEDY_SHARE) - given;
}

/** `$40`, `$25,000`, `$2.2M`, `$112M`. */
export function formatWorth(dollars: number): string {
  if (dollars < 1_000_000) return `$${Math.round(dollars).toLocaleString('en-US')}`;
  const millions = dollars / 1_000_000;
  return `$${String(millions < 10 ? Math.round(millions * 10) / 10 : Math.floor(millions))}M`;
}

/** Puts the company into a line. `{action}` tokens are left for `story-labels.ts`. */
export function fillCompany(text: string, choices: Choices, baseDollars: number): string {
  if (!text.includes('{')) return text;
  const { name, does } = companyOf(choices);
  const worth = worthOf(baseDollars, choices);
  return text
    .replaceAll('{company}', name)
    .replaceAll('{does}', does)
    .replaceAll('{worth}', formatWorth(worth))
    .replaceAll('{share}', `${String(shareOf(choices))}%`)
    .replaceAll('{yours}', formatWorth((worth * shareOf(choices)) / 100));
}
