/**
 * Guards the one duplication in `fit-sf-georef.mjs`.
 *
 * That script reimplements `geodeticToLocal` because plain Node cannot import this repo's
 * TypeScript sources — see its header. The duplication is only acceptable while it is
 * checked, which is what this file does: both implementations are run over the whole San
 * Francisco bbox and required to agree. If someone re-fits `SF_LOCAL_ORIGIN` or changes the
 * ellipsoid, this fails instead of silently shifting an 84 MB asset off the city.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { geodeticToLocal, SF_LOCAL_ORIGIN } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';

import { geodeticToEngineLocal } from './fit-sf-georef.mjs';

/** The coverage in `docs/SF-TERRAIN-IMPORT.md` §2.2, plus a margin. */
const LAT_RANGE = [37.75, 37.82] as const;
const LON_RANGE = [-122.46, -122.37] as const;

/** Sub-millimetre. The two implementations are the same arithmetic, so anything larger is a
 * real divergence rather than floating-point noise. */
const TOLERANCE_M = 1e-6;

describe('fit-sf-georef geodesy', () => {
  it('agrees with @grandfun/shared across the whole bbox', () => {
    let worst = 0;
    for (let i = 0; i <= 8; i += 1) {
      for (let j = 0; j <= 8; j += 1) {
        const latitudeDeg = LAT_RANGE[0] + ((LAT_RANGE[1] - LAT_RANGE[0]) * i) / 8;
        const longitudeDeg = LON_RANGE[0] + ((LON_RANGE[1] - LON_RANGE[0]) * j) / 8;
        // A non-zero height, because a bug that only bites the vertical is easy to miss
        // with everything sampled at sea level.
        const ellipsoidHeightM = 120;

        const expected = geodeticToLocal({ latitudeDeg, longitudeDeg, ellipsoidHeightM });
        const actual = geodeticToEngineLocal(latitudeDeg, longitudeDeg, ellipsoidHeightM);

        worst = Math.max(
          worst,
          Math.abs(actual.x - expected.x),
          Math.abs(actual.y - expected.y),
          Math.abs(actual.z - expected.z),
        );
      }
    }
    expect(worst).toBeLessThan(TOLERANCE_M);
  });

  it('puts the frame origin at the origin', () => {
    const local = geodeticToEngineLocal(
      SF_LOCAL_ORIGIN.latitudeDeg,
      SF_LOCAL_ORIGIN.longitudeDeg,
      SF_LOCAL_ORIGIN.ellipsoidHeightM,
    );

    expect(Math.hypot(local.x, local.y, local.z)).toBeLessThan(TOLERANCE_M);
  });

  it('agrees with the artefact it wrote', () => {
    // The written file is what the runtime actually reads, and nothing else checks it: a
    // truncated write, a hand-edit, or a re-fit that only half-updated the document would all
    // survive every other test in the repository and move the city instead of failing.
    const here = dirname(fileURLToPath(import.meta.url));
    const path = resolve(here, '../content/georef/san_francisco_california_usa.json');
    const document: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const { transform, modelBounds, engineBounds } = document as Record<
      string,
      Record<string, number>
    >;

    expect(transform?.['horizontalScale']).toBeGreaterThan(0);

    // Applying the stored transform to the stored model bounds must reproduce the stored
    // engine bounds — the three blocks are the same fit written down three ways.
    const scale = transform?.['horizontalScale'] ?? 0;
    const place = (value: number, offset: number): number => value * scale + offset;
    expect(place(modelBounds?.['minX'] ?? 0, transform?.['offsetX'] ?? 0)).toBeCloseTo(
      engineBounds?.['minX'] ?? 0,
      6,
    );
    expect(place(modelBounds?.['maxX'] ?? 0, transform?.['offsetX'] ?? 0)).toBeCloseTo(
      engineBounds?.['maxX'] ?? 0,
      6,
    );
    expect(place(modelBounds?.['minZ'] ?? 0, transform?.['offsetZ'] ?? 0)).toBeCloseTo(
      engineBounds?.['minZ'] ?? 0,
      6,
    );
    expect(place(modelBounds?.['maxZ'] ?? 0, transform?.['offsetZ'] ?? 0)).toBeCloseTo(
      engineBounds?.['maxZ'] ?? 0,
      6,
    );
  });

  it('keeps +z pointing South', () => {
    // The engine frame's third axis is South, and geodesy's is North. Getting this backwards
    // mirrors the entire city about City Hall, which looks plausible until you read a street
    // sign — so it is asserted rather than left to the comment in the script.
    const north = geodeticToEngineLocal(
      SF_LOCAL_ORIGIN.latitudeDeg + 0.01,
      SF_LOCAL_ORIGIN.longitudeDeg,
      0,
    );

    expect(north.z).toBeLessThan(0);
  });
});
