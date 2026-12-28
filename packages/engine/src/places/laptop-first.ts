/**
 * Whether anybody has reviewed a change on this machine before. The first one ever is shown
 * rather than explained: its answer is pointed out, and no clock runs until it is given.
 */

const KEY = 'upstart.laptop-tried';

type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

export function isFirstReview(storage: () => Shelf = () => localStorage): boolean {
  try {
    return storage().getItem(KEY) === null;
  } catch {
    // Storage that is switched off would make every review the first.
    return false;
  }
}

export function rememberReview(storage: () => Shelf = () => localStorage): void {
  try {
    storage().setItem(KEY, '1');
  } catch {
    // Then it is shown once more, on the next visit, and that is all.
  }
}
