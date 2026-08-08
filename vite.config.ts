import { defineConfig } from 'vite';

/**
 * The GrandFun client shell.
 *
 * There is exactly one browser build in this repository and it lives at the repo root,
 * so that `pnpm build` from the root is the production build CI measures against the
 * 8 MB initial-payload budget. Packages under `packages/` are libraries; they are
 * consumed from TypeScript source and bundled here.
 */
export default defineConfig({
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
    // Budgets are enforced by scripts/check-bundle-budget.mjs, not by a warning.
    chunkSizeWarningLimit: 1024,
  },
  server: {
    port: 5173,
  },
});
