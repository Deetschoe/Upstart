/**
 * Stoop: what the neighbours are selling. Cards with a picture, one offer each, and the way to
 * whoever has it. What the player owns is in it as well, to be brought, parked or sold on.
 *
 * The page shows and asks. Who sells what, and for how much, is `vehicle/market-desk.ts`.
 */

import { playPhoneSound } from '../audio/phone-sound.js';
import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import type { MapPin } from '../ui/map-pins.js';
import { addStyle } from '../ui/paper.js';
import { marketDesk, vehicleShapes } from '../vehicle/market-bus.js';
import { TOW_DOLLARS, type MarketDesk } from '../vehicle/market-desk.js';
import { offersFor, resaleOf, type Listing } from '../vehicle/market.js';
import { createTurntable, type Turntable } from '../vehicle/turntable.js';
import { usedModel, type UsedModel } from '../vehicle/used-models.js';
import { bandOf, roundButton, type PhoneAppView } from './phone-app.js';
import { faceOf } from './phone-faces.js';
import { isCalm, popIn } from './phone-motion.js';
import { ALERT, FIELD, GO, SCREEN, TEXT, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-market-style';
/** What the app is painted in, light enough for near-black letters on it. */
const TAG = '#ffc93d';
/** A card is this turned, so that the front and a side of it can be seen. */
const CARD_TURN_RAD = 0.72;
const SPIN_RAD_PER_S = 0.55;
const STICK_RAD_PER_S = 3.2;
const DRAG_RAD_PER_PX = 0.012;
const QUARTER_RAD = Math.PI / 4;
/** After somebody has turned it themselves it stays as they left it for a while. */
const HANDS_OFF_S = 4;
/** A seller is outside, with one hand free. */
const TYPING_S = 1.3;
const DISTANCE_S = 1;
/** Twice as fine as the page, for the screens that are. */
const FINE = 2;
const CARD_PX = Object.freeze([152, 104] as const);
const STAGE_PX = Object.freeze([320, 196] as const);
const PIPS = 5;

const STYLE = `
.gmk{position:absolute;inset:0;padding:var(--gph-top) 0 var(--gph-foot);display:flex;flex-direction:column;background:${SCREEN}}
.gph .gmk .gfc-top{gap:8px}
.gmk-wall{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;padding:4px 12px 16px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 10px;align-content:start}
.gfp .gmk-card{display:flex;flex-direction:column;gap:1px;padding:0 0 6px;border-radius:15px;background:none;text-align:left;scroll-margin:14px;color:${TEXT}}
.gmk-shot{position:relative;display:block;height:104px;border-radius:15px;overflow:hidden;line-height:0;--sky:#c9dfec;--wall:#d8c6a6;--floor:#a7a59d}
.gmk-shot,.gmk-stage{background:linear-gradient(var(--sky) 0 30%,var(--wall) 30% 56%,var(--floor) 56%)}
.gmk [data-yard='1']{--sky:#b9765a;--wall:#a9674e;--floor:#9d9c98}
.gmk [data-yard='2']{--sky:#d5e4e8;--wall:#7f9d6d;--floor:#b5afa2}
.gmk [data-yard='3']{--sky:#e9d9c0;--wall:#8fb0b8;--floor:#8f9094}
.gmk-shot canvas{width:100%;height:100%;display:block}
.gmk-shot .up-icon,.gmk-new{position:absolute}
.gmk-new{left:9px;top:9px;width:12px;height:12px;border-radius:50%;background:${TINT};box-shadow:0 0 0 2.5px ${SCREEN}}
.gmk-shot[data-deal]::after{content:'';position:absolute;inset:0;border-radius:15px;box-shadow:inset 0 0 0 4px ${GO}}
.gmk-price{position:absolute;left:0;bottom:9px;padding:0 13px 0 9px;height:27px;background:${TAG};color:${TEXT};font-size:17px;line-height:27px;font-weight:800;font-variant-numeric:tabular-nums;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 50%,calc(100% - 9px) 100%,0 100%)}
.gmk-card b{margin-top:6px;padding:0 3px;font-size:15px;line-height:1.2;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gmk-card small{padding:0 3px;font-size:14px;font-weight:500;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gfp .gmk-card:hover .gmk-shot{filter:brightness(1.05)}
.gmk-none{grid-column:1/3;margin:90px auto 0;color:${TEXT_SOFT};opacity:.5;line-height:0}
.gmk-one{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;display:flex;flex-direction:column}
.gmk-stage{position:relative;flex:none;height:196px;margin:0 12px;border-radius:20px;overflow:hidden;touch-action:none;cursor:grab;line-height:0}
.gmk-stage:active{cursor:grabbing}
.gmk-stage canvas{width:100%;height:100%;display:block}
.gmk-stage .gmk-price{bottom:12px;height:36px;padding:0 19px 0 14px;font-size:23px;line-height:36px}
.gmk-price s{margin-right:7px;font-size:.7em;font-weight:600;opacity:.65}
.gfp .gmk-turn{position:absolute;right:11px;bottom:12px;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.82);color:${TEXT}}
.gmk-about{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:0 11px;align-items:center;padding:11px 16px 4px}
.gmk-about .gpf{width:42px;height:42px;grid-row:1/3}
.gmk-about b{font-size:16px;font-weight:700;line-height:1.2}
.gmk-about>span{grid-column:2;font-size:15px;line-height:1.3;color:${TEXT_SOFT}}
.gmk-about>.gmk-facts{grid-column:3;grid-row:1/3;display:flex;flex-direction:column;align-items:flex-end;gap:5px;font-size:14px;font-weight:600;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gmk-wear{display:flex;align-items:center;gap:3px}
.gmk-wear .up-icon{margin-right:2px;line-height:0}
.gmk-wear i{width:7px;height:7px;border-radius:50%;background:#d5d9e1}
.gmk-wear i[data-on]{background:${ALERT}}
.gmk-talk{flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:5px;padding:4px 14px 8px}
.gmk-line{align-self:flex-start;max-width:84%;padding:8px 14px 9px;border-radius:20px 20px 20px 6px;background:${FIELD};font-size:16px;line-height:1.3;font-weight:450;transform-origin:0 100%}
.gmk-line[data-mine]{align-self:flex-end;border-radius:20px 20px 6px 20px;background:${TINT};color:#fff;font-weight:650;transform-origin:100% 100%}
.gmk-typing{display:flex;gap:5px;padding:14px 16px}
.gmk-typing i{width:8px;height:8px;border-radius:50%;background:${TEXT_SOFT}}
.gmk-do{flex:none;display:flex;flex-wrap:wrap;gap:7px;padding:4px 12px 10px}
.gfp .gmk-do button{flex:1 1 0;display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 6px;border-radius:23px;background:${FIELD};color:${TINT};font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfp .gmk-do button:hover{background:#e1e5ec}
.gfp .gmk-do button[data-main]{background:${GO};color:#fff}
.gfp .gmk-do button[data-main]:hover{background:#146539}
.gfp .gmk-do button[data-sure]{background:${ALERT};color:#fff}
.gfp .gmk-do button[data-wide]{flex-basis:100%}
.gfp .gmk-do button[aria-disabled=true]{color:${TEXT_SOFT};opacity:.6;cursor:default}
.gmk-do .up-icon{line-height:0}
.gmk-do small{font-size:14px;font-weight:600;opacity:.85}
@media (max-height:640px){.gmk-stage{height:150px}.gfp .gmk-do button{min-height:42px}}
@media (prefers-reduced-motion:no-preference){
.gmk-typing i{animation:gmk-type .9s ease-in-out infinite}
.gmk-typing i:nth-child(2){animation-delay:.14s}.gmk-typing i:nth-child(3){animation-delay:.28s}
}
@keyframes gmk-type{0%,60%,100%{transform:none;opacity:.45}30%{transform:translateY(-5px);opacity:1}}
`;

/** Which page it was left at, and the pictures taken so far. */
export interface MarketMemory {
  page: Page;
  readonly shots: Map<string, HTMLCanvasElement>;
}

type Page =
  | { readonly at: 'wall' }
  | { readonly at: 'mine' }
  | { readonly at: 'advert'; readonly key: string }
  | { readonly at: 'own'; readonly model: string };

const WALL: Page = Object.freeze({ at: 'wall' });
const MINE: Page = Object.freeze({ at: 'mine' });

export const createMarketMemory = (): MarketMemory => ({ page: WALL, shots: new Map() });

export interface PhoneMarketOptions {
  readonly lens: Pick<PhoneHost, 'waypoint' | 'toggleWaypoint' | 'clearWaypoint'>;
  readonly player: () => { readonly x: number; readonly z: number };
  readonly memory: MarketMemory;
  readonly focus: (node: HTMLElement) => void;
}

/** The waypoint of an advert is the pin the market puts on the map once it is agreed. */
export function dealPin(desk: MarketDesk, listing: Listing): MapPin {
  const { model, seller, key, corner } = listing;
  return {
    id: `deal-${key}`,
    name: model.name,
    kind: 'spot',
    own: 'drive',
    note: `${seller.name}, $${String(desk.priceOf(listing))}`,
    ...desk.placeOf(key, corner),
  };
}

export function createPhoneMarket(options: PhoneMarketOptions): PhoneAppView {
  const { lens, player, memory, focus } = options;
  addStyle(STYLE_ID, STYLE);
  const root = el('div', 'gmk');
  /** What the page says is of this state of the books. */
  let madeOf = -1;
  let table: { readonly turntable: Turntable; readonly sheet: HTMLCanvasElement } | null = null;
  let turnRad = CARD_TURN_RAD;
  let drawnRad = Infinity;
  let handsOffS = 0;
  let typingS = 0;
  let isSure = false;
  let distanceS = 0;
  let distances: { readonly node: HTMLElement; readonly at: () => number }[] = [];
  let waiting: { readonly model: UsedModel; readonly sheet: HTMLCanvasElement }[] = [];
  let first: HTMLElement | null = null;

  const awayFrom = (at: { readonly x: number; readonly z: number }): number => {
    const { x, z } = player();
    return Math.hypot(at.x - x, at.z - z);
  };

  function distance(at: () => { readonly x: number; readonly z: number }): HTMLElement {
    const node = el('span', '', formatDistance(awayFrom(at())));
    distances.push({ node, at: () => awayFrom(at()) });
    return node;
  }

  const yardOf = ({ look }: UsedModel): string => String(look % 4);

  /** Its picture, now or as soon as it is its turn: one a frame, or the first page would hang. */
  function shotOf(model: UsedModel): HTMLElement {
    const shot = el('span', 'gmk-shot');
    shot.dataset['yard'] = yardOf(model);
    const had = memory.shots.get(model.id);
    if (had !== undefined) {
      shot.append(had);
      return shot;
    }
    const sheet = el('canvas');
    [sheet.width, sheet.height] = [CARD_PX[0] * FINE, CARD_PX[1] * FINE];
    waiting.push({ model, sheet });
    shot.append(sheet);
    return shot;
  }

  function takeShot(): void {
    const next = waiting.shift();
    const shapes = vehicleShapes();
    if (next === undefined || shapes === null) return;
    createTurntable(next.model, shapes).draw(next.sheet, CARD_TURN_RAD);
    memory.shots.set(next.model.id, next.sheet);
  }

  function goTo(page: Page, sound: 'open' | 'back' = 'open'): void {
    memory.page = page;
    isSure = false;
    typingS = 0;
    table = null;
    turnRad = CARD_TURN_RAD;
    playPhoneSound(sound);
    make();
    if (first !== null) focus(first);
  }

  function band(title: string | undefined, back: Page | null): HTMLElement {
    const top = bandOf('market', title);
    if (back !== null) {
      const button = roundButton('arrow', 'Back', () => {
        goTo(back, 'back');
      });
      button.style.rotate = '-90deg';
      top.prepend(button);
    }
    return top;
  }

  function button(
    text: string,
    picture: IconName | null,
    press: () => void,
    look: 'main' | 'sure' | '' = '',
  ): HTMLButtonElement {
    const one = el('button');
    one.type = 'button';
    if (picture !== null) one.append(icon(picture, 20));
    one.append(text);
    if (look !== '') one.dataset[look] = '';
    one.addEventListener('click', press);
    return one;
  }

  // --- The wall ----------------------------------------------------------------------------------

  function card(
    model: UsedModel,
    price: string,
    at: () => { readonly x: number; readonly z: number },
    page: Page,
  ): { readonly node: HTMLElement; readonly shot: HTMLElement } {
    const node = el('button', 'gmk-card');
    node.type = 'button';
    const shot = shotOf(model);
    if (price !== '') shot.append(el('span', 'gmk-price', price));
    const small = el('small');
    small.append(distance(at));
    node.append(shot, el('b', '', model.name), small);
    node.addEventListener('click', () => {
      goTo(page);
    });
    return { node, shot };
  }

  function makeWall(desk: MarketDesk): void {
    const { owned, deal } = desk.garage;
    const top = band(undefined, null);
    if (owned.length > 0) {
      const mine = roundButton('car', 'Yours', () => {
        goTo(MINE);
      });
      top.append(mine);
    }
    const wall = el('div', 'gmk-wall');
    for (const listing of desk.listings()) {
      const { key, model, corner, sinceDays } = listing;
      const price = `$${String(desk.priceOf(listing))}`;
      const { node, shot } = card(model, price, () => desk.placeOf(key, corner), {
        at: 'advert',
        key,
      });
      if (sinceDays === 0) shot.append(el('i', 'gmk-new'));
      if (deal?.key === key) shot.dataset['deal'] = '';
      first ??= node;
      wall.append(node);
    }
    if (first === null) wall.append(nothing());
    root.replaceChildren(top, wall);
  }

  function nothing(): HTMLElement {
    const none = el('div', 'gmk-none');
    none.append(icon('car', 90));
    none.setAttribute('aria-label', 'Nothing here');
    return none;
  }

  /** Where it is now, which is somewhere else as long as it is driven. */
  function ownedAt(desk: MarketDesk, id: string): { readonly x: number; readonly z: number } {
    return desk.garage.owned.find(({ model }) => model === id) ?? player();
  }

  function makeMine(desk: MarketDesk): void {
    const wall = el('div', 'gmk-wall');
    for (const { model: id } of desk.garage.owned) {
      const model = usedModel(id);
      if (model === null) continue;
      const { node } = card(model, '', () => ownedAt(desk, id), { at: 'own', model: id });
      first ??= node;
      wall.append(node);
    }
    if (first === null) wall.append(nothing());
    root.replaceChildren(band('Yours', WALL), wall);
  }

  // --- One of them -------------------------------------------------------------------------------

  function stageOf(model: UsedModel, price: Node | null): HTMLElement {
    const stage = el('div', 'gmk-stage');
    stage.dataset['yard'] = yardOf(model);
    const shapes = vehicleShapes();
    if (shapes !== null) {
      const sheet = el('canvas');
      sheet.setAttribute('role', 'img');
      sheet.setAttribute('aria-label', model.name);
      [sheet.width, sheet.height] = [STAGE_PX[0] * FINE, STAGE_PX[1] * FINE];
      table = { turntable: createTurntable(model, shapes), sheet };
      stage.append(sheet);
    }
    if (price !== null) stage.append(price);
    const quarter = el('button', 'gmk-turn');
    quarter.type = 'button';
    quarter.setAttribute('aria-label', 'Turn it');
    quarter.append(icon('again', 19));
    quarter.addEventListener('click', () => {
      turnBy(QUARTER_RAD);
    });
    stage.append(quarter);
    let fromX: number | null = null;
    stage.addEventListener('pointerdown', (event) => {
      fromX = event.clientX;
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', (event) => {
      if (fromX === null) return;
      turnBy((fromX - event.clientX) * DRAG_RAD_PER_PX);
      fromX = event.clientX;
    });
    for (const end of ['pointerup', 'pointercancel']) {
      stage.addEventListener(end, () => {
        fromX = null;
      });
    }
    drawnRad = Infinity;
    return stage;
  }

  function turnBy(rad: number): void {
    turnRad += rad;
    handsOffS = HANDS_OFF_S;
  }

  function wearOf({ wear }: UsedModel): HTMLElement {
    const node = el('span', 'gmk-wear');
    const on = Math.max(1, Math.round(wear * PIPS));
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `Worn ${String(on)} of ${String(PIPS)}`);
    node.append(icon('wrench', 16));
    for (let i = 0; i < PIPS; i += 1) {
      const pip = el('i');
      if (i < on) pip.dataset['on'] = '';
      node.append(pip);
    }
    return node;
  }

  function makeAdvert(desk: MarketDesk, listing: Listing): void {
    const { model, seller, asking, key, corner } = listing;
    const said = desk.haggleOf(listing);
    const price = desk.priceOf(listing);
    const isAgreed = desk.garage.deal?.key === key;
    const isTyping = said !== null && typingS > 0;

    const tag = el('span', 'gmk-price');
    if (price !== asking && !isTyping) tag.append(el('s', '', `$${String(asking)}`));
    tag.append(`$${String(isTyping ? asking : price)}`);
    const stage = stageOf(model, tag);

    const about = el('div', 'gmk-about');
    const facts = el('span', 'gmk-facts');
    facts.append(
      distance(() => desk.placeOf(key, corner)),
      wearOf(model),
    );
    about.append(
      faceOf({ kind: 'person', who: seller.person }),
      el('b', '', seller.name),
      el('span', '', model.says),
      facts,
    );

    const talk = el('div', 'gmk-talk');
    talk.setAttribute('aria-live', 'polite');
    if (said !== null) {
      const mine = el('p', 'gmk-line', `$${String(said.offer)}?`);
      mine.dataset['mine'] = '';
      talk.append(mine);
      if (isTyping) {
        const typing = el('p', 'gmk-line gmk-typing');
        typing.append(el('i'), el('i'), el('i'));
        talk.append(typing);
      } else talk.append(el('p', 'gmk-line', said.says));
    }

    const does = el('div', 'gmk-do');
    if (isAgreed) {
      const pin = dealPin(desk, listing);
      const isMarked = lens.waypoint?.id === pin.id;
      first = button(isMarked ? 'On your map' : 'Show the way', 'pin', () => {
        lens.toggleWaypoint(dealPin(desk, listing));
        playPhoneSound(lens.waypoint === null ? 'unmark' : 'mark');
        remake();
      });
      if (!isMarked) first.dataset['main'] = '';
      does.append(
        first,
        button('Call it off', 'cross', () => {
          if (lens.waypoint?.id === pin.id) lens.clearWaypoint();
          desk.callOff();
          playPhoneSound('unmark');
          remake();
        }),
      );
    } else {
      if (said === null) {
        for (const dollars of offersFor(listing).slice(0, -1)) {
          const one = button(`$${String(dollars)}`, null, () => {
            desk.offer(listing, dollars);
            typingS = isCalm() ? 0.01 : TYPING_S;
            playPhoneSound('send');
            remake();
          });
          one.setAttribute('aria-label', `Offer $${String(dollars)}`);
          does.append(one);
        }
      }
      const go = button(
        `Meet ${seller.name}, $${String(isTyping ? asking : price)}`,
        'pin',
        () => {
          desk.agree(listing);
          const pin = dealPin(desk, listing);
          if (lens.waypoint?.id !== pin.id) lens.toggleWaypoint(pin);
          playPhoneSound('mark');
          remake();
        },
        'main',
      );
      go.dataset['wide'] = '';
      first = go;
      does.append(go);
    }
    const page = el('div', 'gmk-one');
    page.append(stage, about, talk);
    root.replaceChildren(band(model.name, WALL), page, does);
    if (said !== null && !isTyping) {
      const last = talk.lastElementChild;
      if (last instanceof HTMLElement) popIn(last);
    }
  }

  function makeOwn(desk: MarketDesk, id: string): boolean {
    const model = usedModel(id);
    const one = desk.garage.owned.find((each) => each.model === id);
    if (model === null || one === undefined) return false;
    const about = el('div', 'gmk-about');
    const facts = el('span', 'gmk-facts');
    facts.append(
      distance(() => ownedAt(desk, id)),
      wearOf(model),
    );
    about.append(el('b', '', model.name), facts);
    about.style.gridTemplateColumns = 'minmax(0,1fr) auto';
    facts.style.gridColumn = '2';

    const does = el('div', 'gmk-do');
    const isBusy = desk.isDriven(id);
    const pin: MapPin = {
      id: `own-${id}`,
      name: model.name,
      kind: 'spot',
      own: 'drive',
      note: 'Yours',
      x: one.x,
      z: one.z,
    };
    const isMarked = lens.waypoint?.id === pin.id;
    first = button(isMarked ? 'On your map' : 'Show the way', 'pin', () => {
      lens.toggleWaypoint(pin);
      playPhoneSound(lens.waypoint === null ? 'unmark' : 'mark');
      remake();
    });
    first.dataset['wide'] = '';
    if (!isMarked && !isBusy) first.dataset['main'] = '';
    does.append(first);
    const tow = (to: 'here' | 'home', text: string, picture: IconName): HTMLButtonElement => {
      const press = button(text, picture, () => {
        const isComing = desk.tow(id, to);
        playPhoneSound(isComing ? 'coin' : 'error');
        if (isComing && lens.waypoint?.id === pin.id) lens.clearWaypoint();
        if (isComing) goTo(WALL, 'back');
      });
      press.append(el('small', '', `$${String(TOW_DOLLARS)}`));
      return press;
    };
    does.append(tow('here', 'Bring it', 'here'));
    if (desk.hasHome) does.append(tow('home', 'Park at home', 'bed'));
    const brings = resaleOf(id, one.paid);
    const sell = button(
      isSure ? `Really? $${String(brings)}` : `Sell, $${String(brings)}`,
      'coin',
      () => {
        if (!isSure) {
          isSure = true;
          playPhoneSound('tick');
          remake('sell');
          return;
        }
        if (desk.sell(id) === null) {
          playPhoneSound('error');
          return;
        }
        if (lens.waypoint?.id === pin.id) lens.clearWaypoint();
        playPhoneSound('coin');
        goTo(desk.garage.owned.length > 0 ? MINE : WALL, 'back');
      },
      isSure ? 'sure' : '',
    );
    sell.dataset['wide'] = '';
    sell.dataset['id'] = 'sell';
    does.append(sell);
    if (isBusy) {
      // It cannot be towed, or sold, from under whoever is in it.
      for (const node of does.querySelectorAll('button')) {
        node.setAttribute('aria-disabled', 'true');
        node.disabled = true;
      }
      first = null;
    }
    const page = el('div', 'gmk-one');
    page.append(stageOf(model, null), about);
    root.replaceChildren(band(model.name, MINE), page, does);
    return true;
  }

  // --- All of it ---------------------------------------------------------------------------------

  function make(): void {
    const desk = marketDesk();
    first = null;
    distances = [];
    waiting = [];
    if (desk === null) {
      const wall = el('div', 'gmk-wall');
      wall.append(nothing());
      root.replaceChildren(band(undefined, null), wall);
      return;
    }
    madeOf = desk.version;
    const { page } = memory;
    if (page.at === 'advert') {
      const listing = desk.listings().find(({ key }) => key === page.key);
      if (listing !== undefined) {
        makeAdvert(desk, listing);
        return;
      }
    }
    if (page.at === 'own' && makeOwn(desk, page.model)) return;
    // Sold, or gone in the night.
    const isMine = (page.at === 'mine' || page.at === 'own') && desk.garage.owned.length > 0;
    memory.page = isMine ? MINE : WALL;
    if (isMine) makeMine(desk);
    else makeWall(desk);
  }

  /** The same page again, with what has changed, and the finger still on it. */
  function remake(onto?: 'sell'): void {
    const wasTurned = turnRad;
    const hadFocus = root.contains(document.activeElement);
    make();
    turnRad = wasTurned;
    const same = onto === undefined ? null : root.querySelector<HTMLElement>(`[data-id=${onto}]`);
    const node = same ?? first;
    if (hadFocus && node !== null) focus(node);
  }

  make();

  return {
    root,
    first: () => first,

    update(deltaS): void {
      takeShot();
      if (typingS > 0) {
        typingS -= deltaS;
        if (typingS <= 0) {
          typingS = 0;
          playPhoneSound('receive');
          remake();
        }
      }
      const desk = marketDesk();
      if (desk !== null && desk.version !== madeOf && typingS === 0) remake();
      if (table !== null) {
        handsOffS -= deltaS;
        if (handsOffS <= 0 && !isCalm()) turnRad += SPIN_RAD_PER_S * deltaS;
        if (Math.abs(turnRad - drawnRad) > 0.004) {
          table.turntable.draw(table.sheet, turnRad);
          drawnRad = turnRad;
        }
      }
      distanceS += deltaS;
      if (distanceS < DISTANCE_S) return;
      distanceS = 0;
      for (const { node, at } of distances) {
        const text = formatDistance(at());
        if (node.textContent !== text) node.textContent = text;
      }
    },

    onSticks({ right, deltaS }): boolean {
      if (table !== null && right.x !== 0) turnBy(right.x * STICK_RAD_PER_S * deltaS);
      return false;
    },

    onBack(): boolean {
      const { at } = memory.page;
      if (at === 'wall') return false;
      goTo(at === 'own' ? MINE : WALL, 'back');
      return true;
    },

    dispose(): void {
      table = null;
      waiting = [];
    },
  };
}
