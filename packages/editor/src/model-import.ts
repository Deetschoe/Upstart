/**
 * Loading a dropped model, and paying for it up front.
 *
 * A file that arrives from someone's exporter is a budget breach walking in the door. A
 * single `MeshStandardMaterial` with a 4K normal map costs more frame time than a whole
 * block of the flat, vertex-coloured geometry the rest of GrandFun is made of, and it will
 * look worse standing next to it. So nothing imported is ever inserted as authored:
 * everything is converted down to `MeshLambertMaterial` on arrival, every map the look
 * does not use is stripped, and the cost is measured and handed back so the caller can
 * refuse the model rather than discover it at 22 fps.
 *
 * ## Why the loaders are lazily imported
 *
 * `FBXLoader` alone is larger than several of GrandFun's own modules, and a player who
 * never opens builder mode must not download it. Every loader is therefore behind a
 * dynamic `import()` keyed off the file extension, so the initial bundle carries none of
 * them and Vite emits each as its own chunk. The 8 MB initial-download budget currently
 * sits at 5.19 MB; statically importing three loaders would eat a meaningful share of what
 * is left for the city.
 *
 * ## Why there is a second material budget
 *
 * `packages/engine/src/render/materials.ts` caps the game at 20 keyed materials, and that
 * cap is closed — imported models do **not** get keys in it. They are author-time content
 * with their own, separate allowance ({@link EDITOR_IMPORT_BUDGET}), tracked by
 * {@link createImportedMaterialLedger} so the F3 overlay can show it as its own row. The
 * two numbers measure different things and averaging them into one would hide both.
 */

import type { Vec3 } from '@grandfun/shared';
import { triangleCount } from '@grandfun/engine';
import {
  BackSide,
  Box3,
  Color,
  DoubleSide,
  FrontSide,
  MeshLambertMaterial,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Side,
  type Texture,
} from 'three';

import type { ModelFormat } from './model-source.js';

/**
 * The allowance for one imported model.
 *
 * These are per-model figures against ENGINE.md's whole-scene budgets (350,000 triangles,
 * 150 draw calls, 20 materials). They are deliberately not a proportional share: the
 * palette exists for a handful of hero objects a human placed on purpose, not for
 * populating a block. Twelve thousand triangles admits a decent scanned prop while keeping
 * ten placed models under a third of the triangle budget; eight materials is enough for a
 * vehicle with glass and tyres and not enough for a kitbash with one shader per bolt.
 */
export const EDITOR_IMPORT_BUDGET = Object.freeze({
  maxTriangles: 12_000,
  maxDrawCalls: 12,
  maxMaterials: 8,
  /**
   * 1024 px. Not a preference — a 2K colour map is 16 MB resident once mipped, and four of
   * them is the entire per-tile payload budget spent on one prop's skin.
   */
  maxTextureSizePx: 1024,
  /** ~4 MB of texture per model, mip chains included. */
  maxTextureBytes: 4 * 1024 * 1024,
  /** Every imported model in the session, together. The F3 row's denominator. */
  maxSessionMaterials: 24,
});

// ---------------------------------------------------------------------------
// Reading Three.js objects without `any`
// ---------------------------------------------------------------------------

/**
 * `Reflect.get` rather than a cast.
 *
 * Every narrowing below brands an object by its `isMesh`-style flag instead of by
 * `instanceof`, exactly as `packages/engine/src/render/scene-budget.ts` does: a loader
 * bundling its own copy of three produces objects that fail `instanceof` and pass the
 * flag test, and silently skipping half an imported scene is worse than any cast.
 */
function property(source: object, key: string): unknown {
  return Reflect.get(source, key);
}

function flagged(source: object, flag: string): boolean {
  return property(source, flag) === true;
}

interface MeshLike extends Object3D {
  readonly geometry: BufferGeometry;
  material: Material | Material[];
}

function isMeshLike(object: Object3D): object is MeshLike {
  if (!flagged(object, 'isMesh') && !flagged(object, 'isSkinnedMesh')) return false;
  const geometry = property(object, 'geometry');
  return typeof geometry === 'object' && geometry !== null && flagged(geometry, 'isBufferGeometry');
}

function isTextureLike(value: unknown): value is Texture {
  return typeof value === 'object' && value !== null && flagged(value, 'isTexture');
}

function isColorLike(value: unknown): value is Color {
  return typeof value === 'object' && value !== null && flagged(value, 'isColor');
}

