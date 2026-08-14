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
 * ## Why the tree is sixteen triangles
 *
 * ENGINE.md caps a prop at 150 triangles, but the real ceiling is arithmetic, not policy:
 * ring 0 is 28 tiles at ~200 trees each, so every triangle spent on one tree costs ~5,600
 * across the resident disc, against a 350,000-triangle budget that this bake already
 * exceeds on buildings alone. Sixteen (an open four-sided trunk, an octahedral canopy)
 * spends 89,600 of it. A cylinder-and-sphere tree at 400 triangles would spend 2.2
 * million and there would be no city behind it.
 */

import { modelId as makeModelId, type ModelId } from '@grandfun/shared';
import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { PALETTE } from '../render/materials.js';

/** The one model this bake places. */
export const STREET_TREE_MODEL_ID: ModelId = makeModelId('streettree');

/** Trunk to the first branch. Short — SF street trees are pollarded hard. */
const TRUNK_HEIGHT_M = 2.2;
/** Half-width of the square trunk. 180 mm across reads as a trunk at 20 m and vanishes at 100 m. */
const TRUNK_HALF_M = 0.09;
/** Canopy half-height and half-width, giving a ~6 m tree at scale 1. */
const CANOPY_RADIUS_M = 1.9;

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
 * Accumulates flat-shaded, vertex-coloured triangles.
 *
 * Non-indexed, matching `world/props.ts`: at sixteen triangles there is nothing worth
 * sharing, and a raw vertex run makes the triangle count `position.count / 3` — which is
 * literally what {@link import('../render/scene-budget.js').triangleCount} reports.
 */
class TriangleBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];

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
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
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
 * The default street tree: 16 triangles, origin at the pavement, +y up.
 *
 * The trunk's ends are open — the bottom is buried in the kerb, the top is inside the
 * canopy — which is 8 triangles saved on faces nobody can see.
 */
export function createStreetTreeGeometry(): BufferGeometry {
  const builder = new TriangleBuilder();
  // No brown in the Phase 0 palette, and adding one is an edit to `render/materials.ts`
  // that this file has no business making. `roof` is the nearest warm grey and it reads
  // correctly at the distance a 180 mm trunk is ever visible from.
  const bark = sRgb(PALETTE.roof);
  const leaf = sRgb(PALETTE.grass);

  const h = TRUNK_HALF_M;
  const top = TRUNK_HEIGHT_M;
  // Four sides, two triangles each, wound outward with +y up.
  const corners: readonly (readonly [number, number])[] = [
    [h, h],
    [-h, h],
    [-h, -h],
    [h, -h],
  ];
  for (let side = 0; side < corners.length; side += 1) {
    const near = corners[side];
    const far = corners[(side + 1) % corners.length];
    if (near === undefined || far === undefined) {
      continue;
    }
    builder.triangle(near[0], 0, near[1], near[0], top, near[1], far[0], top, far[1], bark);
    builder.triangle(near[0], 0, near[1], far[0], top, far[1], far[0], 0, far[1], bark);
  }

  // An octahedron sitting on the trunk: apex, four equator points, nadir. Eight faces, and
  // flat shading makes each one read as a distinct plane of foliage.
  const r = CANOPY_RADIUS_M;
  const centreY = top + r * 0.6;
  const apexY = centreY + r;
  const nadirY = centreY - r;
  const equator: readonly (readonly [number, number])[] = [
    [r, 0],
    [0, r],
    [-r, 0],
    [0, -r],
  ];
  for (let side = 0; side < equator.length; side += 1) {
    const near = equator[side];
    const far = equator[(side + 1) % equator.length];
    if (near === undefined || far === undefined) {
      continue;
    }
    builder.triangle(near[0], centreY, near[1], 0, apexY, 0, far[0], centreY, far[1], leaf);
    builder.triangle(near[0], centreY, near[1], far[0], centreY, far[1], 0, nadirY, 0, leaf);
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
