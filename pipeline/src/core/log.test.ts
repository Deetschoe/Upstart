import { afterEach, describe, expect, it, vi } from 'vitest';
import { detail, formatBytes, formatCount, heading, info, warn } from './log.js';

const decoder = new TextDecoder();

interface Captured {
  readonly out: string[];
  readonly err: string[];
}

function capture(run: () => void): Captured {
  const out: string[] = [];
  const err: string[] = [];
  const record = (sink: string[]) => (chunk: unknown) => {
    sink.push(typeof chunk === 'string' ? chunk : decoder.decode(chunk as Uint8Array));
    return true;
  };
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(record(out));
  const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(record(err));
  try {
    run();
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return { out, err };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the log', () => {
  it('writes one line per call, terminated', () => {
    // A bake prints a hundred of these. An unterminated write would run two stages together
    // and be blamed on the stage that came second.
    const { out, err } = capture(() => {
      info('baking 9 tiles');
    });
    expect(out).toEqual(['baking 9 tiles\n']);
    expect(err).toEqual([]);
  });

  it('indents details under the heading they belong to', () => {
    const { out } = capture(() => {
      detail('sf_m001_p006: 1,246 triangles');
    });
    expect(out).toEqual(['  sf_m001_p006: 1,246 triangles\n']);
  });

  it('rules a heading to its own width', () => {
    // A leading blank line separates the stages; the rule matches the title exactly, so a
    // renamed stage cannot leave a rule that is the wrong length.
    const { out } = capture(() => {
      heading('roads');
    });
    expect(out).toEqual(['\nroads\n─────\n']);
    expect(out[0]?.split('\n')[2]).toHaveLength('roads'.length);
  });

  it('sends warnings to stderr, labelled', () => {
    // A blown budget is reported by the report, not by an exception, so the one channel that
    // survives `pnpm bake > bake.log` has to carry it.
    const { out, err } = capture(() => {
      warn('16 DEM nodes despiked');
    });
    expect(err).toEqual(['warning: 16 DEM nodes despiked\n']);
    expect(out).toEqual([]);
  });

  it('goes to the stream itself, not through console', () => {
    // The repo's lint config bans `console` in source and this file is the one exception, so
    // it earns it: every message is encoded here and handed to the stream directly. A chunk
    // arriving as a string would mean somebody reintroduced console.log, which would also
    // reintroduce its formatting rules (%s, object inspection) into a report we hash.
    const chunks: unknown[] = [];
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
      chunks.push(chunk);
      return true;
    });
    try {
      info('100% of 9 tiles: %s');
    } finally {
      spy.mockRestore();
    }
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBeInstanceOf(Uint8Array);
    expect(decoder.decode(chunks[0] as Uint8Array)).toBe('100% of 9 tiles: %s\n');
  });
});

describe('formatCount', () => {
  it('groups thousands, because six-digit triangle counts are unreadable otherwise', () => {
    expect(formatCount(1_234_567)).toBe('1,234,567');
    expect(formatCount(5_500)).toBe('5,500');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
  });

  it('is pinned to en-US, not to whoever is baking', () => {
    // `toLocaleString()` with no locale would print 1.234.567 on a German machine and the
    // report would stop being byte-identical between two people's runs.
    expect(formatCount(1_000)).toBe('1,000');
    expect(formatCount(1_000)).not.toContain('.');
  });
});

describe('formatBytes', () => {
  it('uses the three bands the report reads in', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1_023)).toBe('1023 B');
    expect(formatBytes(1_024)).toBe('1.0 KB');
    expect(formatBytes(89_330)).toBe('87.2 KB');
    expect(formatBytes(1024 * 1024 - 1)).toBe('1024.0 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB');
    expect(formatBytes(702_439)).toBe('686.0 KB');
    expect(formatBytes(3_995_000)).toBe('3.81 MB');
  });

  it('never rounds a number to nothing', () => {
    // The exact byte count always appears next to this, but a "0 KB" tile in the report
    // would read as a bug in the bake rather than as a rounding choice.
    for (const value of [1, 1_024, 1_025, 1024 * 1024, 4 * 1024 * 1024]) {
      expect(formatBytes(value).startsWith('0')).toBe(false);
    }
  });
});
