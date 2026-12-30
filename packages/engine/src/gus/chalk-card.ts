/**
 * What the player is looking at, on a slate that hangs in the air above it: a drawing and a price,
 * and the price goes up. Under it, once there is one, the basket and what it has come to.
 */

import { addStyle, INK, PLATE } from '../ui/paper.js';
import { BASKET_ICON, wareIcon } from './ware-icons.js';
import { groceryOf, type WareId } from './wares.js';

const STYLE_ID = 'upstart-gus-card';
const CHALK = '#f4f2e6';
const HAND = "'Chalkboard SE','Marker Felt','Comic Sans MS',cursive";

const STYLE = `
.gus-card,.gus-basket{position:absolute;z-index:18;pointer-events:none;user-select:none;-webkit-user-select:none}
.gus-card{left:0;top:0;width:188px;margin:-178px 0 0 -94px;padding:10px 12px 9px;border:5px solid #a9793f;border-radius:7px;background:#22292a;color:${CHALK};text-align:center;font-family:${HAND};box-shadow:0 0 0 1.5px ${INK}}
.gus-card[hidden],.gus-basket[hidden]{display:none}
.gus-card svg{width:46px;height:46px;vertical-align:middle}
.gus-card b{display:block;font-size:44px;line-height:1.05;font-weight:700;font-variant-numeric:tabular-nums}
.gus-card span{display:block;margin-top:2px;font-size:13px;line-height:1.25;color:#cfd3c4}
.gus-card i{position:absolute;right:9px;top:4px;color:#ff8b6a;font:700 24px/1 ${HAND};opacity:0}
.gus-card[data-taken]{border-color:#f2c65a}
.gus-basket{right:24px;top:50%;display:flex;align-items:center;gap:8px;padding:7px 14px 7px 9px;${PLATE};font:700 21px/1 ui-sans-serif,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.gus-basket svg{width:34px;height:34px}
@media (prefers-reduced-motion:no-preference){
.gus-card[data-tick] b{animation:gus-up .34s ease-out}
.gus-card[data-tick] i{animation:gus-arrow .7s ease-out}
.gus-basket[data-tick]{animation:gus-in .3s ease-out}
}
@keyframes gus-up{0%{transform:none}35%{transform:scale(1.2);color:#ff8b6a}100%{transform:none}}
@keyframes gus-arrow{0%{opacity:0;transform:translateY(12px)}35%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}
@keyframes gus-in{40%{transform:scale(1.14)}}
`;

/** Plays an animation from its beginning, also when it is on already. */
export function again(node: HTMLElement, name: string): void {
  delete node.dataset[name];
  void node.offsetWidth;
  node.dataset[name] = '';
}

export interface ChalkCard {
  /** @param at Where on the screen, in pixels, or `null` when it is not to be seen. */
  show(ware: WareId | null, dollars: number, at: { x: number; y: number } | null): void;
  /** @param taken Whether what is shown is in the basket. */
  carry(count: number, dollars: number, taken: boolean): void;
  hide(): void;
  dispose(): void;
}

export function createChalkCard(container: HTMLElement): ChalkCard {
  addStyle(STYLE_ID, STYLE);
  const make = (className: string): HTMLElement => {
    const node = document.createElement('div');
    node.className = className;
    node.hidden = true;
    container.append(node);
    return node;
  };
  const card = make('gus-card');
  const drawing = document.createElement('div');
  const price = document.createElement('b');
  const name = document.createElement('span');
  const arrow = document.createElement('i');
  arrow.textContent = '↑';
  arrow.setAttribute('aria-hidden', 'true');
  card.append(drawing, price, name, arrow);
  const chip = make('gus-basket');
  const sum = document.createElement('span');
  chip.innerHTML = BASKET_ICON;
  chip.append(sum);

  let shown: WareId | null = null;
  let asked = 0;
  let owed = '';
  return {
    show(ware, dollars, at): void {
      const seen = ware !== null && at !== null;
      if (card.hidden === seen) card.hidden = !seen;
      if (!seen) {
        shown = null;
        return;
      }
      if (shown !== ware) {
        shown = ware;
        drawing.innerHTML = wareIcon(ware);
        name.textContent = groceryOf(ware).name;
        delete card.dataset['tick'];
        asked = -1;
      }
      if (asked !== dollars) {
        if (asked >= 0) again(card, 'tick');
        asked = dollars;
        price.textContent = `$${String(dollars)}`;
      }
      card.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
    },
    carry(count, dollars, taken): void {
      if (card.hasAttribute('data-taken') !== taken) card.toggleAttribute('data-taken', taken);
      const text = count === 0 ? '' : `$${String(dollars)}`;
      if (chip.hidden !== (count === 0)) chip.hidden = count === 0;
      if (text === owed) return;
      owed = text;
      sum.textContent = text;
      chip.setAttribute('aria-label', `In the basket: ${String(count)}, ${text}`);
      again(chip, 'tick');
    },
    hide(): void {
      card.hidden = true;
      chip.hidden = true;
      shown = null;
    },
    dispose(): void {
      card.remove();
      chip.remove();
    },
  };
}
