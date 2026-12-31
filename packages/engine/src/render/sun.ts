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
 * ## What is actually drawn up there
 *
 * This module used to say a flat background colour was the whole sky, and that a dome was
 * ruled out. The colour ramps were right; the conclusion was too strong. What CLAUDE.md § 4
 * rules out is *physical realism* — PBR, normal maps, environment maps, 4K textures — and a
 * sky dome whose colour lives in its vertex buffer is none of those. It costs one draw call,
 * one unlit material and no texture memory at all.
 *
 * So there is a visible sky now, in four pieces, and this module is the only producer of the
 * {@link SkyState} all of them read:
 *
 * - `sky-dome.ts` — the horizon-to-zenith gradient, with the sun's glow baked into its
 *   vertices. That glow is why there is still no additive halo quad: `car-glass` remains the
 *   only transparent material in the game.
 * - `celestial.ts` — the sun disc, placed along the real solar direction, and the stars.
 * - `clouds.ts` — instanced geometry at altitude, drifting on a wind, lit by the sun below.
 *
 * All three are optional. Omit {@link SkyOptions.materials} and this module is exactly what
 * it was — a background colour and a matched fog — which is what the bench and the unit tests
 * still want, and what a headless renderer can drive with no scene to draw into.
 */

import {
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PCFSoftShadowMap,
  type PerspectiveCamera,
  type Scene,
  type Vector3,
  type WebGLRenderer,
} from 'three';

import { inverseLerpClamped, lerp } from '../core/math.js';
import { SKY_INK } from './sky-paint.js';
import { createFarLand, type FarLand } from '../bay/far-land.js';
import { CITY_UNIFORMS, advanceWind } from './city-shader.js';
import { streetWetness } from './wet-street-shader.js';
import { deviceProfile } from './device-profile.js';
import { createCelestial, type Celestial } from './celestial.js';
import { createClouds, type Clouds } from './clouds.js';
import { PALETTE, type MaterialRegistry } from './materials.js';
import { createSkyDome, type SkyDome } from './sky-dome.js';
import type { SkyState } from './sky-state.js';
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
 * renders visibly flat. 2.2 direct against the fill and the bounce below lights a sunny wall
 * about three times as brightly as a shaded one: facets stay separable and paint in shade
 * still has a colour.
 */
const SUN_INTENSITY = 2.2;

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
const FILL_INTENSITY = 1.15;
/**
 * What the ground sends back up by day: sunlit concrete, pale and warm.
 *
 * This was the colour of asphalt, and a wall in shade gets half its light from below, so the shaded
 * side of a street had only blue sky to be seen by and went to navy whatever it was painted. By
 * night it is asphalt again, because the night fill is a much larger number.
 */
const COLOUR_BOUNCE_DAY = new Color(0xb5937f);
const COLOUR_BOUNCE_NIGHT = new Color(PALETTE.asphalt);
/**
 * Night is not black. The number is larger than the daytime one because the colour it scales is
 * the night sky's, which is a hundredth as bright: 4.5 against that is still a dark street, but one
 * where a kerb, a parked car and a person can be told apart. At 0.35 they could not.
 */
const FILL_INTENSITY_NIGHT = 4.5;
/**
 * The light of a lamplit street on whatever stands in it, fading in as the sun goes down.
 *
 * Windows, lamps and road glow by themselves, which lit a night street but not the person in it:
 * their clothes and face come from ordinary Lambert materials and were a silhouette on a bright
 * pavement. This reaches every material without touching one. It is a second hemisphere and not a
 * lamp because it has no direction, so it needs no shadow. The sky half is moonlight, which keeps
 * the ground and the roofs blue. The ground half is warm and the stronger one, because lamplight
 * comes back off the pavement: that is what lights a face under a cap, and what keeps a red coat red.
 */
const COLOUR_STREET_ABOVE = new Color(0.3, 0.38, 0.82);
const COLOUR_STREET_BELOW = new Color(1.3, 0.62, 0.5);
/**
 * By day it is what makes shade cool and not grey. The sky is mint, so this puts back the blue that
 * a real one has, and the red. With any more blue than this a cream wall in shade is lilac.
 */
