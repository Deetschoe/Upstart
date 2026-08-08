/**
 * A GeoTIFF reader, narrow on purpose.
 *
 * The pipeline takes no npm dependencies, so there is no `geotiff.js` here and no GDAL on
 * the path. What there is instead is a reader for exactly the file USGS 3DEP's
 * `exportImage` returns: classic TIFF, single band, uncompressed 32-bit IEEE float, tiled
 * or stripped, with the geo-transform in `ModelTiepoint` and `ModelPixelScale`.
 *
 * Everything else is rejected with a message naming the tag that was wrong. That is the
 * right trade: a reader that silently mis-decodes a 16-bit integer DEM as float produces a
 * city floating four kilometres in the air, and it takes a long time to work out why.
 *
 * Reference: TIFF 6.0 §2, and OGC 19-008r4 (GeoTIFF 1.1) §7.1.3 / §7.1.4 for tags
 * 33550 (ModelPixelScale) and 33922 (ModelTiepoint).
 */

import { SourceDataError } from '../core/errors.js';

const TAG = Object.freeze({
  imageWidth: 256,
  imageLength: 257,
  bitsPerSample: 258,
  compression: 259,
  stripOffsets: 273,
  samplesPerPixel: 277,
  rowsPerStrip: 278,
  stripByteCounts: 279,
  planarConfiguration: 284,
  tileWidth: 322,
  tileLength: 323,
  tileOffsets: 324,
  tileByteCounts: 325,
  sampleFormat: 339,
  modelPixelScale: 33550,
  modelTiepoint: 33922,
  geoKeyDirectory: 34735,
  gdalNoData: 42113,
});

/** Bytes per TIFF field type, indexed by the type code. 0 means "not supported here". */
const TYPE_SIZE: readonly number[] = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

interface IfdEntry {
  readonly type: number;
  readonly count: number;
  /** Absolute offset of the value, whether inline in the entry or out of line. */
  readonly offset: number;
}

/**
 * A single-band elevation raster in geographic coordinates.
 *
 * `values` is row-major from the north-west corner, which is TIFF's own convention and
 * therefore the one that needs no transposition on read.
 */
export interface GeoRaster {
  readonly width: number;
  readonly height: number;
  readonly values: Float32Array;
  /** Longitude of the western edge of column 0. */
  readonly westLongitudeDeg: number;
  /** Latitude of the northern edge of row 0. */
  readonly northLatitudeDeg: number;
  readonly pixelWidthDeg: number;
  /** Positive; latitude decreases as the row index increases. */
  readonly pixelHeightDeg: number;
  readonly noData: number | null;
}

