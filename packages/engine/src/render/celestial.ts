/**
 * The two things in the sky that are *objects* rather than gradients: the sun's disc and
 * the stars.
 *
 * `render/sun.ts` owns the real solar position and the one directional light; the dome
 * owns the gradient the sky is painted with. This module owns the two small pieces of
 * geometry that sit in front of that gradient, and it owns nothing else. It is a pure
 * consumer of {@link SkyState}: it never asks `solar.js` where the sun is, because two
 * modules ramping off the same altitude independently is exactly how a sun disc ends up
 * still gold after the dome has gone blue.
 *
 * ## Why this is not depth-tested geometry
 *
 * Both objects use the `depthTest: false` materials from the registry and a very negative
 * `renderOrder` — stars at -999, the disc at -998, behind the dome's -1000. That makes the
 * whole sky a *background pass*: the dome fills every pixel, the stars land on it, the
 * disc lands on them, and then the world draws over all three because none of them write
 * depth. Nothing here occludes anything and nothing here is occluded by anything except
 * the world, which is the correct behaviour for a sky and costs no sorting.
 *
 * That is also why the radius below is small and arbitrary. Depth plays no part, so the
 * only geometric constraint left is the far plane — vertices outside the clip volume are
 * still clipped whatever the depth state says — and the smallest far plane the game ever
 * uses is 2500 m. A sky at 400 m is inside every one of them with room to spare, and it
 * never has to be resized when `/sf` pushes the far plane out to 3600.
 *
 * ## Why the sun is a disc and not a sprite, a flare or a bloom
 *
 * A `Sprite` is its own draw call with its own program, an additive flare would be a
 * second transparent material, and bloom is a post pass. CLAUDE.md § 4 rules out all
 * three, and none of them would look better next to flat-shaded buildings than a hard
 * bright circle does. The glow around the sun is the dome's business — it is painted into
 * the dome's vertices — and this module draws only the bright core that glow surrounds.
 *
 * Everything the disc and the field need per frame is a colour written into a vertex
 * buffer, so both objects are one geometry, one shared material, and one draw call each.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  Points,
  PointsMaterial,
  Vector3,
  type Object3D,
} from 'three';

import { inverseLerpClamped, lerp } from '../core/math.js';
import { sunDirection } from './sky-state.js';

import type { MaterialRegistry } from './materials.js';
import type { SkyState } from './sky-state.js';

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/**
 * The sphere everything in this module sits on, in metres.
 *
 * Any radius renders identically — see the note on the background pass above — so this is
 * chosen to be safely inside the *smallest* far plane the game uses (2500 m in
 * `render/renderer.ts`; the `/sf` camera goes further) without being so close that a tall
 * landmark could ever be authored past it.
 */
const SKY_RADIUS_M = 400;

/**
 * Angular diameter of the disc, radians. The real sun is 0.53°.
 *
 * 0.53° is not a design choice, it is a bug report: at the game's 60° vertical field of
 * view on a 1080-tall viewport, one degree is about 18 pixels, so the true sun is a
 * ten-pixel speck that reads as a dead pixel cluster rather than as the thing lighting the
 * city. 2.5° is roughly 45 pixels — unmistakably a disc at a glance, still small enough to
 * sit inside the dome's glow rather than replacing it, and about the size a player who has
 * never looked at the real sun expects it to be.
 */
const SUN_DISC_ANGULAR_DIAMETER_RAD = 2.5 * DEG_TO_RAD;

/**
 * Segments in the disc's fan. 24 puts the chord error under half a pixel at the size
 * above, which is the point at which more segments buy nothing but triangles.
 */
const SUN_DISC_SEGMENTS = 24;

/**
 * The altitude at which the disc stops being drawn at all.
 *
 * Not zero. The disc's own angular radius is 1.25°, so at a geometric altitude of exactly
 * zero half of it is still above the horizon; and the real sun lingers about 0.57° past
 * its geometric setting because the atmosphere bends its image up over the edge of the
 * planet. -1° reproduces both effects — the disc leaves as the last of it dips — without
 * modelling refraction, which `solar.ts` deliberately does not.
 *
 * It is a hard cut rather than a fade because a dim disc below the horizon is a sun
 * shining through the ground: nothing in this pass is depth-tested, so a disc that is
 * merely faint would still be drawn on top of the sky *under* the skyline.
 */
const SUN_DISC_SET_RAD = -1 * DEG_TO_RAD;

