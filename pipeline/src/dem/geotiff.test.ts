import { describe, expect, it } from 'vitest';
import { readFixture } from '../test-support/fixtures.js';
import { readGeoTiff } from './geotiff.js';

const SOURCE = 'usgs-3dep';

const ASCII = 2;
const SHORT = 3;
const LONG = 4;
const DOUBLE = 12;
const TYPE_SIZE: Readonly<Record<number, number>> = { 2: 1, 3: 2, 4: 4, 12: 8 };

/** `fromPixels` holds byte offsets relative to the sample blob, resolved by the builder. */
interface Field {
  readonly tag: number;
  readonly type: number;
  readonly values: readonly number[] | { readonly fromPixels: readonly number[] };
}

function resolve(values: Field['values'], pixelOffset: number): readonly number[] {
  return Array.isArray(values)
    ? values
    : (values as { fromPixels: readonly number[] }).fromPixels.map((delta) => pixelOffset + delta);
}

function asciiField(tag: number, text: string): Field {
  return { tag, type: ASCII, values: [...new TextEncoder().encode(`${text}\0`)] };
}

/**
 * Assembles a classic TIFF from a field list and a sample blob.
 *
 * Hand-built rather than fixture-loaded because the interesting cases are the malformed
 * ones, and there is no way to obtain a BigTIFF or an int16 DEM from the fixture generator.
 */
function buildTiff(fields: readonly Field[], samples: Float32Array, little = true): Uint8Array {
  const sorted = [...fields].sort((a, b) => a.tag - b.tag);
  const ifdOffset = 8;
  let cursor = ifdOffset + 2 + sorted.length * 12 + 4;

  const layout = sorted.map((field) => {
    const values = resolve(field.values, 0);
    const size = (TYPE_SIZE[field.type] ?? 0) * values.length;
    if (size <= 4) return { field, count: values.length, offset: -1 };
    const offset = cursor;
    // TIFF 6.0 §2: out-of-line values begin on a word boundary.
    cursor += size + (size % 2);
    return { field, count: values.length, offset };
  });

  const pixelOffset = cursor;
  const bytes = new Uint8Array(pixelOffset + samples.length * 4);
  const view = new DataView(bytes.buffer);

  const write = (at: number, type: number, value: number): void => {
    if (type === ASCII) view.setUint8(at, value);
    else if (type === SHORT) view.setUint16(at, value, little);
    else if (type === LONG) view.setUint32(at, value, little);
    else view.setFloat64(at, value, little);
  };

  view.setUint16(0, little ? 0x4949 : 0x4d4d, false);
  view.setUint16(2, 42, little);
  view.setUint32(4, ifdOffset, little);
  view.setUint16(ifdOffset, sorted.length, little);

  layout.forEach((entry, index) => {
    const base = ifdOffset + 2 + index * 12;
    view.setUint16(base, entry.field.tag, little);
    view.setUint16(base + 2, entry.field.type, little);
    view.setUint32(base + 4, entry.count, little);
    const values = resolve(entry.field.values, pixelOffset);
    const at = entry.offset === -1 ? base + 8 : entry.offset;
    if (entry.offset !== -1) view.setUint32(base + 8, entry.offset, little);
    values.forEach((value, slot) => {
      write(at + slot * (TYPE_SIZE[entry.field.type] ?? 0), entry.field.type, value);
    });
  });
  view.setUint32(ifdOffset + 2 + sorted.length * 12, 0, little);

  samples.forEach((value, index) => {
    view.setFloat32(pixelOffset + index * 4, value, little);
  });
  return bytes;
}

/** A 4 × 3 raster whose sample values encode their own `row * 10 + column`. */
const RAMP = Float32Array.from(
  Array.from({ length: 12 }, (_unused, index) => Math.floor(index / 4) * 10 + (index % 4)),
);

