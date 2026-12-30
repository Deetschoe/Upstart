/**
 * The cloud layer — real geometry, at a real altitude, on a real wind.
 *
 * Everything else in the sky is painted onto a dome that is optically at infinity, which is
 * correct for a gradient, a sun disc and a star field: none of them has a position you can
 * ever get closer to. Clouds do. Upstart has a builder camera that zooms from 6 m to 4 km
 * and a fly-over of scanned San Francisco, so a painted cloud layer would be caught out
 * twice over — from above, where a dome has no top to look down on, and from below, where a
 * cloud that never shifts against the buildings underneath it reads as wallpaper. So this is
 * geometry: forty-nine puffs at ~780 m, parallaxing against the city like anything else.
 *
 * It is still one draw call. One `InstancedMesh`, one geometry, forty-nine transforms —
 * bucket 2 of ENGINE.md's three-bucket rule, same as the street lamps.
 *
 * ## Why their light is painted on
 *
 * They used to be Lambert, lit by the sun like a building. A building is a solid; a cloud passes
 * light through, so its far side is nearly as bright as its near one. Lit as a solid, every facet
 * turned from the sun went grey, and from the street — which sees mostly those — the sky was full
 * of floating boulders. So the shading is in the vertex colours, on an unlit material like the rest
 * of the sky: `withPaperClouds` in sky-paint.ts cuts it into one lit side and one shaded one, and
 * {@link Clouds.update} multiplies in the time
 * of day: white at noon, the sun's own gold near the horizon, nearly gone at night.
 *
 * ## Why the field is centred on the camera
 *
 * The layer is a 6 km torus that follows the player. Each puff's world position is its seeded
 * base plus the accumulated wind drift, and {@link Clouds.update} folds that into
 * `[-3 km, +3 km]` of the camera on both horizontal axes. A puff that walks off the eastern
 * edge is the same puff that arrives from the west, so the sky never runs out however far
 * anyone drives, and no cloud is ever created or destroyed at runtime.
 *
 * The fold is by whole multiples of the span, which is what keeps it invisible: a puff can
 * only ever jump when it is at the very edge of the field, 3 km away and a couple of degrees
 * above the horizon, and it lands 3 km away on the far side. It never appears in front of
 * anybody.
 *
 * The mesh itself is parented at the camera's ground position and the instances hold
 * *offsets*, rather than the mesh sitting at the origin holding world coordinates. That is
 * not cosmetic: a fixed bounding sphere at the origin would frustum-cull the entire layer the
 * moment the player drove a few kilometres away from City Hall, and re-deriving the bounds
 * every frame to avoid that would cost more than it saves.
 */

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Sphere,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from 'three';