function readNumber(source: object, key: string): number | null {
  const value = property(source, key);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readBoolean(source: object, key: string): boolean {
  return property(source, key) === true;
}

/** Instances a mesh submits, so an `InstancedMesh` is one draw and not `count` of them. */
function instanceCountOf(object: MeshLike): number {
  const count = readNumber(object, 'count');
  if (flagged(object, 'isInstancedMesh') && count !== null && count > 0) {
    return Math.floor(count);
  }
  return 1;
}

/** Pixel dimensions of a texture's image, when it has one loaded. */
function textureSizePx(texture: Texture): { width: number; height: number } | null {
  const image: unknown = texture.image;
  if (typeof image !== 'object' || image === null) return null;
  const width = readNumber(image, 'width');
  const height = readNumber(image, 'height');
  if (width === null || height === null || width <= 0 || height <= 0) return null;
  return { width, height };
}

/**
 * Resident bytes for one texture: RGBA8 plus its mip chain.
 *
 * The `4 / 3` is the geometric series for a full mip pyramid. It is an estimate — the
 * driver may pad, and a compressed upload would be smaller — but it is the estimate that
 * errs upward, which is the only direction a budget check may err in.
 */
function textureBytes(texture: Texture): number {
  const size = textureSizePx(texture);
  if (size === null) return 0;
  return Math.ceil(size.width * size.height * 4 * (4 / 3));
}

// ---------------------------------------------------------------------------
// Cost
// ---------------------------------------------------------------------------

export interface ImportCost {
  /** Worst case: every instance of every mesh visible. */
  readonly triangles: number;
  readonly drawCalls: number;
  /** Distinct material objects after conversion and deduplication. */
  readonly materials: number;
  readonly textures: number;
  readonly textureBytes: number;
  /** The longest edge of the largest surviving texture, in pixels. */
  readonly largestTexturePx: number;
}

export const EMPTY_IMPORT_COST: ImportCost = Object.freeze({
  triangles: 0,
  drawCalls: 0,
  materials: 0,
  textures: 0,
  textureBytes: 0,
  largestTexturePx: 0,
});

const ZERO_VEC3: Vec3 = Object.freeze({ x: 0, y: 0, z: 0 });

/** Walk a finished graph and price it. Pure, and works without a WebGL context. */
export function measureImportCost(root: Object3D): ImportCost {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  let triangles = 0;
  let drawCalls = 0;

  root.traverse((object) => {
    if (!isMeshLike(object)) return;
    const slots = Array.isArray(object.material) ? object.material : [object.material];
    const instances = instanceCountOf(object);
    triangles += triangleCount(object.geometry) * instances;
    // One draw per material slot: a geometry with groups is submitted once per group,
    // which is the single most common reason an "optimised" import costs eleven calls.
    drawCalls += Math.max(1, slots.length);
    for (const material of slots) {
      materials.add(material);
      for (const texture of texturesOf(material)) {
        textures.add(texture);
      }
    }
  });

  let bytes = 0;
  let largest = 0;
  for (const texture of textures) {
    bytes += textureBytes(texture);
    const size = textureSizePx(texture);
    if (size !== null) largest = Math.max(largest, size.width, size.height);
  }

  return Object.freeze({
    triangles,
    drawCalls,
    materials: materials.size,
    textures: textures.size,
    textureBytes: bytes,
    largestTexturePx: largest,
  });
}

/** Every map slot Three.js materials use, so nothing is missed when tallying or disposing. */
const TEXTURE_SLOTS = Object.freeze([
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'gradientMap',
  'iridescenceMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'transmissionMap',
  'thicknessMap',
]);

function texturesOf(material: Material): readonly Texture[] {
  const found: Texture[] = [];
  for (const slot of TEXTURE_SLOTS) {
    const value = property(material, slot);
    if (isTextureLike(value)) found.push(value);
  }
  return found;
}

/** A budget line this model broke. Empty means it fits. */
export interface BudgetBreach {
  readonly measure: string;
  readonly value: number;
  readonly limit: number;
}

export function importBudgetBreaches(cost: ImportCost): readonly BudgetBreach[] {
  const breaches: BudgetBreach[] = [];
  const check = (measure: string, value: number, limit: number): void => {
    if (value > limit) breaches.push(Object.freeze({ measure, value, limit }));
  };
  check('triangles', cost.triangles, EDITOR_IMPORT_BUDGET.maxTriangles);
  check('draw calls', cost.drawCalls, EDITOR_IMPORT_BUDGET.maxDrawCalls);
  check('materials', cost.materials, EDITOR_IMPORT_BUDGET.maxMaterials);
  check('texture bytes', cost.textureBytes, EDITOR_IMPORT_BUDGET.maxTextureBytes);
  return Object.freeze(breaches);
}

export function describeImportCost(cost: ImportCost): string {
  const megabytes = (cost.textureBytes / (1024 * 1024)).toFixed(2);
  return (
    `${String(cost.triangles)} tris, ${String(cost.drawCalls)} draws, ` +
    `${String(cost.materials)} materials, ${String(cost.textures)} textures (${megabytes} MB)`
  );
}

// ---------------------------------------------------------------------------
// The session-wide material ledger
// ---------------------------------------------------------------------------

/**
 * How many materials every imported model in this session is holding, together.
 *
 * Separate from the engine's keyed registry and deliberately so: that registry's twenty
 * are the game's own shaders and its cap is a hard stop that throws. This one is author-
 * time content, it is a soft ceiling, and the honest thing to do with it is show the
 * number in the overlay and let the person placing the models decide.
 */
export interface ImportedMaterialLedger {
  /** Records `count` materials against `key`, replacing any previous entry for it. */
  record(key: string, count: number): void;
  release(key: string): void;
  readonly total: number;
  readonly limit: number;
  readonly overBudget: boolean;
  /** `"14 / 24"` — what the F3 row prints. */
  describe(): string;
}

export function createImportedMaterialLedger(
  limit: number = EDITOR_IMPORT_BUDGET.maxSessionMaterials,
): ImportedMaterialLedger {
  const counts = new Map<string, number>();
  const total = (): number => {
    let sum = 0;
    for (const count of counts.values()) sum += count;
    return sum;
  };

  return {
    record(key, count): void {
      counts.set(key, Math.max(0, Math.floor(count)));
    },
    release(key): void {
      counts.delete(key);
    },
    get total(): number {
      return total();
    },
    get limit(): number {
      return limit;
    },
    get overBudget(): boolean {
      return total() > limit;
    },
    describe(): string {
      return `${String(total())} / ${String(limit)}`;
    },
  };
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/**
 * The subset of a material GrandFun's look actually uses.
 *
 * Everything not on this list — normal, roughness, metalness, AO, environment,
 * displacement, clearcoat, sheen, transmission — is dropped rather than approximated.
 * Approximating them is how a flat-shaded city acquires one prop that looks like it came
 * from a different game.
 */
interface FlatMaterialSpec {
  readonly colourHex: number;
  readonly map: Texture | null;
  readonly alphaMap: Texture | null;
  readonly vertexColors: boolean;
  readonly transparent: boolean;
  readonly opacity: number;
  readonly alphaTest: number;
  readonly side: Side;
}

/** Three's `side` is a closed set of three numbers; anything else is `FrontSide`. */
function readSide(material: Material): Side {
  const value = readNumber(material, 'side');
  if (value === BackSide) return BackSide;
  if (value === DoubleSide) return DoubleSide;
  return FrontSide;
}

function readFlatSpec(material: Material): FlatMaterialSpec {
  const colour = property(material, 'color');
  const map = property(material, 'map');
  const alphaMap = property(material, 'alphaMap');
  const opacity = readNumber(material, 'opacity');
  const alphaTest = readNumber(material, 'alphaTest');

  return {
    // White, not black, when a material carries no colour: multiplying a colour map by
    // black produces an invisible mesh, and "my model imported completely black" is
    // indistinguishable from "my model did not import".
    colourHex: isColorLike(colour) ? colour.getHex() : 0xffffff,
    map: isTextureLike(map) ? map : null,
    alphaMap: isTextureLike(alphaMap) ? alphaMap : null,
    vertexColors: readBoolean(material, 'vertexColors'),
    transparent: readBoolean(material, 'transparent'),
    opacity: opacity ?? 1,
    alphaTest: alphaTest ?? 0,
    side: readSide(material),
  };
}

/** Two specs that produce the same pixels share one material, and therefore one program. */
function specKey(spec: FlatMaterialSpec): string {
  return [
    spec.colourHex,
    spec.map === null ? '-' : spec.map.uuid,
    spec.alphaMap === null ? '-' : spec.alphaMap.uuid,
    spec.vertexColors ? 'v' : '-',
    spec.transparent ? 't' : '-',
    spec.opacity,
    spec.alphaTest,
    spec.side,
  ].join('|');
}

function buildFlatMaterial(spec: FlatMaterialSpec, name: string): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    color: new Color(spec.colourHex),
    // The look, and the reason imported geometry never needs averaged normals: a merged
    // buffer that carries none is smaller, and the facets are what make it read as
    // GrandFun rather than as a stray asset-store download.
    flatShading: true,
    vertexColors: spec.vertexColors,
    transparent: spec.transparent,
    opacity: spec.opacity,
    alphaTest: spec.alphaTest,
  });
  material.name = name;
  material.side = spec.side;
  if (spec.map !== null) {
    // Colour maps are authored in sRGB. GLTFLoader sets this; FBX and OBJ frequently do
    // not, and a linear-sampled albedo reads as washed out rather than as a bug.
    spec.map.colorSpace = SRGBColorSpace;
    material.map = spec.map;
  }
  if (spec.alphaMap !== null) {
    material.alphaMap = spec.alphaMap;
  }
  return material;
}