/**
 * How much brighter than the directional light's colour the disc is drawn, low sun and
 * high sun.
 *
 * `SkyState.sunColour` is the colour the sun *lights the city with*, which is not the
 * colour it appears to be when you look straight at it — the light is what is left after
 * the atmosphere has taken a bite, the disc is the source. Scaling it up recovers that,
 * and because the shader clamps at 1 the effect is self-limiting in exactly the right way:
 * a horizon sun at 1.25 stays deep orange because its red channel is the only one near
 * saturation, while a noon sun at 1.7 saturates all three and goes to a pale white core.
 *
 * The ramp runs between the same two altitudes `sun.ts` ramps the sun's *colour* across,
 * so hue and brightness arrive together instead of crossing over somewhere in the middle
 * of the morning.
 */
const SUN_DISC_GAIN_HORIZON = 1.25;
const SUN_DISC_GAIN_DAY = 1.7;
const SUN_DISC_GAIN_HORIZON_RAD = -2 * DEG_TO_RAD;
const SUN_DISC_GAIN_DAY_RAD = 18 * DEG_TO_RAD;

/**
 * Stars in the field.
 *
 * One `Points` object is one draw call whatever this number is, so the cost is memory and
 * fill, not batching: 320 stars is 3.8 KB of positions and the same again of colour. It is
 * also about the density at which a sky reads as *starry* rather than as noise — the naked
 * eye sees a couple of thousand under a perfect sky and far fewer than 320 over a lit city,
 * so this is already generous for San Francisco.
 */
const STAR_COUNT = 320;

/**
 * Stars are placed on the upper hemisphere only, from this sine of altitude upward
 * (0.05 ≈ 3°).
 *
 * A full sphere would spend half the buffer under the player's feet where the ground draws
 * over it, and the last few degrees above the horizon are where the fog band and the
 * skyline are, so a star there is either invisible or wrong. Starting at 3° gives the whole
 * budget to sky a player can actually see.
 */
const STAR_MIN_SIN_ALTITUDE = 0.05;

/**
 * Point size in device pixels, unattenuated (the registry's material fixes that).
 *
 * 2 device pixels is one CSS pixel on a retina display, which is what a star is. 1 would
 * be half a CSS pixel there — filtered down to a grey smudge that vanishes at any
 * brightness below full.
 */
const STAR_SIZE_PX = 2;

/**
 * Star colour before per-star brightness. Cool rather than white: the eye reads a faintly
 * blue point as further away and colder, and it separates the field from the warm lamps
 * that will eventually be lit underneath it.
 */
const STAR_COLOUR = 0xd8e0f0;

/**
 * The brightness range across the field, and the exponent that skews it.
 *
 * A uniform field looks like a dot grid — the brain finds the regularity immediately. Real
 * skies are mostly faint stars with a few bright ones, so the brightness is `u²`, which
 * piles values up at the dim end and leaves a handful near 1. The floor is 0.35 rather
 * than 0 because a star dimmer than that against the night sky colour is simply not there,
 * and an invisible star is a wasted point.
 */
const STAR_BRIGHTNESS_MIN = 0.35;
const STAR_BRIGHTNESS_MAX = 1;

/**
 * The value of `SkyState.daylight` by which the field has washed out completely.
 *
 * `daylight` is the directional light's ramp: it reaches 1 only at +8°, by which time the
 * sun has been up for half an hour. Stars are gone long before that — the sky at civil
 * twilight is already orders of magnitude brighter than any star — so the fade is
 * compressed into the first third of the ramp, putting the last star out at roughly -1.3°.
 */
const STAR_FADE_DAYLIGHT = 1 / 3;

/**
 * Quantisation of the fade, for deciding whether the colour buffer has to be re-uploaded.
 *
 * Rewriting 320 colours is cheap; handing the driver 3.8 KB sixty times a second for a
 * value that moves over minutes is not. 1/256 is finer than an 8-bit colour step, so the
 * threshold can never hold back a change a player could see.
 */
const STAR_FADE_STEP = 1 / 256;

/**
 * The seed. Changing it changes the constellations.
 *
 * `Math.random()` at construction would give every player a different sky on every reload,
 * which is not a feature — it means a screenshot cannot be reproduced, a regression cannot
 * be eyeballed, and a test cannot assert a position it has no way to predict. A fixed seed
 * makes the star field a piece of authored content that happens to be generated.
 */
const STAR_SEED = 1_618_033;

/** The disc's own facing, before it is turned to look at the camera. */
const DISC_FORWARD = new Vector3(0, 0, 1);