import { clamp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { triangleCount } from './scene-budget.js';

import type { MaterialRegistry } from './materials.js';
import type { SkyState } from './sky-state.js';

/**
 * Forty-nine, because the field is laid out on a 7x7 lattice and a partly filled lattice
 * leaves a bald patch. At 288 triangles a puff this is 14,112 triangles for the whole sky —
 * 4% of ENGINE.md's 350,000. That is a large share for something that is never the subject of
 * a shot, and it is deliberate: the sky is the one thing that is always in frame, and the
 * triangles are what stop the puffs reading as faceted objects.
 */
export const DEFAULT_CLOUD_COUNT = 49;

/**
 * Cloud base, in metres above the ENU origin.
 *
 * 780 m, which is where real fair-weather cumulus sits over San Francisco. This started at
 * 420 — chosen to keep the layer climbable and its parallax against the city strong — and
 * that was too low by eye: Salesforce Tower's spire is 326 m, so the puffs sat barely a
 * building's height above the skyline and read as objects hovering over the city rather than
 * as weather. Height is most of what separates a cloud from a thing in the sky. The parallax
 * is still there at 780 m; there is just less of it, which is correct.
 */
export const DEFAULT_CLOUD_ALTITUDE_M = 780;

/**
 * How far the individual puffs stray above and below that base, peak to peak.
 *
 * A layer at one exact altitude is a ceiling, and from the builder camera looking down it
 * reads as a flat sheet of cut-outs. 150 m of scatter — up from 70, in proportion to the
 * higher base — is enough that the puffs occlude each other from a low viewpoint and that
 * the deck has a visible thickness when the fly-over camera comes through it.
 */
const ALTITUDE_SCATTER_M = 150;

/**
 * The width of the wrapping torus, and therefore twice the distance at which a puff jumps.
 *
 * Chosen from what the jump costs rather than from what the sky needs: at 3 km a 250 m puff
 * at 780 m altitude is under 9° wide and under 15° above the horizon, sitting in the band
 * where the dome's haze is already taking everything. Halving this to make the field denser
 * would bring the jump to 1.5 km, where it is plainly visible. Making it denser by adding
 * clouds costs triangles instead, which is the cheaper currency here.
 */
export const CLOUD_FIELD_SPAN_M = 6000;

/**
 * The prevailing wind, as a unit vector in the local ENU frame plus a speed.
 *
 * San Francisco's wind is the Pacific sea breeze through the Golden Gate: from the
 * west-north-west, blowing inland. `+x` is East and `+z` is **South**, so "towards the
 * east-south-east" is 20° south of `+x`.
 *
 * 6 m/s rather than the 8-12 m/s a real cumulus deck moves at. The player spends a lot of
 * builder-mode time stationary with the sky as the only thing moving, and at true speed a
 * puff crosses its own width every forty seconds, which reads as a timelapse rather than as
 * weather.
 */
export const CLOUD_WIND = Object.freeze({
  speedMps: 6,
  east: Math.cos((20 * Math.PI) / 180),
  south: Math.sin((20 * Math.PI) / 180),
});

/** Puff footprint. Wide enough to be a cloud at 780 m; narrow enough to leave sky between. */
const CLOUD_WIDTH_MIN_M = 200;
const CLOUD_WIDTH_MAX_M = 470;
/** Depth as a fraction of width: a cumulus is deeper than it is tall, and it faces the wind. */
const CLOUD_DEPTH_MIN_FRACTION = 0.62;
const CLOUD_DEPTH_MAX_FRACTION = 0.95;
/**
 * Thickness, as a fraction of this puff's own width.
 *
 * Height used to be drawn in absolute metres — 45-95 m against a 150-340 m width, an aspect
 * ratio near 3.5:1, which is a disc. Together with the old bipyramid blob that is precisely
 * the silhouette of a flying saucer, and it is what the puffs actually looked like.
 *
 * A fraction rather than a range in metres, and that is the part that matters: two independent
 * ranges eventually roll the widest puff against the flattest height and produce one saucer in
 * a sky of cumulus, which is worse than a sky of saucers because it is the one you notice.
 * Tied to width, every puff lands between 1.4:1 and 2.2:1 — a fair-weather cumulus — and no
 * roll of the dice can flatten one.
 */
const CLOUD_HEIGHT_MIN_FRACTION = 0.45;
const CLOUD_HEIGHT_MAX_FRACTION = 0.72;

/**
 * How far a puff may stray from its lattice cell's centre, as a fraction of the cell.
 *
 * A pure uniform scatter clumps and leaves holes; a bare lattice reads as a grid the moment
 * the builder camera looks straight down at it. 0.34 leaves a third of a cell of guaranteed
 * clearance between two neighbours' centres, which is enough that they overlap into a bank
 * rather than land on top of each other.
 */
const CELL_JITTER_FRACTION = 0.34;

/**
 * Per-puff brightness, carried in `instanceColor` so it costs nothing per frame.
 *
 * Forty-nine copies of one geometry at one brightness read as a stamp. This is deliberately
 * a narrow range — the variation has to be enough to separate two overlapping puffs and not
 * enough to look like one of them is in a different weather system.
 */
const INSTANCE_BRIGHTNESS_MIN = 0.86;
const INSTANCE_BRIGHTNESS_MAX = 1;

/**
 * The painted light, before the time-of-day tint.
 *
 * White wherever a facet faces up or sideways, and a pale cool grey-blue only where it faces the
 * ground. The base is light on purpose: from the street the underside is most of what anyone
 * sees, and a real one is lit by the bright city and haze below it.
 */
const COLOUR_CLOUD_TOP = 0xffffff;
const COLOUR_CLOUD_BASE = 0xd5e1ef;

/**
 * The tint the vertex colours are multiplied by, from full dark to full daylight.
 *
 * Day is exactly white so the buffer above is what actually ships at noon. Night is the whole
 * colour of the cloud, since nothing lights it: close to the `0x122a48` sky, so the layer is a
 * shape against the stars and not a glow.
 */
const COLOUR_TINT_DAY = 0xffffff;
const COLOUR_TINT_NIGHT = 0x222b3d;

/**
 * How much of the sun's own colour is mixed into the tint at its strongest.
 *
 * Weighted by `4d(1-d)`, a bell peaking where `SkyState.daylight` is 0.5 — which, on the
 * ramp `sun.ts` builds, is the sun sitting within a degree of the horizon. So the warmth
 * arrives at sunrise and sunset and is gone by mid-morning, which is when clouds are
 * actually gold.
 */
const SUN_TINT_STRENGTH = 0.6;

/** Sides on a blob's rings. Six, so the profile is where the roundness comes from. */
const BLOB_SIDES = 6;

/**
 * Where a blob's widest ring sits, as a fraction of its radius above its flat base.
 *
 * Below half puts the widest part near the bottom, which is a mushroom. This is a cumulus:
 * the bulge is just above the base and the mass tapers up from there.
 */
const BLOB_EQUATOR_FRACTION = 0.55;

/**
 * The blob's profile, bottom to top: three rings between two apexes.
 *
 * This is the fix for the flying saucers. A blob used to be a *bipyramid* — one ring with a
 * point above it and a point below — and a hexagonal bipyramid squashed flat is a saucer with
 * a rim, which is what everyone has ever drawn a UFO as. Three rings turn the same silhouette
 * into a lump: the widest point is halfway up rather than on a hard rim, the shoulders round
 * over instead of running straight to an apex, and the underside domes rather than spikes.
 *
 * Heights are fractions of the blob's total rise, radii are fractions of its own radius. Six
 * triangles per side per blob — 288 for a whole puff, against 60 before. That is 14,112
 * triangles for the layer, 4% of ENGINE.md's 350,000, spent on the one thing on screen that
 * is always in frame and was reading as a spacecraft.
 */
const BLOB_PROFILE: readonly { readonly height: number; readonly radius: number }[] = Object.freeze(
  [
    Object.freeze({ height: 0.24, radius: 0.8 }),
    Object.freeze({ height: 0.52, radius: 1 }),
    Object.freeze({ height: 0.79, radius: 0.66 }),
  ],
);

/** The seed the cloud field is built from. Changing it rearranges the entire sky. */
const CLOUD_SEED = 0x636c_6f75;

interface Blob {
  /** Centre in the authored unit box; normalised to a 1 x 1 footprint before it is emitted. */
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Height of the top apex above the equator, as a multiple of the radius. */
  readonly rise: number;
  /** How far this blob's flat base is lifted above the cloud's. Only the crown uses it. */
  readonly lift: number;
}

/**
 * One puff, as eight overlapping faceted blobs.
 *
 * Authored by eye against a cumulus silhouette: a broad main mass, two shoulders of unequal
 * size, a lump behind to give the thing depth from the builder camera looking down, and — new
 * with the shape fix — three blobs *stacked on top* rather than beside. Cauliflower, not a
 * ring of bumps. A cumulus builds vertically, and a cloud whose blobs all sit at the same
 * level has a flat top however round each one of them is.
 *
 * The asymmetry is the point: a symmetrical cloud announces the instancing the moment two of
 * them are side by side.
 *
 * The lower five sit at `lift = 0`, so the puff keeps the flat-ish underside a cumulus has and
 * the player mostly sees. The crowns ride above it.
 */
const CLOUD_BLOBS: readonly Blob[] = Object.freeze([
  Object.freeze({ x: 0.0, z: 0.0, radius: 0.3, rise: 1.15, lift: 0.0 }),
  Object.freeze({ x: -0.3, z: 0.08, radius: 0.22, rise: 1.0, lift: 0.0 }),
  Object.freeze({ x: 0.31, z: -0.06, radius: 0.2, rise: 1.05, lift: 0.0 }),
  Object.freeze({ x: 0.09, z: 0.15, radius: 0.22, rise: 1.25, lift: 0.0 }),
  Object.freeze({ x: -0.13, z: -0.18, radius: 0.17, rise: 0.95, lift: 0.0 }),
  Object.freeze({ x: -0.05, z: 0.02, radius: 0.24, rise: 1.45, lift: 0.3 }),
  Object.freeze({ x: 0.18, z: 0.1, radius: 0.15, rise: 1.1, lift: 0.24 }),
  Object.freeze({ x: -0.22, z: -0.07, radius: 0.13, rise: 1.2, lift: 0.22 }),
]);

/**
 * How far beside the picture a puff still counts as in it, metres: its own reach, and what a turn
 * of the head uncovers in the frame between this and the drawing.
 */
const BESIDE_M = 450;

/**
 * Half the picture's width at one metre ahead, counted along the ground, or null where the picture
 * goes past straight up or down and every heading is in it.
 *
 * Along the ground rather than in space, because then it holds for the water's mirror as well: that
 * camera looks the same way with its pitch turned over.
 */
function spreadOf(lens: PerspectiveCamera, forward: Vector3): number | null {
  const up = Math.tan((lens.fov * Math.PI) / 360) / lens.zoom;
  const ahead = Math.hypot(forward.x, forward.z) - up * Math.abs(forward.y);
  return ahead > 0.05 ? (up * lens.aspect) / ahead : null;
}

export interface CloudsOptions {
  readonly materials: MaterialRegistry;
  /** Puffs in the field. Defaults to {@link DEFAULT_CLOUD_COUNT}. */
  readonly count?: number;
  /** Cloud base in metres. Defaults to {@link DEFAULT_CLOUD_ALTITUDE_M}. */
  readonly altitudeM?: number;
}

export interface Clouds {
  /** The layer, ready to be added to a scene. One `InstancedMesh`. */
  readonly object: Object3D;
  /** One, whatever the count. That is the whole reason this is instanced. */
  readonly drawCalls: number;
  /** Worst case: every puff in frame. */
  readonly triangles: number;
  /**
   * Advances the wind, re-centres the field on the camera and re-tints for the time of day.
   *
   * With a `lens`, only the puffs it can see are drawn: most of the field is always beside or
   * behind whoever looks.
   *
   * Allocates nothing — every vector, matrix and colour it touches is scratch built at
   * construction. It runs every frame against ENGINE.md's ~0 MB/min heap-growth budget, and
   * a single `new Vector3` in here is 60 objects a second.
   */
  update(state: SkyState, deltaS: number, cameraPosition: Vector3, lens?: PerspectiveCamera): void;
  dispose(): void;
}

/**
 * Accumulates flat-shaded, vertex-coloured triangles into a non-indexed buffer.
 *
 * Non-indexed, like `world/props.ts`: at sixty triangles there is nothing worth sharing, and
 * a raw vertex run makes the triangle count re-derivable as `position.count / 3` — which is
 * exactly what {@link triangleCount} reports to the budget.
 */
class CloudBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];

  /** Vertices in counter-clockwise order as seen from outside, so the normal points out. */
  triangle(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    paint: (normalY: number, height: number) => Color,
  ): void {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    // A degenerate face would otherwise write NaN normals and blacken the whole instance.
    if (length > 0) {
      nx /= length;
      ny /= length;
      nz /= length;
    }

    const colour = paint(ny, (a.y + b.y + c.y) / 3);
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.colours.push(
      colour.r,
      colour.g,
      colour.b,
      colour.r,
      colour.g,
      colour.b,
      colour.r,
      colour.g,
      colour.b,
    );
  }

  build(): BuiltCloud {
    const geometry = new BufferGeometry();
    const colourAttribute = new Float32BufferAttribute(this.colours, 3);
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', colourAttribute);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    // The untinted colours, kept so every frame's tint is a fresh multiply off the original
    // rather than a multiply on top of yesterday's, which would ratchet the sky to black.
    return { geometry, colourAttribute, baseColours: new Float32Array(this.colours) };
  }
}

