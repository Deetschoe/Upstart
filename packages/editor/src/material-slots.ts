/**
 * Addressing a material by name instead of by array position.
 *
 * A selected object is a subtree, and every mesh in it has one material — or an array of
 * them, one per geometry group. The inspector needs to show a row per material, and an
 * edit made against a row has to still mean the same material after the model is reloaded
 * from disk. A `setProperty` edit keyed on "the fourth material the traversal happened to
 * reach" is keyed on nothing: add a headlight to the car in Blender and every edit below
 * it shifts by one.
 *
 * So a slot id is a *path* — the named chain of objects from the selection root down to
 * the mesh — plus the material index within that mesh. glTF, FBX and OBJ all preserve node
 * names and material order across a re-export, which is what makes that stable. Where a
 * node has no name at all the segment falls back to `Type[childIndex]`; that is still
 * structural rather than traversal-ordinal, because the index is within one named parent
 * and not a running counter over the whole subtree.
 *
 * ## Opacity is the fiddly part
 *
 * `material.opacity` below 1 does nothing at all unless `material.transparent` is `true`,
 * so setting one without the other is the single most common way an opacity slider
 * appears to be broken. But flipping `transparent` is not free: it changes the shader's
 * defines, so Three.js recompiles the program, and it moves the mesh out of the opaque
 * pass into the transparent one where draw order is per-object and back-to-front. A
 * slider that flips the flag on every tick recompiles a shader per pixel of travel.
 *
 * {@link applyOpacityToMaterial} therefore derives `transparent` from the value, restores
 * the material's *authored* transparency when opacity returns to 1 — a material that was
 * born transparent, like the car glazing, stays transparent — and touches `needsUpdate`
 * only on the frame the flag actually moved.
 */

import type { Color, Material, Mesh, Object3D, Texture } from 'three';

// ---------------------------------------------------------------------------
// Slot identity
// ---------------------------------------------------------------------------

/**
 * `Body/Windscreen#0` — a path from the selection root, then the material index.
 *
 * A plain string rather than a branded type: it is written into `EditorScene.setProperty`
 * keys, which are `string` by contract, and a brand that has to be stripped at every
 * boundary buys nothing.
 */
export type MaterialSlotId = string;

/** Separates the path from the material index. Escaped out of path segments. */
const SLOT_INDEX_SEPARATOR = '#';

/** Separates path segments. Also escaped out of segments. */
const SLOT_PATH_SEPARATOR = '/';

/**
 * Percent-escape the two characters the id format reserves, and `%` itself so the escape
 * is injective. Object names come from whatever DCC tool exported the model and routinely
 * contain slashes; without this, `Wheels/FL` and a node called `Wheels` with a child `FL`
 * would produce the same id.
 */
function escapeSegment(name: string): string {
  return name.replaceAll('%', '%25').replaceAll('/', '%2F').replaceAll('#', '%23');
}

function segmentFor(object: Object3D): string {
  if (object.name.length > 0) {
    return escapeSegment(object.name);
  }
  // Unnamed nodes are common in OBJ, which has no node names at all. The index is taken
  // within the parent, so inserting a node elsewhere in the subtree does not shift it.
  const index = object.parent?.children.indexOf(object) ?? 0;
  return `${object.type}[${String(index)}]`;
}

/** The chain of names from `root` (exclusive) down to `object` (inclusive). */
function pathFrom(root: Object3D, object: Object3D): string {
  const segments: string[] = [];
  let cursor: Object3D | null = object;
  while (cursor !== null && cursor !== root) {
    segments.unshift(segmentFor(cursor));
    cursor = cursor.parent;
  }
  if (segments.length === 0) {
    // The selection root is itself the mesh.
    segments.push(segmentFor(object));
  }
  return segments.join(SLOT_PATH_SEPARATOR);
}

export function materialSlotId(path: string, materialIndex: number): MaterialSlotId {
  return `${path}${SLOT_INDEX_SEPARATOR}${String(materialIndex)}`;
}

export interface ParsedMaterialSlotId {
  readonly path: string;
  readonly materialIndex: number;
}