const COLOUR_SHADE_DAY = new Color(0.5, 0.29, 0.92);
/** At sunset the sky itself is orange, so its shade has to be put back to blue against that. */
const COLOUR_SHADE_DUSK = new Color(0.12, 0.38, 1.05);
const STREET_INTENSITY_NIGHT = 0.95;
/** By day the same light is the sunny side of the street lighting the shaded one. */
const STREET_INTENSITY_DAY = 0.5;
const FILL_NIGHT_RAD = -12 * DEG_TO_RAD;
const FILL_DAY_RAD = 0;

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
const COLOUR_SKY_NIGHT = new Color(0x122a48);
const COLOUR_SKY_TWILIGHT = new Color(0xf2a184);
const COLOUR_SKY_DAY = new Color(PALETTE.sky);
/** Halfway into the night. Straight from apricot to navy the sky would pass through brick. */
const COLOUR_SKY_AFTERGLOW = new Color(0xa8587c);
const SKY_AFTERGLOW_RAD = -6 * DEG_TO_RAD;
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
 * target rather than the 16 MB a 4096² map would cost for a barely visible improvement. A phone
 * makes do with less, see `device-profile.ts`.
 */
const shadowMapPx = (): number => deviceProfile().shadowMapPx;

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
  /**
   * Supplying the registry turns on the *drawn* sky: dome, sun disc, stars, clouds.
   *
   * Optional rather than required, and optional in a way that matters. Those four are the
   * only part of this module that needs a scene to put geometry into and a frame delta to
   * advance; the light, the fog and the colour ramps need neither. The bench harness and
   * every test in `sun.test.ts` drive the lighting with no registry, and they get the same
   * flat background this module has always produced — which keeps the sky's *cost* an
   * opt-in line item rather than something baked into every measurement.
   */
  readonly materials?: MaterialRegistry;
  /** Clouds, on by default once {@link SkyOptions.materials} is supplied. */
  readonly clouds?: boolean;
}

export interface Sky {
  readonly sun: DirectionalLight;
  readonly fill: HemisphereLight;
  /** Lamplight by night, light off the sunny side by day. It casts no shadow. */
  readonly street: HemisphereLight;
  /** 0 or 1, tracking {@link Sky.setShadowsEnabled}. The budget is 1; it is never 2. */
  readonly shadowCasters: number;
  /**
   * What the drawn sky costs, against ENGINE.md's 150 draw calls and 350,000 triangles.
   *
   * Zero when no registry was supplied. Reported rather than assumed because the sky is the
   * one thing on screen that is always in frame — a sky that quietly cost 30 draw calls
   * would eat a fifth of the budget from the first frame, everywhere, forever.
   */
  readonly skyDrawCalls: number;
  readonly skyTriangles: number;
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
   * Advances the drawn sky — dome, disc, stars, clouds — to the state {@link Sky.update} just
   * computed. A no-op when no registry was supplied.
   *
   * Separate from `update` for two reasons. It needs two things the colour ramps do not: the
   * frame's delta, because clouds drift, and the camera's position, because the dome and the
   * disc are pinned to it. And a caller with no scene to draw into — the bench, every test in
   * `sun.test.ts` — can drive the lighting without it. Call it after `update`, once per frame.
   * With a `lens`, clouds outside its picture are left out.
   */
  draw(deltaS: number, cameraPosition: Vector3, lens?: PerspectiveCamera): void;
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

  const street = new HemisphereLight(COLOUR_STREET_ABOVE, COLOUR_STREET_BELOW, 0);
  street.name = 'street-light';
  scene.add(street);

  let shadowsEnabled = false;
  let timeOverrideMs: number | null = null;
  let timeMs = 0;

  /** One scratch result, reused forever. The sun must not be a source of garbage. */
  const position: SolarPosition = { azimuthRad: 0, altitudeRad: 0 };

  /**
   * The one {@link SkyState}, mutated in place for the life of the sky.
   *
   * `horizon` and `sunColour` are the *same objects* the ramps below already write — the
   * background colour and the light's own colour — not copies of them. That is what makes it
   * impossible for the dome to be drawing last frame's sunset: there is nothing to copy and
   * therefore nothing to forget to copy.
   */
  const state: { -readonly [K in keyof SkyState]: SkyState[K] } = {
    altitudeRad: 0,
    azimuthRad: 0,
    horizon: background,
    sunColour: sun.color,
    daylight: 0,
  };

  const scratch = new Color();
  const materials = options?.materials;
  const dome: SkyDome | null = materials === undefined ? null : createSkyDome({ materials });
  const celestial: Celestial | null =
    materials === undefined ? null : createCelestial({ materials });
  const clouds: Clouds | null =
    materials === undefined || options?.clouds === false ? null : createClouds({ materials });

  // Everything beyond the model, right behind it: `../bay/far-land.ts`.
  const farLand: FarLand | null = materials === undefined ? null : createFarLand({ materials });

  for (const piece of [dome, celestial, farLand, clouds]) {
    if (piece !== null) {
      scene.add(piece.object);
    }
  }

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

