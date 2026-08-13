/**
 * Sky, fog and the one realtime sun.
 *
 * ENGINE.md budgets **exactly one realtime shadow caster**, and this module is where that
 * budget is spent. There is one {@link DirectionalLight} and there will never be a second.
 * That is also why there is no moon: night is this same light ramped down and the sky
 * behind it ramped dark, not a second luminaire quietly doubling the shadow pass.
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
 *
 * ## Time of day
 *
 * The sun follows the real one. {@link createSky} asks `./solar.js` where the sun is over
 * San Francisco *right now* and ramps direction, colour, intensity, sky and fog off its
 * altitude; {@link Sky.update} repeats that as cheaply and as allocation-free as it can.
 * Play at nine in the morning and it is morning in the game.
 *
 * Everything the ramps produce is a colour and a scalar. There is no sky dome, no
 * gradient texture, no tone mapping and no second material — CLAUDE.md § 4 rules those
 * out, and a background colour plus a matched fog colour is genuinely the right answer
 * for a flat-shaded city.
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

import { inverseLerpClamped, lerp } from '../core/math.js';
import { PALETTE } from './materials.js';
import { type SolarPosition, isNight as isBelowHorizon, solarPosition } from './solar.js';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Exponential-squared fog reaches ~90% opacity at about 1.7/density metres, so 0.0009
 * puts the vanishing point near 1.9 km. The Phase 0 proving ground is 1.2 km across:
 * dense enough that the far edge dissolves instead of ending on a hard line, thin enough
 * that the far corner is still legible from the middle.
 */
const DEFAULT_FOG_DENSITY = 0.0009;

/**
 * A directional light is infinitely far away optically; the position only sets direction
 * and, when shadows are on, where the shadow frustum starts. 900 m puts the near plane
 * clear of the tallest thing on the proving ground.
 */
const SUN_DISTANCE_M = 900;

/**
 * The floor on the *direction's* altitude, independent of where the sun actually is.
 *
 * A light below the horizon lights every façade from underneath, which is not what dusk
 * looks like — real dusk is the sun occluded by the planet, and the intensity ramp below
 * is what models that. Two degrees rather than zero because a perfectly horizontal light
 * stretches the orthographic shadow frustum into a ground-length streak with no depth
 * precision left in it.
 */
const SUN_MIN_DIRECTION_RAD = 2 * DEG_TO_RAD;

/**
 * Peak direct intensity, reached once the sun is well clear of the horizon.
 *
 * Post-r155 Three.js uses physically-based light units, where the pre-r155 default of 1
 * renders visibly flat. 2.4 direct against 1.1 fill gives a lit-to-shadow ratio of about
 * 3:1, which keeps flat-shaded facets separable without crushing the shadow side.
 */
const SUN_INTENSITY = 2.4;

/**
 * The altitude band the direct sun fades across.
 *
 * -6° is civil twilight, the point at which direct sunlight contributes nothing a player
 * can see and the sky is doing all the lighting. 8° is where the last of the horizon
 * dimming is gone. Below the lower edge the intensity is exactly 0, so a set sun is not
 * a light that happens to be very dim — it is off.
 */
const SUN_DARK_RAD = -6 * DEG_TO_RAD;
const SUN_FULL_RAD = 8 * DEG_TO_RAD;

/** Fill intensity by day, and the floor it settles to once the sun is down. */
const FILL_INTENSITY = 1.1;
/**
 * Night is not black. 0.35 against a near-black sky colour leaves geometry readable in
 * silhouette without pretending there is moonlight, and it is the term street lamps will
 * eventually be added *against* rather than instead of.
 */
const FILL_INTENSITY_NIGHT = 0.35;
const FILL_NIGHT_RAD = -12 * DEG_TO_RAD;
const FILL_DAY_RAD = 6 * DEG_TO_RAD;

/**
 * Sun colour stops. Warm-orange on the horizon, where the light has crossed the most
 * atmosphere and lost the most blue, easing to the same near-white afternoon colour this
 * module used when the time of day was hardcoded.
 */
const COLOUR_SUN_HORIZON = new Color(0xff9a4e);
const COLOUR_SUN_DAY = new Color(0xfff1dc);
const SUN_COLOUR_HORIZON_RAD = -2 * DEG_TO_RAD;
const SUN_COLOUR_DAY_RAD = 18 * DEG_TO_RAD;

/**
 * Sky colour stops, and the two segments between them.
 *
 * `PALETTE.sky` is the clear San Francisco afternoon the whole palette was tuned against,
 * so it is the day end of the ramp rather than a new colour. The twilight stop is warm
 * and desaturated rather than a postcard orange: it has to sit behind grey buildings and
 * *be* the fog, and a saturated one makes the far half of the city look like it is on
 * fire. -12° is nautical twilight, the point past which the sky stops changing.
 */
