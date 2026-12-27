/**
 * Geometry for the models a tile's instance sets name.
 *
 * A manifest's `instanceSets` say *where* 203 street trees stand and *which* model they
 * are (`mdl_streettree`); they never carry the model itself, because 203 copies of one
 * tree in one tile — and 1,825 across this bake — is exactly the case instancing exists to
 * avoid. So the runtime supplies the geometry once and the tile supplies the transforms.
 *
 * The library is injectable. GrandFun will eventually load prop models from a content
 * folder, and the editor's model palette will want to add to it at runtime; both are other
 * people's tasks. What lives here is the default the streamer falls back on, so a bake
 * with props renders correctly the first time it is pointed at, rather than rendering as a
 * city with no trees and no error.
 *
 * ## Why the tree is fifty-four triangles
 *
 * ENGINE.md caps a prop at 150 triangles, but the real ceiling is arithmetic, not policy. This
 * bake stands 1,822 trees and a view down a street has most of them in it, so every triangle
 * on one tree costs about 1,800 a frame. The heaviest view measured 146,000 triangles with the
 * sixteen-triangle tree this replaced; fifty-four adds 69,000 to that, which leaves over a third of
 * the 350,000 budget free. A cylinder-and-sphere tree at 400 would spend all of it.
 *
 * The three clumps are what buy the look: one lump is a lollipop from every side, and three of
 * different sizes give a tree a silhouette that changes as you walk round it.
 */

import { modelId as makeModelId, type ModelId } from '@grandfun/shared';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  OctahedronGeometry,
  SRGBColorSpace,
} from 'three';

/** The one model this bake places. */
export const STREET_TREE_MODEL_ID: ModelId = makeModelId('streettree');

/** Trunk to where the crown swallows it. SF street trees are pollarded hard. */
const TRUNK_HEIGHT_M = 2.7;
/** The trunk tapers: 280 mm across at the pavement, half that at the top. */
const TRUNK_BASE_RADIUS_M = 0.16;
const TRUNK_TOP_RADIUS_M = 0.09;
const TRUNK_SIDES = 3;

/** A lump of foliage: where it sits, how big it is, and how far it is turned. */
interface Clump {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly squash: number;
  readonly yaw: number;
  readonly round: boolean;
}

/** The big one over the trunk, a shoulder to one side, and a small one opposite and lower. */
const CLUMPS: readonly Clump[] = Object.freeze([
  Object.freeze({ x: 0.1, y: 3.95, z: 0, radius: 1.65, squash: 0.92, yaw: 0.3, round: true }),
  Object.freeze({ x: -0.85, y: 3.3, z: 0.6, radius: 1.15, squash: 0.85, yaw: 1.1, round: true }),
  Object.freeze({ x: 0.8, y: 2.95, z: -0.75, radius: 1.05, squash: 0.8, yaw: 0.5, round: false }),
]);

const BARK_COLOUR = 0x6b5644;
const LEAF_TOP_COLOUR = 0x9bb35c;
const LEAF_BASE_COLOUR = 0x4a6b3c;

export interface TileModelLibrary {
  /** Geometry for `model`, or `null` when this runtime has nothing to draw for it. */
  geometry(model: ModelId): BufferGeometry | null;
  /**
   * Releases every geometry the library owns.
   *
   * Called once at teardown, never on tile eviction: one geometry backs every instance of
   * a model in every tile, so a tile that disposed it would blank the trees in its
   * neighbours.
   */
  dispose(): void;
}

/**
 * The `sway` of a trunk. Negative means "part of a tree, but holds still": the shader takes
 * anything marked out of the view with its tree and moves only what is above zero.
 */
const TRUNK_SWAY = -1;

/**
 * Accumulates flat-shaded, vertex-coloured triangles.
 *
 * Non-indexed, matching `world/props.ts`: at fifty-four triangles there is nothing worth
 * sharing, and a raw vertex run makes the triangle count `position.count / 3` — which is
 * literally what {@link import('../render/scene-budget.js').triangleCount} reports.
 */
class TriangleBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly sways: number[] = [];

  /** Winding `a -> b -> c` counter-clockwise puts the normal on the outside. */
  triangle(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    colour: Color,
    sway: number,
  ): void {
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    // A degenerate face would write NaN normals and blacken the whole instance.
    if (length > 0) {
      nx /= length;
      ny /= length;
      nz /= length;
    }
    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    for (let vertex = 0; vertex < 3; vertex += 1) {
      this.colours.push(colour.r, colour.g, colour.b);
      this.sways.push(sway);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.setAttribute('sway', new Float32BufferAttribute(this.sways, 1));
    // `InstancedMesh.computeBoundingSphere` reads the source box; computing it now means
    // the mesh never walks the vertex buffer again, once per tile, per model.
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function sRgb(hex: number): Color {
  // Palette literals are authored in sRGB; `setHex` converts to the renderer's linear
  // working space, so the canopy reads as foliage rather than as fluorescent moss.
  return new Color().setHex(hex, SRGBColorSpace);
}

/**
 * The default street tree: 54 triangles, origin at the pavement, +y up.
 *
 * The trunk's ends are open: the bottom is buried in the kerb and the top is inside the crown.
 */
export function createStreetTreeGeometry(): BufferGeometry {
  const builder = new TriangleBuilder();
  const bark = sRgb(BARK_COLOUR);
  const leafTop = sRgb(LEAF_TOP_COLOUR);
  const leafBase = sRgb(LEAF_BASE_COLOUR);

  const ring = (side: number, radius: number): readonly [number, number] => {
    const angle = (side / TRUNK_SIDES) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };
  for (let side = 0; side < TRUNK_SIDES; side += 1) {
    const [ax, az] = ring(side, TRUNK_BASE_RADIUS_M);
    const [bx, bz] = ring(side + 1, TRUNK_BASE_RADIUS_M);
    const [cx, cz] = ring(side + 1, TRUNK_TOP_RADIUS_M);
    const [dx, dz] = ring(side, TRUNK_TOP_RADIUS_M);
    builder.triangle(ax, 0, az, dx, TRUNK_HEIGHT_M, dz, cx, TRUNK_HEIGHT_M, cz, bark, TRUNK_SWAY);
    builder.triangle(ax, 0, az, cx, TRUNK_HEIGHT_M, cz, bx, 0, bz, bark, TRUNK_SWAY);
  }

  const lowest = Math.min(...CLUMPS.map((clump) => clump.y - clump.radius * clump.squash));
  const highest = Math.max(...CLUMPS.map((clump) => clump.y + clump.radius * clump.squash));
  const face = new Color();
  for (const clump of CLUMPS) {
    // Three's own solids, for their vertex tables: 20 faces for the round ones, 8 for the small.
    const solid = clump.round
      ? new IcosahedronGeometry(clump.radius)
      : new OctahedronGeometry(clump.radius);
    solid.rotateZ(0.2).rotateY(clump.yaw).scale(1, clump.squash, 1);
    solid.translate(clump.x, clump.y, clump.z);
    const p = solid.getAttribute('position');
    for (let i = 0; i + 2 < p.count; i += 3) {
      // Lit from above whatever the sun is doing: dark underneath, bright on the crown.
      const height = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const up = (height - lowest) / (highest - lowest);
      face.lerpColors(leafBase, leafTop, up);
      builder.triangle(
        p.getX(i),
        p.getY(i),
        p.getZ(i),
        p.getX(i + 1),
        p.getY(i + 1),
        p.getZ(i + 1),
        p.getX(i + 2),
        p.getY(i + 2),
        p.getZ(i + 2),
        face,
        0.35 + 0.65 * up,
      );
    }
    solid.dispose();
  }

  return builder.build();
}

/**
 * The runtime's model table.
 *
 * `overrides` wins over the built-in tree, which is how a content folder or the editor's
 * palette replaces the default without this file knowing either exists. Geometries in
 * `overrides` are *not* disposed by {@link TileModelLibrary.dispose} — whoever built them
 * owns them.
 */
export function createTileModelLibrary(
  overrides?: ReadonlyMap<ModelId, BufferGeometry>,
): TileModelLibrary {
  const owned = new Map<ModelId, BufferGeometry>();

  return {
    geometry(model: ModelId): BufferGeometry | null {
      const override = overrides?.get(model);
      if (override !== undefined) {
        return override;
      }
      const existing = owned.get(model);
      if (existing !== undefined) {
        return existing;
      }
      if (model !== STREET_TREE_MODEL_ID) {
        // Not an error. A bake may name props this build of the runtime has no art for,
        // and a missing bench is not a reason to fail the tile it stands on.
        return null;
      }
      const created = createStreetTreeGeometry();
      created.name = model;
      owned.set(model, created);
      return created;
    },

    dispose(): void {
      for (const geometry of owned.values()) {
        geometry.dispose();
      }
      owned.clear();
    },
  };
}
