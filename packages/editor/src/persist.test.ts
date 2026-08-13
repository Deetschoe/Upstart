import { describe, expect, it } from 'vitest';
import type {
  EditDelta,
  LocalTransform,
  SourceFeatureId,
  TileDeltaDocument,
  TileId,
} from '@grandfun/shared';
import {
  CONTRACT_VERSION,
  DELTA_SCHEMA_VERSION,
  IDENTITY_QUATERNION,
  isTileDeltaDocument,
  modelId,
  sourceFeatureId,
} from '@grandfun/shared';
import {
  DeltaPersistenceError,
  DeltaTileResolutionError,
  applyDeltaLog,
  deltasAgainstStaleBake,
  groupDeltasByTile,
  loadAndApplyTileDeltas,
  loadTileDeltas,
  publishStackDeltas,
  saveTileDeltas,
} from './persist.js';
import {
  createAddCommand,
  createDeleteCommand,
  createMoveCommand,
  createReplaceCommand,
  createSetHeightCommand,
} from './commands.js';
import type { EditorObjectState, EditorSceneModel } from './scene.js';
import { createEditorSceneModel } from './scene.js';
import { createEditSession } from './session.js';
import { createCommandStack } from './stack.js';

const TILE_A: TileId = 'sf_p000_p000';
const TILE_B: TileId = 'sf_p002_m002';
const TOWER = sourceFeatureId('osm', 'way/24601');
const SHED = sourceFeatureId('osm', 'way/99');
const LAMP = modelId('lamppost');

function at(x: number, y: number, z: number): LocalTransform {
  return { position: { x, y, z }, rotation: IDENTITY_QUATERNION, scale: { x: 1, y: 1, z: 1 } };
}

function height(deltaId: string, ts: number, heightM: number, target = TOWER): EditDelta {
  return { deltaId, op: 'setHeight', author: 'dieter', ts, baseBakeRevision: 7, target, heightM };
}

function documentOf(tileId: TileId, deltas: readonly EditDelta[]): TileDeltaDocument {
  return { schemaVersion: DELTA_SCHEMA_VERSION, contractVersion: CONTRACT_VERSION, tileId, deltas };
}

interface RecordedRequest {
  readonly method: string;
  readonly tileId: string;
  readonly body: string | null;
}

interface FakeServer {
  readonly fetchImpl: typeof fetch;
  readonly requests: readonly RecordedRequest[];
  stored(tileId: TileId): TileDeltaDocument | undefined;
  /** Answer the next GET for `tileId` with this exact body, whatever it is. */
  serveRaw(tileId: TileId, status: number, body: string): void;
  refuseNextWrite(status: number, error: string): void;
}

/**
 * `scripts/dev-server.ts` in about forty lines: a filesystem that is a Map, the same
 * "no document yet" answer, and the same `{ error }` shape on refusal.
 */
function createFakeServer(seed: readonly TileDeltaDocument[] = []): FakeServer {
  const files = new Map<string, TileDeltaDocument>();
  for (const document of seed) {
    files.set(document.tileId, document);
  }
  const requests: RecordedRequest[] = [];
  const raw = new Map<string, { readonly status: number; readonly body: string }>();
  let refusal: { readonly status: number; readonly error: string } | null = null;

  const respond = (status: number, payload: unknown): Promise<Response> =>
    Promise.resolve(new Response(JSON.stringify(payload), { status }));

  const fetchImpl: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const tileId = url.slice(url.lastIndexOf('/') + 1);
    const method = init?.method ?? 'GET';
    const rawBody = init?.body;
    const body = typeof rawBody === 'string' ? rawBody : null;
    requests.push({ method, tileId, body });

    if (method === 'GET') {
      const override = raw.get(tileId);
      if (override !== undefined) {
        raw.delete(tileId);
        return Promise.resolve(new Response(override.body, { status: override.status }));
      }
      const stored = files.get(tileId);
      return stored === undefined
        ? respond(200, { tileId, deltas: [], exists: false })
        : respond(200, stored);
    }

    if (refusal !== null) {
      const { status, error } = refusal;
      refusal = null;
      return respond(status, { error });
    }

    const parsed: unknown = JSON.parse(body ?? 'null');
    if (!isTileDeltaDocument(parsed) || parsed.tileId !== tileId) {
      return respond(422, { error: 'Body must be a TileDeltaDocument object.' });
    }
    files.set(tileId, parsed);
    return respond(200, {
      tileId,
      deltaCount: parsed.deltas.length,
      path: `content/deltas/${tileId}.json`,
    });
  };

  return {
    fetchImpl,
    requests,
    stored: (tileId) => files.get(tileId),
    serveRaw: (tileId, status, body) => raw.set(tileId, { status, body }),
    refuseNextWrite: (status, error) => {
      refusal = { status, error };
    },
  };
}