/**
 * A 32-bit linear congruential generator — Numerical Recipes' constants.
 *
 * Deliberately tiny and deliberately ours. It needs to produce the same sequence on every
 * browser and every reload, which `Math.random()` explicitly does not promise, and a
 * seeded PRNG from npm would be payload spent on eight lines of arithmetic.
 */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export interface CelestialOptions {
  /** The shared registry. The sun disc and the stars are two of its twenty programs. */
  readonly materials: MaterialRegistry;
  /** Radius of the sphere both objects sit on, in metres. Defaults to 400. */
  readonly radiusM?: number;
}

export interface Celestial {
  /** Add this to the scene. It recentres itself on the camera every frame. */
  readonly object: Object3D;
  /** Worst case: the disc and the field, one call each. Hiding either only lowers it. */
  readonly drawCalls: number;
  /** The disc's fan. Points are not triangles and contribute none. */
  readonly triangles: number;
  /**
   * Places, colours and recentres both objects for `state`.
   *
   * Allocates nothing — it runs every frame against ENGINE.md's ~0 MB/min heap budget, so
   * every vector and colour it needs is preallocated above.
   *
   * `deltaS` is accepted for symmetry with the rest of the sky and is not used: nothing
   * here moves with frame time. The sun's position comes from the solar clock and the
   * stars are fixed in the local frame, which is a simplification worth naming — a real
   * field rotates about the celestial pole once a sidereal day, roughly a quarter of a
   * degree a minute, and reproducing it would mean re-uploading every star's position
   * every frame to animate something no player watching a city street will ever notice.
   */
  update(state: SkyState, deltaS: number, cameraPosition: Vector3): void;
  dispose(): void;
}

/** The disc: a flat fan, coloured entirely from the vertex buffer, turned to face inward. */
function createDisc(radiusM: number): { geometry: BufferGeometry; colour: BufferAttribute } {
  // A disc of angular diameter t at distance R has a real radius of R * tan(t/2).
  const discRadiusM = Math.tan(SUN_DISC_ANGULAR_DIAMETER_RAD / 2) * radiusM;
  const geometry = new CircleGeometry(discRadiusM, SUN_DISC_SEGMENTS);
  const vertices = geometry.getAttribute('position').count;
  const colour = new BufferAttribute(new Float32Array(vertices * 3).fill(1), 3);
  colour.setUsage(DynamicDrawUsage);
  geometry.setAttribute('color', colour);
  return { geometry, colour };
}

/**
 * The field: fixed directions on the upper hemisphere, and the night colour of each star.
 *
 * Altitude is drawn uniformly in its *sine* rather than in the angle. Archimedes' hat-box
 * theorem says equal bands of sine cover equal area on a sphere, so this spreads the field
 * evenly; drawing the angle uniformly instead would pile stars up around the zenith, which
 * is both wrong and immediately visible as a bald patch above the horizon.
 */
