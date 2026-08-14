/**
 * The base-URI contract, which is the one this module actually enforces.
 *
 * `HttpTileSourceOptions.baseUri` is documented as absolute, and for a while nothing
 * checked. A root-relative `/bake/` satisfies the type, survives `normaliseBaseUri`, and
 * then throws `TypeError: Invalid base URL` out of `new URL(path, base)` — inside
 * `resolve`, inside `loadIndex`, inside the streamer's `update`, inside the render loop.
 * The visible result was a black canvas, and the stack trace named neither the option nor
 * the value. Every test below exists because of that, and the first one is the bug.
 */

import { describe, expect, it } from 'vitest';
import { TileSourceError, createHttpTileSource } from './tile-source.js';

/** A fetch that must never be reached — construction is expected to fail first. */
const unusedFetch: typeof fetch = () => {
  throw new Error('createHttpTileSource issued a request it should not have.');
};

describe('createHttpTileSource baseUri', () => {
  it('rejects a root-relative path, naming the option rather than throwing a TypeError', () => {
    let thrown: unknown;
    try {
      createHttpTileSource({ baseUri: '/bake/', fetchImpl: unusedFetch });
    } catch (error) {
      thrown = error;
    }

    // A `TypeError` here would mean the check is gone and `new URL` is failing again.
    expect(thrown).toBeInstanceOf(TileSourceError);
    expect((thrown as TileSourceError).message).toContain('baseUri must be absolute');
    // The offending value is on the error, so the fix does not require reading this file.
    expect((thrown as TileSourceError).uri).toBe('/bake/');
  });

  it('rejects a bare relative path too', () => {
    expect(() => createHttpTileSource({ baseUri: 'bake/', fetchImpl: unusedFetch })).toThrow(
      TileSourceError,
    );
  });

  it('accepts an absolute URI, which is what the runtime must resolve to', () => {
    expect(() =>
      createHttpTileSource({ baseUri: 'http://localhost:5173/bake/', fetchImpl: unusedFetch }),
    ).not.toThrow();
  });

  it('accepts an absolute URI with no trailing slash, and does not lose the last segment', async () => {
    const requested: string[] = [];
    const source = createHttpTileSource({
      // Without the appended slash `new URL('tileset.json', '.../sf/r7')` resolves against
      // `/sf/` and silently drops `r7` — a 404 with no obvious cause.
      baseUri: 'https://cdn.example.com/sf/r7',
      fetchImpl: (input) => {
        requested.push(String(input));
        return Promise.resolve(new Response('{}', { status: 500 }));
      },
    });

    await expect(source.loadIndex()).rejects.toThrow(TileSourceError);
    expect(requested).toEqual(['https://cdn.example.com/sf/r7/tileset.json']);
  });
});
