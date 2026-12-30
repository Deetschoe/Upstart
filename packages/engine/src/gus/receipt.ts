/**
 * The receipt. It is a hundred centimetres long, by the browser's own ruler, and the ruler is
 * printed down its side so that nobody has to take it on trust.
 */

import { el } from '../places/panel.js';
import { addStyle, INK } from '../ui/paper.js';
import { PAYMENTS, type Line } from './bill.js';
import { SHOPPER, wareIcon } from './ware-icons.js';
import { GROCERIES } from './wares.js';

const STYLE_ID = 'upstart-gus-receipt';
export const LONG_CM = 100;
/** Out of the printer. The whole metre takes about six seconds. */
const CM_PER_S = 17;
const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

const STYLE = `
.gus-roll{display:flex;flex-direction:column;height:100%;min-height:0}
.gus-window{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
.gus-window::-webkit-scrollbar{display:none}
.gus-room{height:100%}
.gus-paper{position:relative;height:${String(LONG_CM)}cm;margin:0 14px;padding:22px 20px 26px 42px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;background:#fffef9;color:#23211f;font:500 13.5px/1.4 ${MONO};clip-path:polygon(0 6px,2.5% 0,5% 6px,7.5% 0,10% 6px,12.5% 0,15% 6px,17.5% 0,20% 6px,22.5% 0,25% 6px,27.5% 0,30% 6px,32.5% 0,35% 6px,37.5% 0,40% 6px,42.5% 0,45% 6px,47.5% 0,50% 6px,52.5% 0,55% 6px,57.5% 0,60% 6px,62.5% 0,65% 6px,67.5% 0,70% 6px,72.5% 0,75% 6px,77.5% 0,80% 6px,82.5% 0,85% 6px,87.5% 0,90% 6px,92.5% 0,95% 6px,97.5% 0,100% 6px,100% 100%,0 100%)}
.gus-ruler{position:absolute;left:0;top:0;bottom:0;width:32px;background:repeating-linear-gradient(#23211f 0 1px,transparent 1px 1cm) 0 0/9px 100% no-repeat,repeating-linear-gradient(#23211f 0 2px,transparent 2px 10cm) 0 0/18px 100% no-repeat;opacity:.55}
.gus-ruler span{position:absolute;left:13px;font-size:11px;line-height:1;transform:translateY(4px)}
.gus-paper h3{margin:0;font:700 21px/1.15 ${MONO};text-align:center}
.gus-paper p{text-align:center}
.gus-paper dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:4px 10px;font-variant-numeric:tabular-nums}
.gus-paper dd{margin:0;text-align:right}
.gus-paper .gus-sum{font-weight:800;font-size:25px;border-top:2px dashed;border-bottom:2px dashed;padding:8px 0}
.gus-bars{height:58px;background:repeating-linear-gradient(90deg,#23211f 0 2px,transparent 2px 5px,#23211f 5px 9px,transparent 9px 11px,#23211f 11px 12px,transparent 12px 17px)}
.gus-coupon{border:2px dashed #23211f;padding:10px;display:grid;grid-template-columns:52px 1fr;gap:10px;align-items:center}
.gus-coupon svg{width:52px;height:52px;filter:grayscale(1) contrast(1.2)}
.gus-coupon b{display:block;font-size:24px;line-height:1.1}
.gus-paper .gus-photo svg{display:block;width:190px;height:142px;margin:0 auto;filter:grayscale(1) contrast(1.3)}
.gus-paper .gus-small{font-size:11px;line-height:1.45;text-align:left}
.gus-paper .gus-stamps{display:grid;grid-template-columns:repeat(8,1fr);gap:5px 7px}
.gus-stamps i{aspect-ratio:4/5;border:1.5px solid #23211f;border-radius:50% 50% 48% 48%/60% 60% 40% 40%}
.gus-stamps i:first-child{background:#23211f}
.gus-paper .gus-chart svg{display:block;width:100%;height:auto}
.gus-slot{position:relative;height:66px;border-radius:12px;background:#2d3132;box-shadow:0 0 0 1.5px ${INK};display:flex;align-items:center;justify-content:center}
.gus-slot::before{content:'';position:absolute;left:8px;right:8px;top:7px;height:5px;border-radius:3px;background:#0b0c0c}
.gfp .gus-slot button{margin-top:9px;padding:7px 18px;border-radius:9px;background:#fffef9;color:${INK};font-weight:750;font-size:16px;font-variant-numeric:tabular-nums}
`;

export interface ReceiptOptions {
  readonly lines: readonly Line[];
  readonly dollars: number;
  readonly inFour: boolean;
  /** Printed already, for those who asked for less movement. */
  readonly isStill: boolean;
  readonly onTear: () => void;
}

export interface Receipt {
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  /** Prints a little more. True once for every centimetre, for the noise of it. */
  feed(deltaS: number): boolean;
}