function createStarField(
  count: number,
  radiusM: number,
): { geometry: BufferGeometry; colour: BufferAttribute; night: BufferAttribute } {
  const random = createRandom(STAR_SEED);
  const positions = new Float32Array(count * 3);
  const nightColours = new Float32Array(count * 3);
  const base = new Color(STAR_COLOUR);

  for (let index = 0; index < count; index += 1) {
    const sinAltitude = lerp(STAR_MIN_SIN_ALTITUDE, 1, random());
    const horizontal = Math.sqrt(Math.max(0, 1 - sinAltitude * sinAltitude)) * radiusM;
    const around = random() * TWO_PI;
    positions[index * 3] = Math.cos(around) * horizontal;
    positions[index * 3 + 1] = sinAltitude * radiusM;
    positions[index * 3 + 2] = Math.sin(around) * horizontal;

    const roll = random();
    const brightness = lerp(STAR_BRIGHTNESS_MIN, STAR_BRIGHTNESS_MAX, roll * roll);
    nightColours[index * 3] = base.r * brightness;
    nightColours[index * 3 + 1] = base.g * brightness;
    nightColours[index * 3 + 2] = base.b * brightness;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  // The drawn colour starts as the night colour and is lerped toward the sky from there.
  const colour = new BufferAttribute(new Float32Array(nightColours), 3);
  colour.setUsage(DynamicDrawUsage);
  geometry.setAttribute('color', colour);

  // Kept as an attribute rather than a raw array purely so it is read through `getX`,
  // which is typed as `number`; `noUncheckedIndexedAccess` types a typed-array index as
  // `number | undefined` and every read would otherwise need a meaningless fallback.
  return { geometry, colour, night: new BufferAttribute(nightColours, 3) };
}

export function createCelestial(options: CelestialOptions): Celestial {
  const radiusM = options.radiusM ?? SKY_RADIUS_M;

  const { geometry: discGeometry, colour: discColour } = createDisc(radiusM);
  const disc = new Mesh(discGeometry, options.materials.get('sun-disc'));
  disc.name = 'sun-disc';
  // Behind the world, in front of the stars, which are in front of the dome at -1000.
  disc.renderOrder = -998;

  const {
    geometry: starGeometry,
    colour: starColour,
    night: starNight,
  } = createStarField(STAR_COUNT, radiusM);
  const starMaterial = options.materials.get('stars');
  if (starMaterial instanceof PointsMaterial) {
    // The registry has no opinion on how big a star is; the field's density and its point
    // size are one design decision and it is made here, next to the count.
    starMaterial.size = STAR_SIZE_PX;
  }
  const stars = new Points(starGeometry, starMaterial);
  stars.name = 'stars';
  stars.renderOrder = -999;

  const object = new Group();
  object.name = 'celestial';
  object.add(stars);
  object.add(disc);

  /** Scratch. The sky must not be a source of garbage — see the heap budget in ENGINE.md. */
  const direction = new Vector3();
  const discNormal = new Vector3();

  /**
   * What the star colours were last written for. `NaN` never equals anything, so the first
   * update always writes; after that the buffer is only re-uploaded when the fade or the
   * sky colour it fades into has actually moved.
   */
  let lastFade = Number.NaN;
  const lastHorizon = new Color();

  return {
    object,
    // Reported as the worst case, because this is what the scene budget is declared
    // against: at night the disc is not drawn, by day the stars are not.
    drawCalls: 2,
    triangles: SUN_DISC_SEGMENTS,

    update(state: SkyState, _deltaS: number, cameraPosition: Vector3): void {
      // Both objects are pinned to the camera, so the sky never gets closer no matter how
      // far the player drives.
      object.position.copy(cameraPosition);
      sunDirection(state.azimuthRad, state.altitudeRad, direction);

      disc.visible = state.altitudeRad > SUN_DISC_SET_RAD;
      if (disc.visible) {
        disc.position.copy(direction).multiplyScalar(radiusM);
        // The disc was placed along `direction` from the group's origin, which is the
        // camera; facing the camera therefore means pointing its +z straight back down
        // that direction. Getting the sign wrong turns the disc away and `FrontSide`
        // culling makes the sun disappear rather than look wrong, which is worse.
        discNormal.copy(direction).negate();
        disc.quaternion.setFromUnitVectors(DISC_FORWARD, discNormal);

        const gain = lerp(
          SUN_DISC_GAIN_HORIZON,
          SUN_DISC_GAIN_DAY,
          inverseLerpClamped(SUN_DISC_GAIN_HORIZON_RAD, SUN_DISC_GAIN_DAY_RAD, state.altitudeRad),
        );
        // Clamped here rather than left to the fragment shader, which would clamp it
        // anyway. Keeping the buffer to what is actually drawn is what makes the noon disc
        // *pale*: red saturates first and the other two channels catch up, so the gain
        // walks the colour to white instead of walking it further into orange.
        const red = Math.min(state.sunColour.r * gain, 1);
        const green = Math.min(state.sunColour.g * gain, 1);
        const blue = Math.min(state.sunColour.b * gain, 1);
        for (let index = 0; index < discColour.count; index += 1) {
          discColour.setXYZ(index, red, green, blue);
        }
        discColour.needsUpdate = true;
      }

      const fade = inverseLerpClamped(0, STAR_FADE_DAYLIGHT, state.daylight);
      stars.visible = fade < 1;
      if (!stars.visible) {
        return;
      }
      if (Math.abs(fade - lastFade) < STAR_FADE_STEP && lastHorizon.equals(state.horizon)) {
        return;
      }
      lastFade = fade;
      lastHorizon.copy(state.horizon);

      // Stars fade by walking toward the sky colour, not by going transparent. The
      // material is opaque on purpose: a transparent star field would leave the opaque
      // pass and be sorted per-object for no visual gain, and `car-glass` is still the
      // only transparent material in the game.
      const horizonRed = state.horizon.r;
      const horizonGreen = state.horizon.g;
      const horizonBlue = state.horizon.b;
      for (let index = 0; index < STAR_COUNT; index += 1) {
        starColour.setXYZ(
          index,
          lerp(starNight.getX(index), horizonRed, fade),
          lerp(starNight.getY(index), horizonGreen, fade),
          lerp(starNight.getZ(index), horizonBlue, fade),
        );
      }
      starColour.needsUpdate = true;
    },

    dispose(): void {
      object.removeFromParent();
      object.clear();
      // The geometries are ours. The materials are the registry's, and disposing a shared
      // material here would take the dome's neighbours down with it.
      discGeometry.dispose();
      starGeometry.dispose();
    },
  };
}
