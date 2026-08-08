/**
 * The GLB container. glTF 2.0 specification, §4.4.
 *
 * A binary glTF is a 12-byte header followed by chunks. The bake writes exactly two: JSON
 * then BIN, in that order, which the spec requires. Both chunks are padded to a four-byte
 * boundary — JSON with spaces (0x20), BIN with zeros — and the trailing pad is part of the
 * chunk length, not extra.
 *
 * Written by hand rather than pulled from a library because the whole output is three
 * accessors' worth of data and a dependency would be a larger surface than the format.
 * Also because `AssetRef.byteLength` has to be exactly right or the runtime rejects the
 * asset at the boundary, and "exactly right" is easier to guarantee when you emit the
 * bytes yourself.
 */

import { OutputError } from '../core/errors.js';

const MAGIC = 0x46546c67; // 'glTF'
const VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;

/** Rounds up to the next multiple of four. */
export function padTo4(byteLength: number): number {
  return (byteLength + 3) & ~3;
}

/**
 * Packs a glTF JSON document and its binary buffer into a GLB.
 *
 * `json` must already reference the binary chunk as buffer 0 with no `uri`, and its
 * `byteLength` must equal `binary.byteLength` — unpadded. The spec allows the BIN chunk to
 * be longer than the buffer it carries because of alignment padding, and conflating the two
 * produces a file that every validator rejects for a reason that takes an hour to find.
 */
export function packGlb(json: Uint8Array, binary: Uint8Array): Uint8Array {
  const jsonPadded = padTo4(json.byteLength);
  const binaryPadded = padTo4(binary.byteLength);
  const total = HEADER_BYTES + CHUNK_HEADER_BYTES + jsonPadded + CHUNK_HEADER_BYTES + binaryPadded;

  if (total > 0xffff_ffff) {
    throw new OutputError(`GLB would be ${String(total)} bytes, beyond the uint32 length field`);
  }

  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let offset = 0;

  view.setUint32(offset, MAGIC, true);
  view.setUint32(offset + 4, VERSION, true);
  view.setUint32(offset + 8, total, true);
  offset += HEADER_BYTES;

  view.setUint32(offset, jsonPadded, true);
  view.setUint32(offset + 4, CHUNK_JSON, true);
  offset += CHUNK_HEADER_BYTES;
  out.set(json, offset);
  // JSON pads with spaces so the chunk stays parseable if anything reads it as text.
  out.fill(0x20, offset + json.byteLength, offset + jsonPadded);
  offset += jsonPadded;

  view.setUint32(offset, binaryPadded, true);
  view.setUint32(offset + 4, CHUNK_BIN, true);
  offset += CHUNK_HEADER_BYTES;
  out.set(binary, offset);
  // The BIN pad is already zero from the allocation; being explicit costs nothing and
  // means this stays correct if the allocation ever changes.
  out.fill(0, offset + binary.byteLength, offset + binaryPadded);

  return out;
}

/**
 * Reads a GLB back into its two chunks.
 *
 * Used by the validator, which re-opens every emitted file rather than trusting the writer.
 * A bake that only ever validates its own in-memory intent is not validating anything.
 */
export function unpackGlb(
  bytes: Uint8Array,
  locator: string,
): {
  readonly json: Uint8Array;
  readonly binary: Uint8Array;
} {
  if (bytes.byteLength < HEADER_BYTES) {
    throw new OutputError(
      `${locator}: file is ${String(bytes.byteLength)} bytes, too short for a GLB header`,
    );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC) {
    throw new OutputError(`${locator}: not a GLB — magic is not 'glTF'`);
  }
  if (view.getUint32(4, true) !== VERSION) {
    throw new OutputError(`${locator}: GLB version ${String(view.getUint32(4, true))}, expected 2`);
  }
  const declared = view.getUint32(8, true);
  if (declared !== bytes.byteLength) {
    throw new OutputError(
      `${locator}: GLB header declares ${String(declared)} bytes but the file is ` +
        `${String(bytes.byteLength)}`,
    );
  }

  let offset = HEADER_BYTES;
  let json: Uint8Array | null = null;
  let binary: Uint8Array | null = null;

  while (offset + CHUNK_HEADER_BYTES <= bytes.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const start = offset + CHUNK_HEADER_BYTES;
    const end = start + chunkLength;
    if (end > bytes.byteLength) {
      throw new OutputError(`${locator}: chunk at ${String(offset)} runs past the end of the file`);
    }
    if (chunkType === CHUNK_JSON && json === null) json = bytes.subarray(start, end);
    else if (chunkType === CHUNK_BIN && binary === null) binary = bytes.subarray(start, end);
    offset = end;
  }

  if (json === null) throw new OutputError(`${locator}: GLB has no JSON chunk`);
  return { json, binary: binary ?? new Uint8Array(0) };
}
