/**
 * The per-triangle half of building a tile, as arrays in and arrays out.
 *
 * It joins the ground into one buffer, brings every colour to one layout, works out what each
 * triangle is (`./city-surface.js`) and repaints what that recognised. It is separate from
 * `./tile-mesh.js` so that the decode worker can run it: it needs no scene and no GPU, and on the
 * main thread it was over half of what a tile cost there.
 *
 * {@link paintTile} is idempotent. The worker paints, `buildTileMeshes` paints whatever has not
 * been, and so the inline decoder and a payload assembled by hand need no second path.
 */

import {
  buildingSurface,
  groundSurface,
  type StreetPlan,
  type SurfaceAttributes,
  type SurfaceSource,
} from './city-surface.js';
import type { TileColorAttribute, TileGeometryPayload, TileMeshPart } from './tile-decode.js';

/** The widest index a `Uint16Array` can address. Beyond this a merge needs 32-bit indices. */
const UINT16_VERTEX_LIMIT = 65_535;

/**
 * The colour layout every part of one tile is normalised to.
 *
 * `BatchedMesh` demands that every geometry it swallows share an attribute layout, and a
 * merged buffer obviously does too. The bake writes normalised `uint8` RGBA throughout, so
 * the common case is "they already agree" and costs nothing; a mixed tile is converted
 * once, here, rather than producing a `DataCloneError`-flavoured crash three frames later.
 */
interface ColorForm {
  readonly bytes: boolean;
  readonly itemSize: number;
  readonly normalized: boolean;
}

const WHITE_FORM: ColorForm = { bytes: false, itemSize: 3, normalized: false };

function formOf(color: TileColorAttribute): ColorForm {
  return {
    bytes: color.array instanceof Uint8Array,
    itemSize: color.itemSize,
    normalized: color.normalized,
  };
}

function sameForm(left: ColorForm, right: ColorForm): boolean {
  return (
    left.bytes === right.bytes &&
    left.itemSize === right.itemSize &&
    left.normalized === right.normalized
  );
}

function resolveColorForm(parts: readonly TileMeshPart[]): ColorForm {
  const first = parts[0]?.color;
  if (first === undefined || first === null) {
    return WHITE_FORM;
  }
  const candidate = formOf(first);
  for (const part of parts) {
    if (part.color === null || !sameForm(formOf(part.color), candidate)) {
      // Anything inconsistent collapses to float RGB, which every source can be expressed
      // in without loss and which no source can disagree about.
      return WHITE_FORM;
    }
  }
  return candidate;
}

/** One colour component of one vertex, as a float in 0..1. Missing data reads as white. */
function componentAt(color: TileColorAttribute | null, vertex: number, component: number): number {
  if (color === null || component >= color.itemSize) {
    return 1;
  }
  const raw = color.array[vertex * color.itemSize + component] ?? 1;
  if (color.array instanceof Uint8Array) {
    return color.normalized ? raw / 255 : raw;
  }
  return raw;
}

/** Colours for one part, in `form`. Returns the source array untouched when it already fits. */
function colorsFor(part: TileMeshPart, form: ColorForm): Uint8Array | Float32Array {
  const vertices = part.position.length / 3;
  if (part.color !== null && sameForm(formOf(part.color), form)) {
    return part.color.array;
  }
  const values = vertices * form.itemSize;
  const target = form.bytes ? new Uint8Array(values) : new Float32Array(values);
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    for (let component = 0; component < form.itemSize; component += 1) {
      const value = componentAt(part.color, vertex, component);
      target[vertex * form.itemSize + component] = form.bytes ? Math.round(value * 255) : value;
    }
  }
  return target;
}

/** Sequential indices for a part that arrived non-indexed, so every part can be merged. */
function indicesFor(part: TileMeshPart): Uint16Array | Uint32Array {
  if (part.index !== null) {
    return part.index;
  }
  const vertices = part.position.length / 3;
  const generated =
    vertices > UINT16_VERTEX_LIMIT ? new Uint32Array(vertices) : new Uint16Array(vertices);
  for (let vertex = 0; vertex < vertices; vertex += 1) {
    generated[vertex] = vertex;
  }
  return generated;
}

