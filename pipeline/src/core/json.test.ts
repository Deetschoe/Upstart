import { describe, expect, it } from 'vitest';
import { OutputError } from './errors.js';
import { decodeJson, encodeJson, encodeSelfSizedJson } from './json.js';

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe('encodeJson', () => {
  it('writes two-space indent and a trailing newline', () => {
    expect(decode(encodeJson({ a: 1, b: [2] }))).toBe('{\n  "a": 1,\n  "b": [\n    2\n  ]\n}\n');
  });

  it('preserves the order the object was built in', () => {
    // Not sorted: manifests are built as literals in one place, and insertion order is what
    // makes a re-bake byte-identical and a manifest diff readable.
    const text = decode(encodeJson({ z: 1, a: 2 }));
    expect(text.indexOf('"z"')).toBeLessThan(text.indexOf('"a"'));
  });

  it('rejects undefined rather than silently dropping the key', () => {
    // `exactOptionalPropertyTypes` makes "absent" and "present but undefined" different
    // intents that serialise to the same bytes. Only one of them is ever correct.
    expect(() => encodeJson({ a: 1, b: undefined })).toThrow(OutputError);
    expect(() => encodeJson({ a: 1, b: undefined })).toThrow('$.b is undefined');
    expect(() => encodeJson({ nested: { list: [{ deep: undefined }] } })).toThrow(
      '$.nested.list[0].deep is undefined',
    );
  });

  it('rejects non-finite numbers', () => {
    expect(() => encodeJson({ x: Number.NaN })).toThrow('$.x is NaN');
    expect(() => encodeJson({ x: Number.POSITIVE_INFINITY })).toThrow('$.x is Infinity');
  });

  it('rejects negative zero', () => {
    expect(() => encodeJson({ x: -0 })).toThrow('$.x is -0');
    expect(() => encodeJson({ x: 0 })).not.toThrow();
  });

  it('rejects values JSON cannot round-trip', () => {
    expect(() => encodeJson({ x: 1n })).toThrow('$.x is a bigint');
    expect(() => encodeJson({ x: () => 1 })).toThrow('$.x is a function');
  });

  it('allows null', () => {
    expect(decode(encodeJson({ x: null }))).toBe('{\n  "x": null\n}\n');
  });
});

describe('encodeSelfSizedJson', () => {
  it('converges on a document that states its own byte length', () => {
    const { value, bytes } = encodeSelfSizedJson((selfByteLength) => ({
      totalByteLength: selfByteLength,
    }));
    expect(value.totalByteLength).toBe(bytes.byteLength);
    expect(decodeJson(bytes, 'test') as { totalByteLength: number }).toEqual({
      totalByteLength: bytes.byteLength,
    });
  });

  it('converges when the digit count grows mid-solve', () => {
    // The pathological case the loop exists for: crossing a power of ten adds a byte to the
    // document, which changes the number, which must not change the byte count again.
    const { value, bytes } = encodeSelfSizedJson((selfByteLength) => ({
      total: selfByteLength + 9_950,
      filler: 'x'.repeat(40),
    }));
    expect(value.total).toBe(bytes.byteLength + 9_950);
  });

  it('refuses a builder that is not a function of its argument', () => {
    // Grows by one byte per pass regardless of the guess, so the fixed point never exists.
    // Better to say so than to ship a manifest whose declared size is a pass out of date.
    let calls = 0;
    expect(() =>
      encodeSelfSizedJson(() => {
        calls += 1;
        return { pad: 'x'.repeat(calls) };
      }),
    ).toThrow(OutputError);
    expect(calls).toBe(8);
  });
});

describe('decodeJson', () => {
  it('round-trips', () => {
    expect(decodeJson(encodeJson({ a: [1, 'two', null] }), 'test')).toEqual({
      a: [1, 'two', null],
    });
  });

  it('names the file that failed', () => {
    const bytes = new TextEncoder().encode('{not json');
    expect(() => decodeJson(bytes, 'tiles/sf_p000_p005.json')).toThrow(
      'tiles/sf_p000_p005.json is not valid JSON',
    );
  });
});
