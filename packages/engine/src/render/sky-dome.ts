/**
 * The gradient sky dome — one draw call, one buffer of vertex colours, no shader.
 *
 * `render/sun.ts` produces a single sky colour and hands it to `scene.background`, the fog
 * and the fill light. That colour is correct *at the horizon* and nowhere else: a real sky
 * is darker and bluer overhead, and it has a bloom around the sun. This module paints that
 * difference into the vertices of an inverted dome the camera sits inside.
 *
 * ## Why the horizon is sacred
 *
 * ENGINE.md: *the fog IS the LOD system*. Distant tiles are allowed to be crude because
 * they dissolve into `state.horizon`, and they only dissolve if the sky immediately behind
 * them is that exact colour. So the bottom ring of this dome is `state.horizon` to the
 * last bit — not approximately, not after a colour-space round trip — and every effect
 * here is masked to zero as it approaches it. A one-percent mismatch is a bright ring
 * drawn all the way around the world at eye level, and it is the first thing anyone sees.
 *
 * ## Why there is no halo quad
 *
 * The obvious way to draw a sun glow is an additive transparent billboard. `car-glass` is
 * the only transparent material in the game and it stays that way (see `materials.ts`), so
 * the glow is baked into the same vertex colours as the gradient: it costs nothing beyond
 * the arithmetic below, never needs sorting, and cannot blend incorrectly against anything
 * because it is not blended at all.
 *
 * ## Why the dome is four metres across
 *
 * The `sky-dome` material runs with `depthTest: false` and this mesh with a `renderOrder`
 * of -1000, so the dome draws first and everything else lands on top of it regardless of
 * distance. Its radius is therefore not a distance — it only has to sit between the
 * camera's near and far planes so the clipper does not cut it, and it has to follow the
 * camera so the camera is always at its centre. A dome sized to the far plane instead
 * would need re-sizing every time the far plane moved, and `/sf` moves it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  Vector3,
  type Object3D,
} from 'three';

import { clamp, inverseLerpClamped, lerp } from '../core/math.js';
import { PALETTE, type MaterialRegistry } from './materials.js';
import { sunDirection, type SkyState } from './sky-state.js';

const HALF_PI = Math.PI / 2;
const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Rings of longitude. 40 puts a vertex every 9°, which is finer than the narrowest glow
 * this module can produce (22° across at noon) and therefore never shows the polygon.
 */
export const SKY_DOME_RADIAL_SEGMENTS = 40;

/**
 * Rings of latitude between the horizon and the zenith, exclusive of the zenith itself.
 *
 * 18 rows against 40 segments is 1,440 triangles — under the 1,500 this feature was given,
 * and about four thousandths of the 350,000-triangle scene budget for the thing that fills
 * every pixel that is not a building.
 */
export const SKY_DOME_ROWS = 18;

/**
 * Radius in metres. Not a distance — see the module docblock. The camera's near plane is
 * 0.25 m and its far plane is at least 2,500 m, so anything in single-digit metres is
 * safely inside the frustum whether the camera is in the street or in a car's cabin.
 */
export const DEFAULT_SKY_DOME_RADIUS_M = 4;

/**
 * Shape of the horizon-to-zenith ramp: `(elevation / 90°) ^ 0.75`.
 *
 * An exponent below 1 spends more of the colour change in the first few degrees above the
 * horizon, which is where a real sky spends it — a grazing line of sight crosses far more
 * air than a vertical one, so the scattering that whitens the horizon falls away quickly.
 * A linear ramp instead puts the interesting half of the gradient overhead, where nobody
 * playing a third-person game is looking.
 */
const RAMP_EXPONENT = 0.75;

/**
 * Latitude rows are spaced as `(row / rows) ^ (1 / RAMP_EXPONENT)` — the ramp's exact
 * inverse. Two things fall out of that. The rows crowd towards the horizon, where the
 * gradient is steepest and the player's eye is; and every row ends up the same distance
 * along the *colour* ramp, so the faceting left by interpolating between rows is spread
 * evenly instead of pooling in one band.
 */