export function readGeoTiff(bytes: Uint8Array, sourceId: string): GeoRaster {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Annotated on the *variable*, not just the arrow. TypeScript only lets a call narrow
  // control flow to `never` when the callee is an identifier with an explicit type
  // annotation; with the annotation on the function expression alone, every `fail(...)`
  // below would be treated as a call that might return, and the checks after it would all
  // have to be re-stated as `if` branches.
  const fail: (locator: string, reason: string) => never = (locator, reason) => {
    throw new SourceDataError(sourceId, locator, reason);
  };

  if (bytes.byteLength < 8) {
    fail('header', `file is ${String(bytes.byteLength)} bytes, too short to be a TIFF`);
  }
  const byteOrder = view.getUint16(0, false);
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) {
    fail('header.byteOrder', `expected "II" or "MM", found 0x${byteOrder.toString(16)}`);
  }
  const little = byteOrder === 0x4949;

  const magic = view.getUint16(2, little);
  if (magic === 43) {
    fail('header.magic', 'BigTIFF (magic 43) is not supported; request a smaller raster');
  }
  if (magic !== 42) {
    fail('header.magic', `expected 42, found ${String(magic)}`);
  }

  const ifdOffset = view.getUint32(4, little);
  if (ifdOffset === 0 || ifdOffset + 2 > bytes.byteLength) {
    fail('header.ifdOffset', `offset ${String(ifdOffset)} is outside the file`);
  }

  const entryCount = view.getUint16(ifdOffset, little);
  const entries = new Map<number, IfdEntry>();
  for (let index = 0; index < entryCount; index += 1) {
    const base = ifdOffset + 2 + index * 12;
    if (base + 12 > bytes.byteLength) {
      fail(`ifd.entry[${String(index)}]`, 'directory runs past the end of the file');
    }
    const tag = view.getUint16(base, little);
    const type = view.getUint16(base + 2, little);
    const count = view.getUint32(base + 4, little);
    const size = (TYPE_SIZE[type] ?? 0) * count;
    entries.set(tag, {
      type,
      count,
      offset: size <= 4 && size > 0 ? base + 8 : view.getUint32(base + 8, little),
    });
  }

  function readNumbers(tag: number, label: string): number[] {
    const entry = entries.get(tag);
    if (entry === undefined) return [];
    const elementSize = TYPE_SIZE[entry.type] ?? 0;
    if (elementSize === 0) {
      fail(`ifd.${label}`, `unsupported field type ${String(entry.type)}`);
    }
    if (entry.offset + elementSize * entry.count > bytes.byteLength) {
      fail(`ifd.${label}`, 'value runs past the end of the file');
    }
    const values: number[] = [];
    for (let index = 0; index < entry.count; index += 1) {
      const at = entry.offset + index * elementSize;
      switch (entry.type) {
        case 1:
        case 2:
          values.push(view.getUint8(at));
          break;
        case 3:
          values.push(view.getUint16(at, little));
          break;
        case 4:
          values.push(view.getUint32(at, little));
          break;
        case 5:
          values.push(view.getUint32(at, little) / view.getUint32(at + 4, little));
          break;
        case 8:
          values.push(view.getInt16(at, little));
          break;
        case 9:
          values.push(view.getInt32(at, little));
          break;
        case 11:
          values.push(view.getFloat32(at, little));
          break;
        case 12:
          values.push(view.getFloat64(at, little));
          break;
        default:
          fail(`ifd.${label}`, `unsupported field type ${String(entry.type)}`);
      }
    }
    return values;
  }

  function readAscii(tag: number): string | null {
    const entry = entries.get(tag);
    if (entry === undefined) return null;
    const raw = bytes.subarray(entry.offset, entry.offset + entry.count);
    return new TextDecoder().decode(raw).replace(/\0+$/u, '');
  }

  function readScalar(tag: number, label: string, fallback: number | null): number {
    const values = readNumbers(tag, label);
    const first = values[0];
    if (first === undefined) {
      if (fallback === null) {
        fail(`ifd.${label}`, 'required tag is missing');
      }
      return fallback;
    }
    return first;
  }

  const width = readScalar(TAG.imageWidth, 'imageWidth', null);
  const height = readScalar(TAG.imageLength, 'imageLength', null);
  if (width <= 0 || height <= 0) {
    fail('ifd.imageSize', `raster is ${String(width)} × ${String(height)}`);
  }

  const samplesPerPixel = readScalar(TAG.samplesPerPixel, 'samplesPerPixel', 1);
  if (samplesPerPixel !== 1) {
    fail(
      'ifd.samplesPerPixel',
      `expected a single elevation band, found ${String(samplesPerPixel)}`,
    );
  }
  const bitsPerSample = readScalar(TAG.bitsPerSample, 'bitsPerSample', 32);
  if (bitsPerSample !== 32) {
    fail('ifd.bitsPerSample', `expected 32-bit samples, found ${String(bitsPerSample)}`);
  }
  const sampleFormat = readScalar(TAG.sampleFormat, 'sampleFormat', 1);
  if (sampleFormat !== 3) {
    fail('ifd.sampleFormat', `expected IEEE float (3), found ${String(sampleFormat)}`);
  }
  const compression = readScalar(TAG.compression, 'compression', 1);
  if (compression !== 1) {
    fail(
      'ifd.compression',
      `expected uncompressed (1), found ${String(compression)}; ask the service for an ` +
        'uncompressed TIFF',
    );
  }
  const planarConfiguration = readScalar(TAG.planarConfiguration, 'planarConfiguration', 1);
  if (planarConfiguration !== 1) {
    fail('ifd.planarConfiguration', `expected chunky (1), found ${String(planarConfiguration)}`);
  }

  const pixelScale = readNumbers(TAG.modelPixelScale, 'modelPixelScale');
  const tiepoint = readNumbers(TAG.modelTiepoint, 'modelTiepoint');
  const scaleX = pixelScale[0];
  const scaleY = pixelScale[1];
  if (scaleX === undefined || scaleY === undefined || scaleX <= 0 || scaleY <= 0) {
    fail('ifd.modelPixelScale', 'missing or non-positive; the raster has no usable geo-transform');
  }
  const rasterI = tiepoint[0];
  const rasterJ = tiepoint[1];
  const modelX = tiepoint[3];
  const modelY = tiepoint[4];
  if (
    rasterI === undefined ||
    rasterJ === undefined ||
    modelX === undefined ||
    modelY === undefined
  ) {
    fail('ifd.modelTiepoint', 'fewer than 6 values; the raster has no usable geo-transform');
  }

  // GTRasterTypeGeoKey (1025): 1 = PixelIsArea (tiepoint is a pixel corner), 2 =
  // PixelIsPoint (tiepoint is a pixel centre). Getting this backwards shifts the whole
  // DEM by half a pixel — a metre at this resolution, which is enough to float a kerb.
  const geoKeys = readNumbers(TAG.geoKeyDirectory, 'geoKeyDirectory');
  let pixelIsPoint = false;
  for (let index = 4; index + 3 < geoKeys.length; index += 4) {
    if (geoKeys[index] === 1025) {
      pixelIsPoint = geoKeys[index + 3] === 2;
      break;
    }
  }
  const halfPixel = pixelIsPoint ? 0.5 : 0;

  // The tiepoint states where raster point (i, j) sits; normalise to the north-west corner
  // of the raster rather than assuming the service anchored it at (0, 0).
  const westLongitudeDeg = modelX - (rasterI + halfPixel) * scaleX;
  const northLatitudeDeg = modelY + (rasterJ + halfPixel) * scaleY;

  const noDataText = readAscii(TAG.gdalNoData);
  const noDataParsed = noDataText === null ? Number.NaN : Number.parseFloat(noDataText);
  const noData = Number.isFinite(noDataParsed) ? noDataParsed : null;

  const values = new Float32Array(width * height);

  const tileWidthValues = readNumbers(TAG.tileWidth, 'tileWidth');
  if (tileWidthValues.length > 0) {
    const tileWidth = readScalar(TAG.tileWidth, 'tileWidth', null);
    const tileLength = readScalar(TAG.tileLength, 'tileLength', null);
    const offsets = readNumbers(TAG.tileOffsets, 'tileOffsets');
    const byteCounts = readNumbers(TAG.tileByteCounts, 'tileByteCounts');
    const tilesAcross = Math.ceil(width / tileWidth);
    const tilesDown = Math.ceil(height / tileLength);
    if (offsets.length < tilesAcross * tilesDown) {
      fail(
        'ifd.tileOffsets',
        `expected ${String(tilesAcross * tilesDown)} tiles, found ${String(offsets.length)}`,
      );
    }
    for (let tileRow = 0; tileRow < tilesDown; tileRow += 1) {
      for (let tileColumn = 0; tileColumn < tilesAcross; tileColumn += 1) {
        const index = tileRow * tilesAcross + tileColumn;
        const offset = offsets[index] ?? 0;
        const expected = tileWidth * tileLength * 4;
        if ((byteCounts[index] ?? expected) < expected) {
          fail(`tile[${String(index)}]`, 'tile is shorter than one uncompressed tile of samples');
        }
        if (offset + expected > bytes.byteLength) {
          fail(`tile[${String(index)}]`, 'tile data runs past the end of the file');
        }
        // TIFF pads the last tile in each direction; only the in-image part is copied.
        for (let row = 0; row < tileLength; row += 1) {
          const y = tileRow * tileLength + row;
          if (y >= height) break;
          for (let column = 0; column < tileWidth; column += 1) {
            const x = tileColumn * tileWidth + column;
            if (x >= width) break;
            values[y * width + x] = view.getFloat32(
              offset + (row * tileWidth + column) * 4,
              little,
            );
          }
        }
      }
    }
  } else {
    const rowsPerStrip = readScalar(TAG.rowsPerStrip, 'rowsPerStrip', height);
    const offsets = readNumbers(TAG.stripOffsets, 'stripOffsets');
    const stripCount = Math.ceil(height / rowsPerStrip);
    if (offsets.length < stripCount) {
      fail(
        'ifd.stripOffsets',
        `expected ${String(stripCount)} strips, found ${String(offsets.length)}`,
      );
    }
    for (let strip = 0; strip < stripCount; strip += 1) {
      const offset = offsets[strip] ?? 0;
      const rows = Math.min(rowsPerStrip, height - strip * rowsPerStrip);
      if (offset + rows * width * 4 > bytes.byteLength) {
        fail(`strip[${String(strip)}]`, 'strip data runs past the end of the file');
      }
      for (let row = 0; row < rows; row += 1) {
        const y = strip * rowsPerStrip + row;
        for (let x = 0; x < width; x += 1) {
          values[y * width + x] = view.getFloat32(offset + (row * width + x) * 4, little);
        }
      }
    }
  }

  return {
    width,
    height,
    values,
    westLongitudeDeg,
    northLatitudeDeg,
    pixelWidthDeg: scaleX,
    pixelHeightDeg: scaleY,
    noData,
  };
}
