import { defineConfig } from 'vite';

import { friendRoomsDevServer } from './scripts/dev-friends.js';
import { upstartDevServer } from './scripts/dev-server.js';

/**
 * The Upstart client shell.
 *
 * There is exactly one browser build in this repository and it lives at the repo root,
 * so that `pnpm build` from the root is the production build CI measures against the
 * 8 MB initial-payload budget. Packages under `packages/` are libraries; they are
 * consumed from TypeScript source and bundled here.
 *
 * `upstartDevServer` adds the authoring middlewares — serving the bake, and writing
 * edits back into `content/`. Every one of them is `apply: 'serve'`, so none of it is
 * present in a production build. Neither is `friendRoomsDevServer`, which holds the rooms of
 * Online Mode while you are working on it.
 */
export default defineConfig({
  plugins: [...upstartDevServer(), friendRoomsDevServer()],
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
