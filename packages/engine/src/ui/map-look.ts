/**
 * What the map is made of: paper, ink, and one pen for every sign on it.
 *
 * All the drawing and all the colours of the map are here, so that a sign on the canvas and the
 * button that filters for it are the same picture in the same colour.
 */

import type { CompanyType } from '../career/company-types.js';
import type { PlaceIcon } from '../gameplay/saved-places.js';
import { iconMarkup, iconPath, type IconName } from './icons.js';
import type { MapPin, SightSign } from './map-pins.js';
import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_SHADE,
  PARK,
} from './paper.js';

export const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";

/** The teal of the beam over a chosen place, and an ink that can be read on it. */
export const WAYPOINT_COLOUR = '#4fe0d0';
/** The amber of the light over wherever the story or the job is. */
export const GOAL_COLOUR = '#ffb347';

/** The land, packed `0xRRGGBB` because it is written straight into a bitmap. */
export const LAND = Object.freeze({
  sea: 0xa9cbd6,
  road: 0xfffdf6,
  pavement: 0xf4f1e9,
  yard: 0xe5e1d5,
  freeway: 0xf6d58a,
  /** Beyond what has been built: water, or a peninsula would lie in a field. */
  nothing: 0xa9cbd6,
});

export const PIN_COLOURS: Readonly<Record<MapPin['kind'], string>> = Object.freeze({
  company: '#2b3a67',
  cafe: '#8a4b22',
  food: '#b8501f',
  shop: '#7a3b6d',
  park: PARK,
  landmark: BRIDGE,
  airport: '#12658f',
  home: '#9a6a00',
  spot: '#0f766e',
  friend: '#c2362b',
  saved: '#9a6a00',
  police: '#2352b4',
});

export type MapIcon =
  | MapPin['kind']
  | CompanyType
  | PlaceIcon
  | SightSign
  | 'plus'
  | 'minus'
  | 'me'
  | 'close'
  | 'way'
  | 'go'
  | 'search'
  | 'train'
  | 'soon';

const ICONS: Readonly<Record<MapIcon, IconName>> = Object.freeze({
  company: 'company',
  cafe: 'cafe',
  food: 'bowl',
  shop: 'bag',
  park: 'tree',
  landmark: 'tower',
  dome: 'dome',
  clockTower: 'clockTower',
  column: 'column',
  rotunda: 'rotunda',
  sails: 'sails',
  ballpark: 'ballpark',
  seaLion: 'seaLion',
  shipWheel: 'shipWheel',
  glasshouse: 'glasshouse',
  windmill: 'windmill',
  bison: 'bison',
  carousel: 'carousel',
  pagoda: 'pagoda',
  rose: 'rose',
  skate: 'skate',
  pedalo: 'pedalo',
  twist: 'twist',
  livingRoof: 'livingRoof',
  drum: 'drum',
  portal: 'portal',
  bandshell: 'bandshell',
  falls: 'falls',
  leaf: 'leaf',
  mallet: 'mallet',
  glassHall: 'glassHall',
  cliffHouse: 'cliffHouse',
  labyrinth: 'labyrinth',
  wave: 'wave',
  portHouse: 'portHouse',
  tallShip: 'tallShip',
  swim: 'swim',
  kite: 'kite',
  hangar: 'hangar',
  wrench: 'wrench',
  horn: 'horn',
  mug: 'cafe',
  marquee: 'marquee',
  steps: 'steps',
  spray: 'spray',
  bell: 'bell',
  papers: 'papers',
  slide: 'slide',
  hydrant: 'hydrant',
  flower: 'flower',
  dachshund: 'dachshund',
  gradcap: 'gradcap',
  mall: 'bag',
  streetcar: 'train',
  sundial: 'sundial',
  puffer: 'puffer',
  airport: 'plane',
  home: 'rent',
  spot: 'pin',
  friend: 'person',
  saved: 'star',
  police: 'siren',
  ai: 'spark',
  tools: 'code',
  science: 'flask',
  health: 'health',
  money: 'coin',
  hardware: 'chip',
  moving: 'parcel',
  people: 'people',
  other: 'dots',
  plus: 'plus',
  minus: 'minus',
  me: 'here',
  close: 'cross',
  way: 'flag',
  go: 'drop',
  search: 'search',
  star: 'star',
  love: 'heart',
  work: 'work',
  drink: 'drink',
  sleep: 'bed',
  drive: 'car',
  photo: 'camera',
  train: 'train',
  soon: 'clock',
});

/** The same picture by the name everything else on the screen knows it by. */
export const iconNamed = (name: MapIcon): IconName => ICONS[name];

