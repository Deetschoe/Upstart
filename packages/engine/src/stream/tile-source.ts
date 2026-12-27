/**
 * The tile-loading API — the seam between UpstartEngine and Upstart City Pipeline.
 *
 * Phase 0 does not stream a city, and nothing in this file decodes glTF or touches the
 * scene graph. What it does is pin down the contract, because the pipeline is about to
 * start baking against something and the something needs to exist first.
 *
 * The shape of the seam is deliberate:
 *
 * - **The pipeline produces files, not calls.** A `TileSource` is a reader over a static
 *   object store. There is no tile server, no query API, no negotiation. A bake is a
 *   directory; the runtime GETs from it. That is what keeps hosting a one-field decision
 *   (`TileSetManifest.baseUri`) instead of an operational dependency.
 *
 * - **The index is loaded once, manifests on demand, geometry last.** Three tiers, each
 *   an order of magnitude larger than the one above it. The streamer must be able to
 *   decide *not* to fetch a tile using only tier one and two — that decision is worth
 *   roughly 400 KB every time it says no, which is the entire reason the manifest is
 *   split from the geometry.
 *
 * - **Validation happens at the boundary, once.** Everything crossing into the runtime
 *   goes through the `is*` guards in `@upstart/shared`. A malformed manifest fails here
 *   with a URI and a reason, not three frames later as an undefined property inside a
 *   BufferGeometry constructor.
 *
 * - **Geometry arrives as bytes.** `fetchGeometry` returns an `ArrayBuffer`. Choosing a
 *   decoder (meshopt, Draco), running it off the main thread, and turning the result into
 *   one of the three buckets is the *runtime's* problem and it is Phase 1's problem. The
 *   pipeline's obligation ends at "these bytes match this sha256 and this byteLength".
 */

import {
  isTileManifest,
  isTileSetManifest,
  tileIdFromCoord,
  type TileId,
  type TileLodRing,
  type TileManifest,
  type TileSetEntry,
  type TileSetManifest,
} from '@upstart/shared';

/**
 * Everything the runtime is allowed to ask of a bake.
 *
 * Six methods. If the pipeline can satisfy these against a plain static host with no
 * server-side code, the contract is met.
 */
export interface TileSource {
  /**
   * Loads and validates the tile-set index. Called once at startup.
   *
   * Implementations must cache: the streamer will call this again after a reconnect and
   * it must not re-download an index that may list two thousand tiles.
   */
  loadIndex(): Promise<TileSetManifest>;

  /** The index row for a tile, or `null` when the bake does not contain it (open water). */
  entry(tileId: TileId): Promise<TileSetEntry | null>;

  /**
   * Loads and validates one tile manifest.
   *
   * Rejects if the manifest is malformed or if its `tileId` disagrees with the one
   * requested — a bake that serves the wrong tile is a bug worth failing loudly on,
   * because the alternative is a building silently appearing 250 m from where it belongs.
   */
  loadManifest(tileId: TileId): Promise<TileManifest>;

  /**
   * Fetches the geometry bytes for one LOD ring.
   *
   * Returns raw bytes. Decoding is the runtime's job. Rejects when the manifest has no
   * entry for `ring`, and when the delivered `byteLength` disagrees with the manifest —
   * a truncated download is otherwise indistinguishable from a small tile.
   */
  fetchGeometry(manifest: TileManifest, ring: TileLodRing): Promise<ArrayBuffer>;

  /** Fetches a binary instance-placement buffer referenced by a tile's `instanceSets`. */
  fetchInstances(manifest: TileManifest, uri: string): Promise<ArrayBuffer>;

  /** Cancels every in-flight request. Called on teardown and on a hard camera teleport. */
  abortAll(): void;
}

export interface HttpTileSourceOptions {
  /**
   * Absolute location of the bake, e.g. `https://cdn.example.com/sf/r7/`.
   *
   * This is the only absolute URI in the system. A trailing slash is added if missing,
   * because `new URL('tiles/x.json', 'https://h/sf/r7')` silently resolves against `/sf/`
   * and loses a path segment — a mistake that produces 404s nobody can explain.
   */
  readonly baseUri: string;
  /** Injected in tests and in the editor's file-backed preview. Defaults to `globalThis.fetch`. */
  readonly fetchImpl?: typeof fetch;
}

/** Thrown for every boundary failure so callers can distinguish bad data from a bad network. */
export class TileSourceError extends Error {
  readonly uri: string;

  constructor(message: string, uri: string, options?: { readonly cause?: unknown }) {
    super(`${message} (${uri})`, options);
    this.name = 'TileSourceError';
    this.uri = uri;
  }
}

/**
 * Adds the trailing slash, and rejects a base this source cannot resolve against.
 *
 * The check is here, at construction, because the alternative is where it actually bit:
 * `new URL(path, '/bake/')` throws `TypeError: Invalid base URL` from inside `resolve`,
 * which runs once per frame from the streamer's `update`, which runs inside the render
 * loop. A root-relative base therefore surfaced as a dead canvas and a stack trace with
 * no mention of the setting that caused it. Failing in `createHttpTileSource` names the
 * option, names the value, and happens once.
 */
function normaliseBaseUri(baseUri: string): string {
  const withSlash = baseUri.endsWith('/') ? baseUri : `${baseUri}/`;
  if (!URL.canParse(withSlash)) {
    throw new TileSourceError(
      'baseUri must be absolute — a path like "/bake/" cannot be a URL base. ' +
        'Resolve it against the document first, e.g. new URL(path, location.href).href',
      baseUri,
    );
  }
  return withSlash;
}

