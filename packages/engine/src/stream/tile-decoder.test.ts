import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TileDecodeError,
  type TileDecodeResponse,
  type TileGeometryPayload,
} from './tile-decode.js';
import { createTileDecoder } from './tile-decoder.js';

/**
 * A `Worker` that never does any work.
 *
 * Node has no `Worker` global, so without this every test here would exercise the inline
 * path and the interesting half of this file — what happens when the worker answers, and
 * what happens when it dies — would be untested. Driving the callbacks by hand is also the
 * only way to reproduce `onerror` deterministically.
 */
class FakeWorker {
  static instances: FakeWorker[] = [];

  onmessage: ((event: { readonly data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;

  readonly posted: { readonly message: unknown; readonly transfer: unknown }[] = [];
  terminated = false;

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(message: unknown, transfer?: unknown): void {
    this.posted.push({ message, transfer });
  }

  terminate(): void {
    this.terminated = true;
  }

  /** Answers the nth outstanding request as the real worker would. */
  reply(response: TileDecodeResponse): void {
    this.onmessage?.({ data: response });
  }

  static latest(): FakeWorker {
    const worker = FakeWorker.instances.at(-1);
    if (worker === undefined) {
      throw new Error('No worker was constructed');
    }
    return worker;
  }

  static requestId(index = 0): number {
    const posted = FakeWorker.latest().posted[index]?.message;
    return (posted as { id: number }).id;
  }
}

function useFakeWorker(): void {
  FakeWorker.instances = [];
  vi.stubGlobal('Worker', FakeWorker);
}

const EMPTY_PAYLOAD: TileGeometryPayload = { merged: [], batched: [], triangles: 0, skipped: [] };

const BAKE_TILE = new URL(
  '../../../../pipeline/out/mission16th/bake/tiles/sf_m002_p005/lod0.glb',
  import.meta.url,
);
const hasBake = existsSync(BAKE_TILE);

function bakeBytes(): ArrayBuffer {
  const file = readFileSync(BAKE_TILE);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createTileDecoder', () => {
  it('decodes on the main thread where there is no Worker', () => {
    // Node, and any browser whose CSP forbids worker-src. Not a stub: the city still has
    // to render, just more expensively.
    expect(createTileDecoder().mode).toBe('inline');
  });

  it('prefers a worker when the platform has one', () => {
    useFakeWorker();

    expect(createTileDecoder().mode).toBe('worker');
    expect(FakeWorker.instances).toHaveLength(1);
  });

  it('honours a forced mode', () => {
    useFakeWorker();

    expect(createTileDecoder({ mode: 'inline' }).mode).toBe('inline');
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it('resolves a decode with the payload the worker sent back', async () => {
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new ArrayBuffer(8));

    FakeWorker.latest().reply({ id: FakeWorker.requestId(), ok: true, payload: EMPTY_PAYLOAD });

    await expect(pending).resolves.toEqual(EMPTY_PAYLOAD);
  });

  it('rejects with a TileDecodeError when the worker reports a failure', async () => {
    // `Error` survives structured clone but its prototype does not, so only the message
    // crosses and the error type is reconstructed here.
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new ArrayBuffer(8));

    FakeWorker.latest().reply({ id: FakeWorker.requestId(), ok: false, message: 'not glTF' });

    await expect(pending).rejects.toBeInstanceOf(TileDecodeError);
    await expect(pending).rejects.toThrow('not glTF');
  });

  it('clones the request rather than transferring it', () => {
    // Transferring would save one memcpy and detach the caller's buffer, leaving the
    // fallback below nothing to retry with. This is the assertion that keeps that trade
    // from being silently reversed.
    useFakeWorker();
    const bytes = new ArrayBuffer(64);
    void createTileDecoder().decode(bytes);

    expect(FakeWorker.latest().posted[0]?.transfer).toBeUndefined();
    expect(bytes.byteLength).toBe(64);
  });

  it('keeps concurrent jobs apart', async () => {
    useFakeWorker();
    const decoder = createTileDecoder();
    const first = decoder.decode(new ArrayBuffer(8));
    const second = decoder.decode(new ArrayBuffer(8));

    // Answered out of order, which is what a worker with a queue actually does.
    FakeWorker.latest().reply({ id: FakeWorker.requestId(1), ok: true, payload: EMPTY_PAYLOAD });
    FakeWorker.latest().reply({ id: FakeWorker.requestId(0), ok: false, message: 'first failed' });

    await expect(second).resolves.toEqual(EMPTY_PAYLOAD);
    await expect(first).rejects.toThrow('first failed');
  });

  it('ignores a message that is not a decode response', async () => {
    // An HMR client or a browser extension posting to the same port must not be read as
    // geometry, and must not settle a job that is still outstanding.
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new ArrayBuffer(8));
    const worker = FakeWorker.latest();

    worker.onmessage?.({ data: { type: 'vite:beforeUpdate' } });
    worker.reply({ id: FakeWorker.requestId(), ok: true, payload: EMPTY_PAYLOAD });

    await expect(pending).resolves.toEqual(EMPTY_PAYLOAD);
  });

  it('retries outstanding jobs on the main thread when the worker dies', async () => {
    // The failure is one-way and quiet: a streamer that half-works because half its
    // workers died is worse than one that is simply slower.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new Uint8Array([1, 2, 3, 4]).buffer);
    const worker = FakeWorker.latest();

    worker.onerror?.();

    // The worker never answered, so a job that settles at all was re-run inline — and it
    // rejects because those four bytes are not glTF, not because it was abandoned.
    await expect(pending).rejects.toBeInstanceOf(TileDecodeError);
    expect(worker.terminated).toBe(true);
    expect(decoder.mode).toBe('inline');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('falls back on an undeserialisable message too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new Uint8Array([1, 2, 3, 4]).buffer);

    FakeWorker.latest().onmessageerror?.();

    await expect(pending).rejects.toBeInstanceOf(TileDecodeError);
    expect(decoder.mode).toBe('inline');
  });

  it('routes later decodes inline once it has fallen back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    useFakeWorker();
    const decoder = createTileDecoder();
    FakeWorker.latest().onerror?.();

    await expect(decoder.decode(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toBeInstanceOf(
      TileDecodeError,
    );
    // No second worker is spawned: the fallback is permanent for this decoder.
    expect(FakeWorker.instances).toHaveLength(1);
  });

  it('rejects in-flight jobs on dispose instead of leaving them pending', async () => {
    useFakeWorker();
    const decoder = createTileDecoder();
    const pending = decoder.decode(new ArrayBuffer(8));

    decoder.dispose();

    await expect(pending).rejects.toThrow(/disposed/);
    expect(FakeWorker.latest().terminated).toBe(true);
  });

  it('survives being disposed twice', () => {
    useFakeWorker();
    const decoder = createTileDecoder();
    decoder.dispose();

    expect(() => {
      decoder.dispose();
    }).not.toThrow();
  });
});

// Needs `pipeline/out/`, which is gitignored: a bake is regenerable and never committed.
describe.skipIf(!hasBake)('createTileDecoder against the mission16th bake', () => {
  it('decodes a real tile inline', async () => {
    const payload = await createTileDecoder({ mode: 'inline' }).decode(bakeBytes());

    expect(payload.triangles).toBe(5620);
    expect(payload.batched.length).toBeGreaterThan(0);
  });
});