function deltaIdsOn(server: FakeServer, tileId: TileId): readonly string[] {
  return server.stored(tileId)?.deltas.map((delta) => delta.deltaId) ?? [];
}

describe('loadTileDeltas', () => {
  it('reads an unedited tile as an empty log that does not exist yet', async () => {
    const server = createFakeServer();
    const loaded = await loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl });

    expect(loaded).toEqual({ tileId: TILE_A, deltas: [], exists: false });
  });

  it('returns the stored document in composition order', async () => {
    const server = createFakeServer([
      documentOf(TILE_A, [height('s.2', 200, 30), height('s.1', 100, 12)]),
    ]);
    const loaded = await loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl });

    expect(loaded.exists).toBe(true);
    expect(loaded.deltas.map((delta) => delta.deltaId)).toEqual(['s.1', 's.2']);
  });

  it('throws rather than reading an unrecognisable response as an empty log', async () => {
    const server = createFakeServer();
    server.serveRaw(TILE_A, 200, JSON.stringify({ deltas: 'coming soon' }));

    await expect(loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl })).rejects.toBeInstanceOf(
      DeltaPersistenceError,
    );
  });

  it('throws when the body is not JSON at all', async () => {
    const server = createFakeServer();
    server.serveRaw(TILE_A, 200, '<!doctype html><title>dev server</title>');

    await expect(loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl })).rejects.toThrow(
      /not JSON/,
    );
  });

  it('throws when the server serves another tile’s log', async () => {
    const server = createFakeServer();
    server.serveRaw(TILE_A, 200, JSON.stringify(documentOf(TILE_B, [height('s.1', 100, 12)])));

    await expect(loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl })).rejects.toThrow(
      /wrong tile/,
    );
  });

  it('surfaces a failure status and the server’s own words', async () => {
    const server = createFakeServer();
    server.serveRaw(TILE_A, 400, JSON.stringify({ error: 'Not a tile id: "sf_nope".' }));

    const error = await loadTileDeltas(TILE_A, { fetchImpl: server.fetchImpl }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(DeltaPersistenceError);
    expect(error).toMatchObject({ status: 400, serverMessage: 'Not a tile id: "sf_nope".' });
  });
});

