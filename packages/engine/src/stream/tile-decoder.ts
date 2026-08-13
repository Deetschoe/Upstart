/**
 * Where a tile's bytes get decoded — and what happens when they cannot be decoded there.
 *
 * The decoder is a two-mode thing on purpose. `worker` mode is what ships: parsing happens
 * on another thread and the main thread never sees the 4–9 ms. `inline` mode is what runs
 * in Node (there is no `Worker`), what runs if the worker fails to start, and what every
 * test uses — and it is a genuine fallback, not a stub, because a browser that refuses to
 * spawn a module worker should still render a city.
 *
 * Failure is one-way and quiet: the first worker-level error tears the worker down, and
 * every job from then on — including the one that failed — is retried inline. A streamer
 * that half-works because half its workers died is worse than one that is simply slower.
 */

import {
  decodeTileGeometry,
  isTileDecodeResponse,
  TileDecodeError,
  type TileDecodeRequest,
  type TileGeometryPayload,
} from './tile-decode.js';

export type TileDecodeMode = 'worker' | 'inline';

export interface TileDecoder {
  /** Decodes one LOD's bytes. The caller keeps ownership of `bytes`. */
  decode(bytes: ArrayBuffer): Promise<TileGeometryPayload>;
  /** Which path the *next* decode will take. Flips to `inline` if the worker dies. */
  readonly mode: TileDecodeMode;
  /** Terminates the worker. In-flight jobs reject. */
  dispose(): void;
}

export interface TileDecoderOptions {
  /**
   * Force a mode. Defaults to `worker` where `Worker` exists and `inline` where it does
   * not, which is the only difference between a browser and a test.
   */
  readonly mode?: TileDecodeMode;
}

interface PendingJob {
  readonly bytes: ArrayBuffer;
  readonly resolve: (payload: TileGeometryPayload) => void;
  readonly reject: (reason: unknown) => void;
}

/**
 * Spawns the decode worker, or returns `null` if this environment has none.
 *
 * The URL is written with a `.ts` extension deliberately. `new Worker(new URL(...))` is
 * not an import — TypeScript never resolves the string, and Vite's worker plugin matches
 * the literal path against a real file on disk, which is `.ts`. Spelling it `.js` here
 * (the house rule for actual imports) leaves Vite with nothing to bundle.
 */
function spawnWorker(): Worker | null {
  if (typeof Worker !== 'function') {
    return null;
  }
  try {
    return new Worker(new URL('./tile-decode-worker.ts', import.meta.url), { type: 'module' });
  } catch {
    // A CSP that forbids worker-src, or a bundler that did not emit the chunk. Neither is
    // worth failing a city over.
    return null;
  }
}

export function createTileDecoder(options?: TileDecoderOptions): TileDecoder {
  const requested: TileDecodeMode =
    options?.mode ?? (typeof Worker === 'function' ? 'worker' : 'inline');

  let worker: Worker | null = requested === 'worker' ? spawnWorker() : null;
  const pending = new Map<number, PendingJob>();
  let nextJobId = 1;

  /** Moves every outstanding job to the inline path and forgets the worker. */
  function fallBackToInline(reason: string): void {
    const failed = [...pending.values()];
    pending.clear();
    worker?.terminate();
    worker = null;
    console.warn(`Tile decode worker unavailable (${reason}); decoding on the main thread.`);
    for (const job of failed) {
      decodeTileGeometry(job.bytes).then(job.resolve, job.reject);
    }
  }

  if (worker !== null) {
    worker.onmessage = (event: MessageEvent): void => {
      const response: unknown = event.data;
      if (!isTileDecodeResponse(response)) {
        return;
      }
      const job = pending.get(response.id);
      if (job === undefined) {
        return;
      }
      pending.delete(response.id);
      if (response.ok) {
        job.resolve(response.payload);
      } else {
        job.reject(new TileDecodeError(response.message));
      }
    };
    worker.onerror = (): void => {
      fallBackToInline('the worker raised an error');
    };
    worker.onmessageerror = (): void => {
      fallBackToInline('a worker message could not be deserialised');
    };
  }

  return {
    decode(bytes: ArrayBuffer): Promise<TileGeometryPayload> {
      const active = worker;
      if (active === null) {
        return decodeTileGeometry(bytes);
      }
      return new Promise<TileGeometryPayload>((resolve, reject) => {
        const id = nextJobId;
        nextJobId += 1;
        pending.set(id, { bytes, resolve, reject });
        const request: TileDecodeRequest = { id, bytes };
        // Cloned on the way out, transferred on the way back. Transferring the request
        // would save one memcpy of ~580 KB — around a tenth of a millisecond — and would
        // detach the buffer, leaving nothing to retry with if the worker then dies. The
        // response has no such problem: those buffers are dead on the worker side anyway.
        active.postMessage(request);
      });
    },

    get mode(): TileDecodeMode {
      return worker === null ? 'inline' : 'worker';
    },

    dispose(): void {
      for (const job of pending.values()) {
        job.reject(new TileDecodeError('Tile decoder was disposed while a decode was in flight'));
      }
      pending.clear();
      worker?.terminate();
      worker = null;
    },
  };
}