const COUPONS = Object.freeze([
  ['eggs', '$1 off', 'your 40th egg'],
  ['ice', '2 for 3', 'ice, while it lasts'],
  ['olive', '50% more', 'price, same olive'],
  ['tomato', 'Free look', 'Tuesdays, 6 to 6:05 am'],
] as const);

/** One of these, one day. */
const EGGS_TO_GO = 40;

/** The price of an egg since he came in: off the paper at the top. */
const CHART =
  '<svg viewBox="0 0 240 150" fill="none" stroke="#23211f" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6v132h218M8 12l6-8 6 8M226 132l8 6-8 6"/><path d="M20 128l26-5 22 3 24-12 20 3 22-22 16 4 24-40 14 6 26-61" stroke-width="4"/><path d="M52 104c-9 0-13-6-13-13 0-8 6-18 13-18s13 10 13 18c0 7-4 13-13 13Z"/></svg>';

const SMALL_PRINT =
  'By leaving the shop you agree to have been here. Prices may rise while you read this. They have. Returns are welcome in the original light. The tomato is not responsible for expectations. Bread changes daily and so do we. Bags are sold by the bag. Please do not name the eggs, they have names. ';

export function createReceipt(options: ReceiptOptions): Receipt {
  const { lines, dollars, inFour, isStill, onTear } = options;
  addStyle(STYLE_ID, STYLE);
  const root = el('div', 'gus-roll');
  const view = el('div', 'gus-window');
  view.dataset['menuScroll'] = '';
  const paper = el('div', 'gus-paper');

  const ruler = el('div', 'gus-ruler');
  ruler.setAttribute('aria-hidden', 'true');
  for (let cm = 10; cm < LONG_CM; cm += 10) {
    const mark = el('span', '', String(cm));
    mark.style.top = `${String(cm)}cm`;
    ruler.append(mark);
  }

  const table = (rows: readonly (readonly [string, number])[], className = ''): HTMLElement => {
    const list = el('dl', className);
    for (const [name, cost] of rows) {
      list.append(el('dt', '', name), el('dd', '', `$${String(cost)}`));
    }
    return list;
  };
  const drawn = (className: string, svg: string): HTMLElement => {
    const node = el('div', className);
    node.innerHTML = svg;
    return node;
  };
  const bars = (): HTMLElement => el('div', 'gus-bars');

  paper.append(
    ruler,
    el('h3', '', "Gus's Community Market"),
    el('p', '', '1101 4th Street, San Francisco'),
    table(lines.map(({ name, dollars: cost }) => [name, cost])),
  );
  const total = lines.reduce((sum, line) => sum + line.dollars, 0);
  if (dollars > total) paper.append(table([['For the patience', dollars - total]]));
  paper.append(table([['TOTAL', dollars]], 'gus-sum'));
  if (inFour) {
    const each = dollars / PAYMENTS;
    paper.append(table(['Today', 'Today', 'Also today', 'Before you reach the door'].map((when) => [when, each] as const))); // prettier-ignore
  }
  paper.append(table([['You saved', 0]]), bars());
  for (const [ware, big, small] of COUPONS) {
    const coupon = drawn('gus-coupon', wareIcon(ware));
    const words = el('div');
    words.append(el('b', '', big), el('span', '', small));
    coupon.append(words);
    paper.append(coupon);
  }
  const stamps = el('div', 'gus-stamps');
  for (let egg = 0; egg < EGGS_TO_GO; egg += 1) stamps.append(el('i'));
  paper.append(
    stamps,
    drawn('gus-chart', CHART),
    el('p', '', 'Whoever was behind you:'),
    drawn('gus-photo', SHOPPER),
    table(GROCERIES.map(({ name, dollars: cost }) => [name, Math.ceil(cost * 1.31)] as const)),
    el('p', '', 'What it all costs by now.'),
    bars(),
    el('p', 'gus-small', SMALL_PRINT.repeat(4)),
    el('h3', '', `${String(LONG_CM)} cm`),
    el('p', '', 'Thank you. Paper is $5 a metre.'),
  );

  const slot = el('div', 'gus-slot');
  const button = el('button');
  button.type = 'button';
  slot.append(button);
  // Room for the paper to come up into: it starts below the window, which is in the printer.
  view.append(el('div', 'gus-room'), paper);
  root.append(view, slot);
  button.addEventListener('click', onTear);

  let printedCm = 0;
  const show = (): void => {
    button.textContent = printedCm < LONG_CM ? `${String(Math.floor(printedCm))} cm` : `Tear off`;
  };
  if (isStill) printedCm = LONG_CM;
  show();

  return {
    root,
    button,
    feed(deltaS): boolean {
      if (printedCm >= LONG_CM) return false;
      const before = Math.floor(printedCm);
      printedCm = Math.min(LONG_CM, printedCm + deltaS * CM_PER_S);
      view.scrollTop = (printedCm / LONG_CM) * (view.scrollHeight - view.clientHeight);
      show();
      return Math.floor(printedCm) > before;
    },
  };
}