/** `null` for anything that is not a slot id, rather than a thrown error. */
export function parseMaterialSlotId(id: MaterialSlotId): ParsedMaterialSlotId | null {
  const cut = id.lastIndexOf(SLOT_INDEX_SEPARATOR);
  if (cut <= 0 || cut === id.length - 1) {
    return null;
  }
  const path = id.slice(0, cut);
  const suffix = id.slice(cut + 1);
  if (!/^\d+$/.test(suffix)) {
    return null;
  }
  return Object.freeze({ path, materialIndex: Number.parseInt(suffix, 10) });
}

// ---------------------------------------------------------------------------
// `setProperty` keys
// ---------------------------------------------------------------------------

/**
 * Slot edits reach the undo stack through `createSetPropertyCommand`, which takes a
 * `string` key. These prefixes are the whole namespace: one key per slot per attribute, so
 * two slots of the same object undo independently and a redo names the same slot.
 */
export const MATERIAL_OPACITY_KEY_PREFIX = 'material.opacity:';
export const MATERIAL_MAP_KEY_PREFIX = 'material.map:';

export function materialOpacityKey(slotId: MaterialSlotId): string {
  return `${MATERIAL_OPACITY_KEY_PREFIX}${slotId}`;
}

export function materialMapKey(slotId: MaterialSlotId): string {
  return `${MATERIAL_MAP_KEY_PREFIX}${slotId}`;
}

export type MaterialPropertyKind = 'opacity' | 'map';

export interface MaterialPropertyRef {
  readonly kind: MaterialPropertyKind;
  readonly slotId: MaterialSlotId;
}

/**
 * The reverse. A session restores slot edits by walking `EditorObjectState.properties` and
 * keeping the keys this recognises; everything else in that map belongs to somebody else.
 */
export function parseMaterialPropertyKey(key: string): MaterialPropertyRef | null {
  if (key.startsWith(MATERIAL_OPACITY_KEY_PREFIX)) {
    const slotId = key.slice(MATERIAL_OPACITY_KEY_PREFIX.length);
    return slotId.length === 0 ? null : Object.freeze({ kind: 'opacity' as const, slotId });
  }
  if (key.startsWith(MATERIAL_MAP_KEY_PREFIX)) {
    const slotId = key.slice(MATERIAL_MAP_KEY_PREFIX.length);
    return slotId.length === 0 ? null : Object.freeze({ kind: 'map' as const, slotId });
  }
  return null;
}

// ---------------------------------------------------------------------------
// Structural narrowing
// ---------------------------------------------------------------------------

// Materials are narrowed by flag rather than `instanceof`, the same way
// `packages/engine/src/render/scene-budget.ts` does it: a mesh that arrived from a loader
// carrying its own copy of three is still a mesh, and an imported model is exactly the
// case where that happens.

type MeshLike = Object3D & Pick<Mesh, 'material'>;

function asMesh(object: Object3D): MeshLike | null {
  return (object as Partial<Mesh>).isMesh === true ? (object as MeshLike) : null;
}

function materialsOf(mesh: MeshLike): readonly Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** `color` and `map` live on the concrete material subclasses, not on `Material`. */
type Colored = Material & { color?: Color };
type Mapped = Material & { map?: Texture | null };

function colorHexOf(material: Material): string | null {
  const color = (material as Colored).color;
  return color === undefined ? null : `#${color.getHexString()}`;
}

export function baseColorMapOf(material: Material): Texture | null {
  return (material as Mapped).map ?? null;
}

/**
 * Pixel dimensions of a texture's image, or `null` when they cannot be read.
 *
 * `Texture.image` is typed `unknown` because it may be an `HTMLImageElement`, an
 * `ImageBitmap`, a canvas, or a raw `{ data, width, height }` record, and the only thing
 * all of those share is the two numbers. Exported because the editor material budget
 * enforces the 1K ceiling against exactly this.
 */
