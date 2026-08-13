/**
 * The drop folder, as the palette sees it.
 *
 * The whole import workflow is "copy a file into `content/models/`". There is no upload
 * form and there should not be one — the operating system already does that job, and an
 * upload endpoint would put a write path for arbitrary binaries on a dev server with no
 * authentication. So the browser's half of the workflow is exactly this: read the listing
 * the dev server produces, and turn it into something a panel can render.
 *
 * `scripts/dev-server.ts` (`serveModels`) is the producer. It is Node code and this is
 * browser code, so the wire shape is restated here rather than imported — pulling
 * `scripts/` into the editor's module graph to share four interfaces would make Node
 * tooling a build dependency of the game. The two definitions are small, and
 * {@link isDropFolderListing} is what catches them drifting apart: a listing that no
 * longer matches fails loudly at the fetch instead of rendering as an empty palette.
 *
 * Nothing here touches the network directly. The `fetch` port is injected, which is what
 * lets the tests exercise the validator, the grouping and the missing-texture arithmetic
 * without a server.
 */

import type { ModelId } from '@grandfun/shared';
import { isModelId } from '@grandfun/shared';

/**
 * The dev server's routes. Restated from `scripts/dev-server.ts`'s `DEV_SERVER_ROUTES`
 * for the reason above; they are two constants that must agree, not a shared module.
 */
export const MODEL_DROP_ROUTES = Object.freeze({
  /** The catalogue. */
  index: '/api/models',
  /** The files themselves. Separate route because one is JSON and the other is bytes. */
  content: '/content/models/',
});

/** What the dev server will hand back as an importable model. */
export const MODEL_FORMATS = Object.freeze(['glb', 'gltf', 'fbx', 'obj'] as const);

export type ModelFormat = (typeof MODEL_FORMATS)[number];

export function isModelFormat(value: unknown): value is ModelFormat {
  return typeof value === 'string' && (MODEL_FORMATS as readonly string[]).includes(value);
}

/** One importable file in the drop folder, exactly as `serveModels` reports it. */
export interface DropFolderModel {
  /** Slash-separated, relative to `content/models/`. Also the URL suffix. */
  readonly path: string;
  /** Filename without its extension. What the palette shows. */
  readonly name: string;
  /** The extension without its dot. Not narrowed: the server may report one we cannot load. */
  readonly format: string;
  readonly bytes: number;
  /** Image files the server found in the same directory. */
  readonly textures: readonly string[];
  /** The companion `.mtl`, for an OBJ that has one. */
  readonly materialLibrary: string | null;
}

/** The `/api/models` response body. */
export interface DropFolderListing {
  readonly models: readonly DropFolderModel[];
  /** Every image anywhere in the folder, so a missing map can be reassigned by hand. */
  readonly textures: readonly string[];
  /** True when the server's walk hit its entry cap and stopped. */
  readonly truncated: boolean;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/**
 * A drop-folder path is a relative, slash-separated path and nothing else.
 *
 * The path is interpolated into a URL and handed to a loader, so the shapes rejected here
 * are the ones that would make it mean something other than "a file under
 * `content/models/`": an absolute path, a scheme, a protocol-relative reference, or a
 * `..` segment climbing out of the folder.
 */
function isDropFolderPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.startsWith('/') || value.startsWith('\\')) return false;
  if (value.includes('\\') || value.includes('\0')) return false;
  if (value.includes('://') || value.startsWith('//')) return false;
  return value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

export function isDropFolderModel(value: unknown): value is DropFolderModel {
  if (!isRecord(value)) return false;
  if (!isDropFolderPath(value['path'])) return false;
  if (typeof value['name'] !== 'string' || value['name'].length === 0) return false;
  if (typeof value['format'] !== 'string' || value['format'].length === 0) return false;
  const bytes = value['bytes'];
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return false;
  const textures = value['textures'];
  if (!isStringArray(textures) || !textures.every(isDropFolderPath)) return false;
  const library = value['materialLibrary'];
  if (library !== null && !isDropFolderPath(library)) return false;
  return true;
}

