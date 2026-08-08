/**
 * Ten thousand street lamps in a single draw call — the Phase 0 headline benchmark.
 *
 * This is bucket 2 of the three-bucket rule: one geometry, ten thousand transforms, one
 * `InstancedMesh`, one draw call. It is the cheapest possible proof that the browser can
 * carry a city's worth of repeated street furniture, and it is the number the whole
 * instancing strategy in ENGINE.md rests on.
 *
 * The lamp geometry is built by hand rather than composed from `CylinderGeometry` +
 * `BoxGeometry` + a merge. Two reasons, both about the benchmark being trustworthy:
 * a hand-built buffer has an exactly known triangle count that anyone can re-derive from
 * the constants below, and it lets the vertex colours be baked straight into the buffer
 * so ten thousand lamps still cost zero textures and one material.
 *
 * Placement reads the street grid from `./terrain.js` rather than keeping a second copy
 * of the layout, so a lamp cannot end up standing in the carriageway the terrain actually
 * painted. Cell indices here run `0 .. cells - 1` from the north-west corner, exactly as
 * they do in `terrain.ts` and `buildings.ts` — the road pattern is periodic, so an
 * off-by-`cells/2` in the indexing would still produce a plausible-looking grid of lamps
 * sitting squarely in the middle of every street.
 */

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { PHASE0_WORLD_SEED, createRng, type Rng } from '../core/rng.js';
import { PALETTE, type MaterialRegistry } from '../render/materials.js';
import { triangleCount, type SceneBudget } from '../render/scene-budget.js';
import {
  DEFAULT_TERRAIN_CELL_M,
  DEFAULT_TERRAIN_EXTENT_M,
  cellCentreM,
  isRoadCell,
} from './terrain.js';

/**
 * A lamp is 4.5 m to the lens: tall enough to clear a Muni bus, short enough that the
 * head stays inside the frustum when the follow camera is low behind the car.
 */
const LAMP_HEIGHT_M = 4.5;

/** 150 mm pole. Six sides is the point where a hexagon stops reading as a hexagon. */
const POLE_RADIUS_M = 0.075;
const POLE_SIDES = 6;

/** Head is a plain box because a box is 12 triangles and a lens is not worth more. */
const HEAD_HEIGHT_M = 0.22;
const HEAD_HALF_WIDTH_M = 0.21;
const HEAD_HALF_DEPTH_M = 0.13;

/** A flared four-sided plinth, ~310 mm square at the pavement, tapering to the pole. */
const BASE_HEIGHT_M = 0.32;
const BASE_BOTTOM_RADIUS_M = 0.22;
const BASE_TOP_RADIUS_M = 0.13;
const BASE_SIDES = 4;
/** Rotates the square plinth so its first corner lands at (+x, +z), like every other ring. */
const BASE_PHASE_RAD = Math.PI / 4;

const DEFAULT_PROP_COUNT = 10_000;

/** A lamp stands 1.4 m back from the kerb line — inside the pavement, clear of the door zone. */
const KERB_SETBACK_M = 1.4;

/** Enough scale variation to break the repetition, not enough to look like a mistake. */
const MIN_SCALE = 0.9;
const MAX_SCALE = 1.1;

/**
 * Lamps sharing a cell are spread evenly over 90% of its kerb, leaving a tenth as a gap so
 * two adjacent cells' end lamps do not collide.
 */
const KERB_SPAN = 0.9;

/**
 * ...and then nudged by up to 6% of a cell. Small on purpose: enough that a street is not
 * a metronome, not enough to let two lamps swap places or land on top of each other.
 */
const ALONG_KERB_JITTER = 0.06;

const UP_AXIS = new Vector3(0, 1, 0);

// Reused across every quad of the build. The geometry is built once, but the same four
// corners are written 16 times and there is no reason to allocate 64 vectors to do it.
const cornerA = new Vector3();
const cornerB = new Vector3();
const cornerC = new Vector3();
const cornerD = new Vector3();

export interface PropsOptions {
  readonly count?: number;
  readonly extentM?: number;
  readonly cellM?: number;
  readonly rng?: Rng;
}

export interface Props {
  readonly mesh: InstancedMesh;
  readonly count: number;
  readonly trianglesPerProp: number;
  readonly triangles: number;
}