/** One drawing for a button, in the colour of the words beside it. */
export const mapIcon = (name: MapIcon, size = 20): string => iconMarkup(ICONS[name], size);

const paths = new Map<MapIcon, Path2D>();

/** The same drawing for the canvas, `size` across with its middle where the pen is. */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  name: MapIcon,
  size: number,
  colour: string,
  thick = 2.4,
): void {
  let path = paths.get(name);
  if (path === undefined) paths.set(name, (path = iconPath(ICONS[name])));
  ctx.save();
  ctx.scale(size / 24, size / 24);
  ctx.translate(-12, -12);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Heavier than on a button: a sign is half the size and has to be read at a glance.
  ctx.lineWidth = thick;
  ctx.strokeStyle = colour;
  ctx.stroke(path);
  ctx.restore();
}

const RING = `box-shadow:0 0 0 1.5px ${INK}`;
const FOCUS = 'outline:3px solid #2f7fd6;outline-offset:2px';

const STYLE = `
.upm-back{position:absolute;inset:0;z-index:30;display:none;pointer-events:auto}
.upm{position:absolute;inset:clamp(10px,3vh,34px) clamp(10px,3vw,56px);border-radius:9px;overflow:hidden;background:${PAPER};box-shadow:0 0 0 1.5px ${INK},0 0 0 6px ${PAPER},0 0 0 7.5px ${INK};color:${INK};font:600 14px/1.25 ${FONT};user-select:none;-webkit-user-select:none;touch-action:none;pointer-events:auto;cursor:grab}
.upm[data-hand=drag]{cursor:grabbing}
.upm[data-hand=pin]{cursor:pointer}
.upm canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.upm button{font:inherit;color:inherit;border:0;margin:0;cursor:pointer;background:${PAPER};${RING}}
.upm button:hover{background:${PAPER_SHADE}}
.upm button:focus-visible{${FOCUS}}
.upm button[aria-pressed=true]{background:${INK};color:${PAPER}}
.upm svg{display:block;flex:none}
.upm-bars{position:absolute;left:14px;right:70px;top:14px;display:flex;flex-direction:column;gap:9px;pointer-events:none}
.upm-bar{display:flex;flex-wrap:wrap;gap:8px}
.upm-bar button{pointer-events:auto;display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 11px 0 9px;border-radius:7px}
.upm-bar.upm-types button{height:32px;font-size:13px;padding:0 9px 0 7px}
.upm-bar b{font-weight:600;font-size:12px;opacity:.72;font-variant-numeric:tabular-nums}
.upm-middle{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;background:linear-gradient(${INK},${INK}) 50% 0/2px 8px no-repeat,linear-gradient(${INK},${INK}) 50% 100%/2px 8px no-repeat,linear-gradient(${INK},${INK}) 0 50%/8px 2px no-repeat,linear-gradient(${INK},${INK}) 100% 50%/8px 2px no-repeat}
.upm-tools{position:absolute;right:14px;top:14px;display:flex;flex-direction:column;gap:9px}
.upm-tools button{display:grid;place-items:center;width:42px;height:42px;padding:0;border-radius:7px}
.upm-tools div{display:flex;flex-direction:column;gap:1.5px;border-radius:7px;${RING};background:${INK};overflow:hidden}
.upm-tools div button{border-radius:0;box-shadow:none}
.upm-tools div button:focus-visible{outline-offset:-3px}
.upm-card{position:absolute;left:0;top:0;display:none;flex-direction:column;gap:9px;width:max-content;min-width:190px;max-width:330px;padding:11px 12px 12px;border-radius:8px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK},0 3px 0 1.5px rgba(23,35,58,.28);cursor:default}
.upm-name{display:flex;align-items:center;gap:9px;font-size:16px;font-weight:700;line-height:1.15}
.upm-name i{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:6px;color:#fff}
.upm-name span{display:block;font-size:12px;font-weight:600;color:${INK_SOFT};margin-top:2px}
.upm-list{display:flex;flex-direction:column;gap:5px;max-height:168px;overflow:auto;margin:0;padding:0 2px 0 0;list-style:none;font-size:13px}
.upm-list li{display:flex;align-items:center;gap:7px}
.upm-do{display:flex;gap:8px}
.upm-do button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:38px;padding:0 11px;border-radius:7px;white-space:nowrap}
.upm-do button.upm-first{background:${INK};color:${PAPER}}
.upm-do button.upm-first:hover{background:#26375a}
.upm-soon{padding:9px 14px 9px 10px;min-width:0}
.upm-tip{position:absolute;left:0;top:0;display:none;flex-direction:column;padding:5px 9px;border-radius:6px;background:${INK};color:${PAPER};font-size:13px;white-space:nowrap;pointer-events:none}
.upm-tip span{font-size:11px;opacity:.75}
.upm-own{display:flex;gap:6px;margin-left:auto;padding-left:8px}
.upm-own button{display:grid;place-items:center;width:32px;height:32px;padding:0;border-radius:6px}
.upm-own button[aria-pressed=true]{background:${PIN_COLOURS.home};color:#fff}
.upm-own button[aria-pressed=true] svg{fill:currentColor}
.upm-own .upm-as-home[aria-pressed=true] svg{fill:none}
.upm-search{position:absolute;right:66px;top:120px;display:none;flex-direction:column;width:min(340px,calc(100% - 90px));border-radius:8px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK},0 3px 0 1.5px rgba(23,35,58,.28);overflow:hidden;cursor:default}
.upm-field{display:flex;align-items:center;gap:9px;padding:4px 4px 4px 12px;border-bottom:1.5px solid ${INK};cursor:text}
.upm input{flex:1;min-width:0;height:40px;border:0;outline:0;padding:0;background:none;color:inherit;font:600 17px/1 ${FONT};user-select:text;-webkit-user-select:text}
.upm input::placeholder{color:${INK_SOFT};opacity:.8}
.upm-field button{display:grid;place-items:center;width:34px;height:34px;padding:0;border-radius:6px;box-shadow:none}
.upm-found{margin:0;padding:5px;list-style:none;max-height:min(384px,46vh);overflow:auto}
.upm-found li{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 8px 4px 6px;border-radius:6px;cursor:pointer;font-size:15px;line-height:1.15}
.upm-found li[aria-selected=true]{background:${PAPER_SHADE};box-shadow:inset 0 0 0 1.5px ${INK}}
.upm-found i{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:6px;color:#fff}
.upm-found span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.upm-found small{display:block;font-size:12px;color:${INK_SOFT};margin-top:1px}
.upm-found b{font-weight:600;font-size:12px;color:${INK_SOFT};font-variant-numeric:tabular-nums;white-space:nowrap}
.upm-found .upm-nothing{cursor:default;color:${INK_SOFT}}
.upm-keys{position:absolute;left:14px;bottom:14px;display:none;flex-wrap:wrap;gap:6px 13px;padding:7px 11px;border-radius:7px;background:${PAPER};${RING};font-size:13px;pointer-events:none}
.upm-keys span{display:inline-flex;align-items:center;gap:6px}
.upm .up-key{min-width:22px;height:22px;padding:0 5px;font-size:12px}
.upm button.upm-first .up-key{background:${PAPER};color:${INK};box-shadow:none}
[data-touch] .upm{inset:calc(10px + var(--sa-t)) calc(10px + var(--sa-r)) calc(10px + var(--sa-b)) calc(10px + var(--sa-l))}
[data-touch] .upm-keys{display:none!important}
[data-touch] .upm-bars{left:0;right:66px;top:8px;gap:4px}
[data-touch] .upm-bar{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior:contain;touch-action:pan-x;pointer-events:auto;scrollbar-width:none;padding:3px 34px 3px 10px;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 34px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 34px),transparent)}
[data-touch] .upm-bar::-webkit-scrollbar{display:none}
[data-touch] .upm-bar button,[data-touch] .upm-bar.upm-types button{flex:none;height:44px}
[data-touch] .upm-tools{right:10px;top:10px;gap:7px}
[data-touch] .upm-tools button{width:44px;height:44px}
[data-touch] .upm-card{max-width:min(330px,calc(100% - 84px))}
[data-touch] .upm-name{flex-wrap:wrap}
[data-touch] .upm-own button{width:44px;height:44px}
[data-touch] .upm-do{flex-wrap:wrap}
[data-touch] .upm-do button{height:44px}
[data-touch] .upm-list,[data-touch] .upm-found{overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .upm-search{left:10px;right:64px;top:10px;width:auto;max-width:420px}
[data-touch] .upm-field button{width:44px;height:44px}
[data-touch] .upm-found{max-height:calc(100dvh - 78px - var(--sa-t) - max(var(--sa-b),var(--kb)))}
@media (max-height:480px){[data-touch] .upm-list{max-height:92px}}
`;

export function addMapStyle(): void {
  addPaperStyle();
  addStyle('upstart-map-style', STYLE);
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  return node;
}

/** A button that says what it is to whoever cannot see the picture on it. */
export function makeButton(icon: MapIcon, says: string, onPress: () => void): HTMLButtonElement {
  const node = make('button');
  node.type = 'button';
  node.innerHTML = mapIcon(icon);
  node.title = says;
  node.setAttribute('aria-label', says);
  node.addEventListener('click', onPress);
  return node;
}
