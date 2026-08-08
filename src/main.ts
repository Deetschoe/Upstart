import { createRuntime } from '@grandfun/engine';

/**
 * The GrandFun client shell.
 *
 * It finds the mount point, starts the runtime and gets out of the way. Everything
 * visible — the frame loop, the reference grid, the F3 overlay — belongs to GrandEngine.
 * The shell exists so that `pnpm build` produces a real production bundle from the real
 * workspace graph, which is what makes the 8 MB budget gate in CI meaningful.
 */

const container = document.querySelector<HTMLElement>('#app');
if (container === null) {
  throw new Error('Client shell could not find #app.');
}

const runtime = createRuntime({ container });
runtime.start();

// Vite replaces the module on edit; without this the old render loop keeps running and
// the frame budget quietly doubles every time you save a file.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    runtime.dispose();
  });
}