describe('saveTileDeltas', () => {
  it('writes a well-formed document for a tile that had none', async () => {
    const server = createFakeServer();
    const deltas = [height('s.1', 100, 12)];

    const saved = await saveTileDeltas({
      tileId: TILE_A,
      deltas,
      fetchImpl: server.fetchImpl,
    });

    expect(saved.wrote).toBe(true);
    expect(saved.appended).toHaveLength(1);
    expect(server.stored(TILE_A)).toEqual(documentOf(TILE_A, deltas));
  });

  it('merges into the server’s log instead of overwriting it', async () => {
    // The other window's work. It must still be there afterwards.
    const server = createFakeServer([documentOf(TILE_A, [height('other.1', 100, 30)])]);

    await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('mine.1', 200, 12)],
      fetchImpl: server.fetchImpl,
    });

    expect(deltaIdsOn(server, TILE_A)).toEqual(['other.1', 'mine.1']);
  });

  it('interleaves a concurrent append this session never saw, in (ts, deltaId) order', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('other.1', 150, 30)])]);

    const saved = await saveTileDeltas({
      tileId: TILE_A,
      // Authored either side of the edit the other window made in the meantime.
      deltas: [height('mine.1', 100, 12), height('mine.2', 200, 18)],
      fetchImpl: server.fetchImpl,
    });

    expect(deltaIdsOn(server, TILE_A)).toEqual(['mine.1', 'other.1', 'mine.2']);
    expect(saved.received.map((delta) => delta.deltaId)).toEqual(['other.1']);
    expect(saved.appended.map((delta) => delta.deltaId)).toEqual(['mine.1', 'mine.2']);
  });

  it('never rewrites a delta the server already has', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 30)])]);

    // Same deltaId, different payload: whatever this client believes, the log stands.
    await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('s.1', 999, 12)],
      fetchImpl: server.fetchImpl,
    });

    expect(server.stored(TILE_A)?.deltas).toEqual([height('s.1', 100, 30)]);
  });

  it('skips the write when the merge changes nothing', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 30)])]);

    const saved = await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('s.1', 100, 30)],
      fetchImpl: server.fetchImpl,
    });

    expect(saved.wrote).toBe(false);
    expect(server.requests.filter((request) => request.method === 'PUT')).toHaveLength(0);
  });

  it('never removes a delta, even when the caller stops sending it', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 30)])]);

    await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('s.2', 200, 12)],
      fetchImpl: server.fetchImpl,
    });

    expect(deltaIdsOn(server, TILE_A)).toEqual(['s.1', 's.2']);
  });

  it('passes a 422 through verbatim, because the message is the fix', async () => {
    const server = createFakeServer();
    server.refuseNextWrite(422, 'deltas[3].transform.scale must be positive');

    const error = await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('s.1', 100, 12)],
      fetchImpl: server.fetchImpl,
    }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(DeltaPersistenceError);
    expect(error).toMatchObject({
      status: 422,
      serverMessage: 'deltas[3].transform.scale must be positive',
      tileId: TILE_A,
    });
    expect(String(error)).toContain('deltas[3].transform.scale must be positive');
  });

  it('reads before it writes', async () => {
    const server = createFakeServer();
    await saveTileDeltas({
      tileId: TILE_A,
      deltas: [height('s.1', 100, 12)],
      fetchImpl: server.fetchImpl,
    });

    expect(server.requests.map((request) => request.method)).toEqual(['GET', 'PUT']);
  });
});

describe('groupDeltasByTile', () => {
  it('splits a session across the tiles it touched', () => {
    const deltas = [height('s.1', 100, 12, TOWER), height('s.2', 200, 9, SHED)];
    const grouped = groupDeltasByTile(deltas, {
      tileOfFeature: (featureId) => (featureId === TOWER ? TILE_A : TILE_B),
    });

    expect([...grouped.keys()]).toEqual([TILE_A, TILE_B]);
    expect(grouped.get(TILE_A)?.map((delta) => delta.deltaId)).toEqual(['s.1']);
    expect(grouped.get(TILE_B)?.map((delta) => delta.deltaId)).toEqual(['s.2']);
  });

  it('falls back to the transform for an add, which is the one op that carries one', () => {
    const placed: EditDelta = {
      deltaId: 's.1',
      op: 'add',
      author: 'dieter',
      ts: 100,
      baseBakeRevision: 7,
      featureId: sourceFeatureId('grandfun', 'test/00000001'),
      modelId: LAMP,
      // 250 m tiles: (600, -300) is two tiles East and two South of the origin.
      transform: at(600, 0, -300),
    };

    expect([...groupDeltasByTile([placed]).keys()]).toEqual([TILE_B]);
  });

  it('refuses to guess a tile for an op that only names a feature', () => {
    expect(() => groupDeltasByTile([height('s.1', 100, 12)])).toThrow(DeltaTileResolutionError);
  });

  it('orders each tile’s bucket independently', () => {
    const grouped = groupDeltasByTile(
      [height('s.3', 300, 12, TOWER), height('s.1', 100, 9, SHED), height('s.2', 200, 8, TOWER)],
      { tileOfFeature: (featureId) => (featureId === TOWER ? TILE_A : TILE_B) },
    );

    expect(grouped.get(TILE_A)?.map((delta) => delta.deltaId)).toEqual(['s.2', 's.3']);
  });
});

