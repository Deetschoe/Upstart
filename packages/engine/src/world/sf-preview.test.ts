/**
 * Covers everything in `sf-preview.ts` that does not need a GPU or the 84 MB asset: reading
 * the calibration, and refusing to carry on without a usable one.
 *
 * The parse itself is deliberately not tested here. `GLTFLoader.parseAsync` on the real
 * export needs the file, and a fixture GLB small enough to commit would exercise Three.js's
 * parser rather than anything this module decides. What this module decides is what happens
 * when the numbers are wrong — and that is the failure that would otherwise show up as a city
 * silently in the wrong place, which no error message would ever be printed for.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSfGeoref, loadSfPreview, SfPreviewError, useOriginalCity } from './sf-preview.js';

/** The shape `scripts/fit-sf-georef.mjs --write` produces, reduced to what is read. */
const DOCUMENT = {
  attribution: { author: 'jack.simmons', licence: 'CC-BY-4.0' },
  transform: { horizontalScale: 0.790199, offsetX: 489.3, offsetY: -0.03, offsetZ: -453.2 },
};

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/**
 * Answers the georef URL from `document`, and the model URL with `model` — 404 by default,
 * which is what a production build and a machine with no export both look like.
 */
function stubFetch(document: unknown, status = 200, model: BodyInit | null = null): void {
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('.json')) {
      return Promise.resolve(respond(document, status));
    }
    return Promise.resolve(
      model === null ? new Response(null, { status: 404 }) : new Response(model),
    );
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchSfGeoref', () => {
  it('reads the transform block and nothing else', async () => {
    stubFetch(DOCUMENT);

    await expect(fetchSfGeoref('/georef.json')).resolves.toEqual({
      horizontalScale: 0.790199,
      offsetX: 489.3,
      offsetY: -0.03,
      offsetZ: -453.2,
    });
  });

  it('names the script that writes the file when it is missing', async () => {
    stubFetch(DOCUMENT, 404);

    // The 404 is the expected state of a fresh clone: the fit is an artefact somebody has to
    // run. An error that says so is the difference between a one-line fix and an evening.
    await expect(fetchSfGeoref('/georef.json')).rejects.toThrow('fit-sf-georef.mjs');
  });

  it('rejects a document with no transform block', async () => {
    stubFetch({ attribution: DOCUMENT.attribution });

    await expect(fetchSfGeoref('/georef.json')).rejects.toBeInstanceOf(SfPreviewError);
  });

  it('rejects a scale that would collapse or mirror the city', async () => {
    for (const horizontalScale of [0, -0.79]) {
      stubFetch({ transform: { ...DOCUMENT.transform, horizontalScale } });

      await expect(fetchSfGeoref('/georef.json')).rejects.toBeInstanceOf(SfPreviewError);
    }
  });

  it('rejects a field that is not a finite number', async () => {
    // `null` is what a JSON document carries when a fit failed to converge and the writer
    // stored the result anyway. It must not reach `root.position.set`, where it becomes NaN
    // and the model vanishes with no error at all.
    stubFetch({ transform: { ...DOCUMENT.transform, offsetX: null } });

    await expect(fetchSfGeoref('/georef.json')).rejects.toBeInstanceOf(SfPreviewError);
  });
});

describe('loadSfPreview', () => {
  it('explains that a production build does not carry the model', async () => {
    stubFetch(DOCUMENT);

    await expect(
      loadSfPreview({ modelUrl: '/san_francisco.glb', georefUrl: '/georef.json' }),
    ).rejects.toThrow(/production build/u);
  });

  it('recognises a git-lfs pointer instead of parsing it as a model', async () => {
    useOriginalCity();
    // Exactly what a clone made without `git lfs install` puts on disk under this name. It
    // is the first thing a second person to run this repository will hit, and Three.js's own
    // message for it sends them looking for an exporter bug that does not exist.
    stubFetch(
      DOCUMENT,
      200,
      'version https://git-lfs.github.com/spec/v1\noid sha256:3eb03b26\nsize 87982888\n',
    );

    await expect(
      loadSfPreview({ modelUrl: '/san_francisco.glb', georefUrl: '/georef.json' }),
    ).rejects.toThrow('git lfs pull');
  });
});