interface BuiltCloud {
  readonly geometry: BufferGeometry;
  readonly colourAttribute: Float32BufferAttribute;
  readonly baseColours: Float32Array;
}

// Reused across every triangle of the build. The geometry is built once, but the same three
// corners are written 288 times and there is no reason to allocate 864 vectors to do it.
const cornerA = new Vector3();
const cornerB = new Vector3();
const cornerC = new Vector3();
const faceColour = new Color();

/**
 * Builds the puff, roughly normalised into a box one unit wide and one unit tall, centred on
 * the origin in the horizontal plane with its base at `y = 0`.
 *
 * "Roughly", because the normalisation is derived from the blobs' authored radii and the
 * hexagonal rings that realise them sit just inside their own circle — the finished box comes
 * out about 3% narrow. {@link createClouds} divides the exact bounding box back out of the
 * instance scale, which is what makes `CLOUD_WIDTH_*` and `CLOUD_HEIGHT_*` honest metres
 * rather than approximate ones: an instance asked for 240 m by 70 m really is 240 m by 70 m.
 *
 * The horizontal normalisation here uses one scale for both axes rather than squaring the
 * footprint, because an independent z would stretch the round blobs into ovals. The puff is
 * therefore authored about two-thirds as deep as it is wide, and the per-instance depth
 * fraction is applied on top of the true width.
 */
