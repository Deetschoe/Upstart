/**
 * One tile, from the scene to the bytes.
 *
 * This module produces files but does not write them. Everything it returns is a
 * `(uri, bytes)` pair plus the manifest that describes them, which keeps two properties
 * worth having: the determinism test can bake twice into memory and compare digests without
 * touching a disk, and the manifest's `sha256` fields are computed over exactly the bytes
 * that will be written rather than over something believed to be equivalent.
 *
 * ## What goes in which ring
 *
 * | | Ring 0 (≤ 750 m) | Ring 1 (≤ 1.5 km) |
 * |---|---|---|
 * | Terrain | 16 cells, 512 tris | 8 cells, 128 tris |
 * | Roads | every class, kerbs, 9 m step | arterials and streets, no kerbs, 25 m step |
 * | Buildings | one node each, full footprint, AO split | merged, 5-vertex footprint, no split |
 * | Draw calls | 2 (merged ground + batched buildings) | 1 (merged) |
 *
 * Measured over this AOI, that is a mean of 5,275 triangles at ring 0 and 1,383 at ring 1.
 *
 * ## Everything drapes on the terrain it is drawn beside
 *
 * Roads and building bases sample `facetedHeightfield`, not `scene.heightfield`. The two
 * differ by however far a terrain quad's chord departs from the surface it approximates,
 * which reached 91 cm here — enough to bury a carriageway. Draping on the facets makes the
 * relationship exact instead of approximate, and it has to be done per ring because each
 * ring tessellates the ground differently.
 *
 * Ring 1 is one node because nothing at 1.5 km is selectable: the editor does not raycast
 * it, the physics does not collide with it, and giving each building its own node would
 * cost 500 bytes of glTF JSON apiece to express a distinction no one can act on.
 *
 * ## Ring 2 is absent, deliberately
 *
 * `TILE_LOD_RINGS` allows a third ring and ENGINE.md describes it as skyline imposter
 * billboards. Imposters are explicitly out of scope for this brief, and the contract only
 * requires `lods` to be non-empty with ascending rings — so this bake ships 0 and 1 and
 * says so, rather than emitting a ring-2 entry pointing at a duplicate of ring 1.
 */

import {
  CONTRACT_VERSION,
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  TILE_SCHEMA_VERSION,
  TILE_SIZE_M,
  tileFootprint,
  tileIdFromCoord,
  tileOriginLocal,
} from '@grandfun/shared';
import type {
  ModelId,
  TileBounds,
  TileCoord,
  TileId,
  TileInstanceSet,
  TileLodEntry,
  TileManifest,
  TileSetEntry,
} from '@grandfun/shared';
import {
  RING1,
  TERRAIN_CELLS,
  TILE_BYTE_BUDGET,
  TILE_DRAW_CALL_BUDGET,
  TILE_MATERIAL_BUDGET,
  TILE_TRIANGLE_BUDGET,
} from '../config/budgets.js';
import { facadeColourFor } from '../config/palette.js';
import { encodeSelfSizedJson } from '../core/json.js';
import { sha256Hex } from '../core/hash.js';
import { quantiseMm, toFloat32 } from '../core/num.js';
import { clipPolyline } from '../geo/clip.js';
import { limitRingVertices, rectsOverlap, ringArea } from '../geo/polygon.js';
import { buildTileGlb } from '../gltf/document.js';
import { MeshBuilder, unionBounds } from '../mesh/mesh.js';
import { buildRibbon } from '../mesh/ribbon.js';
import { buildTerrain, facetedHeightfield } from '../mesh/terrain.js';
import { extrudeBuilding } from '../mesh/extrude.js';
import type { GltfNodeSpec } from '../gltf/document.js';
import type { Point2, Rect } from '../geo/polygon.js';
import type { PropPlacement } from '../model/props.js';
import type { Scene } from '../model/scene.js';

/**
 * Placements at or below this count ride inside the manifest instead of getting a file.
 *
 * Eight placements is 160 bytes of binary against roughly 640 bytes of JSON — the inline
 * form is larger on the wire and still cheaper, because the alternative is a second HTTP
 * round trip for a payload smaller than its own response headers. The contract offers both
 * forms precisely so this choice can be made per set, and placements are not geometry, so
 * inlining them does not violate the rule that the runtime must be able to skip a tile
 * without fetching its geometry.
 */
