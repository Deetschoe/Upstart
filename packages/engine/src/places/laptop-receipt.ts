/** The end of a job: a receipt that prints line by line, and then what it all came to. */

import { icon, type IconName } from '../ui/icons.js';
import type { DiffWork, RunResult } from './diff-run.js';
import { payParts } from './diff-run.js';
import { el } from './panel.js';

const FIRST_S = 0.45;
const LINE_S = 0.28;
const COUNT_S = 0.7;

export interface Receipt {
  readonly root: HTMLElement;
  readonly isDone: boolean;
  /** Moves it on. `line` for a line that has just been printed, `total` once it is counted up. */
  step(deltaS: number): 'line' | 'total' | null;
}

export function createReceipt(options: {
  readonly work: DiffWork;
  readonly result: RunResult;
  readonly says: string;
  /** With reduced motion it is all there at once. */
  readonly isStill: boolean;
}): Receipt {
  const { work, result, says, isStill } = options;
  const isShipped = result.end === 'shipped';
  const parts = payParts(work, result);
  const root = el('div', 'gfl-slip');
  root.dataset['tone'] = isShipped ? 'good' : 'bad';
  const heading = el('h2');
  heading.append(icon(isShipped ? 'check' : 'laptop', 32), isShipped ? 'Shipped' : 'Battery died');
  const list = el('dl');
  const rows: HTMLElement[][] = [];
  const row = (name: IconName, what: string, dollars: number | null): void => {
    const mark = el('dt');
    mark.append(icon(name, 21));
    const worth = dollars === null ? '' : `${dollars < 0 ? '−' : ''}$${String(Math.abs(dollars))}`;
    const sum = el('dd', '', worth);
    if (dollars !== null && dollars < 0) sum.dataset['tone'] = 'bad';
    rows.push([mark, el('dt', '', what), sum]);
  };
  const isPaid = work.payDollars > 0;
  const worth = (dollars: number): number | null => (isPaid ? dollars : null);
  row('check', `${String(Math.round(result.progress))}% of the tests`, worth(parts.work));
  if (result.bestStreak > 0) {
    row('spark', `${String(result.bestStreak)} right in a row`, worth(parts.streak));
  }
  if (parts.clean > 0) row('star', 'All of it, and no slop', parts.clean);
  if (isPaid && parts.flat < 0) row('laptop', 'Never shipped', parts.flat);
  if (result.debt > 0) row('cross', `${String(result.debt)} slop merged`, worth(parts.debt));
  for (const cells of rows) list.append(...cells);
  const total = el('div', 'gfl-total');
  const sum = el('span', '', '$0');
  total.append(icon('coin', 42), sum);
  root.append(heading, el('p', '', says), list, ...(isPaid ? [total] : []));

  let ageS = 0;
  let printed = 0;
  let isDone = false;
  const print = (count: number): void => {
    rows.forEach((cells, i) => {
      for (const cell of cells) {
        if (i < count) delete cell.dataset['wait'];
        else cell.dataset['wait'] = '';
      }
    });
  };
  const count = (along: number): void => {
    // Fast to begin with and then slower, as anything that counts up to money should.
    sum.textContent = `$${String(Math.round(parts.total * (1 - (1 - along) ** 3)))}`;
  };
  print(isStill ? rows.length : 0);
  if (isStill) count(1);

  return {
    root,
    get isDone() {
      return isDone;
    },
    step(deltaS) {
      if (isDone) return null;
      ageS += deltaS;
      const due = Math.min(rows.length, Math.max(0, Math.floor((ageS - FIRST_S) / LINE_S) + 1));
      if (!isStill && due > printed) {
        printed = due;
        print(printed);
        return 'line';
      }
      const along = isStill ? 1 : (ageS - FIRST_S - rows.length * LINE_S) / COUNT_S;
      if (along > 0) count(Math.min(1, along));
      if (along < 1) return null;
      isDone = true;
      return 'total';
    },
  };
}
