import { describe, expect, it } from 'vitest';
import {
  BudgetError,
  OutputError,
  PipelineError,
  SourceDataError,
  SourceIntegrityError,
  UsageError,
} from './errors.js';

const ALL = [
  new SourceDataError(
    'datasf-buildings',
    '$.features[412].properties.hgt_median_m',
    'not a number',
  ),
  new SourceIntegrityError('the cache is stale'),
  new BudgetError('sf_m001_p006 ring 0 triangles', 6_917, 5_500, 'triangles'),
  new OutputError('the manifest we wrote does not satisfy isTileManifest'),
  new UsageError('--tile expects a tile id'),
];

describe('the failure types', () => {
  it('are all catchable as one thing, and are all real Errors', () => {
    // A caller needs to tell "the bake refused, here is why" from "Node blew up", and the
    // CLI's exit-code handling is written against the base class.
    for (const error of ALL) {
      expect(error).toBeInstanceOf(PipelineError);
      expect(error).toBeInstanceOf(Error);
      expect(typeof error.stack).toBe('string');
    }
    expect(new TypeError('x')).not.toBeInstanceOf(PipelineError);
  });

  it('name themselves, because the class is lost by the time it reaches a log', () => {
    expect(ALL.map((error) => error.name)).toEqual([
      'SourceDataError',
      'SourceIntegrityError',
      'BudgetError',
      'OutputError',
      'UsageError',
    ]);
  });

  it('are distinguishable from each other', () => {
    // The remedies differ: bad data means go and look at the data, a blown budget means
    // change the bake parameters, an output error is always a bug in here.
    const budget = new BudgetError('x', 1, 0, 'y');
    expect(budget).not.toBeInstanceOf(SourceDataError);
    expect(budget).not.toBeInstanceOf(OutputError);
  });
});

describe('SourceDataError', () => {
  it('names the dataset and the exact record, not just the symptom', () => {
    // The acceptance criterion is "fails visibly on malformed source data". The first thing
    // anyone does with this message is go and look at that record, so it has to be findable.
    const error = new SourceDataError(
      'datasf-buildings',
      '$.features[412].properties.hgt_median_m',
      'expected a number, found "unknown"',
    );
    expect(error.message).toBe(
      'datasf-buildings: $.features[412].properties.hgt_median_m — ' +
        'expected a number, found "unknown"',
    );
    expect(error.sourceId).toBe('datasf-buildings');
    expect(error.locator).toBe('$.features[412].properties.hgt_median_m');
    expect(error.reason).toBe('expected a number, found "unknown"');
  });

  it('keeps the underlying failure attached rather than replacing it', () => {
    const cause = new SyntaxError('Unexpected token < in JSON at position 0');
    const error = new SourceDataError('osm-overpass', '$', 'payload is not JSON', { cause });
    expect(error.cause).toBe(cause);
  });
});

describe('BudgetError', () => {
  it('carries the two numbers that were compared', () => {
    // A message alone would force the CLI to parse its own output to decide an exit code.
    const error = new BudgetError('sf_m002_p007 ring 0 triangles', 6_917, 5_500, 'triangles');
    expect(error.message).toBe(
      'sf_m002_p007 ring 0 triangles: 6917 triangles exceeds the budget of 5500 triangles',
    );
    expect(error.measured).toBe(6_917);
    expect(error.limit).toBe(5_500);
  });
});
