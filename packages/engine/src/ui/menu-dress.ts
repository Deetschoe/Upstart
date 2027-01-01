/**
 * Pictures for the list both menus share.
 *
 * `menu-view.ts` builds the list and owns the focus, the pages behind it and every key. This only
 * changes how the list looks, after it is built and before it is drawn: the name and the line of
 * each entry stay where they were, for a screen reader and for whatever looks an entry up by them,
 * and a picture with a word or two is put in front. Nothing is moved, because an element that is
 * moved loses the focus it had.
 */

import { icon, type IconName } from './icons.js';
import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  FOCUS,
  INK,
  INK_SOFT,
  inkVeil,
  PAPER,
  PAPER_SHADE,
  PARK,
} from './paper.js';

/** One of the ways to play: a picture postcard with its name on it. */
export interface PosterLook {
  readonly kind: 'poster';
  /** Markup of our own making, never a player's. */
  readonly scene: string;
  readonly name: string;
  /** Where the player had got to. At most a few words, or a picture of it. */
  readonly foot: readonly (string | HTMLElement)[];
  /** What is in its pocket, on a tag in the corner of the words: "$412". */
  readonly money: string | null;
}

/** A smaller choice that belongs to the first poster, tucked under its lower edge. */
export interface SlipLook {
  readonly kind: 'slip';
  readonly scene: string;
  readonly name: string;
  readonly foot: readonly (string | HTMLElement)[];
}

/** A square with a picture. The words are beside it when it is chosen. */
export interface ToolLook {
  readonly kind: 'tool';
  readonly icon: IconName;
  readonly name: string;
}

/** A square with a picture and its one or two words, always. */
export interface TileLook {
  readonly kind: 'tile';
  readonly icon: IconName;
  readonly name: string;
}

export type EntryLook = PosterLook | SlipLook | ToolLook | TileLook;

const STYLE_ID = 'upstart-menu-dress';

const HIDDEN =
  'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

