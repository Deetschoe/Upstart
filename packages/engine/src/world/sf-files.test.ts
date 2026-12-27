import { afterEach, describe, expect, it, vi } from 'vitest';

import { CITY_URL, GROUND_URL, fetchBytes, warmSfPreview } from './sf-files.js';

function serve(files: Readonly<Record<string, string>>): ReturnType<typeof vi.fn> {
  const fake = vi.fn((url: string, init?: RequestInit) => {
    if (init?.signal?.aborted === true) {
      return Promise.reject(new DOMException('stopped', 'AbortError'));
    }
    const body = files[url];
    return Promise.resolve(
      body === undefined
        ? new Response('', { status: 404 })
        : new Response(body, { headers: { 'content-length': String(body.length) } }),
    );
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const text = (bytes: ArrayBuffer | null): string | null =>
  bytes === null ? null : new TextDecoder().decode(bytes);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchBytes', () => {
  it('returns the whole file and ends at its full length', async () => {
    serve({ '/a': 'hello' });
    const seen: [number, number | null][] = [];
    const bytes = await fetchBytes('/a', undefined, (had, all) => seen.push([had, all]));
    expect(text(bytes)).toBe('hello');
    expect(seen.at(-1)).toEqual([5, 5]);
  });

  it('says null for a file that is not there', async () => {
    serve({});
    expect(await fetchBytes('/a', undefined, () => undefined)).toBeNull();
  });

  it('picks up a head start instead of asking twice, and only once', async () => {
    const fake = serve({ [CITY_URL]: 'city', [GROUND_URL]: 'ground' });
    warmSfPreview(new AbortController().signal);
    warmSfPreview(new AbortController().signal);
    const seen: number[] = [];
    expect(text(await fetchBytes(CITY_URL, undefined, (had) => seen.push(had)))).toBe('city');
    expect(text(await fetchBytes(GROUND_URL, undefined, () => undefined))).toBe('ground');
    expect(fake).toHaveBeenCalledTimes(2);
    expect(seen.at(-1)).toBe(4);
    await fetchBytes(CITY_URL, undefined, () => undefined);
    expect(fake).toHaveBeenCalledTimes(3);
  });

  it('asks again when the head start was called off', async () => {
    serve({ [CITY_URL]: 'city', [GROUND_URL]: 'ground' });
    const stop = new AbortController();
    stop.abort();
    warmSfPreview(stop.signal);
    expect(text(await fetchBytes(CITY_URL, undefined, () => undefined))).toBe('city');
  });
});