/** Every part concatenated into one. A single part, which is today's bake, is not copied. */
function joinParts(parts: readonly TileMeshPart[], form: ColorForm): TileMeshPart | null {
  const first = parts[0];
  if (first === undefined || parts.length === 1) {
    return first ?? null;
  }

  let vertices = 0;
  let indices = 0;
  let triangles = 0;
  for (const part of parts) {
    vertices += part.position.length / 3;
    indices += part.index === null ? part.position.length / 3 : part.index.length;
    triangles += part.triangles;
  }

  const position = new Float32Array(vertices * 3);
  const colours = form.bytes
    ? new Uint8Array(vertices * form.itemSize)
    : new Float32Array(vertices * form.itemSize);
  const index =
    vertices > UINT16_VERTEX_LIMIT ? new Uint32Array(indices) : new Uint16Array(indices);

  let vertexOffset = 0;
  let indexOffset = 0;
  for (const part of parts) {
    position.set(part.position, vertexOffset * 3);
    colours.set(colorsFor(part, form), vertexOffset * form.itemSize);
    const source = indicesFor(part);
    for (let element = 0; element < source.length; element += 1) {
      index[indexOffset + element] = (source[element] ?? 0) + vertexOffset;
    }
    vertexOffset += part.position.length / 3;
    indexOffset += source.length;
  }

  return {
    name: first.name,
    featureId: null,
    position,
    color: { array: colours, itemSize: form.itemSize, normalized: form.normalized },
    index,
    triangles,
  };
}

/** One part with its surface worked out by `label` and its recognised triangles repainted. */
function paintPart(
  part: TileMeshPart,
  form: ColorForm,
  label: (source: SurfaceSource) => SurfaceAttributes,
): TileMeshPart {
  // Copied before painting: the array underneath may be the decoder's own.
  const colours = colorsFor(part, form).slice();
  const index = indicesFor(part);
  const scale = form.bytes && form.normalized ? 255 : 1;
  const surface = label({
    position: part.position,
    index,
    colourAt: (vertex, component) =>
      component < form.itemSize ? (colours[vertex * form.itemSize + component] ?? 0) / scale : 1,
  });
  for (let vertex = 0; vertex * 3 < surface.colour.length; vertex += 1) {
    if ((surface.colour[vertex * 3] ?? -1) < 0) {
      continue;
    }
    for (let component = 0; component < 3; component += 1) {
      const value = (surface.colour[vertex * 3 + component] ?? 0) * scale;
      colours[vertex * form.itemSize + component] = form.bytes ? Math.round(value) : value;
    }
  }
  return {
    ...part,
    color: { array: colours, itemSize: form.itemSize, normalized: form.normalized },
    index,
    surface: { a: surface.surfaceA, b: surface.surfaceB },
  };
}

/** The same tile with at most one merged part, and a surface and a colour on every part. */
export function paintTile(payload: TileGeometryPayload): TileGeometryPayload {
  const { merged, batched } = payload;
  if (merged.length <= 1 && [...merged, ...batched].every((part) => part.surface !== undefined)) {
    return payload;
  }

  // Filled in by the ground and read by the buildings after it: which walls face a street.
  let streets: StreetPlan | null = null;
  const groundForm = resolveColorForm(merged);
  const joined = joinParts(merged, groundForm);
  const ground =
    joined === null
      ? []
      : [
          paintPart(joined, groundForm, (source) => {
            const result = groundSurface(source);
            streets = result.streets;
            return result.attributes;
          }),
        ];

  const form = resolveColorForm(batched);
  return {
    ...payload,
    merged: ground,
    batched: batched.map((part) =>
      paintPart(part, form, (source) => buildingSurface(source, streets)),
    ),
  };
}