const STYLE = `
.gfm:has(.up-deck) .gfm-foot,.gfm .gfm-wake{display:none}
.gfm:has(.up-deck) .gfm-stage{bottom:0}
.gfm .up-deck{display:flex;flex-wrap:wrap;margin:clamp(18px,4vh,40px) 0 0;gap:14px}
.gfm .up-deck li,.gfm .up-deck li+li{margin:0}
.gfm .up-deck .gfm-name,.gfm .up-deck .gfm-line{${HIDDEN}}
.gfm .up-deck .gfm-item{overflow:visible;height:auto;padding:0}
.gfm .up-deck .gfm-item[data-selected]{background:none;color:inherit}

.gfm .up-posters{width:min(56vw,720px);gap:18px}
.gfm .up-posters li.up-poster{position:relative;z-index:1;flex:0 0 calc((100% - 18px)/2)}
.gfm .up-deck .up-poster .gfm-item{position:relative;height:100%;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;border-radius:10px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};transition:transform .14s ease-out}
.gfm .up-poster .gfm-item[data-selected]{background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},0 0 0 6px ${FOCUS};transform:translateY(-6px)}
.gfm .up-poster .up-scene{display:block;margin:7px 7px 0;border-radius:5px;overflow:hidden;line-height:0}
.up-scene svg{display:block;width:100%;height:auto}
.gfm .up-poster .up-words{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;padding:10px 12px 12px 14px;overflow:visible;white-space:normal}
.gfm .up-poster .up-title{display:block;font-size:clamp(18px,2vw,26px);line-height:1.15;font-weight:780;letter-spacing:-.02em;overflow:visible;white-space:normal}
.gfm .up-poster .up-foot{display:flex;align-items:center;gap:6px;order:2;flex:1 0 100%;min-height:22px;font-size:14px;line-height:1.25;font-weight:600;color:${INK_SOFT};overflow:visible;white-space:normal;font-variant-numeric:tabular-nums}
.gfm .up-money{order:1;display:flex;align-items:center;gap:5px;padding:4px 10px 4px 7px;border-radius:7px;background:#f0c34e;color:${INK};box-shadow:0 0 0 1.5px ${INK};font-size:clamp(15px,1.4vw,18px);line-height:1.2;font-weight:760;font-variant-numeric:tabular-nums;overflow:visible}
.gfm .up-posters li.up-slip{min-width:0;flex:0 0 calc((100% - 18px)/2 - 28px);margin:-18px 0 0 14px}
.gfm .up-deck .up-slip .gfm-item{display:flex;align-items:center;gap:12px;height:62px;padding:8px 14px 6px 8px;border-radius:0 0 10px 10px;background:${PAPER_SHADE};color:${INK};box-shadow:0 0 0 1.5px ${INK}}
.gfm .up-deck .up-slip .gfm-item[data-selected]{background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},0 0 0 6px ${FOCUS}}
.gfm .up-slip .up-scene{flex:0 0 66px;border-radius:4px;overflow:hidden;line-height:0}
.gfm .up-slip .up-words{flex:1;min-width:0;overflow:visible}
.gfm .up-slip .up-title{font-size:15px;line-height:1.2;font-weight:700}
.gfm .up-slip .up-foot{display:flex;margin-top:6px}
.gfm .up-steps{display:flex;gap:2px;flex:1;min-width:0;overflow:visible}
.gfm .up-steps i{flex:1;height:7px;border-radius:1px;background:${inkVeil(0.2)}}
.gfm .up-steps i[data-on]{background:${PARK}}

.gfm .up-break{flex:0 0 100%;height:0;margin:0}
.up-tool .gfm-item{position:relative;display:grid;place-items:center;width:52px}
.gfm .up-deck .up-tool .gfm-item{height:52px;border-radius:10px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK}}
.gfm .up-deck .up-tool .gfm-item[data-selected]{background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},0 0 0 5px ${FOCUS}}
.gfm .up-tool .up-tip{position:absolute;left:50%;top:calc(100% + 11px);transform:translateX(-50%);padding:3px 9px;border-radius:5px;background:${INK};color:#fff;font-size:13px;font-weight:650;opacity:0;pointer-events:none;overflow:visible}
.gfm .up-tool:first-of-type .up-tip{left:0;transform:none}
.up-tool [data-selected] .up-tip{opacity:1}
.gfm .up-tool.up-first .up-tip{left:0;transform:none}

.gfm .up-tiles{display:grid;grid-template-columns:repeat(var(--up-columns),minmax(0,132px));gap:12px}
.gfm .up-tiles li:first-child{grid-column:span var(--up-first)}
.up-tile .gfm-item{position:relative}
.gfm .up-deck .up-tile .gfm-item{height:112px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;border-radius:9px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},inset 0 0 0 3px ${PAPER},inset 0 0 0 4px ${inkVeil(0.4)};transition:transform .14s ease-out}
.gfm .up-deck .up-tile .gfm-item[data-selected]{background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},0 0 0 6px ${FOCUS};transform:translateY(-3px)}
.gfm .up-tile .up-word{display:block;font-size:15px;line-height:1.15;font-weight:700;text-align:center;white-space:normal;overflow:visible}
.gfm-item[data-selected] .up-icon{color:${BRIDGE}}

.gfm-set small{opacity:0}
.gfm-set:focus-within small,.gfm-set:hover small{opacity:1}
@media (max-width:760px){.gfm .up-posters{width:100%}}
@media (max-height:620px){.gfm .up-deck{margin-top:14px;gap:10px}.gfm .up-deck .up-tile .gfm-item{height:84px;gap:5px}.gfm-main .gfm-stage h1{font-size:44px}.gfm .up-posters{width:min(52vw,500px)}.gfm .up-poster .up-title{font-size:17px}.gfm .up-money{font-size:13px;padding:2px 7px 2px 4px}.gfm .up-slip .up-scene{flex-basis:46px}.gfm .up-deck .up-slip .gfm-item{height:52px;gap:8px;padding-right:6px}.gfm .up-slip .up-title{font-size:12.5px;letter-spacing:-.02em}}
[data-touch] .gfm .up-posters li.up-slip{flex-basis:calc(100% - 28px)}
[data-touch] .gfm .up-slip .up-title{font-size:15px;letter-spacing:0}
[data-touch] .gfm .up-tip{display:none}
@media (orientation:portrait) and (max-width:760px){[data-touch] .gfm .up-posters{width:100%}[data-touch] .gfm-main .gfm-stage h1{line-height:1.25}}
@media (orientation:landscape) and (max-height:480px){
[data-touch] .gfm-main .gfm-stage h1{margin-bottom:0;font-size:32px;line-height:50px}
[data-touch] .gfm .up-posters{position:relative;margin-top:10px}
[data-touch] .gfm .up-posters .up-break{display:none}
[data-touch] .gfm .up-posters .up-tool{position:absolute;top:-60px;right:0}
[data-touch] .gfm .up-posters .up-tool .gfm-item{width:44px;height:44px}
[data-touch] .gfm .up-posters .up-tool:nth-last-child(2){right:50px}
[data-touch] .gfm .up-posters .up-tool:nth-last-child(3){right:100px}
[data-touch] .gfm .up-posters .up-tool:nth-last-child(4){right:150px}
}
`;

