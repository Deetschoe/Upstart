/**
 * Sky, fog and the one realtime sun.
 *
 * ENGINE.md budgets **exactly one realtime shadow caster**, and this module is where that
 * budget is spent. There is one {@link DirectionalLight} and there will never be a second.
 *
 * The {@link HemisphereLight} fill is not a second sun and does not compete for that
 * budget. A hemisphere light has no shadow map, so it adds no render pass and no draw
 * calls; in the Lambert shader it resolves to a single lerp between two constants against
 * the vertex normal, evaluated once per fragment alongside the directional term that is
 * already there. It costs one uniform block and no state changes. What it buys is a
 * shadow side that reads as sky-lit rather than black, which is the entire difference
 * between "stylised" and "unfinished". An `AmbientLight` on top of it would be a third
 * flat term doing the same job worse, so there is not one.
 *
 * The fog is load-bearing, not atmosphere. ENGINE.md: *the fog IS the LOD system*. Draw
 * distance is chosen by making things unreadable before they are culled, so tuning
 * `fogDensity` is tuning how much geometry has to exist.
 */

import {
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PCFSoftShadowMap,
  type Scene,
  type WebGLRenderer,
} from 'three';

import { PALETTE } from './materials.js';

/**
 * Exponential-squared fog reaches ~90% opacity at about 1.7/density metres, so 0.0009
 * puts the vanishing point near 1.9 km. The Phase 0 proving ground is 1.2 km across:
 * dense enough that the far edge dissolves instead of ending on a hard line, thin enough
 * that the far corner is still legible from the middle.
 */
const DEFAULT_FOG_DENSITY = 0.0009;

/**
 * Mid-afternoon San Francisco, roughly 3pm: the sun sits west-south-west and about 42°
 * up. Azimuth is measured clockwise from north, so it is resolved into the ENU frame
 * below rather than written as three magic components.
 */
const SUN_AZIMUTH_RAD = (250 * Math.PI) / 180;
const SUN_ELEVATION_RAD = (42 * Math.PI) / 180;

/**
 * A directional light is infinitely far away optically; the position only sets direction
 * and, when shadows are on, where the shadow frustum starts. 900 m puts the near plane
 * clear of the tallest thing on the proving ground.
 */
const SUN_DISTANCE_M = 900;

/** Warm but not orange — this is afternoon light, not golden hour. */
const SUN_COLOUR = 0xfff1dc;

/**
 * Post-r155 Three.js uses physically-based light units, where the pre-r155 default of 1
 * renders visibly flat. 2.4 direct against 1.1 fill gives a lit-to-shadow ratio of about
 * 3:1, which keeps flat-shaded facets separable without crushing the shadow side.
 */
const SUN_INTENSITY = 2.4;
const FILL_INTENSITY = 1.1;

/**
 * Half-extent of the orthographic shadow frustum, in metres. Sized to the Phase 0 proving
 * ground rather than to the fog distance: a frustum big enough to cover everything the
 * camera can see would spread 2048 texels over kilometres and produce no usable contact.
 */
const SHADOW_HALF_EXTENT_M = 700;

/**
 * 2048² over a 1400 m frustum is a texel per ~0.68 m. That is coarse for a character and
 * fine for a building, which is the right trade for a city — and it is one 4 MB depth
 * target rather than the 16 MB a 4096² map would cost for a barely visible improvement.
 */
const SHADOW_MAP_SIZE = 2048;

export interface SkyOptions {
  /** `FogExp2` density. Defaults to 0.0009. */
  readonly fogDensity?: number;
  /**
   * The renderer whose shadow map this sky drives.
   *
   * Setting `light.castShadow` alone renders nothing: Three.js skips the entire shadow
   * pass unless `renderer.shadowMap.enabled` is also true. Those two switches living in
   * different modules is how a shadow toggle ends up silently inert — so the module that
   * owns the shadow budget owns both, and `setShadowsEnabled` is the only place either is
   * written. Omit it only where there is no renderer to drive, such as a unit test.
   */
  readonly renderer?: WebGLRenderer;
}