/**
 * Accumulates flat-shaded, vertex-coloured quads into a non-indexed buffer.
 *
 * Non-indexed on purpose. At sixteen quads there is nothing worth sharing, and a raw
 * vertex run makes the triangle count literally countable: `position.count / 3`, which is
 * exactly what {@link triangleCount} reports to the budget.
 */
class LampBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];

  /** Corners in outward-facing winding order: `a -> b -> c -> d` is counter-clockwise. */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: Color): void {
    this.triangle(a, b, c, colour);
    this.triangle(a, c, d, colour);
  }

  private triangle(a: Vector3, b: Vector3, c: Vector3, colour: Color): void {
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

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    // `InstancedMesh.computeBoundingSphere` needs the source box; computing it here means
    // the mesh never has to walk the vertex buffer a second time.
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/**
 * One ring of side quads between two heights, outward-facing.
 *
 * Ring vertex `i` sits at angle `phaseRad + i * 2PI / sides` in the xz plane; winding
 * `bottom(i) -> top(i) -> top(i+1) -> bottom(i+1)` puts the normal outward with +y up.
 */
function addBand(
  builder: LampBuilder,
  sides: number,
  phaseRad: number,
  bottomRadiusM: number,
  topRadiusM: number,
  bottomY: number,
  topY: number,
  colour: Color,
): void {
  for (let side = 0; side < sides; side += 1) {
    const angle0 = phaseRad + (side / sides) * Math.PI * 2;
    const angle1 = phaseRad + ((side + 1) / sides) * Math.PI * 2;
    const cos0 = Math.cos(angle0);
    const sin0 = Math.sin(angle0);
    const cos1 = Math.cos(angle1);
    const sin1 = Math.sin(angle1);
    builder.quad(
      cornerA.set(cos0 * bottomRadiusM, bottomY, sin0 * bottomRadiusM),
      cornerB.set(cos0 * topRadiusM, topY, sin0 * topRadiusM),
      cornerC.set(cos1 * topRadiusM, topY, sin1 * topRadiusM),
      cornerD.set(cos1 * bottomRadiusM, bottomY, sin1 * bottomRadiusM),
      colour,
    );
  }
}

/** A closed box: four sides, a floor and a lid. Twelve triangles, all of them visible. */
function addBox(
  builder: LampBuilder,
  halfWidthM: number,
  halfDepthM: number,
  bottomY: number,
  topY: number,
  colour: Color,
): void {
  const x0 = halfWidthM;
  const z0 = halfDepthM;
  const x1 = -halfWidthM;
  const z1 = halfDepthM;
  const x2 = -halfWidthM;
  const z2 = -halfDepthM;
  const x3 = halfWidthM;
  const z3 = -halfDepthM;

  builder.quad(
    cornerA.set(x0, bottomY, z0),
    cornerB.set(x0, topY, z0),
    cornerC.set(x1, topY, z1),
    cornerD.set(x1, bottomY, z1),
    colour,
  );
  builder.quad(
    cornerA.set(x1, bottomY, z1),
    cornerB.set(x1, topY, z1),
    cornerC.set(x2, topY, z2),
    cornerD.set(x2, bottomY, z2),
    colour,
  );
  builder.quad(
    cornerA.set(x2, bottomY, z2),
    cornerB.set(x2, topY, z2),
    cornerC.set(x3, topY, z3),
    cornerD.set(x3, bottomY, z3),
    colour,
  );
  builder.quad(
    cornerA.set(x3, bottomY, z3),
    cornerB.set(x3, topY, z3),
    cornerC.set(x0, topY, z0),
    cornerD.set(x0, bottomY, z0),
    colour,
  );
  // Ring order as given faces -y; reversed it faces +y. The head is 4.3 m up, so the
  // underside is the face the player actually sees and neither may be dropped.
  builder.quad(
    cornerA.set(x0, bottomY, z0),
    cornerB.set(x1, bottomY, z1),
    cornerC.set(x2, bottomY, z2),
    cornerD.set(x3, bottomY, z3),
    colour,
  );
  builder.quad(
    cornerA.set(x3, topY, z3),
    cornerB.set(x2, topY, z2),
    cornerC.set(x1, topY, z1),
    cornerD.set(x0, topY, z0),
    colour,
  );
}

/**
 * The lamp: 32 triangles, origin at the base, +y up.
 *
 * 32 is not a taste decision. ENGINE.md caps a prop at 150 triangles and the visible
 * scene at 350,000, and this benchmark draws 10,000 copies — so the real ceiling is
 * 35 triangles a lamp, not 150. A four-sided plinth (8) plus a six-sided open pole (12)
 * plus a boxed head (12) comes to 32 and leaves 30,000 triangles of headroom for the
 * terrain, the merged buildings, the landmarks and the car.
 *
 * The pole and plinth are open-ended: the plinth's floor is buried in the pavement, the
 * pole's top is capped by the head, and neither end is ever on screen.
 */
export function createStreetLampGeometry(): BufferGeometry {
  const builder = new LampBuilder();

  // Vertex colours are authored in sRGB, which is the space the palette hex literals are
  // in; `setHex` converts to the renderer's linear working space so the lamp head reads
  // as warm sodium light rather than washed-out cream.
  const postColour = new Color().setHex(PALETTE.lampPost, SRGBColorSpace);
  const headColour = new Color().setHex(PALETTE.lampHead, SRGBColorSpace);

  addBand(
    builder,
    BASE_SIDES,
    BASE_PHASE_RAD,
    BASE_BOTTOM_RADIUS_M,
    BASE_TOP_RADIUS_M,
    0,
    BASE_HEIGHT_M,
    postColour,
  );

  const poleTopY = LAMP_HEIGHT_M - HEAD_HEIGHT_M;
  // The pole starts at y=0 rather than at the plinth's top so no seam opens up when the
  // instance is scaled to 1.1.
  addBand(builder, POLE_SIDES, 0, POLE_RADIUS_M, POLE_RADIUS_M, 0, poleTopY, postColour);

  addBox(builder, HEAD_HALF_WIDTH_M, HEAD_HALF_DEPTH_M, poleTopY, LAMP_HEIGHT_M, headColour);

  return builder.build();
}

/** Which side of this cell the carriageway is on, or `none` if it is not a pavement cell. */
type KerbSide = 'none' | 'east' | 'west' | 'south' | 'north';

/**
 * A pavement cell is a non-road cell that touches a road cell.
 *
 * The order below is a tie-break, not a preference: a corner cell touches two roads and
 * the lamp has to pick one kerb. Both passes call this, so both agree on the answer and
 * the two-pass distribution stays in step.
 */
function kerbSide(cellX: number, cellZ: number): KerbSide {
  if (isRoadCell(cellX, cellZ)) {
    return 'none';
  }
  if (isRoadCell(cellX + 1, cellZ)) {
    return 'east';
  }
  if (isRoadCell(cellX - 1, cellZ)) {
    return 'west';
  }
  // +z is SOUTH in the local ENU frame, so cellZ + 1 is the block downhill of this one.
  if (isRoadCell(cellX, cellZ + 1)) {
    return 'south';
  }
  if (isRoadCell(cellX, cellZ - 1)) {
    return 'north';
  }
  return 'none';
}

/**
 * Fills the scene with instanced street lamps and declares them to the budget.
 *
 * Placement is a two-pass sweep of the grid: the first pass counts pavement cells, the
 * second walks the same cells in the same order and gives cell `k` exactly
 * `floor((k+1) * count / cells) - floor(k * count / cells)` lamps. That distributes the
 * requested count evenly with no remainder and no array of candidate cells to index into
 * — which matters, because 10,000 props is where an incidental allocation per instance
 * turns into a visible number on the heap-growth budget.
 */
export function createProps(
  budget: SceneBudget,
  materials: MaterialRegistry,
  options?: PropsOptions,
): Props {
  const count = Math.max(0, Math.floor(options?.count ?? DEFAULT_PROP_COUNT));
  const cellM = options?.cellM ?? DEFAULT_TERRAIN_CELL_M;
  const requestedExtentM = options?.extentM ?? DEFAULT_TERRAIN_EXTENT_M;
  // Snapped to whole cells the same way `createTerrain` snaps it, because `cellCentreM`
  // measures from `-extentM / 2` and a half-cell disagreement would shift every lamp.
  const cells = Math.max(1, Math.round(requestedExtentM / cellM));
  const extentM = cells * cellM;
  const rng = options?.rng ?? createRng(PHASE0_WORLD_SEED);

  const geometry = createStreetLampGeometry();
  const trianglesPerProp = triangleCount(geometry);

  const mesh: InstancedMesh = new InstancedMesh(geometry, materials.get('props'), count);
  // Exactly one realtime shadow caster is budgeted for the whole game, and it is not
  // going to be spent on street furniture.
  // Deliberately not a caster, even with `?shadows=1`. A 150 mm pole is roughly a fifth
  // of a texel at the 2048² map's ~0.68 m resolution, so ten thousand of them buy a
  // shimmering dither rather than a shadow — while re-submitting 320,000 triangles to the
  // depth pass. The one case where the cheap answer is also the correct-looking one.
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  let pavementCells = 0;
  for (let cellX = 0; cellX < cells; cellX += 1) {
    for (let cellZ = 0; cellZ < cells; cellZ += 1) {
      if (kerbSide(cellX, cellZ) !== 'none') {
        pavementCells += 1;
      }
    }
  }

  if (pavementCells === 0) {
    throw new Error(
      `createProps found no pavement cells across ${String(extentM)} m at ${String(cellM)} m ` +
        `cells. The road grid is either absent or covers everything — check isRoadCell.`,
    );
  }

  // Hoisted out of the instance loop. At 10,000 instances these three would otherwise be
  // 30,000 short-lived objects, which is exactly the kind of thing the ~0 MB/min heap
  // budget exists to catch.
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const translation = new Vector3();
  const scaling = new Vector3();

  const setbackM = cellM * 0.5 - KERB_SETBACK_M;
  const jitterM = cellM * ALONG_KERB_JITTER;

  let visitedCells = 0;
  let placed = 0;
  for (let cellX = 0; cellX < cells; cellX += 1) {
    for (let cellZ = 0; cellZ < cells; cellZ += 1) {
      const side = kerbSide(cellX, cellZ);
      if (side === 'none') {
        continue;
      }
      visitedCells += 1;
      const lampsHere = Math.floor((visitedCells * count) / pavementCells) - placed;
      if (lampsHere === 0) {
        continue;
      }

      const alongX = side === 'south' || side === 'north';
      const kerbX = side === 'east' ? setbackM : side === 'west' ? -setbackM : 0;
      const kerbZ = side === 'south' ? setbackM : side === 'north' ? -setbackM : 0;
      const centre = cellCentreM(cellX, cellZ, cellM, extentM);

      for (let slot = 0; slot < lampsHere; slot += 1) {
        // Even spacing first, jitter second. Ten thousand lamps over ~1,700 pavement cells
        // is several to a kerb, and drawing all of them from one uniform range would pile
        // some on top of each other and leave gaps elsewhere.
        const spacing = ((slot + 0.5) / lampsHere - 0.5) * cellM * KERB_SPAN;
        const along = spacing + rng.range(-jitterM, jitterM);
        translation.set(
          centre.x + kerbX + (alongX ? along : 0),
          0,
          centre.z + kerbZ + (alongX ? 0 : along),
        );
        // Rotation about +y matches the engine's heading convention: yaw θ sends the
        // forward axis to (sin θ, 0, cos θ).
        rotation.setFromAxisAngle(UP_AXIS, rng.range(0, Math.PI * 2));
        scaling.setScalar(rng.range(MIN_SCALE, MAX_SCALE));
        matrix.compose(translation, rotation, scaling);
        mesh.setMatrixAt(placed, matrix);
        placed += 1;
      }
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  // Without this the instanced bounds stay at the single lamp's, and the whole field is
  // culled the moment the camera looks away from the origin.
  mesh.computeBoundingSphere();

  const note =
    `${String(count)} street lamps at ${String(trianglesPerProp)} triangles each, ` +
    `one InstancedMesh, one draw call`;
  budget.addInstanced('props', mesh, note);

  return {
    mesh,
    count,
    trianglesPerProp,
    triangles: trianglesPerProp * count,
  };
}
