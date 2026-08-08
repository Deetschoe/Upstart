import { describe, expect, it } from 'vitest';
import { SourceDataError } from '../core/errors.js';
import { numericField, readRowsDocument, readSodaRows, textField } from './soda.js';

const SOURCE = 'datasf-street-trees';

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

describe('readSodaRows', () => {
  it('reads a bare array of rows', () => {
    const rows = readSodaRows(encode([{ dbh: '11' }, { dbh: '4' }]), SOURCE);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.['dbh']).toBe('11');
  });

  it('turns a SODA error object into a legible failure', () => {
    // Socrata answers a bad SoQL with HTTP 400 and a JSON *object*. Without this branch the
    // bake dies on "cannot read length of undefined" and the actual complaint is lost.
    expect(() =>
      readSodaRows(encode({ code: 'query.soql.no-such-column', message: 'no column dbh' }), SOURCE),
    ).toThrow('SODA error: no column dbh');
  });

  it('rejects a non-row entry', () => {
    expect(() => readSodaRows(encode([{ a: 1 }, 7]), SOURCE)).toThrow(
      '$[1] — row is not an object',
    );
    expect(() => readSodaRows(encode('nope'), SOURCE)).toThrow('payload is not an array of rows');
  });
});

describe('readRowsDocument', () => {
  it('reads the canonicalised wrapper the cache holds', () => {
    const rows = readRowsDocument(encode({ rowCount: 2, rows: [{ a: '1' }, { a: '2' }] }), SOURCE);
    expect(rows).toHaveLength(2);
  });

  it('catches a truncated cache file that still parses', () => {
    // Exactly the failure the pin exists to catch: valid JSON, wrong content. Trusting the
    // declared count instead of checking it would let half a dataset through in silence.
    expect(() => readRowsDocument(encode({ rowCount: 41, rows: [{ a: '1' }] }), SOURCE)).toThrow(
      '$.rowCount — declares 41 rows but carries 1',
    );
  });

  it('rejects the raw SODA array, which is not the canonical form', () => {
    expect(() => readRowsDocument(encode([{ a: '1' }]), SOURCE)).toThrow(
      'payload is not a canonicalised row document',
    );
  });

  it('rejects a wrapper with no rows array', () => {
    expect(() => readRowsDocument(encode({ rowCount: 0 }), SOURCE)).toThrow(SourceDataError);
    expect(() => readRowsDocument(encode({ rowCount: 0 }), SOURCE)).toThrow('$.rows');
  });
});

describe('numericField', () => {
  it('parses the strings Socrata sends instead of numbers', () => {
    expect(numericField({ dbh: '11' }, 'dbh')).toBe(11);
    expect(numericField({ dbh: ' 3.5 ' }, 'dbh')).toBe(3.5);
    expect(numericField({ dbh: '-2' }, 'dbh')).toBe(-2);
  });

  it('accepts a genuine number too', () => {
    expect(numericField({ dbh: 11 }, 'dbh')).toBe(11);
  });

  it('returns null rather than a default for anything unusable', () => {
    // "No recorded trunk diameter" and "a trunk diameter of zero" are different facts, and
    // only the caller knows which one it can live with.
    expect(numericField({ dbh: '' }, 'dbh')).toBeNull();
    expect(numericField({ dbh: '   ' }, 'dbh')).toBeNull();
    expect(numericField({ dbh: 'unknown' }, 'dbh')).toBeNull();
    expect(numericField({}, 'dbh')).toBeNull();
    expect(numericField({ dbh: null }, 'dbh')).toBeNull();
    expect(numericField({ dbh: Number.NaN }, 'dbh')).toBeNull();
  });

  it('does not turn an empty cell into zero', () => {
    // `Number('')` is 0, which is how every hand-rolled version of this function plants a
    // forest of zero-diameter trees.
    expect(Number('')).toBe(0);
    expect(numericField({ dbh: '' }, 'dbh')).toBeNull();
  });
});

describe('textField', () => {
  it('trims and rejects blanks', () => {
    expect(textField({ species: '  Platanus  ' }, 'species')).toBe('Platanus');
    expect(textField({ species: '' }, 'species')).toBeNull();
    expect(textField({ species: 7 }, 'species')).toBeNull();
    expect(textField({}, 'species')).toBeNull();
  });
});