export interface ModelBounds {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly size: Vec3;
  /** Centre of the box. Local ENU metres, `+y` up. */
  readonly centre: Vec3;
}

const ZERO_BOUNDS: ModelBounds = Object.freeze({
  min: Object.freeze({ x: 0, y: 0, z: 0 }),
  max: Object.freeze({ x: 0, y: 0, z: 0 }),
  size: Object.freeze({ x: 0, y: 0, z: 0 }),
  centre: Object.freeze({ x: 0, y: 0, z: 0 }),
});

function freeze3(source: Vector3): Vec3 {
  return Object.freeze({ x: source.x, y: source.y, z: source.z });
}

/**
 * The model's world-space bounding box.
 *
 * `Box3.setFromObject` is pure arithmetic over the vertex buffers — no WebGL context, no
 * renderer — which is what lets the whole import path be measured in a headless test.
 */
export function measureBounds(root: Object3D): ModelBounds {
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(root);
  if (box.isEmpty()) {
    return ZERO_BOUNDS;
  }
  const size = new Vector3();
  const centre = new Vector3();
  box.getSize(size);
  box.getCenter(centre);
  return Object.freeze({
    min: freeze3(box.min),
    max: freeze3(box.max),
    size: freeze3(size),
    centre: freeze3(centre),
  });
}

