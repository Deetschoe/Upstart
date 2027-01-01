/**
 * A database that is opened again when the browser has cut it off.
 *
 * Safari on a phone ends the connections of a page that was long in the background. The page
 * comes back whole, and every later request fails, so a picture taken then would be lost.
 */

/** What a full disk says. Asking a second time would not make room. */
const FULL = 'QuotaExceededError';

/** Does `work` with the database, and once more with a new connection if the old one failed. */
export async function keptOpen<T extends { close(): void }>(
  open: () => Promise<T>,
): Promise<<R>(work: (database: T) => Promise<R>) => Promise<R>> {
  let current = open();
  await current;
  return async (work) => {
    const mine = current;
    try {
      return await work(await mine);
    } catch (error: unknown) {
      if (error instanceof Error && error.name === FULL) throw error;
      // Of several that fail together only the first opens anew. The others use what it opened.
      if (current === mine) {
        current = open();
        void mine.then(
          (database) => {
            database.close();
          },
          () => undefined,
        );
      }
      return work(await current);
    }
  };
}
