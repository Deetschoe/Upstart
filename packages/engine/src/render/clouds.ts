/**
 * The cloud layer — real geometry, at a real altitude, on a real wind.
 *
 * Everything else in the sky is painted onto a dome that is optically at infinity, which is
 * correct for a gradient, a sun disc and a star field: none of them has a position you can
 * ever get closer to. Clouds do. GrandFun has a builder camera that zooms from 6 m to 4 km
 * and a fly-over of scanned San Francisco, so a painted cloud layer would be caught out
 * twice over — from above, where a dome has no top to look down on, and from below, where a
 * cloud that never shifts against the buildings underneath it reads as wallpaper. So this is
 * geometry: forty-nine puffs at ~420 m, parallaxing against the city like anything else.
 *
 * It is still one draw call. One `InstancedMesh`, one geometry, forty-nine transforms —
 * bucket 2 of ENGINE.md's three-bucket rule, same as the street lamps.
 *
 * ## Why they are the one lit thing in the sky
 *
 * `materials.ts` gives the dome, the sun disc and the stars unlit `MeshBasicMaterial`s,
 * because their colour *is* the sky's colour and lighting them would double-count the sun.
 * A cloud is the opposite case: it is a solid object with a sunlit top and a shaded base,
 * and the cheapest way to get that is to let the one directional light do it. That is also
 * why the clouds go gold at sunset for nothing — `sun.ts` is already warming the light.
 *
 * What the light cannot do is stop them glowing after dark, because a Lambert term with a
 * near-black hemisphere fill still leaves white vertex colours reading as white. So
 * {@link Clouds.update} multiplies a day/night tint into the vertex buffer as well, and
 * pushes a little of the sun's own colour into it near the horizon — the light only reaches
 * the facets facing the sun, and a sunset cloud has to be warm on its shadow side too or it
 * reads as half-painted rather than backlit.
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
} from 'three';

import { clamp } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { triangleCount } from './scene-budget.js';

import type { MaterialRegistry } from './materials.js';
import type { SkyState } from './sky-state.js';

/**
 * Forty-nine, because the field is laid out on a 7x7 lattice and a partly filled lattice
 * leaves a bald patch. At 60 triangles a puff this is 2,940 triangles for the whole sky —
 * under 1% of ENGINE.md's 350,000, which is the right share for something that is never the
 * subject of a shot.
 */
export const DEFAULT_CLOUD_COUNT = 49;

/**
 * Cloud base, in metres above the ENU origin.
 *
 * Salesforce Tower's spire is 326 m, so anything lower puts clouds through the skyline.
 * Real fair-weather cumulus over San Francisco sits nearer 700 m, but at that height the
 * layer stops being something the fly-over camera can climb through in a reasonable time,
 * and the parallax against the city — the entire reason these are geometry — flattens out.
 * 420 m clears the tallest thing in the city by about a hundred metres and keeps the layer
 * within reach.
 */
export const DEFAULT_CLOUD_ALTITUDE_M = 420;

/**
 * How far the individual puffs stray above and below that base, peak to peak.
 *
 * A layer at one exact altitude is a ceiling, and from the builder camera looking down it
 * reads as a flat sheet of cut-outs. 70 m of scatter is enough that the puffs occlude each
 * other from a low viewpoint without the layer losing its horizon.
 */
const ALTITUDE_SCATTER_M = 70;

/**
 * The width of the wrapping torus, and therefore twice the distance at which a puff jumps.
 *
 * Chosen from what the jump costs rather than from what the sky needs: at 3 km a 250 m puff
 * at 420 m altitude is under 5° wide and under 8° above the horizon, sitting in the band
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

/** Puff footprint. Wide enough to be a cloud at 420 m; narrow enough to leave sky between. */
const CLOUD_WIDTH_MIN_M = 150;
const CLOUD_WIDTH_MAX_M = 340;
/** Depth as a fraction of width: a cumulus is a slab, not a ball, and it faces the wind. */
const CLOUD_DEPTH_MIN_FRACTION = 0.55;
const CLOUD_DEPTH_MAX_FRACTION = 0.9;
/** Thickness. A cumulus is roughly a third as tall as it is wide; these bracket that. */
const CLOUD_HEIGHT_MIN_M = 45;
const CLOUD_HEIGHT_MAX_M = 95;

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
 * Vertex colours, before the day/night tint.
 *
 * The underside is only slightly darker than the top: `MeshLambertMaterial` with flat
 * shading is already darkening the downward facets by the normal, and painting a strong
 * shadow into the buffer as well drives the base to mud.
 */