/**
 * FBX measures in whatever unit the DCC had open and records how many centimetres one of
 * its units is. Metres are the runtime's unit, so a file unit is `UnitScaleFactor / 100`
 * metres: Blender and Maya both write `1` with centimetre coordinates, which is exactly the
 * "arrives a hundred times too big" case.
 */
const FBX_CENTIMETRES_PER_METRE = 100;

/**
 * The range a model's largest dimension can plausibly fall in, in metres.
 *
 * A doorknob is not smaller than 2 cm and Salesforce Tower is 326 m, so anything outside
 * this was almost certainly authored in another unit. Outside the range the importer
 * *reports* rather than corrects: no size heuristic can tell a 2 m character exported in
 * centimetres from a 200 m tower exported in metres, and silently shrinking the tower is a
 * worse failure than naming the suspicion.
 */
export const PLAUSIBLE_MODEL_SIZE_M = Object.freeze({ min: 0.02, max: 400 });

/**
 * Trim a scale or a length to something readable: `0.01`, not `0.009999999999999998`.
 *
 * Unit factors are ratios of decimal constants, so they land on long binary tails that make
 * a warning look like a rounding bug rather than a unit mismatch.
 */
function formatScale(value: number): string {
  return String(Number(value.toPrecision(4)));
}

/**
 * Metres per file unit, as declared by the file itself. `1` when it declared nothing.
 *
 * `FBXLoader` parses `GlobalSettings.UnitScaleFactor` and parks it in `userData` without
 * applying it — deliberately, since applying it would break animation tracks authored in
 * file units — so this is the one place the conversion actually happens. glTF is specified
 * in metres and OBJ carries no unit at all, so both correctly report `1`.
 *
 * Note this is metadata, not a guess: it is what the exporter wrote down.
 */
export function declaredUnitScale(root: Object3D): number {
  const declared = property(root.userData, 'unitScaleFactor');
  if (typeof declared !== 'number' || !Number.isFinite(declared) || declared <= 0) return 1;
  return declared / FBX_CENTIMETRES_PER_METRE;
}