export const INLINE_INSTANCE_LIMIT = 8;

/** A file the bake will write, with its uri relative to the tile set's `baseUri`. */
export interface BakedFile {
  readonly uri: string;
  readonly bytes: Uint8Array;
}

/** Per-ring measurements. Every number here was counted, not estimated. */
export interface RingMeasurement {
  readonly ring: 0 | 1;
  readonly triangleCount: number;
  readonly drawCallEstimate: number;
  readonly materialCount: number;
  readonly vertexCount: number;
  readonly nodeCount: number;
  readonly byteLength: number;
  readonly terrainTriangles: number;
  readonly roadTriangles: number;
  readonly buildingTriangles: number;
}

/** A measured overrun. Collected rather than thrown, so one bake reports every failure. */
export interface BudgetViolation {
  readonly tileId: TileId;
  readonly subject: string;
  readonly measured: number;
  readonly limit: number;
  readonly unit: string;
}

export interface TileStats {
  readonly tileId: TileId;
  readonly coord: TileCoord;
  readonly neighborhood: string | null;
  readonly buildingCount: number;
  readonly ring1BuildingCount: number;
  /** Clipped ribbon runs, which exceeds the way count where a way re-enters the tile. */
  readonly roadRunCount: number;
  /** Centreline metres inside this tile, after clipping. */
  readonly roadLengthM: number;
  readonly propCount: number;
  readonly propsByModel: readonly { readonly modelId: ModelId; readonly count: number }[];
  readonly inlineInstanceSets: number;
  readonly binaryInstanceSets: number;
  /** Roofs that fell back to a fan because the footprint self-intersects. */
  readonly approximateRoofs: number;
  readonly rings: readonly RingMeasurement[];
  readonly manifestByteLength: number;
  readonly instanceByteLength: number;
  readonly totalByteLength: number;
}

export interface BakedTile {
  readonly tileId: TileId;
  readonly manifest: TileManifest;
  readonly entry: TileSetEntry;
  /** Geometry, instance buffers and the manifest itself, in write order. */
  readonly files: readonly BakedFile[];
  readonly stats: TileStats;
  readonly violations: readonly BudgetViolation[];
}

function tileDirOf(tileId: TileId): string {
  return `tiles/${tileId}`;
}

/** The largest part of a multi-part footprint. Ring 1 draws that one and drops the rest. */
function largestRing(rings: readonly (readonly Point2[])[]): readonly Point2[] | null {
  let best: readonly Point2[] | null = null;
  let bestArea = -1;
  for (const ring of rings) {
    const area = ringArea(ring);
    if (area > bestArea) {
      bestArea = area;
      best = ring;
    }
  }
  return best;
}

/** Packs placements at the contract's 20-byte stride: five little-endian float32. */
function packInstances(placements: readonly PropPlacement[]): Uint8Array {
  const bytes = new Uint8Array(placements.length * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < placements.length; index += 1) {
    const placement = placements[index];
    if (placement === undefined) continue;
    const at = index * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
    // Explicit little-endian, not a Float32Array view: the latter takes the host's byte
    // order and this file has to be identical on every machine that bakes it.
    view.setFloat32(at, toFloat32(placement.x), true);
    view.setFloat32(at + 4, toFloat32(placement.y), true);
    view.setFloat32(at + 8, toFloat32(placement.z), true);
    view.setFloat32(at + 12, toFloat32(placement.yawRad), true);
    view.setFloat32(at + 16, toFloat32(placement.scale), true);
  }
  return bytes;
}

/**
 * Bakes one tile.
 *
 * `generator` lands in the GLB's `asset.generator`, so a file found on disk names the thing
 * that made it.
 */