function createCloudGeometry(): BuiltCloud {
  const builder = new CloudBuilder();

  // Vertex colours are authored in sRGB, which is the space the hex literals are in;
  // `setHex` converts to the renderer's linear working space.
  const topColour = new Color().setHex(COLOUR_CLOUD_TOP, SRGBColorSpace);
  const baseColour = new Color().setHex(COLOUR_CLOUD_BASE, SRGBColorSpace);

  let xMin = Infinity;
  let xMax = -Infinity;
  let zMin = Infinity;
  let zMax = -Infinity;
  let yMax = 0;
  for (const blob of CLOUD_BLOBS) {
    xMin = Math.min(xMin, blob.x - blob.radius);
    xMax = Math.max(xMax, blob.x + blob.radius);
    zMin = Math.min(zMin, blob.z - blob.radius);
    zMax = Math.max(zMax, blob.z + blob.radius);
    yMax = Math.max(yMax, blob.lift + blob.radius * (BLOB_EQUATOR_FRACTION + blob.rise));
  }

  const horizontalScale = 1 / Math.max(xMax - xMin, zMax - zMin);
  const xCentre = (xMin + xMax) / 2;
  const zCentre = (zMin + zMax) / 2;
  // Every blob's base is its `lift` and the smallest `lift` is 0, so the cloud's underside
  // is already at y = 0 and only the top needs bringing to 1.
  const verticalScale = 1 / yMax;

  /**
   * One colour per face, from which way it faces and how high it is.
   *
   * Both, because either alone fails: by direction only, the crowns are as grey underneath as the
   * base and the puff is a pile of separate balls; by height only, the facets vanish.
   */
  function paint(ny: number, y: number): Color {
    const facing = clamp(0.62 + ny * 0.62, 0, 1);
    return faceColour.lerpColors(baseColour, topColour, clamp(facing + y * 0.55, 0, 1));
  }

  CLOUD_BLOBS.forEach((blob, index) => {
    const centreX = (blob.x - xCentre) * horizontalScale;
    const centreZ = (blob.z - zCentre) * horizontalScale;
    const radius = blob.radius * horizontalScale;
    const bottomY = blob.lift * verticalScale;
    const topY = (blob.lift + blob.radius * (BLOB_EQUATOR_FRACTION + blob.rise)) * verticalScale;
    const rise = topY - bottomY;

    // Each blob's ring starts at a different angle. Sharing a phase would line the facets
    // up across all eight and give the puff a single flat side, which is the one silhouette
    // a chunky low-poly cloud must not have. The divisor is coprime with BLOB_SIDES so no
    // two of the eight land on the same offset.
    const phase = (index * Math.PI) / 7;

    // The corner of ring `ring` at side `side`, written into `target`. Hoisted out of the
    // side loop so a band can ask for four corners without four copies of the arithmetic.
    function ringCorner(target: Vector3, ring: number, side: number): Vector3 {
      const stop = BLOB_PROFILE[ring];
      const angle = phase + (side / BLOB_SIDES) * Math.PI * 2;
      if (stop === undefined) {
        // Not a ring: the caller wants an apex. Rings are indexed from 0, so -1 is the
        // bottom and BLOB_PROFILE.length is the top, and both are on the blob's axis.
        return target.set(centreX, ring < 0 ? bottomY : topY, centreZ);
      }
      return target.set(
        centreX + Math.cos(angle) * stop.radius * radius,
        bottomY + stop.height * rise,
        centreZ + Math.sin(angle) * stop.radius * radius,
      );
    }

    const top = BLOB_PROFILE.length;
    for (let side = 0; side < BLOB_SIDES; side += 1) {
      // `ring(i) -> ring(i+1)` runs clockwise seen from above, so a face that points upward
      // or outward takes them in reverse and the downward-facing bottom cap takes them as
      // given. Everything here follows from that one convention.
      for (let ring = 0; ring < top - 1; ring += 1) {
        builder.triangle(
          ringCorner(cornerA, ring, side + 1),
          ringCorner(cornerB, ring, side),
          ringCorner(cornerC, ring + 1, side),
          paint,
        );
        builder.triangle(
          ringCorner(cornerA, ring, side + 1),
          ringCorner(cornerB, ring + 1, side),
          ringCorner(cornerC, ring + 1, side + 1),
          paint,
        );
      }

      builder.triangle(
        ringCorner(cornerA, top - 1, side + 1),
        ringCorner(cornerB, top - 1, side),
        ringCorner(cornerC, top, side),
        paint,
      );
      builder.triangle(
        ringCorner(cornerA, 0, side),
        ringCorner(cornerB, 0, side + 1),
        ringCorner(cornerC, -1, side),
        paint,
      );
    }
  });

  return builder.build();
}

