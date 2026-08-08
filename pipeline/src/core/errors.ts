/**
 * Failure types for the bake.
 *
 * The pipeline's job is to turn other people's data into geometry, and other people's
 * data is wrong in ways nobody anticipated. The acceptance criterion is "fails visibly on
 * malformed source data", which means every throw has to name the dataset and the exact
 * record, not just the symptom. `Cannot read properties of null` three frames inside a
 * triangulator is not a visible failure; it is a scavenger hunt.
 */

/** Base class so a caller can distinguish "the bake refused" from "Node blew up". */
export class PipelineError extends Error {
  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = 'PipelineError';
  }
}

/**
 * Upstream data did not match what the reader requires.
 *
 * `locator` must point at one record — `feature[412].properties.hgt_median_m`, not
 * "buildings" — because the first thing anyone does with this message is go and look.
 */
export class SourceDataError extends PipelineError {
  readonly sourceId: string;
  readonly locator: string;
  readonly reason: string;

  constructor(
    sourceId: string,
    locator: string,
    reason: string,
    options?: { readonly cause?: unknown },
  ) {
    super(`${sourceId}: ${locator} — ${reason}`, options);
    this.name = 'SourceDataError';
    this.sourceId = sourceId;
    this.locator = locator;
    this.reason = reason;
  }
}

/** The pinned cache is missing, stale, or disagrees with `sources.lock.json`. */
export class SourceIntegrityError extends PipelineError {
  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = 'SourceIntegrityError';
  }
}

/**
 * A produced tile exceeds a declared budget.
 *
 * Separate from `SourceDataError` because the remedy is different: bad source data means
 * go and look at the data, a blown budget means go and change the bake parameters.
 */
export class BudgetError extends PipelineError {
  readonly measured: number;
  readonly limit: number;

  constructor(subject: string, measured: number, limit: number, unit: string) {
    super(`${subject}: ${String(measured)} ${unit} exceeds the budget of ${String(limit)} ${unit}`);
    this.name = 'BudgetError';
    this.measured = measured;
    this.limit = limit;
  }
}

/** Output the pipeline itself produced failed its own validation. Always a pipeline bug. */
export class OutputError extends PipelineError {
  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = 'OutputError';
  }
}

/** The operator invoked the CLI in a way that cannot be carried out. */
export class UsageError extends PipelineError {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}