export function isDropFolderListing(value: unknown): value is DropFolderListing {
  if (!isRecord(value)) return false;
  const models = value['models'];
  if (!Array.isArray(models) || !models.every(isDropFolderModel)) return false;
  const textures = value['textures'];
  if (!isStringArray(textures) || !textures.every(isDropFolderPath)) return false;
  return typeof value['truncated'] === 'boolean';
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const SCHEME_PREFIX = /^[A-Za-z][A-Za-z0-9+.-]*:/;

/** The folder a drop-folder path sits in. `''` for a file at the root of the folder. */
export function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

/** The filename part of a drop-folder path, or of a reference an exporter wrote. */
export function basenameOf(reference: string): string {
  const normalised = reference.replace(/\\/g, '/');
  const slash = normalised.lastIndexOf('/');
  return slash === -1 ? normalised : normalised.slice(slash + 1);
}

/**
 * Resolve a texture reference found *inside* a model against the folder the model sits in.
 *
 * Returns `null` for a reference that cannot name a file in the drop folder at all — an
 * absolute disk path, a URL, a `data:` URI. Those are not "missing"; they are references
 * that were never going to resolve, and the caller reports them differently.
 */
export function resolveDropFolderReference(folder: string, reference: string): string | null {
  const normalised = reference.replace(/\\/g, '/').trim();
  if (normalised.length === 0) return null;
  if (normalised.startsWith('/')) return null;
  // Anything with a scheme: `http:`, `data:`, and — because a single-letter scheme is
  // indistinguishable from one — the `C:` drive prefix an FBX out of 3ds Max routinely
  // carries. None of the three can name a file inside the drop folder.
  if (SCHEME_PREFIX.test(normalised)) return null;

  const segments = folder === '' ? [] : folder.split('/');
  for (const segment of normalised.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return null;
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments.length === 0 ? null : segments.join('/');
}

/**
 * The URL for a file in the drop folder.
 *
 * Each segment is encoded separately: a model called `café façade.glb` has to survive the
 * round trip, and encoding the whole path would turn its separators into `%2F`.
 */
export function modelFileUrl(
  path: string,
  contentBase: string = MODEL_DROP_ROUTES.content,
): string {
  return contentBase + path.split('/').map(encodeURIComponent).join('/');
}

// ---------------------------------------------------------------------------
// Model identity
// ---------------------------------------------------------------------------

/** `mdl_[a-z0-9]{4,32}` — see `isModelId` in `@grandfun/shared`. */
const MODEL_ID_MAX_SLUG = 32;
const MODEL_ID_MIN_SLUG = 4;
/** Long enough that two paths in one folder do not collide; short enough to leave room. */
const MODEL_ID_HASH_CHARS = 8;

/** FNV-1a, 32-bit. Chosen for being four lines rather than for being cryptographic. */
function pathHash(path: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < path.length; index += 1) {
    hash ^= path.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(MODEL_ID_HASH_CHARS, '0').slice(-MODEL_ID_HASH_CHARS);
}

/**
 * The `ModelId` a dropped file is placed as.
 *
 * **This must be stable across reloads and across re-bakes**, because it is written into
 * an `AddDelta` and the delta outlives the session that made it. So it is a pure function
 * of the path and nothing else — not of listing order, not of a counter, not of the clock.
 *
 * The full path feeds the slug, not just the filename: `props/tree.glb` and
 * `trees/tree.glb` are two different models and must not both become `mdl_tree`. Where the
 * slug will not fit in the 32 characters `ModelId` allows, the tail is replaced by a hash
 * of the whole path, which keeps the id readable at the front and unique at the back.
 */
export function dropFolderModelId(path: string): ModelId {
  const withoutExtension = path.replace(/\.[^./]+$/, '');
  const slug = withoutExtension.toLowerCase().replace(/[^a-z0-9]/g, '');

  let body: string;
  if (slug.length > MODEL_ID_MAX_SLUG) {
    body = slug.slice(0, MODEL_ID_MAX_SLUG - MODEL_ID_HASH_CHARS) + pathHash(path);
  } else if (slug.length < MODEL_ID_MIN_SLUG) {
    // A path of pure punctuation still has to yield a legal id, and the hash is the only
    // material left to build one from.
    body = (slug + pathHash(path)).slice(0, MODEL_ID_MAX_SLUG);
  } else {
    body = slug;
  }

  const candidate = `mdl_${body}`;
  if (!isModelId(candidate)) {
    // Unreachable by construction; thrown rather than coerced so a future change to
    // `MODEL_ID_PATTERN` in `@grandfun/shared` surfaces here instead of minting a delta
    // that its own validator rejects.
    throw new RangeError(`Could not derive a ModelId from ${JSON.stringify(path)}.`);
  }
  return candidate;
}

// ---------------------------------------------------------------------------
// The catalogue
// ---------------------------------------------------------------------------

/** One model the palette can actually offer, with everything the panel needs to draw it. */
export interface ModelCatalogueEntry {
  readonly model: DropFolderModel;
  readonly format: ModelFormat;
  /** Stable across reloads — see {@link dropFolderModelId}. */
  readonly modelId: ModelId;
  /** Folder the file sits in, `''` at the root. The palette groups on this. */
  readonly folder: string;
  readonly url: string;
  /** The `.mtl` URL for an OBJ that shipped one, `null` otherwise. */
  readonly materialLibraryUrl: string | null;
  /**
   * Textures this model's row claims that the listing does not contain.
   *
   * Normally empty: the server derives a model's `textures` from the files beside it, so
   * the two agree by construction. A non-empty list means the listing is internally
   * inconsistent — usually a file deleted between the walk and the read — and the palette
   * should say so rather than let the loader fail later with a 404.
   */
  readonly missingTextures: readonly string[];
}

/** A folder in the drop folder, and what is in it. */
export interface ModelCatalogueFolder {
  readonly folder: string;
  readonly entries: readonly ModelCatalogueEntry[];
}

export interface ModelCatalogue {
  readonly entries: readonly ModelCatalogueEntry[];
  /** Sorted by folder name, root first. */
  readonly folders: readonly ModelCatalogueFolder[];
  readonly byFormat: ReadonlyMap<ModelFormat, readonly ModelCatalogueEntry[]>;
  /** Every image in the drop folder, for reassigning a map by hand. */
  readonly textures: readonly string[];
  /**
   * Models the server listed that this build cannot load.
   *
   * Reported rather than dropped. A `.blend` sitting in the folder is the single most
   * likely reason a user's model "did not show up", and a palette that silently omits it
   * gives them nothing to act on.
   */
  readonly unsupported: readonly DropFolderModel[];
  /** True when the server's walk hit its cap. See {@link truncationNotice}. */
  readonly truncated: boolean;
}

/**
 * The sentence to show when a listing was capped.
 *
 * Separate from the flag on purpose: a truncated listing that renders like a complete one
 * reads as "that is all of them", and the user goes looking for a model that the palette
 * decided not to mention.
 */
export function truncationNotice(catalogue: ModelCatalogue): string | null {
  if (!catalogue.truncated) return null;
  return (
    `Showing the first ${String(catalogue.entries.length)} models — the drop folder has more ` +
    `than the dev server will walk. Move some out of content/models/ to see the rest.`
  );
}

const EMPTY_ENTRIES: readonly ModelCatalogueEntry[] = Object.freeze([]);
const EMPTY_STRINGS: readonly string[] = Object.freeze([]);

/** Build the client-side view of a listing. Pure — the fetch happens elsewhere. */
export function buildModelCatalogue(listing: DropFolderListing): ModelCatalogue {
  const available = new Set(listing.textures);
  const entries: ModelCatalogueEntry[] = [];
  const unsupported: DropFolderModel[] = [];

  for (const model of listing.models) {
    if (!isModelFormat(model.format)) {
      unsupported.push(model);
      continue;
    }
    entries.push({
      model,
      format: model.format,
      modelId: dropFolderModelId(model.path),
      folder: folderOf(model.path),
      url: modelFileUrl(model.path),
      materialLibraryUrl:
        model.materialLibrary === null ? null : modelFileUrl(model.materialLibrary),
      missingTextures: Object.freeze(model.textures.filter((texture) => !available.has(texture))),
    });
  }

  entries.sort((a, b) => a.model.path.localeCompare(b.model.path));

  const byFolder = new Map<string, ModelCatalogueEntry[]>();
  const byFormat = new Map<ModelFormat, ModelCatalogueEntry[]>();
  for (const entry of entries) {
    const folderBucket = byFolder.get(entry.folder);
    if (folderBucket === undefined) byFolder.set(entry.folder, [entry]);
    else folderBucket.push(entry);

    const formatBucket = byFormat.get(entry.format);
    if (formatBucket === undefined) byFormat.set(entry.format, [entry]);
    else formatBucket.push(entry);
  }

  const folders = [...byFolder.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((folder): ModelCatalogueFolder => {
      return Object.freeze({
        folder,
        entries: Object.freeze(byFolder.get(folder) ?? []),
      });
    });

  const frozenByFormat = new Map<ModelFormat, readonly ModelCatalogueEntry[]>();
  for (const format of MODEL_FORMATS) {
    frozenByFormat.set(format, Object.freeze(byFormat.get(format) ?? [...EMPTY_ENTRIES]));
  }

  return Object.freeze({
    entries: Object.freeze(entries),
    folders: Object.freeze(folders),
    byFormat: frozenByFormat,
    textures: Object.freeze([...listing.textures]),
    unsupported: Object.freeze(unsupported),
    truncated: listing.truncated,
  });
}

/** Look an entry up by its drop-folder path. */
export function findCatalogueEntry(
  catalogue: ModelCatalogue,
  path: string,
): ModelCatalogueEntry | null {
  return catalogue.entries.find((entry) => entry.model.path === path) ?? null;
}

// ---------------------------------------------------------------------------
// Missing textures
// ---------------------------------------------------------------------------

/** One texture a model asked for, and what the drop folder has to say about it. */
export interface TextureReferenceResolution {
  /** Exactly as the model file wrote it. */
  readonly reference: string;
  /** The drop-folder path it resolves to, or `null` if it could never name one. */
  readonly path: string | null;
  /**
   * Whether the resolved path is actually in the listing.
   *
   * `false` with a non-null `path` is "the exporter wrote a sensible relative reference
   * and the file is not here" — the case the inspector offers a replacement for.
   */
  readonly present: boolean;
  /**
   * A file in the drop folder with the same basename, when the exact path is not there.
   *
   * This is the overwhelmingly common repair: the exporter wrote `C:\work\maps\wood.png`
   * or `../textures/wood.png`, and `wood.png` is sitting right beside the model. Offered,
   * never applied — silently binding a same-named texture from another folder is exactly
   * the kind of helpfulness that produces a wrong-looking building nobody can explain.
   */
  readonly candidates: readonly string[];
}

/**
 * Resolve the textures a loaded model actually referenced against the drop folder.
 *
 * The listing's per-model `textures` cannot answer this: the server builds that list from
 * the files it found *beside* the model, so it says what is available, not what the model
 * asked for. What the model asked for is only knowable once the file has been parsed —
 * `model-import.ts` reports it, and this turns it into something the UI can offer to fix.
 */
export function resolveTextureReferences(
  catalogue: ModelCatalogue,
  entry: ModelCatalogueEntry,
  references: readonly string[],
): readonly TextureReferenceResolution[] {
  const available = new Set(catalogue.textures);
  const byBasename = new Map<string, string[]>();
  for (const texture of catalogue.textures) {
    const base = basenameOf(texture).toLowerCase();
    const bucket = byBasename.get(base);
    if (bucket === undefined) byBasename.set(base, [texture]);
    else bucket.push(texture);
  }

  const seen = new Set<string>();
  const resolutions: TextureReferenceResolution[] = [];
  for (const reference of references) {
    if (seen.has(reference)) continue;
    seen.add(reference);

    const path = resolveDropFolderReference(entry.folder, reference);
    const present = path !== null && available.has(path);
    const candidates = present
      ? EMPTY_STRINGS
      : Object.freeze(byBasename.get(basenameOf(reference).toLowerCase()) ?? []);
    resolutions.push(Object.freeze({ reference, path, present, candidates }));
  }
  return Object.freeze(resolutions);
}

/** Just the references that did not resolve. What the palette badges a model with. */
export function unresolvedTextureReferences(
  resolutions: readonly TextureReferenceResolution[],
): readonly string[] {
  return Object.freeze(
    resolutions
      .filter((resolution) => !resolution.present)
      .map((resolution) => resolution.reference),
  );
}

// ---------------------------------------------------------------------------
// The fetch port
// ---------------------------------------------------------------------------

/**
 * The slice of `Response` this module uses.
 *
 * Narrow on purpose: the browser's `fetch` satisfies it without an adapter, and a test
 * fake is four lines rather than a mock of the whole Fetch API.
 */
export interface ModelSourceResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

export type ModelSourceFetch = (url: string) => Promise<ModelSourceResponse>;

export interface ModelSourceOptions {
  readonly fetch: ModelSourceFetch;
  /** Defaults to `/api/models`. Overridden in tests and if the routes ever move. */
  readonly indexUrl?: string;
}

export interface ModelSource {
  /** Fetch and validate the listing. Throws with an actionable message on failure. */
  load(): Promise<ModelCatalogue>;
  urlFor(path: string): string;
}

export function createModelSource(options: ModelSourceOptions): ModelSource {
  const indexUrl = options.indexUrl ?? MODEL_DROP_ROUTES.index;

  return {
    async load(): Promise<ModelCatalogue> {
      const response = await options.fetch(indexUrl);
      if (!response.ok) {
        throw new Error(
          `${indexUrl} returned ${String(response.status)}. ` +
            `The drop folder is served by the dev server — is \`pnpm dev\` running?`,
        );
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch (error) {
        throw new Error(`${indexUrl} did not return JSON: ${String(error)}`, { cause: error });
      }
      if (!isDropFolderListing(body)) {
        throw new Error(
          `${indexUrl} returned a body this build does not recognise. ` +
            `Expected { models, textures, truncated } — see serveModels() in scripts/dev-server.ts.`,
        );
      }
      return buildModelCatalogue(body);
    },

    urlFor(path: string): string {
      return modelFileUrl(path);
    },
  };
}
