/**
 * Instance placements: 20 bytes a tree.
 *
 * A tile's props arrive one of two ways — a handful inline in the manifest JSON, or a
 * packed little-endian buffer of `f32` `x, y, z, yawRad, scale`. Both end up as the same
 * {@link InstancePlacement} list, because everything downstream cares about where the
 * trees are and nothing downstream cares how they were delivered.
 *
 * The validation here is not defensive padding. `count * 20` is the whole integrity check
 * the binary form has: a buffer truncated by a proxy, or a bake that changed layout without
 * bumping `TILE_SCHEMA_VERSION`, is otherwise indistinguishable from a tile with fewer
 * trees — and the failure mode is a silent row of missing street furniture rather than an
 * error anyone would notice.
 *
 * **Placements are absolute local-frame metres, not tile-relative.** That is what the bake
 * writes (a tree in `sf_m002_p005` reads `x = -438`, inside that tile's `-500..-250`
 * span), and it disagrees with the geometry inside the GLB, which *is* tile-relative.
 * {@link relativeToOrigin} is the one place that difference is reconciled.
 */

import {
  INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES,
  type InstancePlacement,
  type LocalPosition,
  type TileInstanceSet,
} from '@grandfun/shared';

/** Thrown when an instance buffer disagrees with the manifest that described it. */
export class TileInstanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TileInstanceError';
  }
}

const FLOATS_PER_PLACEMENT = INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES / 4;

/**
 * Expands one instance set into placements.
 *
 * `bytes` is required for a `binary` set and ignored for an `inline` one. The set's own
 * `count` is authoritative: a buffer that does not match it exactly is rejected rather
 * than truncated, because a partial read puts trees in the wrong places rather than
 * merely fewer of them.
 */
export function readInstancePlacements(
  set: TileInstanceSet,
  bytes: ArrayBuffer | null,
): readonly InstancePlacement[] {
  if (set.kind === 'inline') {
    return set.placements;
  }

  if (bytes === null) {
    throw new TileInstanceError(
      `Instance set "${set.modelId}" is binary but no buffer was supplied (${set.asset.uri})`,
    );
  }

  const expected = set.count * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
  if (bytes.byteLength !== expected) {
    throw new TileInstanceError(
      `Instance set "${set.modelId}" is ${String(bytes.byteLength)} bytes; ` +
        `${String(set.count)} placements at ${String(INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES)} ` +
        `bytes each is ${String(expected)} (${set.asset.uri})`,
    );
  }

  // A DataView rather than a Float32Array: the stride is 20 bytes, so placement `n` starts
  // at byte `20n`, which is only 4-byte aligned on even `n`. `Float32Array` over the whole
  // buffer happens to work here because 20 is a multiple of 4, but it would stop working
  // the moment the layout gains a `uint8` variant field, and the explicit little-endian
  // read is also the only form that is correct on a big-endian machine.
  const view = new DataView(bytes);
  const placements: InstancePlacement[] = new Array<InstancePlacement>(set.count);
  for (let instance = 0; instance < set.count; instance += 1) {
    const offset = instance * INSTANCE_PLACEMENT_BINARY_STRIDE_BYTES;
    placements[instance] = {
      position: {
        x: view.getFloat32(offset, true),
        y: view.getFloat32(offset + 4, true),
        z: view.getFloat32(offset + 8, true),
      },
      yawRad: view.getFloat32(offset + 12, true),
      scale: view.getFloat32(offset + 16, true),
    };
  }
  return placements;
}

/**
 * Rebases an absolute placement onto the tile's origin.
 *
 * The instanced mesh is parented at `originLocal` like every other object a tile declares,
 * so its instance matrices have to be relative to that point. Doing it here also keeps the
 * numbers small: a matrix built at `z = 1450` carries three more significant digits than
 * one built at `z = 200`, and `InstancedMesh` stores them as float32.
 */
export function relativeToOrigin(
  placement: InstancePlacement,
  originLocal: LocalPosition,
): InstancePlacement {
  return {
    position: {
      x: placement.position.x - originLocal.x,
      y: placement.position.y - originLocal.y,
      z: placement.position.z - originLocal.z,
    },
    yawRad: placement.yawRad,
    scale: placement.scale,
  };
}

/** Floats one placement occupies in the binary layout. Exported so tests can re-derive it. */
export const INSTANCE_PLACEMENT_FLOATS = FLOATS_PER_PLACEMENT;
