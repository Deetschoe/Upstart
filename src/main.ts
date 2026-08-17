import { createPhase0Runtime, createRuntime, type ChatReply } from '@grandfun/engine';
import type { BuilderOverlay } from '@grandfun/editor';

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
 *
 * ## Why the editor is wired up here, of all places
 *
 * The shell is the only module allowed to know about both halves. ESLint forbids
 * `packages/engine` from importing `@grandfun/editor`, and correctly so — the game must
 * not carry the editor's weight for a player who never types `/build`. The engine
 * therefore publishes three seams and nothing more: {@link Runtime.onBuilderChange} to
 * say *when*, {@link Runtime.onFrame} to say *how often*, and
 * {@link Runtime.setEditorMaterialStats} to put imported art's budget on the F3 overlay
 * beside the city's. The `import('@grandfun/editor')` below is dynamic so that the whole
 * editor — three's FBX and OBJ loaders included — is a separate chunk that is fetched on
 * the first `/build` and never on a cold load.
 *
 * The one non-obvious consequence: `/save` has to be handed *down* into the runtime as a
 * chat command, because the chat line belongs to the engine and its body belongs to the
 * editor.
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

/**
 * Who the deltas this session writes are attributed to.
 *
 * Hard-coded because there is no sign-in yet and an unattributed delta is worse than a
 * wrong one: the delta log is append-only, so an author written today cannot be corrected
 * later without rewriting history, which `CLAUDE.md` forbids outright.
 */
const AUTHOR = 'deetschoe';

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

  let overlay: BuilderOverlay | null = null;
  // The in-flight import, kept so that toggling `/build` twice in the second it takes to
  // fetch the chunk builds one overlay rather than two.
  let pending: Promise<BuilderOverlay> | null = null;
  let detachFrame: (() => void) | null = null;

  // `?spawn=x,z` (local ENU metres) starts the session somewhere specific — the parity
  // and interaction harnesses spawn on the Stonemill sidewalk instead of walking there.
  const spawnParam = (params.get('spawn') ?? '').split(',').map(Number);
  const spawnAt =
    spawnParam.length === 2 && spawnParam.every(Number.isFinite)
      ? { x: spawnParam[0] ?? 0, z: spawnParam[1] ?? 0 }
      : undefined;

  // `?time=hh:mm` freezes the sky at that local (San Francisco) time — the parity
  // harness captures in stable light, and anyone can sightsee at noon during a real dusk.
  const timeParam = /^(\d{1,2}):(\d{2})$/.exec(params.get('time') ?? '');
  let skyTimeOverrideMs: number | undefined;
  if (timeParam !== null) {
    const frozen = new Date();
    frozen.setHours(Number(timeParam[1]), Number(timeParam[2]), 0, 0);
    skyTimeOverrideMs = frozen.getTime();
  }

  const runtime = createRuntime({
    container,
    ...(spawnAt !== undefined ? { spawnAt } : {}),
    ...(skyTimeOverrideMs !== undefined ? { skyTimeOverrideMs } : {}),
    commands: [
      {
        name: 'save',
        usage: '/save — write this session’s edits to content/deltas/',
        run: (): ChatReply => {
          if (overlay === null) {
            return { tone: 'error', text: 'Nothing to save — use /build first.' };
          }
          // Fire and forget: `run` is synchronous, and the overlay prints the outcome to
          // its own hint bar, which is on screen precisely when there is anything to save.
          void overlay.save();
          return { tone: 'system', text: 'Saving…' };
        },
      },
    ],
  });

  const load = async (): Promise<BuilderOverlay> => {
    const { createBuilderOverlay } = await import('@grandfun/editor');
    const built = createBuilderOverlay({
      canvas: runtime.renderer.domElement,
      camera: runtime.camera,
      root: runtime.scene,
      // Null when the bake is not being served. The overlay composes its own authored
      // index in front of this, so placing and re-selecting a model still works without
      // a city; only picking baked geometry goes away.
      resolver: runtime.city,
      // The same object answers both questions, but the overlay is not told that. `city`
      // is null when no bake is being served, and then the panel honestly reports no
      // licence rather than an empty one.
      provenance:
        runtime.city === null
          ? null
          : {
              dataSourcesFor: (tileId) => runtime.city?.tile(tileId)?.manifest.dataSources ?? [],
            },
      author: AUTHOR,
    });
    overlay = built;
    detachFrame = runtime.onFrame((deltaS) => {
      built.update(deltaS);
    });
    runtime.setEditorMaterialStats(() => built.materials.stats());
    return built;
  };

  runtime.onBuilderChange((active) => {
    if (!active) {
      overlay?.setActive(false);
      return;
    }
    pending ??= load();
    void pending
      .then((built) => {
        // `runtime.building` is re-read rather than trusting `active`: the chunk may take a
        // second to arrive, and `/build` twice in that second must not leave the panels up
        // over a camera that has already gone back to the player.
        built.setActive(runtime.building);
      })
      .catch((error: unknown) => {
        pending = null;
        console.error('The builder failed to load.', error);
      });
  });

  if (import.meta.env.DEV) {
    // The parity harness (scripts/parity/capture.mjs) drives the camera and reads the
    // renderer stats through this. Dev-only: production bundles expose nothing.
    (globalThis as { __grandfun?: unknown }).__grandfun = runtime;
  }

  return {
    start(): void {
      runtime.start();
    },
    dispose(): void {
      detachFrame?.();
      overlay?.dispose();
      runtime.dispose();
    },
  };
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