export interface Sky {
  readonly sun: DirectionalLight;
  readonly fill: HemisphereLight;
  /** 0 or 1, tracking {@link Sky.setShadowsEnabled}. The budget is 1; it is never 2. */
  readonly shadowCasters: number;
  /**
   * Turns the sun's shadow map on or off.
   *
   * **Default is off.** A shadow map is a second full pass over every caster in the
   * frustum: it roughly doubles the draw-call count and re-submits the same triangles to
   * a depth-only program. Phase 0 therefore measures without it by default and reports
   * both numbers, so the shadow's cost is stated as its own line item instead of being
   * baked into the baseline where nobody can see it.
   */
  setShadowsEnabled(enabled: boolean): void;
  dispose(): void;
}

export function createSky(scene: Scene, options?: SkyOptions): Sky {
  const fogDensity = options?.fogDensity ?? DEFAULT_FOG_DENSITY;
  const renderer = options?.renderer;

  scene.background = new Color(PALETTE.sky);
  scene.fog = new FogExp2(PALETTE.fog, fogDensity);

  const sun = new DirectionalLight(SUN_COLOUR, SUN_INTENSITY);
  sun.name = 'sun';

  // Azimuth is clockwise from north; the local frame is +x East and +z SOUTH, so the
  // northward component of the direction becomes a negative z.
  const horizontalM = Math.cos(SUN_ELEVATION_RAD) * SUN_DISTANCE_M;
  sun.position.set(
    Math.sin(SUN_AZIMUTH_RAD) * horizontalM,
    Math.sin(SUN_ELEVATION_RAD) * SUN_DISTANCE_M,
    -Math.cos(SUN_AZIMUTH_RAD) * horizontalM,
  );
  sun.target.position.set(0, 0, 0);
  sun.castShadow = false;

  // Three.js reads the target's *world* matrix, which is only updated for objects in the
  // graph. A target left out of the scene silently keeps its identity matrix and the sun
  // points somewhere else entirely.
  scene.add(sun);
  scene.add(sun.target);

  // Sky colour above, ground bounce below. Both come from the shared palette so the fill
  // cannot drift away from the fog it is supposed to sit inside.
  const fill = new HemisphereLight(PALETTE.sky, PALETTE.asphalt, FILL_INTENSITY);
  fill.name = 'sky-fill';
  scene.add(fill);

  let shadowsEnabled = false;

  return {
    sun,
    fill,

    get shadowCasters(): number {
      return shadowsEnabled ? 1 : 0;
    },

    setShadowsEnabled(enabled: boolean): void {
      if (enabled === shadowsEnabled) {
        return;
      }
      shadowsEnabled = enabled;
      sun.castShadow = enabled;
      if (renderer !== undefined) {
        renderer.shadowMap.enabled = enabled;
        renderer.shadowMap.type = PCFSoftShadowMap;
        // Materials already compiled against the old shadow state need relinking, and
        // Three.js only does that when the map is explicitly invalidated.
        renderer.shadowMap.needsUpdate = true;
      }

      if (!enabled) {
        // Release the depth target rather than leaving 4 MB resident for a pass that is
        // no longer running. Three.js rebuilds it on the next enable.
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        return;
      }

      const shadowCamera = sun.shadow.camera;
      shadowCamera.left = -SHADOW_HALF_EXTENT_M;
      shadowCamera.right = SHADOW_HALF_EXTENT_M;
      shadowCamera.top = SHADOW_HALF_EXTENT_M;
      shadowCamera.bottom = -SHADOW_HALF_EXTENT_M;
      // The light sits SUN_DISTANCE_M from the origin, so the frustum has to start before
      // it reaches the tallest roof and end past the far side of the ground plane.
      shadowCamera.near = 10;
      shadowCamera.far = SUN_DISTANCE_M * 2;
      shadowCamera.updateProjectionMatrix();

      sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      // At ~0.68 m per texel, self-shadowing acne on near-horizontal roofs is the failure
      // mode. `normalBias` offsets along the surface normal, which fixes it without the
      // peter-panning that a large depth `bias` would cause on vertical facades.
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.6;
      sun.shadow.needsUpdate = true;
    },

    dispose(): void {
      scene.remove(sun.target);
      scene.remove(sun);
      scene.remove(fill);
      sun.shadow.dispose();
      sun.dispose();
      fill.dispose();
      // This module put them there, so this module takes them away.
      scene.background = null;
      scene.fog = null;
    },
  };
}
