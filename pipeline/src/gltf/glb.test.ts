import { describe, expect, it } from 'vitest';
import { OutputError } from '../core/errors.js';
import { packGlb, padTo4, unpackGlb } from './glb.js';

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** A minimal but honest glTF JSON chunk: buffer 0, no uri, length matching the BIN payload. */
const jsonFor = (binaryLength: number): Uint8Array =>
  utf8(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: binaryLength }] }));

describe('padTo4', () => {
  it('rounds up to the next multiple of four and leaves multiples alone', () => {
    expect([0, 1, 2, 3, 4, 5, 8, 9, 4095].map(padTo4)).toEqual([0, 4, 4, 4, 4, 8, 8, 12, 4096]);
  });
});

describe('packGlb', () => {
  it('writes the header the spec describes', () => {
    const binary = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const glb = packGlb(jsonFor(binary.byteLength), binary);
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);

    expect(decode(glb.subarray(0, 4))).toBe('glTF');
    expect(view.getUint32(4, true)).toBe(2);
    // The total in the header is the authority the runtime checks `byteLength` against.
    expect(view.getUint32(8, true)).toBe(glb.byteLength);
  });

  it('puts JSON first and BIN second, as §4.4.3 requires', () => {
    const binary = new Uint8Array([9, 9, 9, 9]);
    const json = jsonFor(binary.byteLength);
    const glb = packGlb(json, binary);
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);

    expect(decode(glb.subarray(16, 20))).toBe('JSON');
    const jsonLength = view.getUint32(12, true);
    expect(decode(glb.subarray(20 + jsonLength + 4, 20 + jsonLength + 8))).toBe('BIN\0');
  });

  it('pads JSON with spaces so the chunk stays readable as text', () => {
    // 0x00 would also be legal padding, but a JSON chunk that still parses when someone
    // dumps it with `strings` is worth the same number of bytes.
    const json = utf8('{"asset":{"version":"2.0"}}'); // 27 bytes → one byte of pad
    const glb = packGlb(json, new Uint8Array(0));
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLength = view.getUint32(12, true);

    expect(json.byteLength).toBe(27);
    expect(jsonLength).toBe(28);
    expect(glb[20 + 27]).toBe(0x20);
    expect(decode(glb.subarray(20, 20 + jsonLength)).trimEnd()).toBe('{"asset":{"version":"2.0"}}');
    expect(() => JSON.parse(decode(glb.subarray(20, 20 + jsonLength))) as unknown).not.toThrow();
  });

  it('pads BIN with zeros and counts the pad in the chunk length', () => {
    // The chunk length includes the pad; the buffer's `byteLength` in the JSON does not.
    // Conflating them produces a file every validator rejects for a reason that takes an
    // hour to find.
    const binary = new Uint8Array([7, 7, 7, 7, 7]); // 5 bytes → three bytes of pad
    const glb = packGlb(jsonFor(binary.byteLength), binary);
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLength = view.getUint32(12, true);
    const binaryChunkAt = 20 + jsonLength;

    expect(view.getUint32(binaryChunkAt, true)).toBe(8);
    const payload = glb.subarray(binaryChunkAt + 8, binaryChunkAt + 8 + 8);
    expect([...payload]).toEqual([7, 7, 7, 7, 7, 0, 0, 0]);

    const parsed = JSON.parse(decode(glb.subarray(20, 20 + jsonLength))) as {
      buffers: { byteLength: number }[];
    };
    expect(parsed.buffers[0]?.byteLength).toBe(5);
  });

  it('reports a total that is always a multiple of four', () => {
    for (const [jsonLength, binaryLength] of [
      [1, 1],
      [27, 5],
      [64, 64],
      [100, 3],
    ] as const) {
      const glb = packGlb(new Uint8Array(jsonLength), new Uint8Array(binaryLength));
      expect(glb.byteLength % 4).toBe(0);
      expect(glb.byteLength).toBe(12 + 8 + padTo4(jsonLength) + 8 + padTo4(binaryLength));
    }
  });

  it('handles an empty binary chunk', () => {
    const glb = packGlb(utf8('{}'), new Uint8Array(0));
    expect(glb.byteLength).toBe(12 + 8 + 4 + 8);
    expect(unpackGlb(glb, 'empty.glb').binary).toHaveLength(0);
  });
});