const ROW_EXPONENT = 1 / RAMP_EXPONENT;

/**
 * The zenith is the horizon with its atmospheric reddening undone.
 *
 * Rayleigh scattering removes blue first, so a long horizontal path through air arrives
 * red and a short vertical one keeps its blue. Running that backwards — lifting green and
 * blue against red, then renormalising the brightness — derives the zenith from whatever
 * `state.horizon` currently is, which is the point: there is no second palette here to
 * drift out of step with `sun.ts`. Change the sky ramp there and the zenith follows.
 *
 * The gains are stronger at twilight because there is less blue left in a sunset horizon
 * to recover, and a dusk zenith that is merely a darker orange reads as smoke rather than
 * as sky.
 */
const ZENITH_GAIN_G_DAY = 1.8;
const ZENITH_GAIN_B_DAY = 4;
const ZENITH_GAIN_G_TWILIGHT = 3;
const ZENITH_GAIN_B_TWILIGHT = 12;

/**
 * Zenith brightness as a fraction of the horizon's. 0.45 is a little over one stop down:
 * enough that the sky reads as a gradient rather than a flat fill, not so much that the
 * top of the screen goes black in daylight. Because it is a *fraction*, night needs no
 * special case — a near-black horizon gives a near-black zenith for free.
 */
const ZENITH_LUMINANCE = 0.45;

/** Rec. 709 luminance weights. Three's working colour space is linear, so these apply directly. */
const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

/**
 * Angular radius of the sun's glow, wide at the horizon and tight at noon.
 *
 * This one behaviour is most of what makes a sky read as real. Low sun means a long path
 * through dense air, so the light scatters across most of that quarter of the sky; a high
 * sun scatters into a tight disc. The colour comes along for free: `state.sunColour` is
 * already orange on the horizon and near-white overhead, so wide-and-warm and
 * tight-and-pale need no second ramp.
 */
const GLOW_RADIUS_HORIZON_RAD = 55 * DEG_TO_RAD;
const GLOW_RADIUS_DAY_RAD = 22 * DEG_TO_RAD;

/**
 * How far the glow pulls a vertex towards `state.sunColour` at its centre. The noon value
 * is deliberately small — a pale wash, not a second sun — which is also what keeps the
 * tighter noon glow from faceting: little amplitude, little to band.
 */
const GLOW_STRENGTH_HORIZON = 0.85;
const GLOW_STRENGTH_DAY = 0.22;

/**
 * Altitude at which the afterglow is gone. -12° is nautical twilight, the same stop
 * `sun.ts` uses for the night end of its sky ramp, so the glow dies at exactly the moment
 * the sky behind it stops changing.
 */
const GLOW_SET_RAD = -12 * DEG_TO_RAD;

/**
 * The glow is masked to zero over the lowest 8° of the dome.
 *
 * Partly this is the horizon rule above: at sunset the sun sits *on* the horizon ring, and
 * an unmasked glow would tint the one band that has to match the fog exactly. Partly it is
 * true — the last few degrees of sky are the optically thickest air there is, which is why
 * a setting sun goes flat and hazy rather than blazing. What the player sees is a warm
 * bloom sitting just above where the sun went down.
 */
const GLOW_HORIZON_MASK_RAD = 8 * DEG_TO_RAD;