const COLOUR_SKY_NIGHT = new Color(0x0a0f1c);
const COLOUR_SKY_TWILIGHT = new Color(0xc2764e);
const COLOUR_SKY_DAY = new Color(PALETTE.sky);
const SKY_NIGHT_RAD = -12 * DEG_TO_RAD;
const SKY_DAY_RAD = 20 * DEG_TO_RAD;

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
  /** The sun's altitude above the horizon in radians, as of the last {@link Sky.update}. */
  readonly altitudeRad: number;
  /** The sun's azimuth, clockwise from north, in `[0, 2pi)`. */
  readonly azimuthRad: number;
  /** True while the sun is below the horizon. This is the street lamps' switch. */
  readonly isNight: boolean;
  /** The UTC instant the sky is currently drawn for. */
  readonly timeMs: number;
  /** The override in force, or `null` when the sky follows the real clock. */
  readonly timeOverrideMs: number | null;
  /**
   * Recomputes the sun's position and every colour that follows from it.
   *
   * `nowMs` is a UTC instant and defaults to `Date.now()`; a time override, if one is
   * set, wins over both. Safe to call every frame — it allocates nothing, reusing one
   * scratch position and mutating the `Color`s already attached to the scene.
   */
  update(nowMs?: number): void;
  /**
   * Freezes the sky at `utcMs`, or hands it back to the real clock with `null`.
   *
   * This exists for builder mode and for tests. Nothing in the running game calls it: the
   * default and the intent is that the game's sky is San Francisco's sky.
   */
  setTimeOverride(utcMs: number | null): void;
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

  // Held by reference rather than read back off the scene: `scene.background` is typed as
  // a union with `Texture`, and narrowing it every frame to mutate it would cost more
  // than remembering the object this module created.
  const background = new Color(COLOUR_SKY_DAY);
  const fog = new FogExp2(PALETTE.fog, fogDensity);
  scene.background = background;
  scene.fog = fog;

  const sun = new DirectionalLight(COLOUR_SUN_DAY, SUN_INTENSITY);
  sun.name = 'sun';
  sun.target.position.set(0, 0, 0);
  sun.castShadow = false;

  // Three.js reads the target's *world* matrix, which is only updated for objects in the
  // graph. A target left out of the scene silently keeps its identity matrix and the sun
  // points somewhere else entirely.
  scene.add(sun);
  scene.add(sun.target);

  // Sky colour above, ground bounce below. The sky half is driven from the same colour as
  // the background and the fog, so the fill cannot drift away from the fog it sits inside.
  const fill = new HemisphereLight(COLOUR_SKY_DAY, PALETTE.asphalt, FILL_INTENSITY);
  fill.name = 'sky-fill';
  scene.add(fill);

  let shadowsEnabled = false;
  let timeOverrideMs: number | null = null;
  let timeMs = 0;

  /** One scratch result, reused forever. The sun must not be a source of garbage. */
  const position: SolarPosition = { azimuthRad: 0, altitudeRad: 0 };

  function applyTime(utcMs: number): void {
    timeMs = utcMs;
    solarPosition(utcMs, position);
    const { azimuthRad, altitudeRad } = position;

    // Azimuth is clockwise from north; the local frame is +x East and +z SOUTH, so the
    // northward component of the direction becomes a negative z.
    const directionAltitude = Math.max(altitudeRad, SUN_MIN_DIRECTION_RAD);
    const horizontalM = Math.cos(directionAltitude) * SUN_DISTANCE_M;
    sun.position.set(
      Math.sin(azimuthRad) * horizontalM,
      Math.sin(directionAltitude) * SUN_DISTANCE_M,
      -Math.cos(azimuthRad) * horizontalM,
    );

    sun.intensity = SUN_INTENSITY * inverseLerpClamped(SUN_DARK_RAD, SUN_FULL_RAD, altitudeRad);
    sun.color.lerpColors(
      COLOUR_SUN_HORIZON,
      COLOUR_SUN_DAY,
      inverseLerpClamped(SUN_COLOUR_HORIZON_RAD, SUN_COLOUR_DAY_RAD, altitudeRad),
    );

    // Two segments meeting at the horizon, because that is where the sky's behaviour
    // actually changes: below it the colour is draining out, above it the colour is
    // turning from sunset to daylight. One straight ramp across the whole range would
    // spend most of the night halfway to orange.
    if (altitudeRad <= 0) {
      background.lerpColors(
        COLOUR_SKY_NIGHT,
        COLOUR_SKY_TWILIGHT,
        inverseLerpClamped(SKY_NIGHT_RAD, 0, altitudeRad),
      );
    } else {
      background.lerpColors(
        COLOUR_SKY_TWILIGHT,
        COLOUR_SKY_DAY,
        inverseLerpClamped(0, SKY_DAY_RAD, altitudeRad),
      );
    }
    // Fog and the sky half of the fill are the background, exactly. A tile dissolving
    // into a fog colour that is not the sky behind it is the single most visible way for
    // the LOD system to announce itself.
    fog.color.copy(background);
    fill.color.copy(background);
    fill.intensity = lerp(
      FILL_INTENSITY_NIGHT,
      FILL_INTENSITY,
      inverseLerpClamped(FILL_NIGHT_RAD, FILL_DAY_RAD, altitudeRad),
    );
  }

  applyTime(Date.now());

  return {
    sun,
    fill,

    get shadowCasters(): number {
      return shadowsEnabled ? 1 : 0;
    },

    get altitudeRad(): number {
      return position.altitudeRad;
    },

    get azimuthRad(): number {
      return position.azimuthRad;
    },

    get isNight(): boolean {
      return isBelowHorizon(position.altitudeRad);
    },

    get timeMs(): number {
      return timeMs;
    },

    get timeOverrideMs(): number | null {
      return timeOverrideMs;
    },

    update(nowMs?: number): void {
      applyTime(timeOverrideMs ?? nowMs ?? Date.now());
    },

    setTimeOverride(utcMs: number | null): void {
      timeOverrideMs = utcMs;
      applyTime(utcMs ?? Date.now());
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