export function textureSizePx(
  texture: Texture,
): { readonly width: number; readonly height: number } | null {
  const image: unknown = texture.image;
  if (typeof image !== 'object' || image === null) {
    return null;
  }
  const { width, height } = image as { width?: unknown; height?: unknown };
  if (typeof width !== 'number' || typeof height !== 'number') {
    return null;
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return Object.freeze({ width, height });
}

// ---------------------------------------------------------------------------
// Enumeration
// ---------------------------------------------------------------------------

/** What the inspector needs to draw one row. Nothing here is a live Three.js reference. */
export interface MaterialSlot {
  readonly id: MaterialSlotId;
  /** The path half of the id, unescaped for display. */
  readonly path: string;
  readonly meshName: string;
  readonly materialIndex: number;
  readonly materialName: string;
  /** `#rrggbb`, or `null` for a material with no colour channel. */
  readonly colorHex: string | null;
  readonly opacity: number;
  readonly transparent: boolean;
  readonly map: MaterialSlotMap | null;
}

/** Identity of a slot's base-colour map. Enough to label a row and to spot a change. */
export interface MaterialSlotMap {
  readonly name: string;
  readonly uuid: string;
  readonly widthPx: number | null;
  readonly heightPx: number | null;
}

function describeMap(texture: Texture | null): MaterialSlotMap | null {
  if (texture === null) {
    return null;
  }
  const size = textureSizePx(texture);
  return Object.freeze({
    name: texture.name,
    uuid: texture.uuid,
    widthPx: size?.width ?? null,
    heightPx: size?.height ?? null,
  });
}

function describeSlot(
  id: MaterialSlotId,
  path: string,
  mesh: MeshLike,
  index: number,
  material: Material,
): MaterialSlot {
  return Object.freeze({
    id,
    path,
    meshName: mesh.name,
    materialIndex: index,
    materialName: material.name,
    colorHex: colorHexOf(material),
    opacity: material.opacity,
    transparent: material.transparent,
    map: describeMap(baseColorMapOf(material)),
  });
}

/**
 * Every material slot in the subtree, in traversal order.
 *
 * Traversal order decides the order rows are *shown*, which is a presentation choice. It
 * does not decide identity — see the module docstring. The only case where it leaks in is
 * two siblings sharing one name, which is unresolvable from the model alone; those get a
 * `~2`, `~3` suffix and are the one situation where a re-export that reorders siblings can
 * swap two edits.
 */
/**
 * Walk the meshes of a subtree, handing each one the path that identifies it.
 *
 * Listing slots and resolving one both depend on this producing exactly the same paths in
 * the same order — an id handed out by `enumerateMaterialSlots` that `resolveMaterialSlot`
 * cannot find again is an edit that silently does nothing. They share the walk so the two
 * cannot drift apart.
 */
function forEachSlotMesh(root: Object3D, visit: (mesh: MeshLike, path: string) => void): void {
  const seenPaths = new Map<string, number>();

  root.traverse((object) => {
    const mesh = asMesh(object);
    if (mesh === null) {
      return;
    }
    const basePath = pathFrom(root, mesh);
    const seen = seenPaths.get(basePath) ?? 0;
    seenPaths.set(basePath, seen + 1);
    visit(mesh, seen === 0 ? basePath : `${basePath}~${String(seen + 1)}`);
  });
}

export function enumerateMaterialSlots(root: Object3D): readonly MaterialSlot[] {
  const slots: MaterialSlot[] = [];

  forEachSlotMesh(root, (mesh, path) => {
    materialsOf(mesh).forEach((material, index) => {
      slots.push(describeSlot(materialSlotId(path, index), path, mesh, index, material));
    });
  });

  return Object.freeze(slots);
}

/** A slot resolved back to the live objects behind it. */
export interface ResolvedMaterialSlot {
  readonly id: MaterialSlotId;
  readonly mesh: MeshLike;
  readonly materialIndex: number;
  readonly material: Material;
}

/**
 * The lookup an edit goes through.
 *
 * Deliberately re-derives the paths rather than caching a mesh reference from a previous
 * `enumerateMaterialSlots`: the subtree may have been reloaded since, and a stale mesh
 * reference would silently edit an object that is no longer in the scene.
 */
export function resolveMaterialSlot(
  root: Object3D,
  id: MaterialSlotId,
): ResolvedMaterialSlot | null {
  const parsed = parseMaterialSlotId(id);
  if (parsed === null) {
    return null;
  }

  let found: ResolvedMaterialSlot | null = null;

  forEachSlotMesh(root, (mesh, path) => {
    if (found !== null || path !== parsed.path) {
      return;
    }
    const materials = materialsOf(mesh);
    const material = materials[parsed.materialIndex];
    if (material === undefined) {
      return;
    }
    found = Object.freeze({ id, mesh, materialIndex: parsed.materialIndex, material });
  });

  return found;
}

/**
 * Point a slot at a different `Material`.
 *
 * Separate from the in-place mutators because it is a different kind of change: swapping
 * the object costs nothing to compile but does change which draw batch the mesh sorts
 * into, and it is how the editor material registry hands out a shared, deduplicated
 * material without disturbing the one the bake supplied.
 */
export function assignSlotMaterial(slot: ResolvedMaterialSlot, material: Material): boolean {
  if (slot.material === material) {
    return false;
  }
  const current = slot.mesh.material;
  if (Array.isArray(current)) {
    current[slot.materialIndex] = material;
  } else {
    slot.mesh.material = material;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Opacity
// ---------------------------------------------------------------------------

/**
 * Below one 8-bit alpha step there is no blend a framebuffer can represent, so an opacity
 * of 0.999 is the same picture as 1.0 — and paying a transparent pass for it is pure cost.
 * Treating it as opaque also stops float noise out of a slider from leaving a mesh in the
 * transparent queue forever.
 */
export const OPACITY_EPSILON = 1 / 255;

/** The blend state a material arrived with, before the editor touched it. */
interface AuthoredBlendState {
  readonly transparent: boolean;
  readonly depthWrite: boolean;
}

/**
 * What a material's blend flags were before the editor ever touched them.
 *
 * A `WeakMap` and not fields on the material: they must not survive the material, must not
 * be serialised, and must not appear in `Material.toJSON`. Returning opacity to 1 restores
 * *these* values, so the car glazing — authored transparent with `depthWrite: false` — does
 * not become opaque, or start writing depth, the first time somebody drags its slider back
 * up.
 */
const authoredBlendState = new WeakMap<Material, AuthoredBlendState>();

function authoredBlendStateOf(material: Material): AuthoredBlendState {
  const remembered = authoredBlendState.get(material);
  if (remembered !== undefined) {
    return remembered;
  }
  const authored = Object.freeze({
    transparent: material.transparent,
    depthWrite: material.depthWrite,
  });
  authoredBlendState.set(material, authored);
  return authored;
}

/** Records `material`'s current blend flags as its authored state. */
export function rememberAuthoredBlendState(material: Material): void {
  authoredBlendState.set(
    material,
    Object.freeze({ transparent: material.transparent, depthWrite: material.depthWrite }),
  );
}

export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export interface MaterialApplyResult {
  /** The material now differs from what it was. */
  readonly changed: boolean;
  /** `needsUpdate` was set, i.e. Three.js will rebuild this material's program. */
  readonly recompiled: boolean;
}

const UNCHANGED: MaterialApplyResult = Object.freeze({ changed: false, recompiled: false });

/**
 * Set a material's opacity, and the flags that make it mean anything.
 *
 * This is the `car-glass` recipe from `render/materials.ts`, applied to editor imports:
 * `transparent` on, `depthWrite` **off**, depth *testing* left on. `depthWrite` is the half
 * people forget, and forgetting it is what produces the classic artefact where a model's
 * own far faces punch holes in its near ones — the transparent queue is sorted per object,
 * not per triangle, so a mesh that writes depth occludes itself in whatever order the
 * indices happened to land in.
 *
 * Returns whether anything moved and whether a shader recompile was triggered, so a caller
 * driving this from a slider can assert in a test that dragging costs zero recompiles
 * after the first. `depthWrite` is render state rather than a define, so toggling it is
 * free — only `transparent` costs the compile.
 */
export function applyOpacityToMaterial(material: Material, opacity: number): MaterialApplyResult {
  const clamped = clampOpacity(opacity);
  const authored = authoredBlendStateOf(material);
  const blended = clamped < 1 - OPACITY_EPSILON;
  const wantTransparent = blended ? true : authored.transparent;
  const wantDepthWrite = blended ? false : authored.depthWrite;

  const opacityMoved = material.opacity !== clamped;
  const transparentMoved = material.transparent !== wantTransparent;
  const depthWriteMoved = material.depthWrite !== wantDepthWrite;
  if (!opacityMoved && !transparentMoved && !depthWriteMoved) {
    return UNCHANGED;
  }

  material.opacity = clamped;
  material.depthWrite = wantDepthWrite;
  if (transparentMoved) {
    material.transparent = wantTransparent;
    // `transparent` is a shader define, not a uniform. This is the only line in the file
    // that costs a compile, and it runs only on the tick the flag crossed the threshold.
    material.needsUpdate = true;
  }
  return Object.freeze({ changed: true, recompiled: transparentMoved });
}

/**
 * Set a material's base-colour map.
 *
 * Swapping one texture for another is a uniform change and costs nothing. Going from no
 * map to a map, or back, changes the `USE_MAP` define and does need the recompile — which
 * is why this returns the same result shape as the opacity path rather than `void`.
 */
export function applyMapToMaterial(material: Material, map: Texture | null): MaterialApplyResult {
  const mapped = material as Mapped;
  if (mapped.map === undefined && map === null) {
    // The material has no colour-map channel at all. Assigning one would add a property
    // Three.js never reads and quietly convince the inspector the edit had taken.
    return UNCHANGED;
  }
  const current = mapped.map ?? null;
  if (current === map) {
    return UNCHANGED;
  }
  const definesMoved = (current === null) !== (map === null);
  mapped.map = map;
  if (definesMoved) {
    material.needsUpdate = true;
  }
  return Object.freeze({ changed: true, recompiled: definesMoved });
}

// ---------------------------------------------------------------------------
// Shadows
// ---------------------------------------------------------------------------

/** What a mesh's `castShadow` was before the editor made one of its slots transparent. */
const authoredCastShadow = new WeakMap<Object3D, boolean>();

/**
 * Stop a mesh casting a shadow while any of its slots is blended, and restore it after.
 *
 * The third part of the `car-glass` recipe, and the one that has nothing to do with the
 * material: `car-mesh.ts` sets `glass.castShadow = false` on the mesh. It has to be done
 * per mesh because the shadow map is a depth-only render — it never samples alpha, so a
 * window at 10% opacity casts exactly as solid a shadow as a brick wall. Given the budget
 * is one realtime shadow caster, a transparent import quietly adding another is a cost as
 * well as an artefact.
 *
 * A mesh is treated as blended if *any* of its materials is, because `castShadow` is a
 * single flag on the object and cannot be resolved per material index. That is the
 * conservative direction: a missing shadow is a smaller error than a solid black rectangle
 * under a pane of glass.
 */
export function syncMeshShadowForTransparency(mesh: Object3D): boolean {
  const meshLike = asMesh(mesh);
  if (meshLike === null) {
    return false;
  }
  const blended = materialsOf(meshLike).some((material) => material.transparent);
  const remembered = authoredCastShadow.get(mesh);
  if (remembered === undefined) {
    authoredCastShadow.set(mesh, mesh.castShadow);
  }
  const want = blended ? false : (remembered ?? mesh.castShadow);
  if (mesh.castShadow === want) {
    return false;
  }
  mesh.castShadow = want;
  return true;
}

// ---------------------------------------------------------------------------
// Diffing
// ---------------------------------------------------------------------------

export function materialSlotsEqual(a: MaterialSlot, b: MaterialSlot): boolean {
  return (
    a.id === b.id &&
    a.materialName === b.materialName &&
    a.colorHex === b.colorHex &&
    a.opacity === b.opacity &&
    a.transparent === b.transparent &&
    (a.map?.uuid ?? null) === (b.map?.uuid ?? null)
  );
}

/**
 * Slot ids whose state differs between two enumerations, including ones that appeared or
 * disappeared.
 *
 * The inspector rebuilds a row only for these. Rebuilding every row on every frame would
 * destroy the `<input>` the user is currently dragging, which ends the drag.
 */
export function diffMaterialSlots(
  previous: readonly MaterialSlot[],
  next: readonly MaterialSlot[],
): readonly MaterialSlotId[] {
  const before = new Map(previous.map((slot) => [slot.id, slot]));
  const changed: MaterialSlotId[] = [];

  for (const slot of next) {
    const was = before.get(slot.id);
    if (was === undefined || !materialSlotsEqual(was, slot)) {
      changed.push(slot.id);
    }
    before.delete(slot.id);
  }
  for (const id of before.keys()) {
    changed.push(id);
  }

  return Object.freeze(changed);
}