function part(className: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function dressPoster(button: HTMLElement, look: PosterLook | SlipLook): void {
  const scene = part('up-scene');
  scene.innerHTML = look.scene;
  const words = part('up-words');
  const name = part('up-title');
  name.textContent = look.name;
  words.append(name);
  if (look.foot.length > 0) {
    const foot = part('up-foot');
    foot.append(...look.foot);
    words.append(foot);
  }
  button.append(scene, words);
  if (look.kind === 'slip') return;
  if (look.money !== null) {
    const money = part('up-money');
    money.append(icon('coin', 20), look.money);
    words.append(money);
  }
}

function dressSmall(button: HTMLElement, look: ToolLook | TileLook): void {
  const picture = icon(look.icon, look.kind === 'tool' ? 26 : 36);
  const words = part(look.kind === 'tool' ? 'up-tip' : 'up-word');
  words.textContent = look.name;
  button.append(picture, words);
}

/**
 * How many tiles stand side by side, and how many of those places the first one takes: what is
 * left over goes to it, so that however many there are the block has four straight edges.
 */
export function tileGrid(count: number): { readonly columns: number; readonly first: number } {
  const columns = count <= 4 ? 2 : count <= 6 ? 3 : 4;
  return { columns, first: Math.ceil(count / columns) * columns - count + 1 };
}

/** Dresses the list that is up, if one is. An entry `lookOf` has nothing for keeps its words. */
export function dressMenu(root: HTMLElement, lookOf: (id: string) => EntryLook | null): void {
  addPaperStyle();
  addStyle(STYLE_ID, STYLE);
  const list = root.querySelector<HTMLElement>('.gfm-list');
  if (list === null || list.classList.contains('up-deck')) return;
  list.classList.add('up-deck');
  let seenTool = false;
  let tiles = 0;
  for (const entry of [...list.children]) {
    const button = entry.querySelector<HTMLElement>('.gfm-item');
    const id = button?.querySelector('.gfm-name')?.id.replace(/^gfm-name-/, '');
    const look = id === undefined ? null : lookOf(id);
    if (button === null || look === null) continue;
    entry.classList.add(`up-${look.kind}`);
    if (look.kind === 'poster') {
      list.classList.add('up-posters');
      dressPoster(button, look);
      continue;
    }
    if (look.kind === 'slip') {
      dressPoster(button, look);
      continue;
    }
    if (look.kind === 'tile') {
      list.classList.add('up-tiles');
      tiles += 1;
    } else if (!seenTool) {
      seenTool = true;
      entry.classList.add('up-first');
      const gap = document.createElement('li');
      gap.className = 'up-break';
      gap.setAttribute('aria-hidden', 'true');
      list.insertBefore(gap, entry);
    }
    dressSmall(button, look);
  }
  const { columns, first } = tileGrid(tiles);
  list.style.setProperty('--up-columns', String(columns));
  list.style.setProperty('--up-first', String(first));
}

/** How far along something is, as a row of little blocks. */
export function stepsPicture(done: number, total: number): HTMLElement {
  const row = part('up-steps');
  for (let index = 0; index < total; index += 1) {
    const step = document.createElement('i');
    if (index < done) step.dataset['on'] = '';
    row.append(step);
  }
  return row;
}
