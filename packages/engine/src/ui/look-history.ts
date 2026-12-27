/**
 * Undo and redo over whole states.
 *
 * A look is small and never changed in place, so keeping every version of it costs less than
 * describing the differences would, and an undo can never be wrong about what to put back.
 */

const MAX_STEPS = 100;

export interface History<T> {
  readonly current: T;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * @param gesture Changes made in a row under one name are one step, until {@link seal}. A
   *   slider dragged across its length is one thing to undo, not sixty.
   */
  set(next: T, gesture?: string): void;
  /** Ends the gesture in progress. */
  seal(): void;
  undo(): T;
  redo(): T;
}

export function createHistory<T>(initial: T): History<T> {
  let past: T[] = [];
  let future: T[] = [];
  let current = initial;
  let open: string | null = null;
  return {
    get current(): T {
      return current;
    },
    get canUndo(): boolean {
      return past.length > 0;
    },
    get canRedo(): boolean {
      return future.length > 0;
    },
    set(next, gesture): void {
      if (next === current) {
        return;
      }
      if (gesture === undefined || gesture !== open) {
        past = [...past, current].slice(-MAX_STEPS);
      }
      open = gesture ?? null;
      future = [];
      current = next;
    },
    seal(): void {
      open = null;
    },
    undo(): T {
      const before = past.at(-1);
      if (before !== undefined) {
        past = past.slice(0, -1);
        future = [current, ...future];
        current = before;
        open = null;
      }
      return current;
    },
    redo(): T {
      const after = future[0];
      if (after !== undefined) {
        future = future.slice(1);
        past = [...past, current];
        current = after;
        open = null;
      }
      return current;
    },
  };
}
