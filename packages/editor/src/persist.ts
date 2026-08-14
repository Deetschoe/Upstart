/**
 * Writing a build into the repository, as an append-only delta log.
 *
 * The browser half of `scripts/dev-server.ts`. The server owns the filesystem and does
 * almost no thinking: `GET /api/deltas/<tileId>` returns the tile's document or a
 * "nothing here yet" answer, and `PUT` writes exactly the document it is handed to
 * `content/deltas/<tileId>.json`. Everything that makes the log *append-only* is decided
 * here, on the client, because this is the side that knows what the session did.
 *
 * ## Save is read-merge-write, never write
 *
 * The endpoint is last-writer-wins by construction — it writes the body to a file. So a
 * save that simply PUT its own projection would silently truncate every edit made in
 * another tab, on another branch, or by the person sitting next to you, and the loss would
 * be invisible: the file would still parse, still validate, and still compose. Every save
 * therefore re-reads the server's document first and merges by `deltaId`:
 *
 *   - a delta the server already has is kept **exactly as the server has it**, never
 *     re-stamped and never re-ordered relative to its own contents;
 *   - a delta the server does not have is appended;
 *   - nothing is ever removed;
 *   - the result is sorted with `sortDeltas`, so what lands on disk is in the same
 *     `(ts, deltaId)` composition order the runtime will read it back in.
 *
 * This makes a save idempotent and a concurrent save additive, which between them are the
 * only two properties that let two windows edit one tile without a merge tool.
 *
 * ## Undo stops at the disk
 *
 * {@link publishStackDeltas} calls {@link CommandStack.markPublished} once the write has
 * succeeded. That is the boundary `undo()` refuses to cross (see `stack.ts`): after a save,
 * taking an edit back is `CommandStack.revert`, which executes the command's `inverse` as a
 * new, forward, attributed delta. A delta that exists in `content/deltas/` is a committed
 * fact; the only honest way to reverse it is another delta.
 *
 * ## One session, several tiles
 *
 * A tile document holds one tile's edits, and a sitting at the editor easily crosses a
 * 250 m boundary. {@link groupDeltasByTile} splits a projection into one document per tile.
 * A delta targets a *feature*, not a point, so the tile a delta belongs to is a question
 * only the scene can answer — hence the {@link FeatureTileLookup} port. The single case
 * that needs no lookup is `add`, which carries the transform of an object that did not
 * exist before.
 *
 * ## Coming back, after a re-bake
 *
 * {@link loadAndApplyTileDeltas} is the other half, and the reason the log is worth
 * writing at all: it replays a tile's edits onto whatever the generator produced this
 * week. Deltas are applied last — `CONTENT_PRECEDENCE = ['generated', 'rules', 'deltas']`
 * — and the features they touched come back as a `pinnedFeatureIds` set that the rule
 * engine must not regenerate. The acceptance gate in ROADMAP.md is exactly this path:
 * edit twenty buildings, re-bake from scratch, and find twenty edits still there.
 */

import type { EditDelta, SourceFeatureId, TileDeltaDocument, TileId } from '@grandfun/shared';
import {
  CONTRACT_VERSION,
  DELTA_SCHEMA_VERSION,
  TILE_SIZE_M,
  deltaTarget,
  isEditDelta,
  isTileDeltaDocument,
  pinnedFeatureIds,
  sortDeltas,
  tileCoordFromLocal,
  tileIdFromCoord,
} from '@grandfun/shared';
import type { EditorScene } from './scene.js';
import type { CommandStack } from './stack.js';

/** Where `scripts/dev-server.ts` mounts the delta routes. */
export const DELTA_API_ROUTE = '/api/deltas/';

const NO_DELTAS: readonly EditDelta[] = Object.freeze([]);

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export interface DeltaPersistenceErrorOptions {
  /** HTTP status when the server answered. Absent when the request never completed. */
  readonly status?: number;
  /** The server's own `{ error }` string, passed through verbatim. */
  readonly serverMessage?: string;
  readonly cause?: unknown;
}

/**
 * Any failure to read or write a tile's delta log.
 *
 * Thrown rather than folded into an empty result on purpose. "The response did not parse"
 * and "this tile has never been edited" are the same shape once you stop looking — an
 * empty delta list — and treating the first as the second turns a transient server fault
 * into a save that overwrites a real log with nothing.
 */
