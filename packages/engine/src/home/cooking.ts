/**
 * Cooking at home: something to eat for nothing, for whoever has two minutes. Cut it, stir it, take
 * it off the heat while the light is green, eat it. Nothing can go wrong with it. It can only go
 * very right.
 */

export const DISHES = Object.freeze(['curry', 'ramen', 'pancakes', 'pasta'] as const);
export type Dish = (typeof DISHES)[number];

export type CookingStep = 'cut' | 'stir' | 'heat' | 'eat' | 'done';
export const STEPS = Object.freeze(['cut', 'stir', 'heat', 'eat'] as const);

/** Three things on the board, each of them cut twice. */
export const THINGS = 3;
export const CUTS_EACH = 2;
export const STIRS = 5;
export const BITES = 3;
/** The whole way round the ring, and the green part of it. */
export const HEAT_S = 5;
export const READY = Object.freeze({ from: 0.56, to: 0.86 });

const PRESSES: Readonly<Record<CookingStep, number>> = Object.freeze({
  cut: THINGS * CUTS_EACH,
  stir: STIRS,
  heat: 1,
  eat: BITES,
  done: 0,
});

export interface Cooking {
  readonly dish: Dish;
  readonly step: CookingStep;
  /** How often the button has been pressed in this step. */
  readonly pressed: number;
  /** How far round the ring, `0`–`1`. */
  readonly heat: number;
  /** Somebody had to look under the lid before it was ready. */
  readonly isPeeked: boolean;
  /** Taken off in the green, at the first try. */
  readonly isPerfect: boolean;
}

export const startCooking = (dish: Dish): Cooking =>
  Object.freeze({
    dish,
    step: 'cut',
    pressed: 0,
    heat: 0,
    isPeeked: false,
    isPerfect: false,
  });

const isReady = (heat: number): boolean => heat >= READY.from && heat <= READY.to;

function after(state: Cooking, step: CookingStep): Cooking {
  return { ...state, step, pressed: 0 };
}

/** The one button there is. */
export function pressCooking(state: Cooking): Cooking {
  if (state.step === 'done') return state;
  if (state.step === 'heat') {
    if (state.heat < READY.from) return { ...state, isPeeked: true };
    return after({ ...state, isPerfect: isReady(state.heat) && !state.isPeeked }, 'eat');
  }
  const pressed = state.pressed + 1;
  if (pressed < PRESSES[state.step]) return { ...state, pressed };
  return after(state, state.step === 'cut' ? 'stir' : state.step === 'stir' ? 'heat' : 'done');
}

/** Time only matters on the stove, and whoever forgets it there still gets something to eat. */
export function waitCooking(state: Cooking, deltaS: number): Cooking {
  if (state.step !== 'heat' || deltaS <= 0) return state;
  const heat = state.heat + deltaS / HEAT_S;
  return heat < 1 ? { ...state, heat } : after({ ...state, heat: 1 }, 'eat');
}

/** How much steam there is over the stove, `0`–`1`. */
export function steamOf({ step, pressed, heat }: Cooking): number {
  if (step === 'stir') return 0.2 + (0.3 * pressed) / STIRS;
  if (step === 'heat') return 0.5 + heat * 0.5;
  return step === 'eat' ? 0.25 : 0;
}