export function createClouds(options: CloudsOptions): Clouds {
  const count = Math.max(0, Math.floor(options.count ?? DEFAULT_CLOUD_COUNT));
  const altitudeM = options.altitudeM ?? DEFAULT_CLOUD_ALTITUDE_M;
  const rng = createRng(CLOUD_SEED);

  const { geometry, colourAttribute, baseColours } = createCloudGeometry();
  const trianglesPerCloud = triangleCount(geometry);

  // The puff's real extent, divided back out of every instance scale below so a puff asked
  // for in metres arrives in metres. `createCloudGeometry` normalises off the blobs' authored
  // radii, and the hexagonal rings realising them fall a few per cent short of that.
  const unitSpan = new Vector3(1, 1, 1);
  if (geometry.boundingBox !== null) {
    geometry.boundingBox.getSize(unitSpan);
  }

  const mesh = new InstancedMesh(geometry, options.materials.get('clouds'), count);
  mesh.name = 'clouds';
  // ENGINE.md budgets exactly one realtime shadow caster and it is spent on the city.
  // Clouds sit 780 m up and 3 km out; the sun's 1,400 m orthographic frustum does not
  // reach them, so casting would cost a depth pass over 14,112 triangles for nothing.
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  /**
   * Base positions in the field's own frame — `[x, altitude, z]` per puff, before wind and
   * before the fold onto the camera. A flat `Float32Array` rather than an array of
   * `Vector3`, because {@link Clouds.update} walks all of it every frame and three numbers
   * per puff is three numbers, not an object graph.
   */
  const basePositions = new Float32Array(count * 3);

  // Hoisted out of the placement loop for the same reason `world/props.ts` hoists its own.
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const translation = new Vector3();
  const scaling = new Vector3();
  const upAxis = new Vector3(0, 1, 0);
  const instanceColour = new Color();
  /** Each puff's turn and size, and its shade, by its own number and not by its place in the draw. */
  const shapes = new Float32Array(count * 16);
  const shades = new Float32Array(count);
  /** Which puff is drawn in which place. */
  const order = Array.from({ length: count }, (_, index) => index);

  // A square lattice, filled evenly however many puffs were asked for: puff `i` takes cell
  // `floor(i * cells / count)`, which spreads a partial count across the whole field instead
  // of packing it into the first rows and leaving the far corner bald.
  const lattice = Math.max(1, Math.ceil(Math.sqrt(count)));
  const cells = lattice * lattice;
  const cellM = CLOUD_FIELD_SPAN_M / lattice;
  const jitterM = cellM * CELL_JITTER_FRACTION;

  for (let index = 0; index < count; index += 1) {
    const cell = Math.floor((index * cells) / count);
    const cellX = cell % lattice;
    const cellZ = Math.floor(cell / lattice);

    const baseX = (cellX + 0.5) * cellM - CLOUD_FIELD_SPAN_M / 2 + rng.range(-jitterM, jitterM);
    const baseZ = (cellZ + 0.5) * cellM - CLOUD_FIELD_SPAN_M / 2 + rng.range(-jitterM, jitterM);
    const baseY = altitudeM + rng.range(-ALTITUDE_SCATTER_M / 2, ALTITUDE_SCATTER_M / 2);
    basePositions[index * 3] = baseX;
    basePositions[index * 3 + 1] = baseY;
    basePositions[index * 3 + 2] = baseZ;

    const widthM = rng.range(CLOUD_WIDTH_MIN_M, CLOUD_WIDTH_MAX_M);
    const depthM = widthM * rng.range(CLOUD_DEPTH_MIN_FRACTION, CLOUD_DEPTH_MAX_FRACTION);
    const heightM = widthM * rng.range(CLOUD_HEIGHT_MIN_FRACTION, CLOUD_HEIGHT_MAX_FRACTION);
    scaling.set(widthM / unitSpan.x, heightM / unitSpan.y, depthM / unitSpan.z);
    // Free yaw, not a quarter turn. The puff is asymmetric, so an arbitrary heading is what
    // stops five hundred metres of sky reading as one shape stamped over and over.
    rotation.setFromAxisAngle(upAxis, rng.range(0, Math.PI * 2));
    // Placeholder translation; `update` owns it from the first frame onward.
    translation.set(baseX, baseY, baseZ);
    matrix.compose(translation, rotation, scaling);
    mesh.setMatrixAt(index, matrix);
    matrix.toArray(shapes, index * 16);

    shades[index] = rng.range(INSTANCE_BRIGHTNESS_MIN, INSTANCE_BRIGHTNESS_MAX);
    instanceColour.setScalar(shades[index] ?? 1);
    mesh.setColorAt(index, instanceColour);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor !== null) {
    mesh.instanceColor.needsUpdate = true;
  }

  // Set rather than computed, and never recomputed. The instances are re-placed every frame
  // but they never leave the torus, so the bounds are known in closed form: half a diagonal
  // of the field, plus the largest puff's own reach. Letting Three.js derive it would walk
  // every instance matrix on the first frame after each move for an answer we already have.
  mesh.boundingSphere = new Sphere(
    new Vector3(0, altitudeM, 0),
    Math.hypot(CLOUD_FIELD_SPAN_M / 2, CLOUD_FIELD_SPAN_M / 2) +
      CLOUD_WIDTH_MAX_M / 2 +
      ALTITUDE_SCATTER_M / 2 +
      CLOUD_WIDTH_MAX_M * CLOUD_HEIGHT_MAX_FRACTION,
  );

  // Wind travelled so far, folded into one span. Unbounded accumulation would cost float
  // precision over a long session for a value the fold below discards anyway.
  let driftX = 0;
  let driftZ = 0;

  // Every frame's scratch, allocated exactly once.
  const tint = new Color();
  const appliedTint = new Color().setRGB(NaN, NaN, NaN);
  const dayTint = new Color().setHex(COLOUR_TINT_DAY, SRGBColorSpace);
  const nightTint = new Color().setHex(COLOUR_TINT_NIGHT, SRGBColorSpace);
  const vertexCount = colourAttribute.count;
  const forward = new Vector3();

  return {
    object: mesh,
    drawCalls: 1,
    triangles: trianglesPerCloud * count,

    update(
      state: SkyState,
      deltaS: number,
      cameraPosition: Vector3,
      lens?: PerspectiveCamera,
    ): void {
      driftX = (driftX + CLOUD_WIND.east * CLOUD_WIND.speedMps * deltaS) % CLOUD_FIELD_SPAN_M;
      driftZ = (driftZ + CLOUD_WIND.south * CLOUD_WIND.speedMps * deltaS) % CLOUD_FIELD_SPAN_M;

      mesh.position.set(cameraPosition.x, 0, cameraPosition.z);

      const spread = lens === undefined ? null : spreadOf(lens, lens.getWorldDirection(forward));
      forward.setY(0).normalize();
      const reachM = BESIDE_M * Math.hypot(1, spread ?? 0);
      let shown = 0;
      for (let index = 0; index < count; index += 1) {
        const relativeX = (basePositions[index * 3] ?? 0) + driftX - cameraPosition.x;
        const relativeZ = (basePositions[index * 3 + 2] ?? 0) + driftZ - cameraPosition.z;
        // The fold. A whole number of spans, so a puff can only move by jumping the full
        // width of the field, from one far edge to the other.
        const localX = relativeX - CLOUD_FIELD_SPAN_M * Math.round(relativeX / CLOUD_FIELD_SPAN_M);
        const localZ = relativeZ - CLOUD_FIELD_SPAN_M * Math.round(relativeZ / CLOUD_FIELD_SPAN_M);

        if (spread !== null) {
          const ahead = localX * forward.x + localZ * forward.z;
          const beside = Math.abs(localX * forward.z - localZ * forward.x);
          if (beside > ahead * spread + reachM) continue;
        }
        matrix.fromArray(shapes, index * 16);
        matrix.setPosition(localX, basePositions[index * 3 + 1] ?? altitudeM, localZ);
        mesh.setMatrixAt(shown, matrix);
        if (order[shown] !== index) {
          order[shown] = index;
          mesh.setColorAt(shown, instanceColour.setScalar(shades[index] ?? 1));
          if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
        }
        shown += 1;
      }
      mesh.count = shown;
      mesh.instanceMatrix.needsUpdate = true;

      const daylight = clamp(state.daylight, 0, 1);
      tint.lerpColors(nightTint, dayTint, daylight);
      // 4d(1-d) is a bell peaking at d = 0.5, which on `sun.ts`'s ramp is the sun on the
      // horizon. Warmth arrives for sunrise and sunset and is gone by mid-morning.
      tint.lerp(state.sunColour, SUN_TINT_STRENGTH * 4 * daylight * (1 - daylight));

      // The vertex buffer only moves when the tint does. The sun moves continuously so this
      // usually re-uploads, but it makes a frozen sky — builder mode, a time override, a
      // paused game — free rather than 180 writes and a buffer upload a frame.
      if (tint.equals(appliedTint)) {
        return;
      }
      appliedTint.copy(tint);
      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const offset = vertex * 3;
        colourAttribute.setXYZ(
          vertex,
          (baseColours[offset] ?? 1) * tint.r,
          (baseColours[offset + 1] ?? 1) * tint.g,
          (baseColours[offset + 2] ?? 1) * tint.b,
        );
      }
      colourAttribute.needsUpdate = true;
    },

    dispose(): void {
      mesh.removeFromParent();
      // Releases the instance matrix and colour buffers. The geometry is this module's, so
      // it goes too; the material is the registry's and emphatically is not.
      mesh.dispose();
      geometry.dispose();
    },
  };
}
