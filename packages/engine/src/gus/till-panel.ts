/**
 * The till: a display that climbs, a list to change one's mind on, somebody next in the queue who
 * reads the total over one's shoulder, and at the end a metre of receipt.
 */

import { el, keyHint, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { addStyle, BRIDGE, INK, INK_SOFT, WELL } from '../ui/paper.js';
import { iconMarkup } from '../ui/icons.js';
import type { Basket } from './basket.js';
import { billOf, pay, PAYMENTS, planFor, totalOf, type Line } from './bill.js';
import { again } from './chalk-card.js';
import { createReceipt, type Receipt } from './receipt.js';
import { GRAPE_ICON, PLAN_ICON, SHOPPER, wareIcon } from './ware-icons.js';
import { groceryOf } from './wares.js';

const STYLE_ID = 'upstart-gus-till';
const LCD = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

const STYLE = `
.gus-till .gfp-box{position:relative;width:min(440px,100%);margin-top:92px;max-height:calc(100% - 92px)}
.gus-next{position:absolute;right:26px;bottom:100%;width:160px;height:92px;overflow:hidden;pointer-events:none}
.gus-next svg{display:block;width:160px;height:120px;transform:translateY(34px)}
.gus-next[data-mood="1"] svg{transform:translateY(16px)}
.gus-next[data-mood="2"] svg,.gus-next[data-mood="3"] svg{transform:translateY(3px)}
.gus-next .gus-hands{opacity:0}
.gus-next[data-mood="3"] .gus-hands{opacity:1}
.gus-next[data-mood="2"] .gus-brows,.gus-next[data-mood="3"] .gus-brows{transform:translateY(-9px)}
.gus-next[data-mood="2"] .gus-pupil,.gus-next[data-mood="3"] .gus-pupil{r:2.6px}
.gus-next[data-mood="2"] .gus-mouth{ry:9px;rx:7px}
.gus-lcd{margin:14px 16px 6px;padding:12px 18px 13px;border-radius:9px;background:#17110f;color:#ff7a50;font-family:${LCD};box-shadow:inset 0 0 0 3px #3a302c;text-align:right}
.gus-lcd small{display:block;min-height:19px;font-size:14px;line-height:19px;color:#d9a48e;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gus-lcd b{display:block;font-size:56px;line-height:1.06;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.gus-lcd[data-short]{background:#5a120c;color:#ffe9dc}
.gus-lcd[data-short] small{color:#ffd0bd}
.gus-lcd svg{width:44px;height:44px;vertical-align:-6px;margin-left:8px}
.gus-till .gfp-ware{padding:6px 14px 6px 10px}
.gus-till .gfp-ware i{background:none}
.gus-till .gfp-ware i svg{width:44px;height:44px;display:block}
.gus-till .gfp-ware[data-dear]{box-shadow:inset 0 0 0 2.5px ${BRIDGE}}
.gus-till .gfp-ware[data-waiting],.gus-extra[data-waiting]{opacity:.25}
.gus-extra{display:flex;justify-content:space-between;gap:12px;padding:2px 14px 2px 66px;font-size:13px;color:${INK_SOFT};font-variant-numeric:tabular-nums}
.gus-pay{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.gfp .gus-pay button{display:flex;align-items:center;justify-content:center;gap:9px;min-height:54px;padding:6px 12px;border-radius:10px;background:${INK};color:#fff;font-size:19px;font-weight:750;font-variant-numeric:tabular-nums}
.gus-till .gfp-ware u{display:inline-block;margin-left:9px;opacity:.45;vertical-align:-2px;text-decoration:none}
.gus-till .gfp-ware:hover u,.gus-till .gfp-ware:focus u{opacity:1}
.gfp .gus-pay button+button{background:${WELL};color:${INK};box-shadow:inset 0 0 0 2px ${INK}}
.gus-pay svg{width:32px;height:32px}
.gus-till[data-paid] .gfp-box{background:none;box-shadow:none;margin-top:0;max-height:100%;height:100%;width:min(360px,100%)}
@media (max-height:560px){.gus-lcd b{font-size:38px}.gus-till .gfp-box{margin-top:60px;max-height:calc(100% - 60px)}.gus-next{height:60px}}
@media (max-height:400px){[data-touch] .gus-till:not([data-paid]) .gfp-box{margin-top:44px;max-height:calc(100% - 44px)}[data-touch] .gus-next{height:44px}[data-touch] .gus-lcd{display:flex;align-items:center;justify-content:space-between;margin:8px 12px 2px;padding:4px 14px}[data-touch] .gus-lcd b{font-size:28px}[data-touch] .gus-pay{margin-bottom:0}[data-touch] .gfp .gus-pay button{min-height:46px}}
@media (prefers-reduced-motion:no-preference){
.gus-next svg{transition:transform .28s cubic-bezier(.2,1.5,.5,1)}
.gus-next .gus-brows,.gus-next .gus-hands{transition:transform .16s,opacity .12s}
.gus-lcd[data-shake]{animation:gus-no .42s linear}
}
@keyframes gus-no{20%{transform:translateX(-9px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(4px)}}
`;

/** Between two beeps. */
const SCAN_S = 0.27;
/** The display is this quick to catch up with what has been scanned. */
const CLIMB_PER_S = 7;
/** At which totals whoever is next looks up, gasps, and has to hold on to their face. */
export const MOODS = Object.freeze([60, 180, 420]);

export const moodAt = (dollars: number): number => MOODS.filter((from) => dollars >= from).length;

export interface TillOptions {
  readonly host: WorldHost;
  readonly basket: Basket;
  /** What the credit check gives to those it turns down. Once. */
  readonly grape: { had: boolean };
  /** Something went back on its shelf, or all of it into the bag. */
  readonly onChange: () => void;
  readonly onClose: () => void;
}

const money = (dollars: number): string => `$${String(dollars)}`;

export function createTillPanel(options: TillOptions): PlacePanel {
  const { host, basket, grape, onChange, onClose } = options;
  const { wallet, inventory, mixer, haptics } = host;
  addStyle(STYLE_ID, STYLE);

  let lines: readonly Line[] = [];
  let rows: readonly HTMLElement[] = [];
  let scanned = 0;
  let nextS = 0.35;
  let shown = 0;
  let mood = 0;
  let receipt: Receipt | null = null;

  const box = el('div', 'gfp-box');
  const next = el('div', 'gus-next');
  next.innerHTML = SHOPPER;
  const lcd = el('div', 'gus-lcd');
  const [what, sum] = [el('small'), el('b', '', '$0')];
  lcd.append(what, sum);
  lcd.setAttribute('role', 'status');
  const list = el('div', 'gfp-list');
  list.dataset['menuScroll'] = '';
  const foot = el('div', 'gfp-foot');
  const buttons = el('div', 'gus-pay');
  const [once, plan] = [el('button'), el('button')];
  once.type = plan.type = 'button';
  once.dataset['menuInitial'] = '';
  buttons.append(once, plan);
  const purse = el('div', 'gfp-money');
  const keys = el('div', 'gfp-keys');
  keys.append(purse);
  foot.append(buttons, keys);
  box.append(next, lcd, list, foot);

  const hint = (closes: string): void => {
    keys.replaceChildren(purse, keyHint(closes, 'Shop on'));
  };
  hint('Esc');

  const isStill = (): boolean => host.lessMotion?.() === true;

  function setMood(to: number): void {
    if (to === mood) return;
    // Breath goes in faster than it comes out.
    if (to > mood && to > 1) mixer.cue('sniff', { strength: to === 3 ? 2.6 : 1.8, rate: 1.25 });
    mood = to;
    next.dataset['mood'] = String(to);
  }

  /** What the display says when it is not adding up. */
  function tell(words: string, figure: string, picture = ''): void {
    lcd.dataset['short'] = '';
    what.textContent = words;
    sum.textContent = figure;
    if (picture !== '') sum.insertAdjacentHTML('beforeend', picture);
    again(lcd, 'shake');
  }

  function showScanned(): void {
    rows.forEach((row, i) => {
      if (i < scanned) delete row.dataset['waiting'];
      else row.dataset['waiting'] = '';
    });
  }

  const owed = (): number => totalOf(lines);

  /** The bill from the top. @param isAgain One that changed, which nobody wants to hear twice. */
  function ring(isAgain: boolean): void {
    lines = billOf(basket.wares, basket.priceOf);
    delete lcd.dataset['short'];
    list.replaceChildren();
    rows = lines.map(({ name, dollars, ware }) => {
      if (ware === undefined) {
        const extra = el('div', 'gus-extra');
        extra.append(el('span', '', name), el('span', '', money(dollars)));
        list.append(extra);
        return extra;
      }
      const row = el('button', 'gfp-ware');
      row.type = 'button';
      row.setAttribute('aria-label', `${name}, ${money(dollars)}. Put it back`);
      const [art, words] = [el('i'), el('div')];
      art.innerHTML = wareIcon(ware);
      words.append(el('b', '', name));
      const [price, back] = [el('em', '', money(dollars)), el('u')];
      back.innerHTML = iconMarkup('again', 15);
      price.append(back);
      row.append(art, words, price);
      row.addEventListener('click', () => {
        putBack(rows.indexOf(row));
      });
      list.append(row);
      return row;
    });
    const total = owed();
    const { each } = planFor(total);
    once.innerHTML = `${iconMarkup('coin', 30)}${money(total)}`;
    once.setAttribute('aria-label', `Pay ${money(total)}`);
    plan.innerHTML = `${PLAN_ICON}${String(PAYMENTS)} × ${money(each)}`;
    plan.setAttribute('aria-label', `Pay in ${String(PAYMENTS)} instalments of ${money(each)}`);
    scanned = isAgain || isStill() ? lines.length : 0;
    if (scanned > 0) {
      shown = total;
      setMood(moodAt(total));
      sum.textContent = money(total);
      what.textContent = '';
    }
    showScanned();
  }

  function putBack(index: number): void {
    const ware = lines[index]?.ware;
    if (ware === undefined) return;
    basket.putBack(ware);
    mixer.cue('putDown');
    onChange();
    if (basket.wares.length === 0) {
      onClose();
      return;
    }
    ring(true);
    const after = rows[Math.min(index, basket.wares.length - 1)];
    frame.pad.focus(after ?? once);
  }

  /** The machine says no, and points at why. */
  function refuse(by: number): void {
    scanned = lines.length;
    showScanned();
    mixer.cue('refused');
    haptics.play('menuConfirm');
    setMood(3);
    tell(`${money(wallet.dollars)} in hand`, `−${money(by)}`);
    let dearest = 0;
    lines.forEach(({ ware, dollars }, i) => {
      if (ware !== undefined && dollars > (lines[dearest]?.dollars ?? 0)) dearest = i;
    });
    rows.forEach((row, i) => {
      row.toggleAttribute('data-dear', i === dearest);
    });
    rows[dearest]?.scrollIntoView({ block: 'nearest' });
  }

  function settle(dollars: number, inFour: boolean): void {
    if (receipt !== null) return;
    const wares = basket.wares;
    const paid = pay(lines, dollars, { wallet, inventory, eat: () => host.eat?.() });
    if (paid.kind === 'noRoom') {
      mixer.cue('refused');
      tell('Bag full', '', wareIcon('wine'));
      return;
    }
    if (paid.kind === 'short') {
      if (inFour && !grape.had) {
        // The credit check has looked at everything and is prepared to go this far.
        grape.had = true;
        mixer.cue('stamp');
        mixer.cue('eat', { delayS: 0.7 });
        setMood(1);
        tell('Credit approved', '1 ×', GRAPE_ICON);
        return;
      }
      refuse(paid.by);
      return;
    }
    mixer.cue('till');
    mixer.cue('bagged', { delayS: 0.5 });
    mixer.cue('applause', { strength: 0.3, delayS: 1.1 });
    haptics.play('menuConfirm');
    for (const ware of wares) {
      const { fate } = groceryOf(ware);
      host.emit({
        kind: 'buy',
        ...(fate === 'food' || fate === 'drink' ? { item: fate } : {}),
        place: 'gus-market',
      });
    }
    receipt = createReceipt({ lines, dollars, inFour, isStill: isStill(), onTear: tear });
    basket.empty();
    onChange();
    frame.root.dataset['paid'] = '';
    box.replaceChildren(receipt.root);
    frame.pad.focus(receipt.button);
  }

  function tear(): void {
    mixer.cue('boardingPass');
    onClose();
  }

  once.addEventListener('click', () => {
    settle(owed(), false);
  });
  plan.addEventListener('click', () => {
    settle(planFor(owed()).dollars, true);
  });

  const frame = openPanel(host, "The till at Gus's", 'gfp-shop gus-till', {
    onBack: onClose,
    onDeviceChange: (pad) => {
      hint(pad.device === 'pad' ? pad.labels.east : 'Esc');
    },
  });
  frame.root.append(box);
  frame.root.addEventListener('click', (event) => {
    if (event.target === frame.root) onClose();
  });
  const showPurse = (): void => {
    purse.textContent = money(wallet.dollars);
    purse.setAttribute('aria-label', `You have ${String(wallet.dollars)} dollars`);
  };
  showPurse();
  const unwatch = wallet.watch(showPurse);
  setMood(0);
  ring(false);
  frame.pad.focus(once);

  /** One more thing over the glass. */
  function scan(): void {
    const line = lines[scanned];
    if (line === undefined) return;
    rows[scanned]?.scrollIntoView({ block: 'nearest' });
    scanned += 1;
    showScanned();
    mixer.cue('key', { strength: 1.3, rate: line.ware === undefined ? 1.5 : 1.9 });
    what.textContent = line.name;
    setMood(moodAt(totalOf(lines.slice(0, scanned))));
    if (scanned === lines.length) mixer.cue('coinsOut', { delayS: 0.2, strength: 0.7 });
  }

  return {
    update(deltaS): void {
      if (receipt !== null) {
        if (receipt.feed(deltaS)) mixer.cue('key', { strength: 0.5, rate: 0.8 });
        return;
      }
      if (deltaS === 0) return;
      nextS -= deltaS;
      if (nextS <= 0 && scanned < lines.length) {
        nextS = SCAN_S;
        scan();
      }
      if (lcd.dataset['short'] !== undefined) return;
      const goal = totalOf(lines.slice(0, scanned));
      if (shown === goal) return;
      shown = Math.min(goal, shown + Math.max(1, (goal - shown) * CLIMB_PER_S * deltaS));
      sum.textContent = money(Math.floor(shown));
    },
    dispose(): void {
      unwatch();
      frame.dispose();
    },
  };
}