export class DeltaPersistenceError extends Error {
  readonly tileId: TileId;
  readonly status: number | null;
  readonly serverMessage: string | null;

  constructor(message: string, tileId: TileId, options?: DeltaPersistenceErrorOptions) {
    super(message, { cause: options?.cause });
    this.name = 'DeltaPersistenceError';
    this.tileId = tileId;
    this.status = options?.status ?? null;
    this.serverMessage = options?.serverMessage ?? null;
  }
}

/**
 * A delta whose tile could not be determined.
 *
 * Loud, because the alternatives are worse: guessing puts an edit in a document that does
 * not compose it, and skipping drops an edit the author believes they saved.
 */
export class DeltaTileResolutionError extends Error {
  readonly deltaId: string;
  readonly featureId: SourceFeatureId;

  constructor(delta: EditDelta) {
    const featureId = deltaTarget(delta);
    super(
      `Cannot tell which tile delta "${delta.deltaId}" (${delta.op} ${featureId}) belongs to. ` +
        'Supply a tileOfFeature lookup that covers every edited feature.',
    );
    this.name = 'DeltaTileResolutionError';
    this.deltaId = delta.deltaId;
    this.featureId = featureId;
  }
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

export interface DeltaTransportOptions {
  /** Injected in tests so nothing here touches the network. Defaults to `globalThis.fetch`. */
  readonly fetchImpl?: typeof fetch;
  /** Defaults to {@link DELTA_API_ROUTE}. A trailing slash is added if missing. */
  readonly baseUrl?: string;
}

function resolveFetch(options: DeltaTransportOptions): typeof fetch {
  return options.fetchImpl ?? globalThis.fetch.bind(globalThis);
}

function endpoint(tileId: TileId, options: DeltaTransportOptions): string {
  const base = options.baseUrl ?? DELTA_API_ROUTE;
  return `${base.endsWith('/') ? base : `${base}/`}${tileId}`;
}

/** The transport half of a wider options object, so it can be forwarded without its rest. */
function transportOf(options: DeltaTransportOptions): DeltaTransportOptions {
  return {
    ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The `{ error }` string every failure path of the dev server sends, or `null`. */
function serverErrorMessage(text: string): string | null {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  const error = value['error'];
  return typeof error === 'string' && error.length > 0 ? error : null;
}

/**
 * One request, returning the body text.
 *
 * A non-2xx answer becomes a {@link DeltaPersistenceError} whose message *starts* with the
 * server's own words. The 422 case is the one that matters: the server knows which delta
 * is malformed and why, and "the server rejected the document" throws that away.
 */
async function requestText(
  url: string,
  tileId: TileId,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<string> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch (cause) {
    throw new DeltaPersistenceError(`Could not reach ${url}`, tileId, { cause });
  }

  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    throw new DeltaPersistenceError(`Could not read the response from ${url}`, tileId, {
      cause,
      status: response.status,
    });
  }

  if (!response.ok) {
    const serverMessage = serverErrorMessage(text);
    throw new DeltaPersistenceError(
      `${serverMessage ?? 'The delta endpoint refused the request'} ` +
        `(HTTP ${String(response.status)} from ${url})`,
      tileId,
      {
        status: response.status,
        ...(serverMessage === null ? {} : { serverMessage }),
      },
    );
  }
  return text;
}

function parseJson(text: string, url: string, tileId: TileId): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new DeltaPersistenceError(`Response from ${url} is not JSON`, tileId, { cause });
  }
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export interface LoadedTileDeltas {
  readonly tileId: TileId;
  /** The server's log, in composition order. Empty when the tile has never been edited. */
  readonly deltas: readonly EditDelta[];
  /** False when no document exists yet — the normal state of 1,900-odd untouched tiles. */
  readonly exists: boolean;
}

/**
 * The `{ tileId, deltas: [], exists: false }` answer the server gives for a tile nobody has
 * edited. Matched exactly, so that a *different* unexpected object is still an error.
 */
function isMissingDocumentResponse(value: unknown, tileId: TileId): boolean {
  if (!isRecord(value) || value['exists'] !== false || value['tileId'] !== tileId) {
    return false;
  }
  const deltas = value['deltas'];
  return Array.isArray(deltas) && deltas.length === 0;
}

export async function loadTileDeltas(
  tileId: TileId,
  options: DeltaTransportOptions = {},
): Promise<LoadedTileDeltas> {
  const url = endpoint(tileId, options);
  const text = await requestText(
    url,
    tileId,
    { method: 'GET', headers: { accept: 'application/json' } },
    resolveFetch(options),
  );
  const value = parseJson(text, url, tileId);

  if (isTileDeltaDocument(value)) {
    if (value.tileId !== tileId) {
      throw new DeltaPersistenceError(
        `${url} served the log for "${value.tileId}". Merging it into "${tileId}" would ` +
          'file every edit against the wrong tile.',
        tileId,
      );
    }
    return Object.freeze({ tileId, deltas: sortDeltas(value.deltas), exists: true });
  }

  if (isMissingDocumentResponse(value, tileId)) {
    return Object.freeze({ tileId, deltas: NO_DELTAS, exists: false });
  }

  throw new DeltaPersistenceError(
    `${url} returned neither a TileDeltaDocument nor the "no document yet" answer. ` +
      'Refusing to read it as an empty log: the next save would write that emptiness to disk.',
    tileId,
  );
}

// ---------------------------------------------------------------------------
// The load path: replaying a log onto a freshly baked tile
// ---------------------------------------------------------------------------

/**
 * Deltas authored against a different bake than the one now on screen.
 *
 * Reported, never filtered. `EditDeltaBase.baseBakeRevision` is audit data: a height
 * correction made against last month's extrusion is still the height the building is,
 * and dropping it would delete human work every time the generator improved. What this
 * buys is the ability to *say* "these six edits predate this bake" in the editor, which
 * is the difference between an edit that looks wrong and an edit nobody can explain.
 */
export function deltasAgainstStaleBake(
  deltas: readonly EditDelta[],
  bakeRevision: number,
): readonly EditDelta[] {
  return Object.freeze(deltas.filter((delta) => delta.baseBakeRevision !== bakeRevision));
}

/**
 * Replay an ordered delta log onto a scene, and report what it pinned.
 *
 * This is the `deltas` step of `CONTENT_PRECEDENCE = ['generated', 'rules', 'deltas']`, so
 * it runs **after** the base tile is in the scene and after the rule engine has had its
 * turn: applying last is what makes deltas beat rules and rules beat generation. The
 * returned set is `pinnedFeatureIds` — every feature a human has touched — and the rule
 * engine must skip those on its next pass, or a rule tweak silently undoes hand work.
 *
 * The log is re-sorted rather than trusted. A document assembled from two sessions is
 * only correct in `(ts, deltaId)` order, and a `move` applied after the `delete` that
 * followed it composes to a different building.
 */
export function applyDeltaLog(
  scene: EditorScene,
  deltas: readonly EditDelta[],
): ReadonlySet<SourceFeatureId> {
  for (const delta of sortDeltas(deltas)) {
    switch (delta.op) {
      case 'add':
        scene.insert(delta.featureId, delta.modelId, delta.transform);
        break;
      case 'move':
        scene.setTransform(delta.target, delta.transform);
        break;
      case 'delete':
        // Hiding, not destruction: the base geometry stays, composition drops it.
        scene.setHidden(delta.target, true);
        break;
      case 'replace':
        scene.setModel(delta.target, delta.modelId);
        // `null` means "keep the generated placement", which is the common case and the
        // reason a replacement does not have to restate a position it never changed.
        if (delta.transform !== null) {
          scene.setTransform(delta.target, delta.transform);
        }
        break;
      case 'setHeight':
        scene.setHeight(delta.target, delta.heightM);
        break;
    }
  }
  return pinnedFeatureIds(deltas);
}

export interface AppliedTileDeltas extends LoadedTileDeltas {
  /** Features a human has edited. The rule engine must leave these alone. */
  readonly pinned: ReadonlySet<SourceFeatureId>;
  /**
   * Deltas whose `baseBakeRevision` is not {@link ApplyTileDeltasOptions.bakeRevision}.
   * Applied like any other; surfaced so the editor can flag them. Empty when no revision
   * was supplied to check against.
   */
  readonly stale: readonly EditDelta[];
}

export interface ApplyTileDeltasOptions extends DeltaTransportOptions {
  /** The bake revision now in the scene, from `TileManifest.bakeRevision`. */
  readonly bakeRevision?: number;
}

/**
 * What the runtime calls on entering a tile: fetch the log and compose it onto the base
 * that is already in the scene.
 *
 * A tile nobody has edited costs one 200 and no scene mutation, which is the common case
 * for 1,900-odd of them.
 */
export async function loadAndApplyTileDeltas(
  scene: EditorScene,
  tileId: TileId,
  options: ApplyTileDeltasOptions = {},
): Promise<AppliedTileDeltas> {
  const loaded = await loadTileDeltas(tileId, transportOf(options));
  const pinned = applyDeltaLog(scene, loaded.deltas);
  const stale =
    options.bakeRevision === undefined
      ? NO_DELTAS
      : deltasAgainstStaleBake(loaded.deltas, options.bakeRevision);
  return Object.freeze({ ...loaded, pinned, stale });
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

export interface SaveTileDeltasOptions extends DeltaTransportOptions {
  readonly tileId: TileId;
  /** This session's view of the tile's log. Order is irrelevant; `deltaId` identifies. */
  readonly deltas: readonly EditDelta[];
}

export interface SavedTileDeltas {
  readonly tileId: TileId;
  /** Exactly what is now on disk, merged and ordered. */
  readonly document: TileDeltaDocument;
  /** The deltas this save added to the server's log. */
  readonly appended: readonly EditDelta[];
  /** Deltas the server already had that this caller did not know about. */
  readonly received: readonly EditDelta[];
  /** False when the merge changed nothing and the PUT was skipped. */
  readonly wrote: boolean;
}

/** Index and reason of the first delta that would not survive a round trip. */
function describeInvalidDelta(deltas: readonly EditDelta[]): string | null {
  for (let index = 0; index < deltas.length; index += 1) {
    const delta = deltas[index];
    if (delta === undefined || !isEditDelta(delta)) {
      return `deltas[${String(index)}] is not a valid EditDelta`;
    }
  }
  return null;
}

/**
 * Merge this session's deltas into the tile's document on disk and write it back.
 *
 * The read is not an optimisation and cannot be skipped. It is the whole mechanism by
 * which a second window's work survives this window's save.
 */
export async function saveTileDeltas(options: SaveTileDeltasOptions): Promise<SavedTileDeltas> {
  const { tileId } = options;
  const transport = transportOf(options);
  const current = await loadTileDeltas(tileId, transport);

  // The server's copy of a delta wins by identity, always. Re-writing one — a corrected
  // timestamp, a re-stamped author — is exactly the history rewrite the contract forbids.
  const onServer = new Set(current.deltas.map((delta) => delta.deltaId));
  const appended: EditDelta[] = [];
  for (const delta of options.deltas) {
    if (onServer.has(delta.deltaId)) {
      continue;
    }
    onServer.add(delta.deltaId);
    appended.push(delta);
  }

  const mine = new Set(options.deltas.map((delta) => delta.deltaId));
  const received = Object.freeze(current.deltas.filter((delta) => !mine.has(delta.deltaId)));

  const deltas = sortDeltas([...current.deltas, ...appended]);
  const problem = describeInvalidDelta(deltas);
  if (problem !== null) {
    throw new DeltaPersistenceError(
      `${problem}. Refusing to write a document the composer cannot read.`,
      tileId,
    );
  }

  const document: TileDeltaDocument = {
    schemaVersion: DELTA_SCHEMA_VERSION,
    contractVersion: CONTRACT_VERSION,
    tileId,
    deltas,
  };
  if (!isTileDeltaDocument(document)) {
    throw new DeltaPersistenceError(
      'The merged document failed TileDeltaDocument validation before the write.',
      tileId,
    );
  }

  if (appended.length === 0) {
    // Nothing new to record. Skipping the PUT keeps a save that changed nothing out of
    // `git diff`, which is what makes saving cheap enough to do on every gesture.
    return Object.freeze({
      tileId,
      document: Object.freeze(document),
      appended: NO_DELTAS,
      received,
      wrote: false,
    });
  }

  const url = endpoint(tileId, transport);
  const text = await requestText(
    url,
    tileId,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(document),
    },
    resolveFetch(transport),
  );

  // The server reports what it wrote. A disagreement means the bytes on disk are not the
  // bytes we merged, and the next read-merge-write would build on a document we never saw.
  const acknowledgement = parseJson(text, url, tileId);
  if (isRecord(acknowledgement)) {
    const deltaCount = acknowledgement['deltaCount'];
    if (typeof deltaCount === 'number' && deltaCount !== deltas.length) {
      throw new DeltaPersistenceError(
        `${url} reports ${String(deltaCount)} deltas written, but ${String(deltas.length)} ` +
          'were sent.',
        tileId,
      );
    }
  }

  return Object.freeze({
    tileId,
    document: Object.freeze(document),
    appended: Object.freeze(appended),
    received,
    wrote: true,
  });
}

// ---------------------------------------------------------------------------
// Grouping a session across tiles
// ---------------------------------------------------------------------------

/**
 * The tile a feature belongs to, or `null` when the caller does not know.
 *
 * The editor's scene knows this — a picked object came out of a tile — and nothing else
 * does. A delta names a `SourceFeatureId`, not a position, precisely so that it survives a
 * re-bake that moves the geometry; the price is that the mapping has to be supplied.
 */
export type FeatureTileLookup = (featureId: SourceFeatureId) => TileId | null;

export interface GroupDeltasOptions {
  readonly tileOfFeature?: FeatureTileLookup;
  /** Only used for the `add` fallback. Defaults to {@link TILE_SIZE_M}. */
  readonly tileSizeM?: number;
}

/**
 * Which document a delta belongs in.
 *
 * The lookup wins whenever it answers. The fallback covers `add` alone, and deliberately
 * not `move`: a delta lives in the document of the tile whose *base* it edits, and a move
 * that drags a building across a tile boundary must stay filed against the tile that
 * generated it — otherwise the original tile composes without the move and the building
 * appears twice.
 */
function resolveTile(delta: EditDelta, options: GroupDeltasOptions): TileId {
  const looked = options.tileOfFeature?.(deltaTarget(delta)) ?? null;
  if (looked !== null) {
    return looked;
  }
  if (delta.op === 'add') {
    return tileIdFromCoord(
      tileCoordFromLocal(delta.transform.position, options.tileSizeM ?? TILE_SIZE_M),
    );
  }
  throw new DeltaTileResolutionError(delta);
}

/** Split one session's projection into one ordered log per tile. */
export function groupDeltasByTile(
  deltas: readonly EditDelta[],
  options: GroupDeltasOptions = {},
): ReadonlyMap<TileId, readonly EditDelta[]> {
  const buckets = new Map<TileId, EditDelta[]>();
  for (const delta of deltas) {
    const tileId = resolveTile(delta, options);
    const bucket = buckets.get(tileId);
    if (bucket === undefined) {
      buckets.set(tileId, [delta]);
    } else {
      bucket.push(delta);
    }
  }

  const grouped = new Map<TileId, readonly EditDelta[]>();
  for (const [tileId, bucket] of buckets) {
    grouped.set(tileId, sortDeltas(bucket));
  }
  return grouped;
}

// ---------------------------------------------------------------------------
// Publishing a stack
// ---------------------------------------------------------------------------

export interface PublishStackOptions extends DeltaTransportOptions, GroupDeltasOptions {
  readonly stack: CommandStack;
}

/**
 * Save everything the stack currently has applied, then freeze it against undo.
 *
 * The *whole* projection is sent, not just `pendingDeltas()`. Merging is by `deltaId` and
 * therefore idempotent, so re-sending costs a comparison per delta and buys the one thing
 * a partial failure needs: the next save repairs a tile whose write failed rather than
 * leaving a hole nothing will ever fill.
 *
 * Tiles are written one at a time so a failure is deterministic — the tiles before the
 * failing one are on disk, the ones after are not, and `markPublished` is not reached, so
 * the session can retry the same save. Note that `markPublished` freezes the stack at its
 * cursor *now*: an edit made while the save was in flight is marked published along with
 * the rest. That errs toward the append-only invariant (it forbids an undo rather than
 * permitting one over written data) and is why saving is a discrete gesture.
 */
export async function publishStackDeltas(
  options: PublishStackOptions,
): Promise<readonly SavedTileDeltas[]> {
  const { stack } = options;
  const transport = transportOf(options);
  const grouped = groupDeltasByTile(stack.projectDeltas(), {
    ...(options.tileOfFeature === undefined ? {} : { tileOfFeature: options.tileOfFeature }),
    ...(options.tileSizeM === undefined ? {} : { tileSizeM: options.tileSizeM }),
  });

  const saves: SavedTileDeltas[] = [];
  for (const [tileId, deltas] of grouped) {
    saves.push(await saveTileDeltas({ ...transport, tileId, deltas }));
  }

  stack.markPublished();
  return Object.freeze(saves);
}
