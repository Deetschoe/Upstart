import { createPhase0Runtime, createRuntime } from '@grandfun/engine';

/**
 * The GrandFun client shell.
 *
 * It finds the mount point, picks a scene from the query string, starts it and gets out
 * of the way. Everything visible — the frame loop, the world, the F3 overlay — belongs to
 * GrandEngine. The shell exists so that `pnpm build` produces a real production bundle
 * from the real workspace graph, which is what makes the 8 MB budget gate in CI
 * meaningful.
 *
 * ## Scenes
 *
 * | URL                          | What runs                                          |
 * |------------------------------|----------------------------------------------------|
 * | `/`                          | Character runtime: WASD, follow camera, F3 overlay |
 * | `/?scene=phase0`             | Phase 0 proving ground, free drive                 |
 * | `/?scene=phase0&bench=1`     | Phase 0 benchmark: scripted route, pinned 1440x900 |
 *
 * The default is deliberately *not* the proving ground. Phase 0 is a measurement rig, and
 * a measurement rig that greets everyone who opens the page will eventually be mistaken
 * for the game.
 */

const mount = document.querySelector<HTMLElement>('#app');
if (mount === null) {
  throw new Error('Client shell could not find #app.');
}

const params = new URLSearchParams(window.location.search);

interface Disposable {
  start(): void;
  dispose(): void;
}

// `container` is taken as a parameter rather than closed over: narrowing a
// module-scope `const` to non-null does not survive into a function body.
function boot(container: HTMLElement): Disposable {
  if (params.get('scene') === 'phase0') {
    return createPhase0Runtime({
      container,
      benchmark: params.get('bench') === '1',
      // `?props=` exists so a failing budget can be bisected without a rebuild: halve the
      // count, re-measure, and the difference names the cause.
      propCount: Number.parseInt(params.get('props') ?? '', 10) || 10_000,
      shadows: params.get('shadows') === '1',
    });
  }
  return createRuntime({ container });
}

const runtime = boot(mount);
runtime.start();

// Vite replaces the module on edit; without this the old render loop keeps running and
// the frame budget quietly doubles every time you save a file.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    runtime.dispose();
  });
}
