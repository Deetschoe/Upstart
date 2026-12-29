import { readFile } from 'node:fs/promises';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as StreetMaps from './street-maps.js';

const LANES = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);

/** A fresh copy of the module each time, since it keeps what it once unpacked. */
async function fresh(answer: () => Promise<Response>): Promise<typeof StreetMaps> {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(answer));
  return import('./street-maps.js');
}

afterEach(() => vi.unstubAllGlobals());

describe('the streets of the city', () => {
  it('are those of all of it, out to the ocean', async () => {
    const text = await readFile(LANES, 'utf8');
    const { loadStreetMap } = await fresh(() => Promise.resolve(new Response(text)));
    const { junctions } = await loadStreetMap('city');
    expect(junctions.some(({ x }) => x < -7000)).toBe(true);
    expect(junctions.some(({ x, z }) => x > 1500 && z > 2800)).toBe(true);
    expect(junctions.some(({ x, z }) => x > 0 && z < -1500)).toBe(true);
  });

  it.each([
    ['is missing', () => Promise.resolve(new Response('', { status: 404 }))],
    ['is a page of a server', () => Promise.resolve(new Response('<!doctype html>'))],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])('are at least the model’s when that file %s', async (_, answer) => {
    const { loadStreetMap } = await fresh(answer);
    const { junctions } = await loadStreetMap('city');
    expect(junctions.length).toBeGreaterThan(1000);
    expect(junctions.every(({ x }) => x > -3200)).toBe(true);
  });

  it('never fetches it for the Mission', async () => {
    const { loadStreetMap } = await fresh(() => Promise.reject(new Error('not asked for')));
    await loadStreetMap('mission');
    expect(fetch).not.toHaveBeenCalled();
  });
});
