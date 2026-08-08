/**
 * JSON encoding for output files.
 *
 * Two constraints, both awkward:
 *
 * 1. **Determinism.** `JSON.stringify` preserves key insertion order, which is fine
 *    because the pipeline builds every object literally, in one place, in a fixed order.
 *    What is not fine is `undefined`: `exactOptionalPropertyTypes` lets an optional field
 *    be absent, and an absent field silently disappears from the output while a
 *    `undefined`-valued one does too — same bytes, different intent. `encodeJson` rejects
 *    `undefined` anywhere in the tree so the ambiguity cannot reach a file.
 *
 * 2. **Self-sizing.** `TileBudgetReport.totalByteLength` is documented as the sum of every
 *    asset *including the manifest's own size*, which is a fixed point: writing the number
 *    changes the length of the file the number describes. {@link encodeSelfSizedJson}
 *    solves it by iteration, which converges in at most a couple of passes because the
 *    only thing that changes is the digit count of one integer.
 */

import { OutputError, SourceDataError } from './errors.js';

const ENCODER = new TextEncoder();

/** Throws if the tree contains anything JSON cannot round-trip faithfully. */
function assertEncodable(value: unknown, path: string): void {
  if (value === null) return;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return;
    case 'number':
      if (!Number.isFinite(value)) {
        throw new OutputError(`${path} is ${String(value)}; JSON cannot represent it`);
      }
      if (Object.is(value, -0)) {
        throw new OutputError(`${path} is -0; normalise it with roundTo before serialising`);
      }
      return;
    case 'object':
      break;
    default:
      throw new OutputError(`${path} is a ${typeof value}, which cannot be serialised`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      assertEncodable(item, `${path}[${String(index)}]`);
    });
    return;
  }
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item === undefined) {
      throw new OutputError(`${path}.${key} is undefined; omit the key or write null`);
    }
    assertEncodable(item, `${path}.${key}`);
  }
}

/**
 * Serialises to the exact bytes that will be written.
 *
 * Two-space indent and a trailing newline, which is both what Prettier produces for JSON
 * and what makes a manifest diff readable in review.
 */
export function encodeJson(value: unknown): Uint8Array {
  assertEncodable(value, '$');
  return ENCODER.encode(`${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Solves a document whose content depends on its own encoded length.
 *
 * `build(selfByteLength)` must be a pure function of its argument. The loop feeds back the
 * measured length until it stops changing; three passes is already generous, since going
 * from a 5-digit to a 6-digit byte count adds one byte and cannot cascade further.
 */
export function encodeSelfSizedJson<T>(build: (selfByteLength: number) => T): {
  readonly value: T;
  readonly bytes: Uint8Array;
} {
  let guess = 0;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const value = build(guess);
    const bytes = encodeJson(value);
    if (bytes.byteLength === guess) {
      return { value, bytes };
    }
    guess = bytes.byteLength;
  }
  throw new OutputError(
    'Self-sized JSON did not converge in 8 passes; `build` is probably not a pure ' +
      'function of its byte-length argument',
  );
}

/**
 * Parses JSON the pipeline itself wrote, attributing a failure to the file it came from.
 *
 * `OutputError` is the right class here and only here: a manifest or a lockfile that will
 * not parse is a bug in this program. For an upstream payload use
 * {@link decodeSourceJson} — `tools/run.mjs` prints the class name, and telling an operator
 * their bake is broken when a proxy served them a login page sends them to the wrong file.
 */
export function decodeJson(bytes: Uint8Array, locator: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch (cause) {
    throw new OutputError(`${locator} is not valid JSON`, { cause });
  }
}

/**
 * Parses a downloaded payload, attributing a failure to the dataset it came from.
 *
 * The failure this exists for is a captive portal, a proxy error page or a truncated
 * download: bytes that arrived with HTTP 200 and are not JSON at all. That is bad input,
 * not bad output, and the remedy is to look at the cache file rather than at the code.
 */
export function decodeSourceJson(bytes: Uint8Array, sourceId: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch (cause) {
    // The first bytes are the most useful thing to see: `<!doctype html` names the failure
    // outright, where a character offset does not.
    const head = new TextDecoder().decode(bytes.subarray(0, 48)).replace(/\s+/g, ' ').trim();
    throw new SourceDataError(
      sourceId,
      '$',
      `payload is not valid JSON; it begins ${JSON.stringify(head)}`,
      { cause },
    );
  }
}