function strippedFields(overrides: readonly Field[] = []): Field[] {
  const base: Field[] = [
    { tag: 256, type: SHORT, values: [4] },
    { tag: 257, type: SHORT, values: [3] },
    { tag: 258, type: SHORT, values: [32] },
    { tag: 259, type: SHORT, values: [1] },
    { tag: 273, type: LONG, values: { fromPixels: [0] } },
    { tag: 277, type: SHORT, values: [1] },
    { tag: 278, type: SHORT, values: [3] },
    { tag: 279, type: LONG, values: [4 * 3 * 4] },
    { tag: 284, type: SHORT, values: [1] },
    { tag: 339, type: SHORT, values: [3] },
    // 0.001° per pixel, north-west corner at (−122.5, 37.8).
    { tag: 33550, type: DOUBLE, values: [0.001, 0.001, 0] },
    { tag: 33922, type: DOUBLE, values: [0, 0, 0, -122.5, 37.8, 0] },
    // GeoKeyDirectory header, then GTRasterTypeGeoKey = 1 (PixelIsArea).
    { tag: 34735, type: SHORT, values: [1, 1, 1, 1, 1025, 0, 1, 1] },
  ];
  const merged = new Map(base.map((field) => [field.tag, field]));
  for (const field of overrides) merged.set(field.tag, field);
  return [...merged.values()];
}

