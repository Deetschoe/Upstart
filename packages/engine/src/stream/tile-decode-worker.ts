/**
 * The decode worker: glTF parsing, off the main thread.
 *
 * Parsing the largest tile in the Mission bake (`sf_m002_p007`, 583 KB, 151 nodes) costs
 * 4–9 ms. A 60 fps frame is 16.7 ms, so one tile arriving mid-frame is a visible hitch and
 * three arriving together — which is exactly what happens when the car crosses a tile
 * boundary at speed — is a dropped frame with a fetch stall on the end of it. That is the
 * whole justification for this file: the work is not enormous, but it is unschedulable on
 * the main thread and perfectly schedulable off it.
 *
 * It also paints the tile (`./tile-paint.js`), which is another 2–4 ms of walking triangles that
 * the main thread has no reason to see.
 *
 * The worker owns no state. It answers `{ id, bytes }` with `{ id, ok, payload }` and
 * forgets the job, so a teleport that drops every pending tile costs nothing to clean up.
 * The decoded buffers are *transferred* back rather than cloned — they are dead on this
 * side the moment they are sent, and a tile is half a megabyte.
 *
 * Nothing here touches the DOM or the GPU: a baked tile carries no textures at all
 * (colour is per-vertex, CLAUDE.md §4), which is what makes `GLTFLoader` safe to run in a
 * worker with no image decoding available.
 */

import {
  decodeTileGeometry,
  tilePayloadTransferables,
  type TileDecodeRequest,
  type TileDecodeResponse,
} from './tile-decode.js';
import { paintTile } from './tile-paint.js';

/**
 * The bit of `DedicatedWorkerGlobalScope` this file uses.
 *
 * Declared locally because the repository compiles against the DOM lib, where `self` is a
 * `Window` and `postMessage` has a completely different signature (`targetOrigin`, not a
 * transfer list). Adding the `webworker` lib would apply it to every browser file and
 * would make `document` disappear from the ones that legitimately use it.
 */
interface DedicatedWorkerScope {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown, transfer: readonly ArrayBuffer[]): void;
}

function isDecodeRequest(value: unknown): value is TileDecodeRequest {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return typeof candidate['id'] === 'number' && candidate['bytes'] instanceof ArrayBuffer;
}

const scope = globalThis as unknown as DedicatedWorkerScope;

scope.onmessage = (event): void => {
  const request = event.data;
  if (!isDecodeRequest(request)) {
    // Not ours. HMR clients, extensions and devtools all post to worker ports, and a
    // silent ignore is the only correct response to a message with no job id in it.
    return;
  }

  decodeTileGeometry(request.bytes).then(
    (decoded) => {
      const payload = paintTile(decoded);
      const response: TileDecodeResponse = { id: request.id, ok: true, payload };
      scope.postMessage(response, tilePayloadTransferables(payload));
    },
    (cause: unknown) => {
      const response: TileDecodeResponse = {
        id: request.id,
        ok: false,
        // The `Error` itself is structured-cloneable, but its prototype is not: it would
        // arrive as a plain object and `instanceof TileDecodeError` would be false. The
        // message is the part that carries information, so only the message crosses.
        message: cause instanceof Error ? cause.message : String(cause),
      };
      scope.postMessage(response, []);
    },
  );
};