describe('publishStackDeltas', () => {
  function newStack() {
    const scene = createEditorSceneModel();
    let tick = 1_700_000_000_000;
    const session = createEditSession({
      sessionId: 'test',
      author: 'dieter',
      baseBakeRevision: 7,
      clock: () => (tick += 1),
    });
    return { scene, stack: createCommandStack({ scene, session }) };
  }

  const PROP: SourceFeatureId = sourceFeatureId('grandfun', 'test/00000001');

  it('writes one document per tile and freezes the stack against undo', async () => {
    const server = createFakeServer();
    const { scene, stack } = newStack();
    scene.insert(TOWER, LAMP, at(10, 0, 10));

    stack.execute(createMoveCommand({ target: TOWER, from: at(10, 0, 10), to: at(20, 0, 20) }));
    stack.execute(
      createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(600, 0, -300) }),
    );

    const saves = await publishStackDeltas({
      stack,
      fetchImpl: server.fetchImpl,
      tileOfFeature: (featureId) => (featureId === TOWER ? TILE_A : null),
    });

    expect(saves.map((save) => save.tileId)).toEqual([TILE_A, TILE_B]);
    expect(deltaIdsOn(server, TILE_A)).toHaveLength(1);
    expect(deltaIdsOn(server, TILE_B)).toHaveLength(1);

    // The published boundary: an edit on disk can only be reversed by another edit.
    expect(stack.publishedCount).toBe(2);
    expect(stack.undo()).toBe(false);
  });

  it('is idempotent — publishing twice appends nothing the second time', async () => {
    const server = createFakeServer();
    const { stack } = newStack();
    stack.execute(
      createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(600, 0, -300) }),
    );

    const transport = { fetchImpl: server.fetchImpl };
    await publishStackDeltas({ stack, ...transport });
    const again = await publishStackDeltas({ stack, ...transport });

    expect(again.map((save) => save.wrote)).toEqual([false]);
    expect(deltaIdsOn(server, TILE_B)).toHaveLength(1);
  });

  it('leaves the stack unpublished when a tile fails to write', async () => {
    const server = createFakeServer();
    const { stack } = newStack();
    stack.execute(
      createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(600, 0, -300) }),
    );
    server.refuseNextWrite(500, 'Could not write content/deltas/sf_p002_m002.json: EACCES');

    await expect(publishStackDeltas({ stack, fetchImpl: server.fetchImpl })).rejects.toThrow(
      /EACCES/,
    );
    // Nothing reached disk, so undo must still be able to take the edit back.
    expect(stack.publishedCount).toBe(0);
    expect(stack.undo()).toBe(true);
  });
});

describe('loadAndApplyTileDeltas', () => {
  it('touches nothing for a tile nobody has edited', async () => {
    const server = createFakeServer();
    const scene = createEditorSceneModel();
    scene.insert(TOWER, LAMP, at(0, 0, 0));
    const before = JSON.stringify(scene.snapshot());

    const applied = await loadAndApplyTileDeltas(scene, TILE_A, { fetchImpl: server.fetchImpl });

    expect(applied.exists).toBe(false);
    expect(applied.pinned.size).toBe(0);
    expect(JSON.stringify(scene.snapshot())).toBe(before);
  });

  it('lets a human height beat the generated one, and pins the feature against the rules', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 42)])]);
    const scene = createEditorSceneModel();
    scene.insert(TOWER, LAMP, at(0, 0, 0));
    scene.setHeight(TOWER, 18);

    const applied = await loadAndApplyTileDeltas(scene, TILE_A, { fetchImpl: server.fetchImpl });

    expect(scene.snapshot()[0]?.heightM).toBe(42);
    expect([...applied.pinned]).toEqual([TOWER]);
  });

  it('reports deltas authored against an older bake without dropping them', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 42)])]);
    const scene = createEditorSceneModel();

    const applied = await loadAndApplyTileDeltas(scene, TILE_A, {
      fetchImpl: server.fetchImpl,
      bakeRevision: 9,
    });

    // Authored against revision 7. Flagged, and applied anyway — the building is still
    // that tall, whatever the generator has learned since.
    expect(applied.stale.map((delta) => delta.deltaId)).toEqual(['s.1']);
    expect(scene.snapshot()[0]?.heightM).toBe(42);
  });

  it('flags only the deltas from another bake', () => {
    const log = [height('s.1', 100, 12), { ...height('s.2', 200, 18), baseBakeRevision: 9 }];

    expect(deltasAgainstStaleBake(log, 9).map((delta) => delta.deltaId)).toEqual(['s.1']);
    expect(deltasAgainstStaleBake(log, 7).map((delta) => delta.deltaId)).toEqual(['s.2']);
  });

  it('replays out-of-order deltas in (ts, deltaId) order, not document order', () => {
    const scene = createEditorSceneModel();
    applyDeltaLog(scene, [height('s.2', 200, 60), height('s.1', 100, 30)]);

    expect(scene.snapshot()[0]?.heightM).toBe(60);
  });

  it('keeps the generated placement when a replace carries no transform', () => {
    const scene = createEditorSceneModel();
    scene.insert(TOWER, LAMP, at(3, 0, 4));
    applyDeltaLog(scene, [
      {
        deltaId: 's.1',
        op: 'replace',
        author: 'deetschoe',
        ts: 100,
        baseBakeRevision: 7,
        target: TOWER,
        modelId: modelId('warehouse'),
        transform: null,
      },
    ]);

    const state = scene.snapshot()[0];
    expect(state?.modelId).toBe('mdl_warehouse');
    expect(state?.transform).toEqual(at(3, 0, 4));
  });
});