    const daylight = inverseLerpClamped(SUN_DARK_RAD, SUN_FULL_RAD, altitudeRad);
    sun.intensity = SUN_INTENSITY * daylight;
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
      const late = altitudeRad < SKY_AFTERGLOW_RAD;
      background.lerpColors(
        late ? COLOUR_SKY_NIGHT : COLOUR_SKY_AFTERGLOW,
        late ? COLOUR_SKY_AFTERGLOW : COLOUR_SKY_TWILIGHT,
        late
          ? inverseLerpClamped(SKY_NIGHT_RAD, SKY_AFTERGLOW_RAD, altitudeRad)
          : inverseLerpClamped(SKY_AFTERGLOW_RAD, 0, altitudeRad),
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
    fill.groundColor.lerpColors(COLOUR_BOUNCE_NIGHT, COLOUR_BOUNCE_DAY, daylight);

    // Published last, after every colour above has been written, so nothing downstream can
    // read a half-updated sky. `horizon` and `sunColour` are aliases and need no assignment.
    state.altitudeRad = altitudeRad;
    state.azimuthRad = azimuthRad;
    state.daylight = daylight;
    CITY_UNIFORMS.night.value = 1 - daylight;
    CITY_UNIFORMS.wet.value = streetWetness(utcMs, daylight);
    street.intensity = lerp(STREET_INTENSITY_NIGHT, STREET_INTENSITY_DAY, daylight);
    if (altitudeRad <= 0) {
      const dusk = inverseLerpClamped(SKY_NIGHT_RAD, 0, altitudeRad);
      street.color.lerpColors(COLOUR_STREET_ABOVE, COLOUR_SHADE_DUSK, dusk);
      street.groundColor.lerpColors(COLOUR_STREET_BELOW, COLOUR_SHADE_DUSK, dusk);
    } else {
      const day = inverseLerpClamped(0, SKY_DAY_RAD, altitudeRad);
      street.color.lerpColors(COLOUR_SHADE_DUSK, COLOUR_SHADE_DAY, day);
      street.groundColor.copy(street.color);
    }
    // As three adds them up on a face that looks straight up.
    SKY_INK.ground.value
      .setRGB(0, 0, 0)
      .add(scratch.copy(sun.color).multiplyScalar(sun.intensity * Math.sin(directionAltitude)))
      .add(scratch.copy(fill.color).multiplyScalar(fill.intensity))
      .add(scratch.copy(street.color).multiplyScalar(street.intensity))
      .multiplyScalar(1 / Math.PI);
  }

  applyTime(Date.now());

  return {
    sun,
    fill,
    street,

    get shadowCasters(): number {
      return shadowsEnabled ? 1 : 0;
    },

    get skyDrawCalls(): number {
      return (
        (dome?.drawCalls ?? 0) +
        (celestial?.drawCalls ?? 0) +
        (clouds?.drawCalls ?? 0) +
        (farLand?.drawCalls ?? 0)
      );
    },

    get skyTriangles(): number {
      return (
        (dome?.triangles ?? 0) +
        (celestial?.triangles ?? 0) +
        (clouds?.triangles ?? 0) +
        (farLand?.triangles ?? 0)
      );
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

    draw(deltaS: number, cameraPosition: Vector3, lens?: PerspectiveCamera): void {
      advanceWind(deltaS);
      dome?.update(state, deltaS, cameraPosition);
      celestial?.update(state, deltaS, cameraPosition);
      farLand?.update(state, deltaS);
      clouds?.update(state, deltaS, cameraPosition, lens);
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

      sun.shadow.mapSize.setScalar(shadowMapPx());
      // At ~0.68 m per texel, self-shadowing acne on near-horizontal roofs is the failure
      // mode. `normalBias` offsets along the surface normal, which fixes it without the
      // peter-panning that a large depth `bias` would cause on vertical facades.
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.6;
      sun.shadow.needsUpdate = true;
    },

    dispose(): void {
      for (const piece of [dome, celestial, farLand, clouds]) {
        if (piece !== null) {
          scene.remove(piece.object);
          // Each disposes its own geometry only; the materials belong to the registry, which
          // outlives the sky and is disposed once by whoever created it.
          piece.dispose();
        }
      }
      scene.remove(sun.target);
      scene.remove(sun);
      scene.remove(fill);
      scene.remove(street);
      sun.shadow.dispose();
      sun.dispose();
      fill.dispose();
      street.dispose();
      // This module put them there, so this module takes them away.
      scene.background = null;
      scene.fog = null;
    },
  };
}