describe('readGeoTiff', () => {
  it('reads a stripped single-band float raster row-major from the north-west', () => {
    const raster = readGeoTiff(buildTiff(strippedFields(), RAMP), SOURCE);
    expect(raster.width).toBe(4);
    expect(raster.height).toBe(3);
    expect([...raster.values]).toEqual([...RAMP]);
    expect(raster.westLongitudeDeg).toBeCloseTo(-122.5, 12);
    expect(raster.northLatitudeDeg).toBeCloseTo(37.8, 12);
    expect(raster.pixelWidthDeg).toBe(0.001);
    expect(raster.pixelHeightDeg).toBe(0.001);
    expect(raster.noData).toBeNull();
  });

  it('reads big-endian as happily as little-endian', () => {
    const raster = readGeoTiff(buildTiff(strippedFields(), RAMP, false), SOURCE);
    expect([...raster.values]).toEqual([...RAMP]);
    expect(raster.westLongitudeDeg).toBeCloseTo(-122.5, 12);
  });

  it('shifts by half a pixel for PixelIsPoint', () => {
    // Getting 1025 backwards moves the whole DEM by a metre at 3DEP's posting, which is
    // enough to float a kerb — and it shows up as a mystery rather than as an error.
    const asPoint = readGeoTiff(
      buildTiff(
        strippedFields([{ tag: 34735, type: SHORT, values: [1, 1, 1, 1, 1025, 0, 1, 2] }]),
        RAMP,
      ),
      SOURCE,
    );
    expect(asPoint.westLongitudeDeg).toBeCloseTo(-122.5005, 12);
    expect(asPoint.northLatitudeDeg).toBeCloseTo(37.8005, 12);
  });

  it('honours a tiepoint that is not anchored at raster (0, 0)', () => {
    const raster = readGeoTiff(
      buildTiff(
        strippedFields([{ tag: 33922, type: DOUBLE, values: [2, 1, 0, -122.5, 37.8, 0] }]),
        RAMP,
      ),
      SOURCE,
    );
    expect(raster.westLongitudeDeg).toBeCloseTo(-122.502, 12);
    expect(raster.northLatitudeDeg).toBeCloseTo(37.801, 12);
  });

  it('parses the GDAL nodata string', () => {
    const raster = readGeoTiff(
      buildTiff(strippedFields([asciiField(42113, '-999999')]), RAMP),
      SOURCE,
    );
    expect(raster.noData).toBe(-999_999);
  });

  it('reads a tiled layout and discards the padding', () => {
    // 4 × 3 image in 2 × 2 tiles: two tiles across, two down, the bottom row half padding.
    const tiles = new Float32Array(4 * 2 * 2);
    const put = (tileIndex: number, slot: number, value: number): void => {
      tiles[tileIndex * 4 + slot] = value;
    };
    // Tile (0,0) covers columns 0–1, rows 0–1; tile (1,0) columns 2–3; row 1 of tiles has
    // image row 2 and one padding row.
    put(0, 0, 0);
    put(0, 1, 1);
    put(0, 2, 10);
    put(0, 3, 11);
    put(1, 0, 2);
    put(1, 1, 3);
    put(1, 2, 12);
    put(1, 3, 13);
    put(2, 0, 20);
    put(2, 1, 21);
    put(2, 2, -1);
    put(2, 3, -1);
    put(3, 0, 22);
    put(3, 1, 23);
    put(3, 2, -1);
    put(3, 3, -1);

    const fields = strippedFields([
      { tag: 322, type: SHORT, values: [2] },
      { tag: 323, type: SHORT, values: [2] },
      { tag: 324, type: LONG, values: { fromPixels: [0, 16, 32, 48] } },
      { tag: 325, type: LONG, values: [16, 16, 16, 16] },
    ]).filter((field) => field.tag !== 273 && field.tag !== 278 && field.tag !== 279);

    const raster = readGeoTiff(buildTiff(fields, tiles), SOURCE);
    expect([...raster.values]).toEqual([0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22, 23]);
  });

  it('names the tag when the file is not the format the reader handles', () => {
    // A reader that silently mis-decodes an int16 DEM as float puts the city four
    // kilometres in the air, and nobody works out why quickly.
    const cases: readonly [Field, string][] = [
      [{ tag: 259, type: SHORT, values: [8] }, 'ifd.compression'],
      [{ tag: 258, type: SHORT, values: [16] }, 'ifd.bitsPerSample'],
      [{ tag: 339, type: SHORT, values: [2] }, 'ifd.sampleFormat'],
      [{ tag: 277, type: SHORT, values: [3] }, 'ifd.samplesPerPixel'],
      [{ tag: 284, type: SHORT, values: [2] }, 'ifd.planarConfiguration'],
    ];
    for (const [override, locator] of cases) {
      expect(() => readGeoTiff(buildTiff(strippedFields([override]), RAMP), SOURCE)).toThrow(
        locator,
      );
    }
  });

  it('rejects a raster with no geo-transform', () => {
    const fields = strippedFields().filter((field) => field.tag !== 33550);
    expect(() => readGeoTiff(buildTiff(fields, RAMP), SOURCE)).toThrow('ifd.modelPixelScale');

    const noTiepoint = strippedFields().filter((field) => field.tag !== 33922);
    expect(() => readGeoTiff(buildTiff(noTiepoint, RAMP), SOURCE)).toThrow('ifd.modelTiepoint');
  });

  it('rejects a missing required dimension', () => {
    const fields = strippedFields().filter((field) => field.tag !== 256);
    expect(() => readGeoTiff(buildTiff(fields, RAMP), SOURCE)).toThrow(
      'ifd.imageWidth — required tag is missing',
    );
  });

  it('rejects BigTIFF by name rather than by confusion', () => {
    const bytes = buildTiff(strippedFields(), RAMP);
    new DataView(bytes.buffer).setUint16(2, 43, true);
    expect(() => readGeoTiff(bytes, SOURCE)).toThrow('BigTIFF (magic 43) is not supported');
  });

  it('rejects a file that is not a TIFF at all', () => {
    expect(() => readGeoTiff(new TextEncoder().encode('<html>404</html>'), SOURCE)).toThrow(
      'header.byteOrder',
    );
    expect(() => readGeoTiff(new Uint8Array(4), SOURCE)).toThrow('too short to be a TIFF');
  });

  it('rejects a truncated file rather than reading zeros', () => {
    const bytes = buildTiff(strippedFields(), RAMP);
    expect(() => readGeoTiff(bytes.subarray(0, bytes.byteLength - 8), SOURCE)).toThrow(
      'strip[0] — strip data runs past the end of the file',
    );
  });
});

describe('the committed DEM fixture', () => {
  it('is a raster this reader understands', () => {
    const raster = readGeoTiff(readFixture('usgs-3dep.tif'), SOURCE);
    expect(raster.width).toBe(48);
    expect(raster.height).toBe(48);
    expect(raster.values).toHaveLength(48 * 48);
    expect(raster.noData).toBe(-999_999);
    expect(raster.westLongitudeDeg).toBeLessThan(-122.4);
    expect(raster.northLatitudeDeg).toBeGreaterThan(37.7);
    for (const value of raster.values) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });
});