/**
 * The reference implementation: plain `fetch` against a static host.
 *
 * Deliberately boring. No retry policy, no backoff, no priority queue — those belong to
 * the streamer above this layer, which is the only place that knows whether a given tile
 * is still worth wanting by the time the request fails.
 */
export function createHttpTileSource(options: HttpTileSourceOptions): TileSource {
  const baseUri = normaliseBaseUri(options.baseUri);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  // One controller for the whole source: `abortAll` is a teardown operation, and per
  // request cancellation is the streamer's concern, not this layer's.
  let controller = new AbortController();

  let indexPromise: Promise<TileSetManifest> | null = null;
  const manifestPromises = new Map<TileId, Promise<TileManifest>>();

  function resolve(relativeUri: string): string {
    return new URL(relativeUri, baseUri).toString();
  }

  async function getBytes(uri: string): Promise<ArrayBuffer> {
    let response: Response;
    try {
      response = await fetchImpl(uri, { signal: controller.signal });
    } catch (cause) {
      throw new TileSourceError('Tile request failed', uri, { cause });
    }
    if (!response.ok) {
      throw new TileSourceError(`Tile request returned HTTP ${String(response.status)}`, uri);
    }
    return response.arrayBuffer();
  }

  async function getJson(uri: string): Promise<unknown> {
    const bytes = await getBytes(uri);
    try {
      return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    } catch (cause) {
      throw new TileSourceError('Tile JSON did not parse', uri, { cause });
    }
  }

  function loadIndex(): Promise<TileSetManifest> {
    if (indexPromise !== null) {
      return indexPromise;
    }
    // `tileset.json` at the bake root is the one filename the runtime hard-codes.
    // Everything else in the contract is discovered from it.
    const uri = resolve('tileset.json');
    indexPromise = getJson(uri).then((value) => {
      if (!isTileSetManifest(value)) {
        throw new TileSourceError('Tile set index failed schema validation', uri);
      }
      return value;
    });
    // A failed index must not be cached as a permanent failure; the next call retries.
    indexPromise.catch(() => {
      indexPromise = null;
    });
    return indexPromise;
  }

  async function entry(tileId: TileId): Promise<TileSetEntry | null> {
    const index = await loadIndex();
    return index.tiles.find((row) => row.tileId === tileId) ?? null;
  }

  function loadManifest(tileId: TileId): Promise<TileManifest> {
    const cached = manifestPromises.get(tileId);
    if (cached !== undefined) {
      return cached;
    }

    const pending = (async (): Promise<TileManifest> => {
      const row = await entry(tileId);
      if (row === null) {
        throw new TileSourceError(`Tile "${tileId}" is not in this bake`, baseUri);
      }
      const uri = resolve(row.manifestUri);
      const value = await getJson(uri);
      if (!isTileManifest(value)) {
        throw new TileSourceError('Tile manifest failed schema validation', uri);
      }
      if (value.tileId !== tileId || tileIdFromCoord(value.coord) !== tileId) {
        throw new TileSourceError(
          `Tile manifest identifies as "${value.tileId}" but was fetched as "${tileId}"`,
          uri,
        );
      }
      return value;
    })();

    manifestPromises.set(tileId, pending);
    pending.catch(() => {
      manifestPromises.delete(tileId);
    });
    return pending;
  }

  async function fetchGeometry(manifest: TileManifest, ring: TileLodRing): Promise<ArrayBuffer> {
    const lod = manifest.lods.find((candidate) => candidate.ring === ring);
    if (lod === undefined) {
      throw new TileSourceError(
        `Tile "${manifest.tileId}" has no LOD ring ${String(ring)}`,
        baseUri,
      );
    }
    const uri = resolve(lod.geometry.uri);
    const bytes = await getBytes(uri);
    if (bytes.byteLength !== lod.geometry.byteLength) {
      throw new TileSourceError(
        `Geometry is ${String(bytes.byteLength)} bytes, manifest declares ` +
          `${String(lod.geometry.byteLength)}`,
        uri,
      );
    }
    return bytes;
  }

  async function fetchInstances(manifest: TileManifest, uri: string): Promise<ArrayBuffer> {
    const set = manifest.instanceSets.find(
      (candidate) => candidate.kind === 'binary' && candidate.asset.uri === uri,
    );
    if (set === undefined || set.kind !== 'binary') {
      throw new TileSourceError(
        `Tile "${manifest.tileId}" declares no binary instance set at "${uri}"`,
        baseUri,
      );
    }
    const resolved = resolve(uri);
    const bytes = await getBytes(resolved);
    if (bytes.byteLength !== set.asset.byteLength) {
      throw new TileSourceError(
        `Instance buffer is ${String(bytes.byteLength)} bytes, manifest declares ` +
          `${String(set.asset.byteLength)}`,
        resolved,
      );
    }
    return bytes;
  }

  return {
    loadIndex,
    entry,
    loadManifest,
    fetchGeometry,
    fetchInstances,
    abortAll(): void {
      controller.abort();
      // A fresh controller, so the source is reusable after a teleport rather than
      // permanently poisoned by one abort.
      controller = new AbortController();
      indexPromise = null;
      manifestPromises.clear();
    },
  };
}
