import { describe, expect, it, vi } from 'vitest';
import { keptOpen } from './kept-open.js';

const base = (name: string) => ({ name, isCut: false, close: vi.fn() });
type Base = ReturnType<typeof base>;
const named = (name: string): Error => Object.assign(new Error(name), { name });
const use = (database: Base): Promise<string> =>
  database.isCut ? Promise.reject(named('InvalidStateError')) : Promise.resolve(database.name);

describe('a database kept open', () => {
  it('uses the one connection while it works', async () => {
    const open = vi.fn(() => Promise.resolve(base('first')));
    const withBase = await keptOpen(open);
    expect([await withBase(use), await withBase(use)]).toEqual(['first', 'first']);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens another when the browser cut it, once for all that failed together', async () => {
    const [first, second] = [base('first'), base('second')];
    const open = vi.fn(() => Promise.resolve(second)).mockResolvedValueOnce(first);
    const withBase = await keptOpen(open);
    first.isCut = true;
    expect(await Promise.all([withBase(use), withBase(use)])).toEqual(['second', 'second']);
    expect(await withBase(use)).toBe('second');
    expect(open).toHaveBeenCalledTimes(2);
    expect(first.close).toHaveBeenCalledTimes(1);
  });

  it('tries again later when it could not be opened either', async () => {
    const first = base('first');
    const open = vi.fn<() => Promise<Base>>().mockResolvedValue(base('third'));
    open.mockResolvedValueOnce(first).mockRejectedValueOnce(named('UnknownError'));
    const withBase = await keptOpen(open);
    first.isCut = true;
    await expect(withBase(use)).rejects.toThrow('UnknownError');
    expect(await withBase(use)).toBe('third');
  });

  it('does not ask a full disk twice', async () => {
    const open = vi.fn(() => Promise.resolve(base('first')));
    const withBase = await keptOpen(open);
    await expect(withBase(() => Promise.reject(named('QuotaExceededError')))).rejects.toThrow();
    expect(open).toHaveBeenCalledTimes(1);
  });
});
