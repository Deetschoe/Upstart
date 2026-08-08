/**
 * Reading Socrata's tabular JSON.
 *
 * Two of the DataSF datasets the bake uses are GeoJSON feature collections and go through
 * `geojson.ts`. The street tree inventory is not: it is a flat table whose only geometry is
 * a pair of numeric columns, so `intersects()` cannot be used to fetch it and
 * `readPolygonFeatures` cannot be used to read it.
 *
 * Everything in a Socrata tabular response arrives as a JSON string, including numbers.
 * `numericField` exists so that fact is handled in one place rather than being rediscovered
 * every time a caller writes `Number(row['dbh'])` and gets `NaN` from an empty cell.
 */

import { SourceDataError } from '../core/errors.js';
import { decodeSourceJson } from '../core/json.js';

export type SodaRow = Readonly<Record<string, unknown>>;

/** Parses a SODA tabular payload: a top-level array of flat row objects. */
export function readSodaRows(bytes: Uint8Array, sourceId: string): readonly SodaRow[] {
  const parsed = decodeSourceJson(bytes, sourceId);
  if (!Array.isArray(parsed)) {
    // A SODA error is a JSON *object* with a `message`, so this branch is what turns
    // "query.soql.no-such-column" into a legible failure instead of a length-of-undefined.
    if (typeof parsed === 'object' && parsed !== null) {
      const message = (parsed as Record<string, unknown>)['message'];
      throw new SourceDataError(
        sourceId,
        '$',
        typeof message === 'string' ? `SODA error: ${message}` : 'payload is an object, not rows',
      );
    }
    throw new SourceDataError(sourceId, '$', 'payload is not an array of rows');
  }

  const rows: SodaRow[] = [];
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new SourceDataError(sourceId, `$[${String(rows.length)}]`, 'row is not an object');
    }
    rows.push(entry as SodaRow);
  }
  return rows;
}

/**
 * Parses the *canonicalised* form the cache holds: `{ rowCount, rows }`.
 *
 * The raw SODA response is a bare array; the fetcher rewrites it into a wrapper so the
 * payload can carry its own count and so the pinned bytes are a function of the row set
 * rather than of Socrata's column ordering. The bake reads that wrapper, never the raw
 * form, and the count is checked rather than trusted — a truncated cache file that still
 * parses is exactly the failure the pin exists to catch.
 */
export function readRowsDocument(bytes: Uint8Array, sourceId: string): readonly SodaRow[] {
  const parsed = decodeSourceJson(bytes, sourceId);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new SourceDataError(sourceId, '$', 'payload is not a canonicalised row document');
  }
  const root = parsed as Record<string, unknown>;
  const raw = root['rows'];
  if (!Array.isArray(raw)) {
    throw new SourceDataError(sourceId, '$.rows', 'missing or not an array');
  }
  const declared = root['rowCount'];
  if (typeof declared === 'number' && declared !== raw.length) {
    throw new SourceDataError(
      sourceId,
      '$.rowCount',
      `declares ${String(declared)} rows but carries ${String(raw.length)}`,
    );
  }
  const rows: SodaRow[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new SourceDataError(sourceId, `$.rows[${String(rows.length)}]`, 'row is not an object');
    }
    rows.push(entry as SodaRow);
  }
  return rows;
}

/**
 * A numeric column, or null when the cell is absent, blank or not a number.
 *
 * Null rather than a default, because "this tree has no recorded trunk diameter" and "this
 * tree has a trunk diameter of zero" are different facts and only the caller knows which
 * one it can live with.
 */
export function numericField(row: SodaRow, column: string): number | null {
  const raw = row[column];
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** A text column, or null when absent or blank. */
export function textField(row: SodaRow, column: string): string | null {
  const raw = row[column];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? null : trimmed;
}