/** Hermite smoothstep on `[0, 1]`, clamped. Zero slope at both ends, so joins are invisible. */
function smoothstep01(t: number): number {
  const clamped = clamp(t, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}

function relativeLuminance(colour: Color): number {
  return LUMA_R * colour.r + LUMA_G * colour.g + LUMA_B * colour.b;
}

export interface SkyDomeOptions {
  readonly materials: MaterialRegistry;
  /** Defaults to {@link DEFAULT_SKY_DOME_RADIUS_M}. */
  readonly radiusM?: number;
}

export interface SkyDome {
  /** The mesh, for the caller to add to the scene. It owns its own recentring. */
  readonly object: Object3D;
  /** Always 1. Stated rather than assumed, because the overlay quotes it. */
  readonly drawCalls: number;
  readonly triangles: number;
  /**
   * Repaints the gradient for `state` and recentres the dome on the camera.
   *
   * Allocation-free: every vector and colour it needs was built at construction and is
   * mutated in place. The vertex colours are only rebaked when `state` actually differs
   * from the last one — not to save the arithmetic, which is nothing, but to save
   * re-uploading the whole colour buffer to the GPU sixty times a second for a sky that
   * changes over minutes.
   */
  update(state: SkyState, deltaS: number, cameraPosition: Vector3): void;
  dispose(): void;
}

export function createSkyDome(options: SkyDomeOptions): SkyDome {
  const radiusM = options.radiusM ?? DEFAULT_SKY_DOME_RADIUS_M;

  const segments = SKY_DOME_RADIAL_SEGMENTS;
  const rows = SKY_DOME_ROWS;
  // Rings 0..rows-1 are full rings of `segments` vertices; ring 0 is the horizon. The
  // zenith and the nadir are single shared vertices, and the azimuth seam is shared too:
  // with no UVs to tear, a vertex is fully described by its direction.
  const vertexCount = rows * segments + 2;
  const zenithIndex = vertexCount - 2;
  const nadirIndex = vertexCount - 1;

  const positions = new Float32Array(vertexCount * 3);
  const colours = new Float32Array(vertexCount * 3);
  /** Unit direction per vertex, kept so the per-frame bake needs no trigonometry at all. */
  const directions = new Float32Array(vertexCount * 3);
  /** Position along the horizon-to-zenith ramp. Fixed by geometry, so precomputed. */
  const verticalRamp = new Float32Array(vertexCount);
  /** The near-horizon haze mask, likewise fixed. */
  const glowMask = new Float32Array(vertexCount);

  function writeVertex(index: number, azimuthRad: number, elevationRad: number): void {
    // Same convention as `sunDirection`: +x East, +y Up, +z South, azimuth clockwise from
    // north. Sharing it means a dot product against the sun needs no change of basis.
    const horizontal = Math.cos(elevationRad);
    const x = Math.sin(azimuthRad) * horizontal;
    const y = Math.sin(elevationRad);
    const z = -Math.cos(azimuthRad) * horizontal;

    const offset = index * 3;
    directions[offset] = x;
    directions[offset + 1] = y;
    directions[offset + 2] = z;
    positions[offset] = x * radiusM;
    positions[offset + 1] = y * radiusM;
    positions[offset + 2] = z * radiusM;

    // Everything at or below the horizon is pure `state.horizon`, which is also the fog
    // colour: whatever the terrain fails to cover dissolves into exactly the same value.
    verticalRamp[index] = elevationRad <= 0 ? 0 : Math.pow(elevationRad / HALF_PI, RAMP_EXPONENT);
    glowMask[index] = smoothstep01(elevationRad / GLOW_HORIZON_MASK_RAD);
  }

  for (let row = 0; row < rows; row += 1) {
    const elevationRad = HALF_PI * Math.pow(row / rows, ROW_EXPONENT);
    for (let segment = 0; segment < segments; segment += 1) {
      writeVertex(row * segments + segment, (segment / segments) * TWO_PI, elevationRad);
    }
  }
  writeVertex(zenithIndex, 0, HALF_PI);
  writeVertex(nadirIndex, 0, -HALF_PI);

  // Two triangles per quad for the (rows - 1) bands, one fan into the zenith, and one fan
  // into the nadir: `segments * 2 * rows` in total.
  const triangles = segments * 2 * rows;
  const indices = new Uint16Array(triangles * 3);
  let cursor = 0;

  function pushTriangle(a: number, b: number, c: number): void {
    indices[cursor] = a;
    indices[cursor + 1] = b;
    indices[cursor + 2] = c;
    cursor += 3;
  }

  // Wound counter-clockwise seen from *outside*, because the `sky-dome` material is
  // `BackSide` and the camera is inside. Getting this backwards renders nothing at all.
  for (let row = 0; row < rows - 1; row += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const lower = row * segments;
      const upper = (row + 1) * segments;
      pushTriangle(lower + segment, upper + segment, lower + next);
      pushTriangle(lower + next, upper + segment, upper + next);
    }
  }
  const topRing = (rows - 1) * segments;
  for (let segment = 0; segment < segments; segment += 1) {
    const next = (segment + 1) % segments;
    pushTriangle(topRing + segment, zenithIndex, topRing + next);
    // The lower fan closes the dome under the ground plane. It is one triangle per segment
    // and it is entirely fog-coloured, so it costs 40 triangles to guarantee that looking
    // down a hill never finds a hole where the sky should be.
    pushTriangle(nadirIndex, segment, next);
  }

  // A plausible daylight sky, in case anything renders the dome before its first update.
  const initial = new Color(PALETTE.sky);
  for (let index = 0; index < vertexCount; index += 1) {
    colours[index * 3] = initial.r;
    colours[index * 3 + 1] = initial.g;
    colours[index * 3 + 2] = initial.b;
  }

  const colourAttribute = new BufferAttribute(colours, 3);
  // Rewritten whenever the sky changes, which is often enough that Three should not treat
  // the buffer as immutable geometry.
  colourAttribute.setUsage(DynamicDrawUsage);

  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', colourAttribute);
  // No normals: `sky-dome` is `MeshBasicMaterial`, which never reads them, and a third
  // 8.7 KB attribute that nothing samples is 8.7 KB of upload for nothing.
  geometry.computeBoundingSphere();
  geometry.name = 'sky-dome';

  const mesh = new Mesh(geometry, options.materials.get('sky-dome'));
  mesh.name = 'sky-dome';
  // Draws before everything else, into a depth-test-free material: this is the background
  // pass. -1000 rather than -1 so later additions to the sky can still sort in front of it.
  mesh.renderOrder = -1000;
  // The dome is centred on the camera, so it is always in view; testing a bounding sphere
  // that always intersects is pure per-frame cost.
  mesh.frustumCulled = false;
  // The sky is not a thing the player can click. Without this, a picking ray leaves the
  // camera and hits the dome four metres out, in front of the entire world.
  mesh.raycast = (): void => {};

  const sunwards = new Vector3();
  const zenith = new Color();

  // The horizon `Color` is mutated in place by `sun.ts`, so identity says nothing about
  // whether it changed. These are the values the current bake was made from.
  let bakedOnce = false;
  let lastHorizonR = 0;
  let lastHorizonG = 0;
  let lastHorizonB = 0;
  let lastSunR = 0;
  let lastSunG = 0;
  let lastSunB = 0;
  let lastDaylight = 0;
  let lastAltitudeRad = 0;
  let lastAzimuthRad = 0;

  function isStale(state: SkyState): boolean {
    return (
      !bakedOnce ||
      state.horizon.r !== lastHorizonR ||
      state.horizon.g !== lastHorizonG ||
      state.horizon.b !== lastHorizonB ||
      state.sunColour.r !== lastSunR ||
      state.sunColour.g !== lastSunG ||
      state.sunColour.b !== lastSunB ||
      state.daylight !== lastDaylight ||
      state.altitudeRad !== lastAltitudeRad ||
      state.azimuthRad !== lastAzimuthRad
    );
  }

  function computeZenith(horizon: Color, daylight: number): void {
    const gainG = lerp(ZENITH_GAIN_G_TWILIGHT, ZENITH_GAIN_G_DAY, daylight);
    const gainB = lerp(ZENITH_GAIN_B_TWILIGHT, ZENITH_GAIN_B_DAY, daylight);
    zenith.setRGB(horizon.r, horizon.g * gainG, horizon.b * gainB);

    // The gains changed the hue and the brightness together; only the hue was wanted, so
    // the brightness is put back as a fixed fraction of the horizon's.
    const lifted = relativeLuminance(zenith);
    const target = relativeLuminance(horizon) * ZENITH_LUMINANCE;
    zenith.multiplyScalar(lifted > 0 ? target / lifted : 0);
  }

  function bake(state: SkyState): void {
    computeZenith(state.horizon, state.daylight);
    sunDirection(state.azimuthRad, state.altitudeRad, sunwards);

    const horizonR = state.horizon.r;
    const horizonG = state.horizon.g;
    const horizonB = state.horizon.b;
    const spanR = zenith.r - horizonR;
    const spanG = zenith.g - horizonG;
    const spanB = zenith.b - horizonB;

    const sunR = state.sunColour.r;
    const sunG = state.sunColour.g;
    const sunB = state.sunColour.b;

    // Falloff is evaluated on the cosine so the loop needs no `acos`. Squaring the linear
    // term lands the outer edge with zero slope, which is what stops the glow ending on a
    // visible rim; the cosine's own curvature then widens the core slightly, which is the
    // right way round for a scattering halo.
    const cosOuter = Math.cos(lerp(GLOW_RADIUS_HORIZON_RAD, GLOW_RADIUS_DAY_RAD, state.daylight));
    const inverseSpan = 1 / (1 - cosOuter);
    const peak =
      lerp(GLOW_STRENGTH_HORIZON, GLOW_STRENGTH_DAY, state.daylight) *
      inverseLerpClamped(GLOW_SET_RAD, 0, state.altitudeRad);

    const sunX = sunwards.x;
    const sunY = sunwards.y;
    const sunZ = sunwards.z;

    for (let index = 0; index < vertexCount; index += 1) {
      const offset = index * 3;
      const ramp = verticalRamp[index] ?? 0;

      let r = horizonR + spanR * ramp;
      let g = horizonG + spanG * ramp;
      let b = horizonB + spanB * ramp;

      const cosAngle =
        (directions[offset] ?? 0) * sunX +
        (directions[offset + 1] ?? 0) * sunY +
        (directions[offset + 2] ?? 0) * sunZ;
      const falloff = (cosAngle - cosOuter) * inverseSpan;
      if (falloff > 0) {
        const amount = falloff * falloff * peak * (glowMask[index] ?? 0);
        r += (sunR - r) * amount;
        g += (sunG - g) * amount;
        b += (sunB - b) * amount;
      }

      colourAttribute.setXYZ(index, r, g, b);
    }
    colourAttribute.needsUpdate = true;

    bakedOnce = true;
    lastHorizonR = horizonR;
    lastHorizonG = horizonG;
    lastHorizonB = horizonB;
    lastSunR = sunR;
    lastSunG = sunG;
    lastSunB = sunB;
    lastDaylight = state.daylight;
    lastAltitudeRad = state.altitudeRad;
    lastAzimuthRad = state.azimuthRad;
  }

  return {
    object: mesh,
    drawCalls: 1,
    triangles,

    update(state: SkyState, _deltaS: number, cameraPosition: Vector3): void {
      // `_deltaS` is part of the shared sky-module signature and this one has nothing to
      // integrate: the dome has no state that evolves over time, only state it is told.
      mesh.position.copy(cameraPosition);
      if (isStale(state)) {
        bake(state);
      }
    },

    dispose(): void {
      mesh.removeFromParent();
      geometry.dispose();
      // The material belongs to the registry, which caps the game at twenty programs and
      // hands the same object to everyone. Disposing it here would break the next caller.
    },
  };
}
