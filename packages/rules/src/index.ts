import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * The population rule engine.
 *
 * One person cannot hand-place the contents of 49 square miles, so the city is populated
 * by declarative rules bound to source-data tags — **data, never executable code**, so a
 * rule file can be edited, diffed, previewed and shipped without a deploy.
 *
 * Precedence is fixed by `CONTENT_PRECEDENCE` in `@grandfun/shared`: human deltas beat
 * rules, rules beat generation. A feature a human has touched is pinned and rules must
 * leave it alone, or a rule tweak silently undoes hand work.
 *
 * ## Not built yet
 *
 * This package is a scaffold. No rule schema, no evaluator, no preview.
 * Deferred to Phase 2.5.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/rules',
  role: 'Population rules — deferred',
  contractVersion: CONTRACT_VERSION,
});
