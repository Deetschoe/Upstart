import { defineConfig } from 'vitest/config';

/**
 * One test run for the whole workspace. Tests live next to the code they cover as
 * `*.test.ts`; there is no separate `__tests__` tree.
 */
export default defineConfig({
  test: {
    include: ['{src,packages/*/src,pipeline/src,server/src}/**/*.test.ts'],
    environment: 'node',
    // Scaffold packages legitimately have no tests yet. The shared contracts do,
    // and CI would notice if that suite vanished.
    passWithNoTests: true,
    reporters: ['default'],
  },
});