const COLOUR_CLOUD_TOP = 0xffffff;
const COLOUR_CLOUD_BASE = 0xc6d0de;

/**
 * The tint the vertex colours are multiplied by, from full dark to full daylight.
 *
 * Day is exactly white so the buffer above is what actually ships at noon. Night is a
 * desaturated blue-grey rather than black: the night sky is `0x0a0f1c` and the fill is down
 * to 0.35, so the clouds are already nearly gone — this only decides whether the last of
 * them reads as cold sky-lit cloud or as a grey smear.
 */
const COLOUR_TINT_DAY = 0xffffff;
const COLOUR_TINT_NIGHT = 0x7d8aa4;

/**
 * How much of the sun's own colour is mixed into the tint at its strongest.
 *
 * Weighted by `4d(1-d)`, a bell peaking where `SkyState.daylight` is 0.5 — which, on the
 * ramp `sun.ts` builds, is the sun sitting within a degree of the horizon. So the warmth
 * arrives at sunrise and sunset and is gone by mid-morning, which is when clouds are
 * actually gold. 0.45 is as far as it can go before the shadow side stops reading as shadow.
 */
const SUN_TINT_STRENGTH = 0.45;

/**
 * Sides on a blob's equator. Six is where a ring stops reading as a flat plate and starts
 * reading as a lump, and it costs 12 triangles a blob where eight sides would cost 16.
 */
const BLOB_SIDES = 6;

/**
 * Where a blob's widest ring sits, as a fraction of its radius above its flat base.
 *
 * Below half puts the widest part near the bottom, which is a mushroom. This is a cumulus:
 * the bulge is just above the base and the mass tapers up from there.
 */
const BLOB_EQUATOR_FRACTION = 0.55;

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
 * One puff, as five overlapping faceted blobs.
 *
 * Authored by eye against a cumulus silhouette: a broad main mass, two shoulders of unequal
 * size, a crown perched proud of the middle, and a small lump behind to give the thing depth
 * from the builder camera looking down. The asymmetry is the point — a symmetrical cloud
 * announces the instancing the moment two of them are side by side.
 *
 * Every blob's base sits at its `lift`, which means the whole cloud has a flat underside.
 * That is what a cumulus has, and it is what the player mostly sees.
 */
