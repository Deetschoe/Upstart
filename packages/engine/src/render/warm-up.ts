/**
 * Draws one of everything behind the loading screen, so that nothing is drawn for the first time
 * while somebody is playing.
 *
 * The first thing drawn with a shader waits for that shader: the browser translates it, and the
 * graphics card's own driver compiles the result for the picture it is drawn into and the shape
 * of the data it is given. Measured on an M-series laptop with nothing cached, that is up to
 * 0.37 s for one shader, in the middle of a corner, because that was the first skid.
 *
 * Asking for the programs beforehand is half of it. The browser says they are ready before the
 * driver has compiled them, so each is really drawn once as well: in the real scene, under its
 * real lights and into its real targets, a few triangles of each, shown to nobody.
 */

import {
  BatchedMesh,
  InstancedMesh,
  LOD,
  Mesh,
  Points,
  SkinnedMesh,
  type BufferGeometry,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
} from 'three';

import { openPacked } from '../world/sf-packed.js';

/** Something three draws. */
type Drawn = Mesh | Points;

/** How long to wait for the driver before letting the player in regardless. */
const PATIENCE_MS = 6000;

/** The shape of its data, which the driver compiles for as well. */
function layoutOf(geometry: BufferGeometry): string {
  return Object.entries(geometry.attributes)
    .map(([name, of]) => `${name}${String(of.itemSize)}${of.array.constructor.name}`)
    .sort()
    .join();
}

/** Everything about a thing that makes three, or the driver, write another program for it. */
function kindsOf(object: Drawn): string[] {
  const how = [
    object.type,
    object instanceof SkinnedMesh,
    // These two call themselves plain meshes in `type`, and are nothing like them in a shader.
    object instanceof InstancedMesh,
    object instanceof InstancedMesh && object.instanceColor !== null,
    object instanceof BatchedMesh,
    object.receiveShadow,
    object.castShadow,
    layoutOf(object.geometry),
  ].join();
  const { material } = object;
  const materials: readonly Material[] = Array.isArray(material) ? material : [material];
  const { groups } = object.geometry;
  // Three looks at the groups only where there is a list of materials for them.
  // A square of the city names six materials and has something for only a few of them.
  const used =
    groups.length === 0 || !Array.isArray(material)
      ? materials
      : groups.flatMap(({ materialIndex, count }) => {
          const found = count > 0 ? materials[materialIndex ?? 0] : undefined;
          return found === undefined ? [] : [found];
        });
  return [...new Set(used)].map(({ uuid }) => `${uuid} ${how}`);
}

/** One thing of every kind there is under `root`, whether or not it can be seen. */
export function oneOfEach(root: Object3D): ReadonlySet<Object3D> {
  const known = new Set<string>();
  const chosen = new Set<Object3D>();
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Points)) return;
    for (const kind of kindsOf(object)) {
      if (known.has(kind)) continue;
      known.add(kind);
      chosen.add(object);
    }
  });
  return chosen;
}

/**
 * Shows `chosen` and nothing else under `root`, wherever the camera looks and with only a few
 * triangles each. @returns What puts everything back as it was.
 */
export function showOnly(root: Object3D, chosen: ReadonlySet<Object3D>): () => void {
  const undo: (() => void)[] = [];
  root.traverse((object) => {
    const { visible, frustumCulled } = object;
    const { mask } = object.layers;
    undo.push(() => {
      object.visible = visible;
      object.frustumCulled = frustumCulled;
      object.layers.mask = mask;
    });
    object.visible = true;
    object.frustumCulled = false;
    // Not `visible`: three skips the children of what is hidden, and one of those may be chosen.
    if (object instanceof Mesh || object instanceof Points) {
      if (!chosen.has(object)) {
        object.layers.mask = 0;
        return;
      }
      // Safari refuses to draw what has no corners, and then its shader is not warm either.
      openPacked(object.geometry);
      showSome(object, undo);
    }
    if (object instanceof LOD) {
      const { autoUpdate } = object;
      undo.push(() => {
        object.autoUpdate = autoUpdate;
      });
      object.autoUpdate = false;
    }
  });
  return () => {
    // Backwards, because two chosen things may share one geometry.
    for (const step of undo.reverse()) step();
  };
}

/** Makes sure that there is something to draw, and next to nothing. */
function showSome(object: Drawn, undo: (() => void)[]): void {
  if (object instanceof InstancedMesh) {
    const { count } = object;
    undo.push(() => {
      object.count = count;
    });
    object.count = 1;
  }
  if (object instanceof BatchedMesh) {
    const { perObjectFrustumCulled } = object;
    undo.push(() => {
      object.perObjectFrustumCulled = perObjectFrustumCulled;
    });
    object.perObjectFrustumCulled = false;
    showOnePart(object, undo);
    return;
  }
  const { drawRange, groups } = object.geometry;
  if (groups.length === 0 || !Array.isArray(object.material)) {
    const { start, count } = drawRange;
    undo.push(() => {
      object.geometry.setDrawRange(start, count);
    });
    object.geometry.setDrawRange(0, 3);
  }
}

/** Parked cars nobody has parked yet: a batch with no part to show is never drawn at all. */
function showOnePart(batch: BatchedMesh, undo: (() => void)[]): void {
  let hidden = -1;
  for (let id = 0; id < batch.instanceCount; id += 1) {
    try {
      if (batch.getVisibleAt(id)) return;
      if (hidden < 0) hidden = id;
    } catch {
      // A part that was taken out again. Three has no other way to ask whether there is one.
    }
  }
  if (hidden < 0) return;
  batch.setVisibleAt(hidden, true);
  undo.push(() => {
    batch.setVisibleAt(hidden, false);
  });
}

/** The part of `film.ts` this needs. */
export interface WarmPicture {
  enabled: boolean;
  render(scene: Scene, camera: Camera): void;
  compile(scene: Scene, camera: Camera): Promise<void>;
}

export interface WarmUpOptions {
  readonly scene: Scene;
  readonly camera: Camera;
  readonly film: WarmPicture;
  /** Resolves once the graphics card has done everything asked of it so far. */
  readonly drained: () => Promise<void>;
  /** Whatever else is drawn now and then, on top of the world. */
  readonly drawExtras?: () => void;
  readonly signal: AbortSignal;
}

export async function warmUp(options: WarmUpOptions): Promise<void> {
  const { scene, camera, film, signal, drained, drawExtras } = options;
  const patience = new Promise<void>((resolve) => setTimeout(resolve, PATIENCE_MS));
  // All at once and off this thread, where the browser can. One after the other takes far longer.
  await Promise.race([film.compile(scene, camera), patience]);
  if (signal.aborted) return;

  const restore = showOnly(scene, oneOfEach(scene));
  const { enabled } = film;
  try {
    // With the effects and without: a slow machine turns them off in the middle of play.
    for (const with_ of [false, true]) {
      film.enabled = with_;
      film.render(scene, camera);
    }
    drawExtras?.();
  } finally {
    film.enabled = enabled;
    restore();
  }
  // The loading screen covers this canvas, but not for long. Leave the street on it.
  film.render(scene, camera);
  await Promise.race([drained(), patience]);
}

/** Polls a fence, because waiting for the card any other way stops the page and its loading bar. */
export function drainedBy(gl: WebGL2RenderingContext): () => Promise<void> {
  return () =>
    new Promise((resolve) => {
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence === null) {
        resolve();
        return;
      }
      gl.flush();
      const look = (): void => {
        if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
          setTimeout(look, 8);
          return;
        }
        gl.deleteSync(fence);
        resolve();
      };
      setTimeout(look, 0);
    });
}