export interface NormaliseOptions {
  /**
   * Metres per file unit. Overrides whatever the file declared; `1` imports as authored.
   *
   * Left out, {@link declaredUnitScale} decides. This is the escape hatch for the pack
   * whose exporter lied, and it is why the applied scale is reported back rather than
   * folded away invisibly.
   */
  readonly unitScale?: number;
  /**
   * Move the model so its footprint centre is over the origin and its lowest point is at
   * `y = 0`, and report the offset applied.
   *
   * On by default. Exporters disagree about where a model's origin belongs — Blender puts
   * it wherever the artist left the 3D cursor, and an FBX out of Max routinely has it a
   * hundred units below the mesh — so a placement that trusts the authored origin buries
   * half the models it places and floats the other half. Grounding once here is cheaper
   * and more predictable than asking every caller to raycast the terrain twice.
   */
  readonly ground?: boolean;
  /**
   * How an oversized texture is brought under the 1K ceiling.
   *
   * Defaults to {@link createCanvasTextureResizer} — the map is downscaled and kept.
   * Textures are the reason someone drops an FBX in rather than modelling in the editor, so
   * a model that arrives grey because its diffuse was 2048 px is the feature failing at its
   * stated purpose, and "re-export at 1K" is a fix in a tool the author may not still have
   * open. The synchronous readback is a one-off import-time cost on the author's own
   * machine; it never touches the frame budget, which is what the 1K rule protects.
   *
   * Pass `null` to drop oversized maps instead. Either way the warning names the material
   * and the size it arrived at, because a 4K map that was quietly halved twice is worth
   * knowing about even when it worked.
   */
  readonly resizeTexture?: TextureResizer | null;
}

/** Resizes in place, returning whether it succeeded. */
export type TextureResizer = (texture: Texture, maxSizePx: number) => boolean;

export interface NormaliseResult {
  readonly cost: ImportCost;
  readonly bounds: ModelBounds;
  /** Metres per file unit that was applied. `1` when the model imported as authored. */
  readonly unitScale: number;
  /** How far the model was moved to ground it. Zero when `ground` is off. */
  readonly groundOffset: Vec3;
  /**
   * Every texture reference the file asked for, exactly as it wrote them.
   *
   * Includes references whose image never loaded, which is precisely the set
   * `resolveTextureReferences` in `model-source.ts` turns into a reassignment offer.
   */
  readonly referencedTextures: readonly string[];
  /** Human-readable, ordered, and meant to be shown — not logged and forgotten. */
  readonly warnings: readonly string[];
}

/**
 * Convert a freshly loaded graph into something GrandFun can draw, in place.
 *
 * Exported separately from {@link createModelImporter} because it is the half worth
 * testing: it takes a scene graph and returns a report, so a hand-built `Group` of
 * `MeshStandardMaterial`s exercises the whole conversion without a file, a loader or a
 * GPU.
 */