export function bakeTile(scene: Scene, coord: TileCoord, generator: string): BakedTile {
  const tileId = tileIdFromCoord(coord);
  const origin = tileOriginLocal(coord);
  const footprint = tileFootprint(coord);
  const rect: Rect = {
    minX: footprint.minX,
    maxX: footprint.maxX,
    minZ: footprint.minZ,
    maxZ: footprint.maxZ,
  };

  // --- Ring 0: merged ground, one node per building -------------------------
  const ground = new MeshBuilder();
  const terrain0 = buildTerrain(ground, footprint, scene.heightfield, TERRAIN_CELLS.ring0);

  // Everything else in this ring drapes on the terrain *as tessellated*, not on the
  // underlying heightfield, so roads and building bases meet the ground that is drawn
  // rather than the ground the DEM describes. See `facetedHeightfield`.
  const ground0 = facetedHeightfield(scene.heightfield, footprint, TERRAIN_CELLS.ring0);

  let roadTriangles0 = 0;
  let roadLengthM = 0;
  let roadRunCount = 0;
  for (const road of scene.roads) {
    if (!rectsOverlap(road.bounds, rect)) continue;
    for (const run of clipPolyline(road.centreline, rect)) {
      const ribbon = buildRibbon(ground, run, ground0, {
        widthM: road.kind.widthM,
        kerbWidthM: road.kind.kerbWidthM,
      });
      if (ribbon.triangleCount === 0) continue;
      roadTriangles0 += ribbon.triangleCount;
      roadLengthM += ribbon.lengthM;
      roadRunCount += 1;
    }
  }

  const buildings = scene.buildings.buildings.filter((building) => building.tileId === tileId);
  const buildingNodes: GltfNodeSpec[] = [];
  let buildingTriangles0 = 0;
  let approximateRoofs = 0;

  for (const building of buildings) {
    const builder = new MeshBuilder();
    const facade = facadeColourFor(building.featureId);
    for (const ring of building.rings) {
      const result = extrudeBuilding(builder, ring, building.heightM, facade, ground0);
      if (result.approximateRoof) approximateRoofs += 1;
    }
    if (builder.isEmpty) continue;
    buildingTriangles0 += builder.triangleCount;
    buildingNodes.push({
      name: building.featureId,
      mesh: builder.build(),
      featureId: building.featureId,
      bucket: 'batched',
    });
  }

  const lod0 = buildTileGlb(
    [
      { name: `${tileId}_ground`, mesh: ground.build(), featureId: null, bucket: 'merged' },
      ...buildingNodes,
    ],
    origin,
    generator,
    scene.bakeRevision,
  );

  // --- Ring 1: everything in one merged node --------------------------------
  const distant = new MeshBuilder();
  const terrain1 = buildTerrain(distant, footprint, scene.heightfield, TERRAIN_CELLS.ring1);
  const ground1 = facetedHeightfield(scene.heightfield, footprint, TERRAIN_CELLS.ring1);

  let roadTriangles1 = 0;
  for (const road of scene.roads) {
    if (!road.inRing1) continue;
    if (!rectsOverlap(road.bounds, rect)) continue;
    for (const run of clipPolyline(road.centreline, rect)) {
      roadTriangles1 += buildRibbon(distant, run, ground1, {
        widthM: road.kind.widthM,
        kerbWidthM: 0,
        stepM: RING1.ribbonStepM,
      }).triangleCount;
    }
  }

  const trianglesBeforeBuildings1 = distant.triangleCount;
  let ring1BuildingCount = 0;
  for (const building of buildings) {
    if (building.footprintAreaM2 < RING1.minBuildingAreaM2) continue;
    const ring = largestRing(building.rings);
    if (ring === null) continue;
    const coarse = limitRingVertices(ring, RING1.maxBuildingVertices);
    if (coarse.length < 3) continue;
    extrudeBuilding(
      distant,
      coarse,
      building.heightM,
      facadeColourFor(building.featureId),
      ground1,
      { splitWalls: false },
    );
    ring1BuildingCount += 1;
  }
  const buildingTriangles1 = distant.triangleCount - trianglesBeforeBuildings1;

  const lod1 = buildTileGlb(
    [{ name: `${tileId}_lod1`, mesh: distant.build(), featureId: null, bucket: 'merged' }],
    origin,
    generator,
    scene.bakeRevision,
  );

  // --- Instanced props ------------------------------------------------------
  const placements = scene.props.placements.filter((placement) => placement.tileId === tileId);
  const byModel = new Map<ModelId, PropPlacement[]>();
  for (const placement of placements) {
    const bucket = byModel.get(placement.modelId);
    if (bucket === undefined) byModel.set(placement.modelId, [placement]);
    else bucket.push(placement);
  }

  const instanceSets: TileInstanceSet[] = [];
  const instanceFiles: BakedFile[] = [];
  const propsByModel: { modelId: ModelId; count: number }[] = [];
  let instanceByteLength = 0;
  let inlineInstanceSets = 0;
  let binaryInstanceSets = 0;

  // `scene.props.placements` is already sorted by (modelId, featureId), so iterating the
  // map in insertion order gives a deterministic set order without a second sort.
  for (const [modelId, group] of byModel) {
    propsByModel.push({ modelId, count: group.length });
    if (group.length <= INLINE_INSTANCE_LIMIT) {
      inlineInstanceSets += 1;
      instanceSets.push({
        kind: 'inline',
        modelId,
        count: group.length,
        placements: group.map((placement) => ({
          // Absolute local metres, not tile-relative. `InstancePlacement.position` is typed
          // `LocalPosition`, and the tile-relative sentence in the contract is scoped to
          // "geometry inside the LOD assets" — which placements are not. A per-model
          // InstancedMesh shared across resident tiles has nowhere to hang a per-tile
          // transform, so absolute is also the only frame that works.
          position: { x: placement.x, y: placement.y, z: placement.z },
          yawRad: placement.yawRad,
          scale: placement.scale,
        })),
      });
      continue;
    }

    binaryInstanceSets += 1;
    const bytes = packInstances(group);
    const uri = `${tileDirOf(tileId)}/props-${modelId}.bin`;
    instanceFiles.push({ uri, bytes });
    instanceByteLength += bytes.byteLength;
    instanceSets.push({
      kind: 'binary',
      modelId,
      count: group.length,
      layout: 'f32-xyz-yaw-scale',
      asset: { uri, byteLength: bytes.byteLength, sha256: sha256Hex(bytes) },
    });
  }

  // --- Bounds ---------------------------------------------------------------
  // The union of the exact tile footprint and the geometry's absolute extent: a building
  // whose centroid is just inside the edge overhangs it, and a box that clipped the
  // overhang would let the streamer cull a tile whose walls are still on screen.
  const geometry = unionBounds(lod0.bounds, lod1.bounds);
  const bounds: TileBounds = {
    minX: quantiseMm(Math.min(footprint.minX, geometry.minX)),
    maxX: quantiseMm(Math.max(footprint.maxX, geometry.maxX)),
    minZ: quantiseMm(Math.min(footprint.minZ, geometry.minZ)),
    maxZ: quantiseMm(Math.max(footprint.maxZ, geometry.maxZ)),
    minY: quantiseMm(geometry.minY),
    maxY: quantiseMm(geometry.maxY),
  };

  const lod0Uri = `${tileDirOf(tileId)}/lod0.glb`;
  const lod1Uri = `${tileDirOf(tileId)}/lod1.glb`;
  const manifestUri = `${tileDirOf(tileId)}/manifest.json`;

  const lods: readonly TileLodEntry[] = [
    {
      ring: 0,
      geometry: {
        uri: lod0Uri,
        byteLength: lod0.bytes.byteLength,
        sha256: sha256Hex(lod0.bytes),
        format: 'glb',
        // No meshopt, no Draco. Both would need a decoder the engine has not declared, and
        // an honest `none` beats a claim the runtime cannot honour.
        compression: 'none',
        triangleCount: lod0.triangleCount,
        drawCallEstimate: lod0.drawCallEstimate,
        materialCount: lod0.materialCount,
      },
      // The merged ground mesh *is* the collision surface — there is no separate collision
      // asset in this bake. See the note in the final report.
      hasCollision: true,
      hasProps: instanceSets.length > 0,
    },
    {
      ring: 1,
      geometry: {
        uri: lod1Uri,
        byteLength: lod1.bytes.byteLength,
        sha256: sha256Hex(lod1.bytes),
        format: 'glb',
        compression: 'none',
        triangleCount: lod1.triangleCount,
        drawCallEstimate: lod1.drawCallEstimate,
        materialCount: lod1.materialCount,
      },
      hasCollision: false,
      hasProps: false,
    },
  ];

  const centreX = footprint.minX + TILE_SIZE_M / 2;
  const centreZ = footprint.minZ + TILE_SIZE_M / 2;
  const neighborhood = scene.neighborhoods.nameAt(centreX, centreZ);

  const assetByteLength = lod0.bytes.byteLength + lod1.bytes.byteLength + instanceByteLength;

  const solved = encodeSelfSizedJson<TileManifest>((selfByteLength) => ({
    schemaVersion: TILE_SCHEMA_VERSION,
    contractVersion: CONTRACT_VERSION,
    tileId,
    coord,
    tileSizeM: TILE_SIZE_M,
    originLocal: origin,
    bounds,
    neighborhood,
    bakeRevision: scene.bakeRevision,
    bakedAt: scene.bakedAt,
    lods,
    // No atlas. The art direction bakes colour into the vertex buffer, so there is no
    // texture to reference and `null` is the truthful value rather than a placeholder.
    atlas: null,
    instanceSets,
    featureIdEncoding: 'gltf-node-extras',
    budget: {
      // Worst case resident cost, which is ring 0: a tile is never drawn at two rings at
      // once, so summing the rings would overstate what the tile costs by a third.
      triangleCount: lod0.triangleCount,
      drawCallEstimate: lod0.drawCallEstimate,
      materialCount: lod0.materialCount,
      textureByteLength: 0,
      totalByteLength: assetByteLength + selfByteLength,
    },
    dataSources: scene.provenance,
  }));

  const manifest = solved.value;
  const totalByteLength = manifest.budget.totalByteLength;

  const violations: BudgetViolation[] = [];
  const check = (subject: string, measured: number, limit: number, unit: string): void => {
    if (measured > limit) violations.push({ tileId, subject, measured, limit, unit });
  };
  check('ring 0 triangles', lod0.triangleCount, TILE_TRIANGLE_BUDGET.ring0, 'triangles');
  check('ring 1 triangles', lod1.triangleCount, TILE_TRIANGLE_BUDGET.ring1, 'triangles');
  check('ring 0 draw calls', lod0.drawCallEstimate, TILE_DRAW_CALL_BUDGET, 'calls');
  check('ring 1 draw calls', lod1.drawCallEstimate, TILE_DRAW_CALL_BUDGET, 'calls');
  check('materials', lod0.materialCount, TILE_MATERIAL_BUDGET, 'materials');
  check('payload', totalByteLength, TILE_BYTE_BUDGET, 'bytes');

  const files: BakedFile[] = [
    { uri: lod0Uri, bytes: lod0.bytes },
    { uri: lod1Uri, bytes: lod1.bytes },
    ...instanceFiles,
    { uri: manifestUri, bytes: solved.bytes },
  ];

  return {
    tileId,
    manifest,
    entry: {
      tileId,
      coord,
      manifestUri,
      lodRings: [0, 1],
      // Everything the tile costs, manifest included — the number a streamer needs to plan
      // a download from the index alone.
      byteLength: totalByteLength,
    },
    files,
    stats: {
      tileId,
      coord,
      neighborhood,
      buildingCount: buildingNodes.length,
      ring1BuildingCount,
      roadRunCount,
      roadLengthM,
      propCount: placements.length,
      propsByModel,
      inlineInstanceSets,
      binaryInstanceSets,
      approximateRoofs,
      rings: [
        {
          ring: 0,
          triangleCount: lod0.triangleCount,
          drawCallEstimate: lod0.drawCallEstimate,
          materialCount: lod0.materialCount,
          vertexCount: lod0.vertexCount,
          nodeCount: lod0.nodeCount,
          byteLength: lod0.bytes.byteLength,
          terrainTriangles: terrain0.triangleCount,
          roadTriangles: roadTriangles0,
          buildingTriangles: buildingTriangles0,
        },
        {
          ring: 1,
          triangleCount: lod1.triangleCount,
          drawCallEstimate: lod1.drawCallEstimate,
          materialCount: lod1.materialCount,
          vertexCount: lod1.vertexCount,
          nodeCount: lod1.nodeCount,
          byteLength: lod1.bytes.byteLength,
          terrainTriangles: terrain1.triangleCount,
          roadTriangles: roadTriangles1,
          buildingTriangles: buildingTriangles1,
        },
      ],
      manifestByteLength: solved.bytes.byteLength,
      instanceByteLength,
      totalByteLength,
    },
    violations,
  };
}
