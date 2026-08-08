/**
 * The performance budgets from ENGINE.md, as data.
 *
 * These are acceptance criteria, not aspirations. They live here rather than in prose so
 * the overlay can colour a number red the moment it goes over, and so there is exactly one
 * place to change if a budget is ever renegotiated.
 */

/** A budget the overlay watches. `over` decides which side of `limit` is failing. */
export interface Budget {
  readonly label: string;
  readonly limit: number;
  /** Rendered after the value, e.g. `' ms'`. */
  readonly unit: string;
  /** Decimal places when formatting the measured value. */
  readonly precision: number;
  /** `'above'` fails when value > limit; `'below'` fails when value < limit. */
  readonly failWhen: 'above' | 'below';
}

function budget(
  label: string,
  limit: number,
  unit: string,
  precision: number,
  failWhen: 'above' | 'below' = 'above',
): Budget {
  return Object.freeze({ label, limit, unit, precision, failWhen });
}

/**
 * 60 fps is a 16.67 ms frame. We budget the whole frame, not just our own work, because
 * the player experiences the frame and not our share of it.
 */
export const FRAME_TIME_BUDGET_MS = 1000 / 60;

/** The floor on Android. Below this the game is not shipping on that device. */
export const FRAME_RATE_FLOOR_HZ = 30;

export const BUDGETS = Object.freeze({
  frameTimeMs: budget('frame', FRAME_TIME_BUDGET_MS, ' ms', 2),
  fps: budget('fps', FRAME_RATE_FLOOR_HZ, '', 0, 'below'),
  drawCalls: budget('draws', 150, '', 0),
  triangles: budget('tris', 350_000, '', 0),
  materials: budget('materials', 20, '', 0),
  textures: budget('textures', 64, '', 0),
  shadowCasters: budget('shadows', 1, '', 0),
  memoryMb: budget('heap', 1200, ' MB', 0),
} satisfies Record<string, Budget>);

/** Formats a measured value against its budget, e.g. `"12.40 / 16.67 ms"`. */
export function formatAgainstBudget(value: number, spec: Budget): string {
  const measured = value.toFixed(spec.precision);
  const limit = spec.limit.toFixed(spec.precision);
  return `${measured} / ${limit}${spec.unit}`;
}

/** True when the measured value has broken its budget. */
export function isOverBudget(value: number, spec: Budget): boolean {
  return spec.failWhen === 'above' ? value > spec.limit : value < spec.limit;
}