export function normaliseImportedModel(
  root: Object3D,
  options: NormaliseOptions = {},
): NormaliseResult {
  const ground = options.ground ?? true;
  const texturePolicy = resolveTexturePolicy(options.resizeTexture);
  const warnings: string[] = [];
  const references = new Set<string>();

  const originalTextures = new Set<Texture>();
  const originalMaterials = new Set<Material>();
  const converted = new Map<string, MeshLambertMaterial>();

  root.traverse((object) => {
    if (!isMeshLike(object)) return;
    const slots = Array.isArray(object.material) ? object.material : [object.material];
    const replacements: Material[] = [];

    for (const material of slots) {
      originalMaterials.add(material);
      for (const texture of texturesOf(material)) {
        originalTextures.add(texture);
        const source = textureSourcePath(texture);
        if (source !== null) references.add(source);
      }

      if (
        flagged(material, 'isMeshStandardMaterial') ||
        flagged(material, 'isMeshPhysicalMaterial')
      ) {
        warnings.push(
          `"${material.name || 'unnamed'}" was a physically-based material; ` +
            `converted to flat lit and its normal/roughness/metalness/AO/environment maps dropped.`,
        );
      }

      const spec = readFlatSpec(material);
      const checked = checkTexture(spec.map, material.name, texturePolicy, warnings);
      const checkedAlpha = checkTexture(spec.alphaMap, material.name, texturePolicy, warnings);
      const finalSpec: FlatMaterialSpec = { ...spec, map: checked, alphaMap: checkedAlpha };

      const key = specKey(finalSpec);
      const existing = converted.get(key);
      if (existing !== undefined) {
        replacements.push(existing);
        continue;
      }
      const built = buildFlatMaterial(finalSpec, material.name || 'imported');
      converted.set(key, built);
      replacements.push(built);
    }

    // A mesh with an empty material array draws nothing and needs no replacement.
    const first = replacements[0];
    if (first !== undefined) {
      object.material = Array.isArray(object.material) ? replacements : first;
    }
  });

  // The originals are ours to free the moment nothing points at them. Textures are the
  // exception worth care: a colour map that survived conversion is still referenced, so
  // only the difference is disposed. Getting this backwards leaks a mip pyramid per
  // import, against a heap-growth budget of ~0 MB/min.
  const retained = new Set<Texture>();
  for (const material of converted.values()) {
    for (const texture of texturesOf(material)) retained.add(texture);
  }
  for (const material of originalMaterials) {
    if (!isConvertedMaterial(material, converted)) material.dispose();
  }
  for (const texture of originalTextures) {
    if (!retained.has(texture)) texture.dispose();
  }

  // Units before bounds: grounding a model that is still a hundred times too big grounds
  // it at the wrong height, and every number downstream — bounds, snapping, the placement
  // offset — is measured off the scaled graph.
  const requested = options.unitScale;
  if (requested !== undefined && (!Number.isFinite(requested) || requested <= 0)) {
    throw new RangeError(
      `unitScale must be a positive finite number, received ${String(requested)}`,
    );
  }
  const unitScale = requested ?? declaredUnitScale(root);
  if (unitScale !== 1) {
    root.scale.multiplyScalar(unitScale);
    if (requested === undefined) {
      warnings.push(
        `Scaled by ${formatScale(unitScale)} — the file declared its own unit rather than metres.`,
      );
    }
  }

  const measured = measureBounds(root);
  let groundOffset: Vec3 = ZERO_VEC3;
  let bounds = measured;
  if (ground && measured.size.x + measured.size.y + measured.size.z > 0) {
    const offset = Object.freeze({
      x: -measured.centre.x,
      y: -measured.min.y,
      z: -measured.centre.z,
    });
    root.position.set(
      root.position.x + offset.x,
      root.position.y + offset.y,
      root.position.z + offset.z,
    );
    groundOffset = offset;
    bounds = measureBounds(root);
  }

  const largest = Math.max(bounds.size.x, bounds.size.y, bounds.size.z);
  if (
    largest > 0 &&
    (largest < PLAUSIBLE_MODEL_SIZE_M.min || largest > PLAUSIBLE_MODEL_SIZE_M.max)
  ) {
    warnings.push(
      `Largest dimension is ${formatScale(largest)} m, outside the plausible ` +
        `${String(PLAUSIBLE_MODEL_SIZE_M.min)}–${String(PLAUSIBLE_MODEL_SIZE_M.max)} m range. ` +
        `The file's units are probably not metres — re-import with an explicit unitScale.`,
    );
  }

  const cost = measureImportCost(root);
  for (const breach of importBudgetBreaches(cost)) {
    warnings.push(
      `Over the editor import budget: ${breach.measure} ${String(breach.value)} > ${String(breach.limit)}.`,
    );
  }

  return Object.freeze({
    cost,
    bounds,
    unitScale,
    groundOffset,
    referencedTextures: Object.freeze([...references].sort()),
    warnings: Object.freeze(warnings),
  });
}

function isConvertedMaterial(
  material: Material,
  converted: ReadonlyMap<string, MeshLambertMaterial>,
): boolean {
  for (const built of converted.values()) {
    if (built === material) return true;
  }
  return false;
}

/**
 * Enforce the 1K ceiling on one map.
 *
 * Returns the texture to keep, or `null` when it had to go. Downscaling is tried first so
 * the model keeps its skin; dropping is the fallback. Either outcome warns, because a
 * silently-kept 4K map is 89 MB of VRAM nobody asked about and a silently-halved one is a
 * detail worth seeing before it ships.
 */
function checkTexture(
  texture: Texture | null,
  materialName: string,
  policy: TexturePolicy,
  warnings: string[],
): Texture | null {
  if (texture === null) return null;
  const size = textureSizePx(texture);
  if (size === null) return texture;
  const longest = Math.max(size.width, size.height);
  if (longest <= EDITOR_IMPORT_BUDGET.maxTextureSizePx) return texture;

  const label = `${materialName || 'unnamed'} (${String(size.width)}×${String(size.height)})`;
  const ceiling = String(EDITOR_IMPORT_BUDGET.maxTextureSizePx);
  if (policy.resize !== null && policy.resize(texture, EDITOR_IMPORT_BUDGET.maxTextureSizePx)) {
    warnings.push(
      `Downscaled ${label} to ${ceiling} px — GrandFun does not ship textures above 1K.`,
    );
    return texture;
  }
  warnings.push(
    `Dropped the texture on ${label}: above the ${ceiling} px ceiling. ${policy.dropAdvice}`,
  );
  texture.dispose();
  return null;
}

interface TexturePolicy {
  readonly resize: TextureResizer | null;
  /** Appended to the drop warning, so it says *why* the pixels are gone. */
  readonly dropAdvice: string;
}

/**
 * Downscale by default; drop only when asked to, or when there is nothing to draw on.
 *
 * The no-canvas branch is not hypothetical — vitest runs `environment: 'node'`, and the
 * whole import path is meant to be exercisable there. Degrading to the drop path keeps a
 * headless caller working, and the distinct advice line stops it reading as an unfixable
 * problem with the file.
 */
