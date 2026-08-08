/**
 * The landmark ring — bucket 3 of the three-bucket rule, and the only one that can be
 * addressed one object at a time.
 *
 * **Why `BatchedMesh` and not a merge.** Merging 48 towers into a single
 * `BufferGeometry` would draw in one call too, and it would be cheaper to build. It is
 * still the wrong answer, because the editor has to be able to select, hide, move and
 * re-bake *one* building. Once geometry is merged, a building is a range of vertices with
 * no identity: you cannot cull it, you cannot hide it, and replacing it means rebuilding
 * the whole buffer. `BatchedMesh` keeps every tower individually addressable — its own
 * matrix, its own visibility flag, its own frustum test — while still collapsing to a
 * single draw call where `WEBGL_multi_draw` exists. That per-object handle is the entire
 * reason this bucket is in ENGINE.md, and {@link Landmarks.setVisibleFraction} is here to
 * prove the handle actually works.
 *
 * The towers sit in a ring 400-560 m out, at the edge of the proving ground, because a
 * benchmark that only ever renders things 30 m away never exercises the fog, the far
 * plane, or per-object culling — which is what this element is measuring.
 */

import {
  BatchedMesh,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { clamp, lerp } from '../core/math.js';
import { PHASE0_WORLD_SEED, createRng, type Rng } from '../core/rng.js';
import { PALETTE, type MaterialRegistry } from '../render/materials.js';
import { triangleCount, type SceneBudget } from '../render/scene-budget.js';
import { DEFAULT_TERRAIN_EXTENT_M } from './terrain.js';

/** 48 towers is one every 7.5 degrees of the ring: a continuous skyline, no visible gaps. */
const DEFAULT_LANDMARK_COUNT = 48;

/**
 * The ring occupies the outer third of the world — 402 m to 558 m across the default
 * 1,200 m terrain. Outside the buildings so the towers read as background, inside the
 * terrain edge so they stand on ground rather than float over nothing, and far enough out
 * that the fog is doing the LOD work the fog exists to do.
 *
 * Expressed as fractions rather than metres so a smaller test world still gets a ring at
 * its own horizon instead of one 400 m past the edge of the ground.
 */
const RING_INNER_FRACTION = 0.67;
const RING_OUTER_FRACTION = 0.93;

/**
 * Three silhouette families, each landing between 50 and 54 triangles.
 *
 * ENGINE.md's per-object ceiling here is 60. `sides * bands` is fixed at 24 quads (48
 * triangles) so every profile costs the same to draw, plus a `sides - 2` triangle roof
 * fan: 4x6 -> 50, 6x4 -> 52, 8x3 -> 54. Varying which axis carries the detail is what
 * makes 48 towers look authored rather than cloned.
 */
const PROFILES = [
  { sides: 4, bands: 6 },
  { sides: 6, bands: 4 },
  { sides: 8, bands: 3 },
] as const;

const MIN_HEIGHT_M = 38;
const MAX_HEIGHT_M = 110;
const MIN_BASE_RADIUS_M = 7;
const MAX_BASE_RADIUS_M = 15;

/** How much of the base radius survives to the roofline. Below ~0.35 it reads as a spire. */
const MIN_TOP_RADIUS_FRACTION = 0.35;
const MAX_TOP_RADIUS_FRACTION = 0.8;

/**
 * Exponent on the taper curve. Below 1 the tower flares out near the street and goes
 * near-vertical above; above 1 it is a plain obelisk. Drawing it from a range gives the
 * ring a mix of setback and slab profiles out of one code path.
 */
const MIN_TAPER_POWER = 0.6;
const MAX_TAPER_POWER = 1.7;

/**
 * The street-level band is darkened to this fraction of the roofline colour.
 *
 * There is no ambient occlusion pass and there never will be in Phase 0, so the vertical
 * gradient is faked in the vertex colours — numbers that are already in the buffer and
 * cost nothing to sample.
 */
const GROUND_SHADE = 0.68;

export interface LandmarksOptions {
  readonly count?: number;
  readonly extentM?: number;
  readonly rng?: Rng;
}

export interface Landmarks {
  readonly mesh: BatchedMesh;
  readonly count: number;
  readonly triangles: number;
  /**
   * Shows the first `round(fraction * count)` towers and hides the rest.
   *
   * This is the per-object control that merged geometry cannot offer, exposed so the
   * benchmark can sweep visibility and watch the draw-call and triangle counts move.
   */
  setVisibleFraction(fraction: number): void;
}

/** A geometry plus the buffer space it will claim inside the batch. */
interface Tower {
  readonly geometry: BufferGeometry;
  readonly vertexCount: number;
  readonly indexCount: number;
}

interface LandmarkPlan extends Tower {
  readonly x: number;
  readonly z: number;
  readonly yawRad: number;
}

/**
 * Accumulates planar convex faces into an indexed, vertex-coloured buffer.
 *
 * Indexed rather than non-indexed because `BatchedMesh` requires every geometry in the
 * batch to agree about having an index buffer, and an index buffer is what lets the roof
 * fan reuse its ring vertices. Each face still gets its own copy of its corners, so the
 * flat-shaded normals stay per-face and no vertex is shared across a hard edge.
 */
class TowerBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly indices: number[] = [];

  private faceStart = 0;
  private pending = 0;
  private readonly firstCorner = new Vector3();
  private readonly secondCorner = new Vector3();
  private readonly thirdCorner = new Vector3();

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  get indexCount(): number {
    return this.indices.length;
  }

  beginFace(): void {
    this.faceStart = this.positions.length / 3;
    this.pending = 0;
  }

  /** Corners in counter-clockwise order as seen from outside the solid. */
  faceVertex(point: Vector3): void {
    if (this.pending === 0) {
      this.firstCorner.copy(point);
    } else if (this.pending === 1) {
      this.secondCorner.copy(point);
    } else if (this.pending === 2) {
      this.thirdCorner.copy(point);
    }
    this.positions.push(point.x, point.y, point.z);
    this.pending += 1;
  }

  endFace(colour: Color): void {
    if (this.pending < 3) {
      throw new Error(`A face needs three corners or more; got ${String(this.pending)}.`);
    }

    // Every face here is planar and convex, so the first three corners define the normal
    // for all of them and the fan below is guaranteed to stay inside the polygon.
    const ux = this.secondCorner.x - this.firstCorner.x;
    const uy = this.secondCorner.y - this.firstCorner.y;
    const uz = this.secondCorner.z - this.firstCorner.z;
    const vx = this.thirdCorner.x - this.firstCorner.x;
    const vy = this.thirdCorner.y - this.firstCorner.y;
    const vz = this.thirdCorner.z - this.firstCorner.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    // A degenerate face would write NaN normals and blacken the tower it belongs to.
    if (length > 0) {
      nx /= length;
      ny /= length;
      nz /= length;
    }

    for (let corner = 0; corner < this.pending; corner += 1) {
      this.normals.push(nx, ny, nz);
      this.colours.push(colour.r, colour.g, colour.b);
    }
    for (let corner = 2; corner < this.pending; corner += 1) {
      this.indices.push(this.faceStart, this.faceStart + corner - 1, this.faceStart + corner);
    }

    this.pending = 0;
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: Color): void {
    this.beginFace();
    this.faceVertex(a);
    this.faceVertex(b);
    this.faceVertex(c);
    this.faceVertex(d);
    this.endFace(colour);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.setIndex(this.indices);
    // `BatchedMesh` reads the per-geometry bounds when it culls each object on its own.
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

// Reused across the whole build. Each tower writes these a few hundred times; allocating
// them per corner would put ~50,000 short-lived vectors on the heap for no reason.
const cornerA = new Vector3();
const cornerB = new Vector3();
const cornerC = new Vector3();
const cornerD = new Vector3();
const ringPoint = new Vector3();
const bandColour = new Color();

/**
 * One tapered tower, origin at its base, +y up.
 *
 * Ring vertex `i` sits at angle `i * 2PI / sides` in the xz plane. Winding a side quad
 * `bottom(i) -> top(i) -> top(i+1) -> bottom(i+1)` faces outward; walking the top ring
 * backwards faces +y. The bottom is left open — it is buried in the pavement, and two
 * triangles of hidden roof are two triangles.
 */
function createTowerGeometry(
  sides: number,
  bands: number,
  baseRadiusM: number,
  topRadiusM: number,
  heightM: number,
  taperPower: number,
  tint: Color,
): Tower {
  const builder = new TowerBuilder();

  const radiusAtLevel = (level: number): number =>
    lerp(baseRadiusM, topRadiusM, (level / bands) ** taperPower);
  const heightAtLevel = (level: number): number => (level / bands) * heightM;
  // `bands - 1` so the topmost band lands exactly on the untinted colour; a single-band
  // tower would divide by zero.
  const shadeSpan = Math.max(1, bands - 1);

  for (let band = 0; band < bands; band += 1) {
    const bottomY = heightAtLevel(band);
    const topY = heightAtLevel(band + 1);
    const bottomRadius = radiusAtLevel(band);
    const topRadius = radiusAtLevel(band + 1);
    bandColour.copy(tint).multiplyScalar(lerp(GROUND_SHADE, 1, band / shadeSpan));

    for (let side = 0; side < sides; side += 1) {
      const angle0 = (side / sides) * Math.PI * 2;
      const angle1 = ((side + 1) / sides) * Math.PI * 2;
      const cos0 = Math.cos(angle0);
      const sin0 = Math.sin(angle0);
      const cos1 = Math.cos(angle1);
      const sin1 = Math.sin(angle1);
      builder.quad(
        cornerA.set(cos0 * bottomRadius, bottomY, sin0 * bottomRadius),
        cornerB.set(cos0 * topRadius, topY, sin0 * topRadius),
        cornerC.set(cos1 * topRadius, topY, sin1 * topRadius),
        cornerD.set(cos1 * bottomRadius, bottomY, sin1 * bottomRadius),
        bandColour,
      );
    }
  }

  // Roof: the top ring walked backwards, fanned. `bandColour` still holds the roofline
  // shade from the last band, which is what a flat roof catching the sky should be.
  const roofRadius = radiusAtLevel(bands);
  builder.beginFace();
  for (let side = sides - 1; side >= 0; side -= 1) {
    const angle = (side / sides) * Math.PI * 2;
    builder.faceVertex(
      ringPoint.set(Math.cos(angle) * roofRadius, heightM, Math.sin(angle) * roofRadius),
    );
  }
  builder.endFace(bandColour);

  return {
    geometry: builder.build(),
    vertexCount: builder.vertexCount,
    indexCount: builder.indexCount,
  };
}

/**
 * Builds the landmark ring, declares it to the budget, and returns the per-object handle.
 *
 * The batch is sized from the geometries actually built — every tower's vertex and index
 * count is summed before the `BatchedMesh` is constructed — rather than from a guessed
 * upper bound. `addGeometry` throws if the reservation is short, and an over-guess would
 * quietly allocate buffers the scene never uses.
 */
export function createLandmarks(
  budget: SceneBudget,
  materials: MaterialRegistry,
  options?: LandmarksOptions,
): Landmarks {
  // A batch with no instances proves nothing, so the floor is one rather than zero.
  const count = Math.max(1, Math.floor(options?.count ?? DEFAULT_LANDMARK_COUNT));
  // `extentM` names the whole square the world occupies, so the ring lives on its radius.
  const halfExtentM = (options?.extentM ?? DEFAULT_TERRAIN_EXTENT_M) / 2;
  const innerRadiusM = halfExtentM * RING_INNER_FRACTION;
  const outerRadiusM = halfExtentM * RING_OUTER_FRACTION;
  const rng = options?.rng ?? createRng(PHASE0_WORLD_SEED);

  // Palette hex literals are sRGB; `setHex` converts into the renderer's linear working
  // space. The HSL jitter then rides on top so no two towers share a facade colour, which
  // is what stops 48 copies of one silhouette from reading as 48 copies.
  const tint = new Color();
  const plans: LandmarkPlan[] = [];
  // Towers are spaced evenly around the ring and then jittered by at most half a slot, so
  // they never clump and never form a visible regular fence.
  const slotRad = (Math.PI * 2) / count;

  for (let index = 0; index < count; index += 1) {
    const profile = rng.pick(PROFILES);
    const baseRadiusM = rng.range(MIN_BASE_RADIUS_M, MAX_BASE_RADIUS_M);
    const topRadiusM = baseRadiusM * rng.range(MIN_TOP_RADIUS_FRACTION, MAX_TOP_RADIUS_FRACTION);

    tint.setHex(PALETTE.landmark, SRGBColorSpace);
    tint.offsetHSL(rng.range(-0.04, 0.04), rng.range(-0.06, 0.06), rng.range(-0.08, 0.08));

    const tower = createTowerGeometry(
      profile.sides,
      profile.bands,
      baseRadiusM,
      topRadiusM,
      rng.range(MIN_HEIGHT_M, MAX_HEIGHT_M),
      rng.range(MIN_TAPER_POWER, MAX_TAPER_POWER),
      tint,
    );

    const angleRad = index * slotRad + rng.range(-slotRad / 2, slotRad / 2);
    const radiusM = rng.range(innerRadiusM, outerRadiusM);
    plans.push({
      ...tower,
      x: Math.cos(angleRad) * radiusM,
      z: Math.sin(angleRad) * radiusM,
      yawRad: rng.range(0, Math.PI * 2),
    });
  }

  let vertexTotal = 0;
  let indexTotal = 0;
  let triangleTotal = 0;
  for (const plan of plans) {
    vertexTotal += plan.vertexCount;
    indexTotal += plan.indexCount;
    // Deliberately the budget module's own definition of a triangle, so the number
    // reported here cannot drift from the number the audit computes.
    triangleTotal += triangleCount(plan.geometry);
  }

  const mesh = new BatchedMesh(count, vertexTotal, indexTotal, materials.get('landmarks'));
  // The default, restated: this flag is the whole point of the bucket. Each tower gets
  // its own frustum test, so looking away from half the ring stops submitting half of it.
  mesh.perObjectFrustumCulled = true;
  // Exactly one realtime shadow caster is budgeted for the whole game; it is the sun on
  // the player, not 48 towers 500 m away.
  // As with the merged blocks: one BatchedMesh, so the shadow pass costs one draw call
  // for all 48 towers. Inert unless `?shadows=1`.
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const instanceIds: number[] = [];
  const matrix = new Matrix4();
  for (const plan of plans) {
    const geometryId = mesh.addGeometry(plan.geometry);
    const instanceId = mesh.addInstance(geometryId);
    // Yaw about +y, matching the engine's heading convention: yaw θ sends the forward
    // axis to (sin θ, 0, cos θ). `makeRotationY` clears the matrix, so position last.
    matrix.makeRotationY(plan.yawRad);
    matrix.setPosition(plan.x, 0, plan.z);
    mesh.setMatrixAt(instanceId, matrix);
    instanceIds.push(instanceId);
    // `addGeometry` copies the attribute data into the batch's own buffers, so the source
    // geometry is dead weight from here on.
    plan.geometry.dispose();
  }

  mesh.computeBoundingSphere();

  const note =
    `${String(count)} landmark towers, ${String(triangleTotal)} triangles, one BatchedMesh ` +
    `with per-object visibility and culling`;
  budget.addBatched('landmarks', mesh, { triangles: triangleTotal, instances: count }, note);

  return {
    mesh,
    count,
    triangles: triangleTotal,
    setVisibleFraction(fraction: number): void {
      const visible = Math.round(clamp(fraction, 0, 1) * instanceIds.length);
      let rank = 0;
      for (const instanceId of instanceIds) {
        mesh.setVisibleAt(instanceId, rank < visible);
        rank += 1;
      }
    },
  };
}