const CLOUD_BLOBS: readonly Blob[] = Object.freeze([
  Object.freeze({ x: 0.0, z: 0.0, radius: 0.3, rise: 1.2, lift: 0.0 }),
  Object.freeze({ x: -0.28, z: 0.09, radius: 0.21, rise: 1.0, lift: 0.0 }),
  Object.freeze({ x: 0.29, z: -0.07, radius: 0.19, rise: 1.0, lift: 0.0 }),
  Object.freeze({ x: 0.09, z: 0.13, radius: 0.21, rise: 1.3, lift: 0.18 }),
  Object.freeze({ x: -0.14, z: -0.17, radius: 0.16, rise: 0.95, lift: 0.0 }),
]);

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
   * Allocates nothing — every vector, matrix and colour it touches is scratch built at
   * construction. It runs every frame against ENGINE.md's ~0 MB/min heap-growth budget, and
   * a single `new Vector3` in here is 60 objects a second.
   */
  update(state: SkyState, deltaS: number, cameraPosition: Vector3): void;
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
  triangle(a: Vector3, b: Vector3, c: Vector3, colour: Color): void {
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
// corners are written 360 times and there is no reason to allocate 1,080 vectors to do it.
const cornerA = new Vector3();
const cornerB = new Vector3();
const cornerC = new Vector3();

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

  CLOUD_BLOBS.forEach((blob, index) => {
    const centreX = (blob.x - xCentre) * horizontalScale;
    const centreZ = (blob.z - zCentre) * horizontalScale;
    const radius = blob.radius * horizontalScale;
    const bottomY = blob.lift * verticalScale;
    const equatorY = (blob.lift + blob.radius * BLOB_EQUATOR_FRACTION) * verticalScale;
    const topY = (blob.lift + blob.radius * (BLOB_EQUATOR_FRACTION + blob.rise)) * verticalScale;

    // Each blob's ring starts at a different angle. Sharing a phase would line the facets
    // up across all five and give the puff a single flat side, which is the one silhouette
    // a chunky low-poly cloud must not have. The divisor is coprime with BLOB_SIDES so no
    // two of the five land on the same offset.
    const phase = (index * Math.PI) / 7;

    for (let side = 0; side < BLOB_SIDES; side += 1) {
      const angle0 = phase + (side / BLOB_SIDES) * Math.PI * 2;
      const angle1 = phase + ((side + 1) / BLOB_SIDES) * Math.PI * 2;
      const x0 = centreX + Math.cos(angle0) * radius;
      const z0 = centreZ + Math.sin(angle0) * radius;
      const x1 = centreX + Math.cos(angle1) * radius;
      const z1 = centreZ + Math.sin(angle1) * radius;

      // `ring(i) -> ring(i+1)` runs clockwise seen from above, so the upper cap takes them
      // in reverse to face outward and the lower cap takes them as given.
      builder.triangle(
        cornerA.set(x1, equatorY, z1),
        cornerB.set(x0, equatorY, z0),
        cornerC.set(centreX, topY, centreZ),
        topColour,
      );
      builder.triangle(
        cornerA.set(x0, equatorY, z0),
        cornerB.set(x1, equatorY, z1),
        cornerC.set(centreX, bottomY, centreZ),
        baseColour,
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
  // Clouds sit 420 m up and 3 km out; the sun's 1,400 m orthographic frustum does not
  // reach them, so casting would cost a depth pass over 2,940 triangles for nothing.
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
    const heightM = rng.range(CLOUD_HEIGHT_MIN_M, CLOUD_HEIGHT_MAX_M);
    scaling.set(widthM / unitSpan.x, heightM / unitSpan.y, depthM / unitSpan.z);
    // Free yaw, not a quarter turn. The puff is asymmetric, so an arbitrary heading is what
    // stops five hundred metres of sky reading as one shape stamped over and over.
    rotation.setFromAxisAngle(upAxis, rng.range(0, Math.PI * 2));
    // Placeholder translation; `update` owns it from the first frame onward.
    translation.set(baseX, baseY, baseZ);
    matrix.compose(translation, rotation, scaling);
    mesh.setMatrixAt(index, matrix);

    instanceColour.setScalar(rng.range(INSTANCE_BRIGHTNESS_MIN, INSTANCE_BRIGHTNESS_MAX));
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
      CLOUD_HEIGHT_MAX_M,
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

  return {
    object: mesh,
    drawCalls: 1,
    triangles: trianglesPerCloud * count,

    update(state: SkyState, deltaS: number, cameraPosition: Vector3): void {
      driftX = (driftX + CLOUD_WIND.east * CLOUD_WIND.speedMps * deltaS) % CLOUD_FIELD_SPAN_M;
      driftZ = (driftZ + CLOUD_WIND.south * CLOUD_WIND.speedMps * deltaS) % CLOUD_FIELD_SPAN_M;

      mesh.position.set(cameraPosition.x, 0, cameraPosition.z);

      for (let index = 0; index < count; index += 1) {
        const relativeX = (basePositions[index * 3] ?? 0) + driftX - cameraPosition.x;
        const relativeZ = (basePositions[index * 3 + 2] ?? 0) + driftZ - cameraPosition.z;
        // The fold. A whole number of spans, so a puff can only move by jumping the full
        // width of the field, from one far edge to the other.
        const localX = relativeX - CLOUD_FIELD_SPAN_M * Math.round(relativeX / CLOUD_FIELD_SPAN_M);
        const localZ = relativeZ - CLOUD_FIELD_SPAN_M * Math.round(relativeZ / CLOUD_FIELD_SPAN_M);

        // Read back rather than kept alongside: the rotation and scale in the matrix are
        // fixed at construction, so only the translation columns need rewriting and there
        // is no second copy of the transform to fall out of step.
        mesh.getMatrixAt(index, matrix);
        matrix.setPosition(localX, basePositions[index * 3 + 1] ?? altitudeM, localZ);
        mesh.setMatrixAt(index, matrix);
      }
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