function resolveTexturePolicy(requested: TextureResizer | null | undefined): TexturePolicy {
  if (requested === null) {
    return { resize: null, dropAdvice: 'Re-export it at 1K.' };
  }
  if (requested !== undefined) {
    return { resize: requested, dropAdvice: 'Re-export it at 1K.' };
  }
  if (!canDrawToCanvas()) {
    return {
      resize: null,
      dropAdvice: 'This environment has no canvas to downscale with. Re-export it at 1K.',
    };
  }
  return { resize: createCanvasTextureResizer(), dropAdvice: 'Re-export it at 1K.' };
}

/**
 * What the file called this texture.
 *
 * `Texture.userData.path` is not a thing three sets, so this reads the two places a
 * loader actually leaves a name: the texture's own `name` (GLTFLoader, from the glTF
 * image name) and its image element's `src` (FBX and OBJ, which resolve against a URL).
 */
function textureSourcePath(texture: Texture): string | null {
  const image: unknown = texture.image;
  if (typeof image === 'object' && image !== null) {
    const source = property(image, 'src');
    if (typeof source === 'string' && source.length > 0) return source;
  }
  return texture.name.length > 0 ? texture.name : null;
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export interface ModelLoadRequest {
  readonly format: ModelFormat;
  readonly url: string;
  /** The `.mtl` URL for an OBJ that shipped one. Ignored by every other format. */
  readonly materialLibraryUrl: string | null;
}

/**
 * The port the importer loads through.
 *
 * One method rather than one per format, so a test fake is a single arrow function and
 * the format switch stays in exactly one place — {@link createLazyModelLoaderPort}.
 */
export interface ModelLoaderPort {
  load(request: ModelLoadRequest): Promise<Object3D>;
}

/**
 * The chunks the lazy port pulls in, for the report and the overlay to name.
 *
 * `three/examples/jsm/loaders/...` rather than the `three/addons/...` alias: both resolve
 * through three's `exports` map to the same files, but only the `examples/jsm` form has
 * matching declarations in `@types/three`, and the alias typechecks as `any`.
 *
 * The specifiers are repeated in {@link createLazyModelLoaderPort} rather than read from
 * here, and that duplication is the point: a bundler can only split on a *literal*
 * `import()` argument, and `import(MODEL_LOADER_MODULES.fbx)` would defeat the split and
 * pull all four loaders into whichever chunk this file lands in — the entire thing the
 * laziness exists to prevent.
 */
export const MODEL_LOADER_MODULES = Object.freeze({
  gltf: 'three/examples/jsm/loaders/GLTFLoader.js',
  fbx: 'three/examples/jsm/loaders/FBXLoader.js',
  obj: 'three/examples/jsm/loaders/OBJLoader.js',
  mtl: 'three/examples/jsm/loaders/MTLLoader.js',
});

/** The production port: one dynamic `import()` per format, on first use. */
export function createLazyModelLoaderPort(): ModelLoaderPort {
  return {
    async load(request): Promise<Object3D> {
      switch (request.format) {
        case 'glb':
        case 'gltf': {
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const gltf = await new GLTFLoader().loadAsync(request.url);
          return gltf.scene;
        }
        case 'fbx': {
          const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
          return await new FBXLoader().loadAsync(request.url);
        }
        case 'obj': {
          const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
          const loader = new OBJLoader();
          if (request.materialLibraryUrl !== null) {
            const { MTLLoader } = await import('three/examples/jsm/loaders/MTLLoader.js');
            const materials = await new MTLLoader().loadAsync(request.materialLibraryUrl);
            // `preload` is what turns the parsed `.mtl` into Three.js materials; without
            // it `setMaterials` binds an empty table and every face imports white.
            materials.preload();
            loader.setMaterials(materials);
          }
          return await loader.loadAsync(request.url);
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The importer
// ---------------------------------------------------------------------------

export interface ImportedModel {
  /** Normalised, grounded and ready to be added to a scene. */
  readonly object: Object3D;
  readonly cost: ImportCost;
  readonly bounds: ModelBounds;
  /** Metres per file unit that was applied. `1` when the model imported as authored. */
  readonly unitScale: number;
  readonly groundOffset: Vec3;
  readonly referencedTextures: readonly string[];
  readonly warnings: readonly string[];
  /** True when the model broke a line of {@link EDITOR_IMPORT_BUDGET}. */
  readonly overBudget: boolean;
  readonly breaches: readonly BudgetBreach[];
  /** Frees every geometry, material and texture the model owns. Idempotent. */
  dispose(): void;
}

export interface ModelImporter {
  load(request: ModelLoadRequest, options?: NormaliseOptions): Promise<ImportedModel>;
}

export function createModelImporter(loaders: ModelLoaderPort): ModelImporter {
  return {
    async load(request, options): Promise<ImportedModel> {
      let root: Object3D;
      try {
        root = await loaders.load(request);
      } catch (error) {
        throw new Error(`Could not load ${request.url}: ${String(error)}`, { cause: error });
      }
      const result = normaliseImportedModel(root, options ?? {});
      const breaches = importBudgetBreaches(result.cost);
      let disposed = false;

      return Object.freeze({
        object: root,
        cost: result.cost,
        bounds: result.bounds,
        unitScale: result.unitScale,
        groundOffset: result.groundOffset,
        referencedTextures: result.referencedTextures,
        warnings: result.warnings,
        overBudget: breaches.length > 0,
        breaches,
        dispose(): void {
          if (disposed) return;
          disposed = true;
          disposeModel(root);
        },
      });
    },
  };
}

/**
 * Release everything a loaded graph holds on the GPU.
 *
 * Three.js frees nothing on garbage collection — a dropped `Mesh` leaves its vertex
 * buffers, its programs and its textures resident until something calls `dispose` — and
 * the editor creates and discards models continuously while someone is choosing one. This
 * is what keeps that loop inside the ~0 MB/min heap-growth budget.
 */
export function disposeModel(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();

  root.traverse((object) => {
    if (!isMeshLike(object)) return;
    geometries.add(object.geometry);
    const slots = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of slots) materials.add(material);
  });

  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const texture of texturesOf(material)) texture.dispose();
    material.dispose();
  }
  root.removeFromParent();
}

/**
 * The downscaler {@link NormaliseOptions.resizeTexture} uses unless told otherwise.
 *
 * Returns a function that redraws an oversized image at the ceiling and swaps it in.
 * `OffscreenCanvas` where it exists — it does not touch the document and does not force a
 * layout — falling back to a detached `<canvas>`. Returns `false` on any environment or
 * image it cannot handle, which is the signal for the caller to drop the map instead.
 */
export function createCanvasTextureResizer(): TextureResizer {
  return (texture, maxSizePx): boolean => {
    const image: unknown = texture.image;
    if (typeof image !== 'object' || image === null) return false;
    const width = readNumber(image, 'width');
    const height = readNumber(image, 'height');
    if (width === null || height === null || width <= 0 || height <= 0) return false;

    const scale = maxSizePx / Math.max(width, height);
    const targetWidth = Math.max(1, Math.floor(width * scale));
    const targetHeight = Math.max(1, Math.floor(height * scale));

    const surface = createDrawingSurface(targetWidth, targetHeight);
    if (surface === null) return false;

    try {
      // `drawImage` accepts every source three ever puts in `Texture.image`
      // (HTMLImageElement, ImageBitmap, HTMLCanvasElement); anything else throws, which
      // the catch turns into "drop the map" rather than into a failed import.
      surface.context.drawImage(asCanvasSource(image), 0, 0, targetWidth, targetHeight);
    } catch {
      return false;
    }
    // Carried across the swap explicitly. A base colour map that comes back linear is the
    // washed-out import, and now that downscaling is the default it would be the common
    // case rather than an opt-in one — worth restating even where three happens to leave
    // the field alone.
    const colorSpace = texture.colorSpace;
    texture.image = surface.canvas;
    texture.colorSpace = colorSpace;
    texture.needsUpdate = true;
    return true;
  };
}

/** Whether {@link createCanvasTextureResizer} has anything to draw on in this environment. */
function canDrawToCanvas(): boolean {
  return typeof OffscreenCanvas === 'function' || typeof document !== 'undefined';
}

interface DrawingSurface {
  readonly canvas: OffscreenCanvas | HTMLCanvasElement;
  readonly context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
}

function createDrawingSurface(width: number, height: number): DrawingSurface | null {
  // `OffscreenCanvas` first: it touches no document and forces no layout.
  if (typeof OffscreenCanvas === 'function') {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    return context === null ? null : { canvas, context };
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  return context === null ? null : { canvas, context };
}

/**
 * `Texture.image` is untyped by construction — three stores whatever the loader produced —
 * so the source is narrowed at the one place it is drawn rather than trusted everywhere.
 */
function asCanvasSource(image: object): CanvasImageSource {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) return image;
  if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) return image;
  if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) return image;
  throw new TypeError('Texture image is not a drawable source.');
}
