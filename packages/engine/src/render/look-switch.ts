/**
 * Changes the city from one look to the other while somebody is in it.
 *
 * The realistic look is a module of its own that is not fetched before it is asked for, and this
 * is all that a game without it carries. To take the experiment out again, delete `real/`, this
 * file and `ui/picture-look.ts`, and what then does not compile is the handful of hooks.
 *
 * The new look has a program of its own for every material there is. Linked at the moment of the
 * change they would stop the game for seconds, so they are asked for one a frame while the old look
 * goes on being drawn, drawn once each where nobody sees it, and only then does the picture change.
 */

import { Mesh, Points, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';

import { pictureLook, type PictureLook } from '../ui/picture-look.js';
import type { Film } from './film.js';
import type { RealLook } from './real/real-look.js';
import type { Sky } from './sun.js';
import { oneOfEach, showOnly } from './warm-up.js';

/** The longest wait for the browser's own word that the programs are linked. */
const PATIENCE_MS = 8000;

export interface LookSwitchOptions {
  readonly renderer: WebGLRenderer;
  readonly film: Film;
  readonly scene: Scene;
  readonly camera: Camera;
  readonly sky: Sky;
  readonly look?: PictureLook;
}

export interface LookSwitch {
  /** Behind the loading screen: resolves once the look that was asked for is the one drawn. */
  settled(): Promise<void>;
  dispose(): void;
}

export function createLookSwitch(options: LookSwitchOptions): LookSwitch {
  const { renderer, film, scene, camera, sky, look = pictureLook() } = options;
  let real: RealLook | null = null;
  let isDisposed = false;
  /** Behind the loading screen nobody minds a long frame, and `warmUp` links everything anyway. */
  let isPlaying = false;
  let busy: Promise<void> | null = null;

  const isAsked = (): boolean => look.name === 'real';
  const isGivenUp = (toReal: boolean): boolean => isDisposed || isAsked() !== toReal;
  const nextFrame = (): Promise<void> =>
    new Promise((resolve) => {
      requestAnimationFrame(() => {
        resolve();
      });
    });

  /** Links and draws once, spread over frames, what `scene` needs for the look it does not have. */
  async function warm(made: RealLook, toReal: boolean): Promise<void> {
    const into = toReal ? made : film;
    const chosen = [...oneOfEach(scene)];
    const lit = chosen.filter(
      (object): object is Mesh => object instanceof Mesh && made.surfaces.has(object),
    );
    for (const object of lit) {
      made.surfaces.withOther(object, () => {
        renderer.setRenderTarget(into.target);
        renderer.compile(object, camera, scene);
        renderer.setRenderTarget(null);
      });
      await nextFrame();
      if (isGivenUp(toReal)) return;
    }
    if (toReal) made.ask();
    const programs = renderer.info.programs ?? [];
    const startedMs = performance.now();
    while (
      programs.some((program) => !(program as unknown as { isReady(): boolean }).isReady()) &&
      performance.now() - startedMs < PATIENCE_MS
    ) {
      await nextFrame();
      if (isGivenUp(toReal)) return;
    }
    for (const object of toReal ? chosen : lit) {
      drawOnce(made, into, object);
      await nextFrame();
      if (isGivenUp(toReal)) return;
    }
  }

  function drawOnce(made: RealLook, into: Pick<Film, 'world'>, object: Object3D): void {
    if (!(object instanceof Mesh || object instanceof Points)) return;
    const { shadowMap } = renderer;
    const { autoUpdate } = shadowMap;
    const { autoReset } = renderer.info;
    // With one thing in the scene the shadows of all the others would be gone for a frame.
    shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    const restore = showOnly(scene, new Set([object]));
    try {
      made.surfaces.withOther(object, () => {
        into.world(scene, camera);
      });
    } finally {
      restore();
      renderer.setRenderTarget(null);
      shadowMap.autoUpdate = autoUpdate;
      renderer.info.autoReset = autoReset;
    }
  }

  async function toReal(): Promise<void> {
    if (real === null) {
      const { createRealLook } = await import('./real/real-look.js');
      if (isGivenUp(true)) return;
      real = createRealLook(renderer, sky);
    }
    const made = real;
    made.surfaces.adopt(scene);
    if (isPlaying) {
      await warm(made, true);
      if (isGivenUp(true)) return;
    }
    const work = made.prepare(scene, camera)[Symbol.iterator]();
    while (work.next().done !== true) {
      if (isPlaying) await nextFrame();
      if (isGivenUp(true)) return;
    }
    made.surfaces.setReal(true);
    film.look = made;
  }

  async function toPrint(): Promise<void> {
    if (real === null) return;
    // Already linked in a game that began with it, and then this is only a drawing of each.
    if (isPlaying) await warm(real, false);
    if (isGivenUp(false)) return;
    film.look = null;
    real.surfaces.setReal(false);
    // Kept, without its pictures: three goes on using the programs it wrote with these values.
    real.rest();
  }

  async function follow(): Promise<void> {
    // Somebody may well change their mind half way.
    while (!isDisposed && isAsked() !== (film.look !== null)) {
      await (isAsked() ? toReal() : toPrint());
    }
  }

  function begin(): void {
    busy ??= follow()
      .catch((error: unknown) => {
        console.error('The other look did not load.', error);
      })
      .finally(() => {
        busy = null;
      });
  }

  const stop = look.onChange(begin);
  if (isAsked()) begin();

  return {
    async settled(): Promise<void> {
      if (busy !== null) await busy;
      isPlaying = true;
    },
    dispose(): void {
      isDisposed = true;
      stop();
      film.look = null;
      real?.dispose();
      real = null;
    },
  };
}