describe('unpackGlb', () => {
  it('recovers exactly what was packed', () => {
    const binary = Uint8Array.from({ length: 37 }, (_unused, index) => index);
    const json = jsonFor(binary.byteLength);
    const { json: readJson, binary: readBinary } = unpackGlb(packGlb(json, binary), 'tile.glb');

    // The JSON chunk carries its pad; trimming it is the caller's job and the trailing
    // spaces are legal whitespace to any JSON parser.
    expect(decode(readJson).trimEnd()).toBe(decode(json));
    expect([...readBinary.subarray(0, binary.byteLength)]).toEqual([...binary]);
    expect(readBinary.byteLength).toBe(40);
  });

  it('reads back a real round trip byte for byte', () => {
    const binary = Uint8Array.from({ length: 1_024 }, (_unused, index) => (index * 31) % 256);
    const json = jsonFor(binary.byteLength);
    const once = packGlb(json, binary);
    const chunks = unpackGlb(once, 'tile.glb');
    expect([...packGlb(json, chunks.binary.subarray(0, binary.byteLength))]).toEqual([...once]);
  });

  it('names the file and the reason for every malformed input', () => {
    // The validator re-opens every emitted file rather than trusting the writer, so these
    // messages are what a broken bake actually says out loud.
    expect(() => unpackGlb(new Uint8Array(8), 'sf_p000_p005/lod0.glb')).toThrow(
      'sf_p000_p005/lod0.glb: file is 8 bytes, too short for a GLB header',
    );
    expect(() => unpackGlb(utf8('<html>404 Not Found</html>'), 'tile.glb')).toThrow(
      "tile.glb: not a GLB — magic is not 'glTF'",
    );
    expect(() => unpackGlb(new Uint8Array(8), 'tile.glb')).toThrow(OutputError);
  });

  it('rejects a version it cannot read', () => {
    const glb = packGlb(utf8('{}'), new Uint8Array(4));
    new DataView(glb.buffer, glb.byteOffset, glb.byteLength).setUint32(4, 1, true);
    expect(() => unpackGlb(glb, 'tile.glb')).toThrow('tile.glb: GLB version 1, expected 2');
  });

  it('rejects a file whose header disagrees with its size', () => {
    // Exactly what a truncated upload or a half-written file looks like, and the check that
    // makes `AssetRef.byteLength` meaningful rather than decorative.
    const glb = packGlb(jsonFor(8), new Uint8Array(8));
    const truncated = glb.slice(0, glb.byteLength - 4);
    expect(() => unpackGlb(truncated, 'tile.glb')).toThrow(
      `tile.glb: GLB header declares ${String(glb.byteLength)} bytes but the file is ` +
        `${String(truncated.byteLength)}`,
    );
  });

  it('rejects a chunk that claims more bytes than the file holds', () => {
    const glb = packGlb(jsonFor(8), new Uint8Array(8));
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    view.setUint32(12, 4_096, true);
    expect(() => unpackGlb(glb, 'tile.glb')).toThrow(
      'tile.glb: chunk at 12 runs past the end of the file',
    );
  });

  it('rejects a GLB with no JSON chunk', () => {
    const glb = packGlb(jsonFor(8), new Uint8Array(8));
    // Relabel the JSON chunk as BIN, leaving nothing to describe the file.
    new DataView(glb.buffer, glb.byteOffset, glb.byteLength).setUint32(16, 0x004e_4942, true);
    expect(() => unpackGlb(glb, 'tile.glb')).toThrow('tile.glb: GLB has no JSON chunk');
  });

  it('reads a GLB whose bytes are a view into a larger buffer', () => {
    // `readFileSync` hands back exactly this shape, and a DataView built on `.buffer`
    // without the offset reads the wrong bytes — silently, which is the problem.
    const binary = new Uint8Array([1, 2, 3, 4]);
    const glb = packGlb(jsonFor(4), binary);
    const padded = new Uint8Array(glb.byteLength + 16);
    padded.set(glb, 8);
    const view = padded.subarray(8, 8 + glb.byteLength);
    expect([...unpackGlb(view, 'tile.glb').binary]).toEqual([1, 2, 3, 4]);
  });
});