/**
 * The gate from ROADMAP.md: edit twenty buildings, regenerate the base from scratch, and
 * confirm all twenty edits re-apply.
 *
 * The re-bake here is simulated — a second generator run producing the same stable feature
 * ids at a different revision with different geometry — because `pipeline/` is a Node
 * package this browser test cannot invoke. What it does exercise for real is everything
 * downstream of the bake: the commands, the projection, the merge, the document on the
 * server, the reload, and `applyDeltaLog`. An end-to-end run against a genuine
 * `pnpm --filter @grandfun/pipeline bake` still belongs in the pipeline's own suite.
 */
describe('the re-bake gate', () => {
  /** The bake this session was authored against, per the roadmap task. */
  const BASE_BAKE_REVISION = 107_261_721;
  /** The generator improved and every tile was re-baked. This is the whole point. */
  const NEXT_BAKE_REVISION = 107_261_722;

  const BUILDING_COUNT = 24;
  const EDITED_COUNT = 20;
  const WAREHOUSE = modelId('warehouse');
  const GENERATED = modelId('extrusion');
  const PLACED = sourceFeatureId('grandfun', 'gate/00000001');

  const building = (index: number): SourceFeatureId =>
    sourceFeatureId('osm', `way/${String(1000 + index)}`);

  /**
   * One generator run over tile A. `insert` stands in for "the bake put this in the
   * scene"; the headless scene model has no other way to receive base geometry.
   */
  function bake(heightM: number, footprintZ: number): EditorSceneModel {
    const scene = createEditorSceneModel();
    for (let index = 0; index < BUILDING_COUNT; index += 1) {
      const featureId = building(index);
      scene.insert(featureId, GENERATED, at(index * 8, 0, footprintZ));
      scene.setHeight(featureId, heightM);
    }
    return scene;
  }

  function statesOf(scene: EditorSceneModel): Map<SourceFeatureId, EditorObjectState> {
    return new Map(scene.snapshot().map((state) => [state.featureId, state]));
  }

  it('re-applies twenty building edits onto a scene regenerated from scratch', async () => {
    const server = createFakeServer();
    const first = bake(31, 0);
    let tick = 1_700_000_000_000;
    const session = createEditSession({
      sessionId: 'gate',
      author: 'deetschoe',
      baseBakeRevision: BASE_BAKE_REVISION,
      clock: () => (tick += 1),
    });
    const stack = createCommandStack({ scene: first, session });

    // Twenty buildings, four different ops, the way an afternoon of art direction looks.
    for (let index = 0; index < 12; index += 1) {
      stack.execute(createSetHeightCommand({ target: building(index), from: 31, to: 40 + index }));
    }
    for (let index = 12; index < 16; index += 1) {
      stack.execute(
        createMoveCommand({
          target: building(index),
          from: at(index * 8, 0, 0),
          to: at(index * 8, 0, 25),
        }),
      );
    }
    for (let index = 16; index < 18; index += 1) {
      stack.execute(
        createReplaceCommand({
          target: building(index),
          modelId: WAREHOUSE,
          transform: null,
          previousModelId: null,
          previousTransform: null,
        }),
      );
    }
    for (let index = 18; index < EDITED_COUNT; index += 1) {
      stack.execute(createDeleteCommand({ target: building(index) }));
    }
    // A freeform placement, which has no OSM feature to anchor to and is therefore minted
    // in the `grandfun` namespace.
    stack.execute(createAddCommand({ featureId: PLACED, modelId: LAMP, transform: at(30, 0, 30) }));

    await publishStackDeltas({
      stack,
      fetchImpl: server.fetchImpl,
      tileOfFeature: (featureId) => (featureId === PLACED ? null : TILE_A),
    });

    const document = server.stored(TILE_A);
    expect(document?.deltas).toHaveLength(EDITED_COUNT + 1);
    expect(document?.deltas.every((delta) => delta.author === 'deetschoe')).toBe(true);
    expect(document?.deltas.every((delta) => delta.baseBakeRevision === BASE_BAKE_REVISION)).toBe(
      true,
    );

    // ---- the re-bake: same ids, new revision, geometry the generator changed ----
    const regenerated = bake(37, 6);
    const applied = await loadAndApplyTileDeltas(regenerated, TILE_A, {
      fetchImpl: server.fetchImpl,
      bakeRevision: NEXT_BAKE_REVISION,
    });

    expect(applied.pinned.size).toBe(EDITED_COUNT + 1);
    // Every edit predates this bake, and every edit survived it.
    expect(applied.stale).toHaveLength(EDITED_COUNT + 1);

    const states = statesOf(regenerated);
    for (let index = 0; index < 12; index += 1) {
      expect(states.get(building(index))?.heightM).toBe(40 + index);
    }
    for (let index = 12; index < 16; index += 1) {
      expect(states.get(building(index))?.transform?.position.z).toBe(25);
    }
    for (let index = 16; index < 18; index += 1) {
      expect(states.get(building(index))?.modelId).toBe(WAREHOUSE);
      // The replacement kept the *new* bake's placement, which is what `transform: null`
      // is for: a re-bake that nudges a footprint must move the replacement with it.
      expect(states.get(building(index))?.transform?.position.z).toBe(6);
    }
    for (let index = 18; index < EDITED_COUNT; index += 1) {
      expect(states.get(building(index))?.hidden).toBe(true);
    }
    expect(states.get(PLACED)?.modelId).toBe(LAMP);

    // The four buildings nobody touched are pure regenerated output, improved heights and
    // all. If a delta leaked onto them, the log is composing more than it edited.
    for (let index = EDITED_COUNT; index < BUILDING_COUNT; index += 1) {
      const state = states.get(building(index));
      expect(state?.heightM).toBe(37);
      expect(state?.transform?.position.z).toBe(6);
      expect(applied.pinned.has(building(index))).toBe(false);
    }
  });

  it('re-applies just as well from a document merged out of two sessions', async () => {
    // The second author's log, already on disk, interleaved in time with this session's.
    const server = createFakeServer([
      documentOf(TILE_A, [
        {
          deltaId: 'other.1',
          op: 'setHeight',
          author: 'dieter',
          ts: 1_700_000_000_500,
          baseBakeRevision: BASE_BAKE_REVISION,
          target: building(0),
          heightM: 99,
        },
      ]),
    ]);

    let tick = 1_700_000_000_000;
    const first = bake(31, 0);
    const session = createEditSession({
      sessionId: 'gate2',
      author: 'deetschoe',
      baseBakeRevision: BASE_BAKE_REVISION,
      clock: () => (tick += 1),
    });
    const stack = createCommandStack({ scene: first, session });
    // Authored before the other session's edit, so composition must put it first and the
    // other author's 99 m must win on disk and after the re-bake.
    stack.execute(createSetHeightCommand({ target: building(0), from: 31, to: 44 }));

    await publishStackDeltas({ stack, fetchImpl: server.fetchImpl, tileOfFeature: () => TILE_A });

    const regenerated = bake(37, 6);
    await loadAndApplyTileDeltas(regenerated, TILE_A, { fetchImpl: server.fetchImpl });

    expect(statesOf(regenerated).get(building(0))?.heightM).toBe(99);
  });

  it('re-applies unchanged when the log is loaded twice', async () => {
    const server = createFakeServer([documentOf(TILE_A, [height('s.1', 100, 42, building(0))])]);
    const once = bake(37, 6);
    const twice = bake(37, 6);

    await loadAndApplyTileDeltas(once, TILE_A, { fetchImpl: server.fetchImpl });
    await loadAndApplyTileDeltas(twice, TILE_A, { fetchImpl: server.fetchImpl });
    await loadAndApplyTileDeltas(twice, TILE_A, { fetchImpl: server.fetchImpl });

    expect(JSON.stringify(twice.snapshot())).toBe(JSON.stringify(once.snapshot()));
  });
});
