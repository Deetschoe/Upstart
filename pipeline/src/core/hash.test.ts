import { isAssetRef } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { requestFingerprint, sha256Hex } from './hash.js';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

describe('sha256Hex', () => {
  it('agrees with the published vectors', () => {
    // Pinned against the FIPS 180-4 examples rather than against our own implementation, so
    // a change of hash function fails here and not silently at a runtime digest check.
    expect(sha256Hex(new Uint8Array(0))).toBe(EMPTY_SHA256);
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('emits the exact form the contract accepts', () => {
    // The shared guard is what stands between a manifest and the runtime; uppercase hex or a
    // `sha256:` prefix would be rejected there, a long way from here.
    const digest = sha256Hex(new TextEncoder().encode('grandfun'));
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(isAssetRef({ uri: 'tiles/sf_p000_p005/lod0.glb', byteLength: 8, sha256: digest })).toBe(
      true,
    );
    expect(
      isAssetRef({
        uri: 'tiles/sf_p000_p005/lod0.glb',
        byteLength: 8,
        sha256: digest.toUpperCase(),
      }),
    ).toBe(false);
  });

  it('hashes the bytes, not the view', () => {
    // Every caller hands this a subarray of a larger ArrayBuffer — a GLB chunk sliced out of
    // a packed buffer. Hashing the whole backing store instead of the window would produce a
    // digest that no downloaded file can ever match.
    const backing = new Uint8Array([9, 9, 9, 0x61, 0x62, 0x63, 9, 9]);
    const window = backing.subarray(3, 6);
    expect(window.byteOffset).toBe(3);
    expect(sha256Hex(window)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('separates inputs that differ by one bit', () => {
    const a = sha256Hex(new Uint8Array([0, 0, 0, 0]));
    const b = sha256Hex(new Uint8Array([0, 0, 0, 1]));
    expect(a).not.toBe(b);
  });
});

describe('requestFingerprint', () => {
  it('is stable for the same request, which is what makes the cache a cache', () => {
    const url = 'https://overpass-api.de/api/interpreter';
    const body = '[out:json][timeout:180];way(37.76,-122.43,37.77,-122.41);out geom;';
    expect(requestFingerprint(url, body)).toBe(requestFingerprint(url, body));
    expect(requestFingerprint(url, body)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when the query changes, not only when the URL does', () => {
    // Overpass takes the whole query in the POST body against one fixed URL. Fingerprinting
    // the URL alone would let a widened bounding box reuse the narrow box's cached answer —
    // a bake that silently omits half its buildings and still validates.
    const url = 'https://overpass-api.de/api/interpreter';
    expect(requestFingerprint(url, 'way(37.76,-122.43,37.77,-122.41);')).not.toBe(
      requestFingerprint(url, 'way(37.75,-122.44,37.78,-122.40);'),
    );
  });

  it('changes when the URL changes, not only when the body does', () => {
    expect(requestFingerprint('https://a.example/x', null)).not.toBe(
      requestFingerprint('https://b.example/x', null),
    );
  });

  it('treats a body-less GET as an empty body', () => {
    // The GET sources (SODA, the DEM tile) pass null. Nothing distinguishes that from an
    // empty POST body, which is fine: no source sends one.
    expect(requestFingerprint('https://a.example/x', null)).toBe(
      requestFingerprint('https://a.example/x', ''),
    );
  });

  it('keeps the URL and the body from bleeding into one another', () => {
    // Concatenation without a separator would let a longer URL and a shorter body hash the
    // same as the reverse split. The space is not a general escape — a URL may contain one —
    // but it separates the shapes the registry actually produces.
    expect(requestFingerprint('https://a.example/xy', null)).not.toBe(
      requestFingerprint('https://a.example/x', 'y'),
    );
  });
});
