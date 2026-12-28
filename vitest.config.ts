import { defineConfig } from 'vitest/config';

/**
 * One test run for the whole workspace. Tests live next to the code they cover as
 * `*.test.ts`; there is no separate `__tests__` tree.
 */
export default defineConfig({
  test: {
    // `scripts` is here for one reason: `fit-sf-georef.mjs` reimplements the shared
    // geodesy because plain Node cannot import this repo's TypeScript, and the test beside
    // it is what keeps the two from drifting. Build tooling that needs a test belongs in
    // the same run as everything else it can break.
    include: [
      '{src,packages/*/src,pipeline/src,server/src,server/cloudflare/src,scripts}/**/*.test.ts',
    ],
    environment: 'node',
    // Scaffold packages legitimately have no tests yet. The shared contracts do,
    // and CI would notice if that suite vanished.
    passWithNoTests: true,
    reporters: ['default'],
  },
});
