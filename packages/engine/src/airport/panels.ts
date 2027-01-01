/** What the airport puts in front of you: where to fly, with whom, and your bag on the belt. */

import type { WorldHost } from '../runtime/world-layer.js';
import { createMenuPad, type MenuPad } from '../ui/menu-pad.js';
import {
  addPaperStyle, BRIDGE, closeButton, FOCUS, INK, INK_SOFT, MIST, PAPER, PAPER_SHADE, PARK, PLATE,
  WELL, WELL_OVER,
} from '../ui/paper.js'; // prettier-ignore

import {
  CITIES, clockOf, departureOf, flightsTo, type City, type Flight,
} from './flights.js'; // prettier-ignore
import { BAG, createSearch, type BagThing } from './journey.js';
import { hexOf } from './pass-card.js';
import { postcard } from './postcards.js';
import { pointerHolder, releasePointer } from '../input/pointer-lock.js';
import { terminalOf } from './terminals.js';

const STYLE_ID = 'upstart-airport-style';

const STYLE = `
.gfa{position:absolute;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;padding:20px;color:${INK};background:${MIST};font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none}
.gfa *{box-sizing:border-box}
.gfa[data-menu-device=pad]{cursor:none}
.gfa :focus{outline:0}
.gfa :focus-visible,.gfa[data-menu-device=pad] :focus,.gfa[data-menu-device=keyboard] :focus{outline:3px solid ${FOCUS};outline-offset:2px}
.gfa button{border:0;font:inherit;color:inherit;cursor:inherit;text-align:left}
.gfa[data-menu-device=mouse] button{cursor:pointer}
.gfa h2{margin:0;font-size:22px;line-height:1.2;font-weight:750;letter-spacing:-.01em}
.gfa p{margin:0}
.gfa-box{display:flex;flex-direction:column;width:min(620px,100%);max-height:100%;${PLATE}}
.gfa-head{display:flex;gap:16px;align-items:flex-start;padding:20px 22px 12px}
.gfa-head>div:first-child{flex:1;min-width:0}
.gfa-soft{color:${INK_SOFT};font-size:13.5px}
.gfa-money{font-variant-numeric:tabular-nums;font-weight:700;font-size:16px;color:${PARK};white-space:nowrap}
.gfa-wide{width:min(940px,100%)}
.gfa-places{flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 18px 10px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px;scrollbar-width:thin;scrollbar-color:${INK_SOFT} transparent}
.gfa .gfa-place{position:relative;height:clamp(96px,20vh,176px);padding:0;border-radius:12px;overflow:hidden;background:${PAPER_SHADE}}
.gfa-place svg,.gfa-view svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.gfa-place:hover svg{filter:brightness(1.08)}
.gfa-tag{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;padding:30px 14px 9px;background:linear-gradient(transparent,rgba(8,11,18,.86));color:#fff;font-size:17px;font-weight:750}
.gfa-tag em,.gfa-fly em{font-style:normal;font-variant-numeric:tabular-nums}
.gfa-tag em{font-size:15px;font-weight:650}
.gfa-choice{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:1.05fr 1fr;gap:16px;padding:4px 18px 10px}
.gfa-view{position:relative;min-height:min(360px,46vh);border-radius:12px;overflow:hidden}
.gfa-flights{display:flex;flex-direction:column;gap:10px;min-height:0;overflow-y:auto;padding:4px}
.gfa .gfa-fly{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:0 14px;align-items:center;padding:14px;border-radius:12px;background:${WELL}}
.gfa .gfa-fly:hover{background:${WELL_OVER}}
.gfa-fly svg{width:52px;height:44px}
.gfa-fly b{display:block;font-size:16.5px;font-weight:750}
.gfa-fly span{display:block;color:${INK_SOFT};font-size:14px;font-variant-numeric:tabular-nums}
.gfa-fly em{font-size:19px;font-weight:750;color:${PARK}}
.gfa-fly[data-short] em{color:${BRIDGE}}
.gfa-fly[data-yours]{box-shadow:inset 0 0 0 2px ${PARK}}
.gfa-foot{padding:10px 22px 16px}
.gfa-said{min-height:42px;margin-bottom:8px;font-size:15px;font-weight:600}
.gfa-said[data-tone=bad]{color:${BRIDGE}}
.gfa-said[data-tone=good]{color:${PARK}}
.gfa-keys{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:${INK_SOFT}}
.gfa-key{display:inline-block;min-width:22px;padding:1px 6px;margin-right:6px;border-radius:6px;background:${INK};color:#fff;font-weight:650;text-align:center}
.gfa-ray{margin:4px 22px 6px;padding:14px;border-radius:12px;background:#dfe9ea;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.gfa .gfa-thing{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px 7px;border-radius:9px;background:rgba(24,60,80,.08);color:#12313f;text-align:center;font-weight:650;font-size:13.5px}
.gfa .gfa-thing:hover{background:rgba(24,60,80,.18)}
.gfa-thing svg{width:92px;height:60px;display:block}
.gfa-thing[aria-disabled=true]{opacity:.38}
.gfa-does{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px;padding:4px 22px 6px}
.gfa .gfa-do{padding:11px 14px;border-radius:10px;background:${WELL};font-weight:650;font-size:15px;text-align:center}
.gfa .gfa-do:hover{background:${WELL_OVER}}
.gfa .gfa-do[data-go]{background:${PARK};color:${PAPER};font-weight:750}
@media (max-width:700px){.gfa-choice{grid-template-columns:1fr}.gfa-view{min-height:120px}.gfa-tag{font-size:14px;padding:24px 9px 7px}}
@media (max-width:560px){.gfa-thing svg{width:64px;height:42px}}
@media (max-height:560px){.gfa{padding:8px}.gfa-head{padding:12px 18px 8px}.gfa-foot{padding:6px 18px 10px}.gfa-thing svg{height:38px}}
[data-touch] .gfa{touch-action:manipulation}
[data-touch] .gfa-keys,[data-touch] .gfa-said:empty{display:none}
[data-touch] .gfa-said{min-height:0;margin:0}
[data-touch] .gfa-foot:has(.gfa-said:empty){padding:0 0 6px}
[data-touch] :is(.gfa-places,.gfa-flights,.gfa-ray){overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .gfa-ray{min-height:0}
[data-touch] .gfa .gfa-do{min-height:46px}
@media (orientation:portrait){
[data-touch] .gfa.up-safe{padding-top:calc(60px + var(--sa-t))}
[data-touch] .gfa-places{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (orientation:portrait) and (max-width:700px){
[data-touch] .gfa-head{padding:14px 16px 10px}
[data-touch] .gfa-choice{grid-template:110px minmax(0,1fr)/minmax(0,1fr);padding:0 12px 8px;gap:8px}
[data-touch] .gfa-view{min-height:0}
[data-touch] .gfa .gfa-fly{flex:none;grid-template-columns:40px minmax(0,1fr) auto;gap:0 10px;padding:10px}
[data-touch] .gfa-fly svg{width:40px}
[data-touch] .gfa-ray{margin:0 12px 6px;padding:8px;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
[data-touch] .gfa-does{grid-auto-flow:row;padding:2px 12px 6px;gap:8px}
}
@media (orientation:landscape){[data-touch] .gfa.up-safe{padding-right:calc(62px + var(--sa-r))}}
@media (orientation:landscape) and (max-height:560px){
[data-touch] .gfa-head{padding:9px 16px 6px}
[data-touch] .gfa-head h2{font-size:18px}
[data-touch] .gfa-view{min-height:0}
[data-touch] .gfa .gfa-fly{flex:none;padding:8px 10px;gap:0 10px}
[data-touch] .gfa-ray{margin:0 14px 4px;padding:8px;gap:7px}
[data-touch] .gfa-thing svg{height:34px}
[data-touch] .gfa .gfa-thing{padding:4px}
[data-touch] .gfa-does{padding:2px 14px 4px}
}
@media (prefers-reduced-motion:no-preference){.gfa-box{animation:gfa-in .18s ease-out}}
@keyframes gfa-in{from{opacity:0;transform:translateY(10px)}}
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

export interface AirportPanel {
  dispose(): void;
}

interface Sheet {
  readonly root: HTMLElement;
  readonly box: HTMLElement;
  readonly pad: MenuPad;
  say(text: string, tone?: 'good' | 'bad'): void;
  /** Adds the line somebody says, and what the buttons are called. */
  foot(): void;
  dispose(): void;
}

/** Frees the mouse while it is up and gives it back afterwards. */
function openSheet(
  host: WorldHost,
  title: string,
  under: string,
  aside: string,
  onBack: () => void,
): Sheet {
  if (document.getElementById(STYLE_ID) === null) {
    const style = el('style', '', STYLE);
    style.id = STYLE_ID;
    document.head.append(style);
  }
  addPaperStyle();
  const root = el('div', 'gfa up-safe');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', title);
  const box = el('div', 'gfa-box');
  const head = el('div', 'gfa-head');
  const words = el('div');
  words.append(el('h2', '', title), el('p', 'gfa-soft', under));
  head.append(words);
  if (aside !== '') head.append(el('div', 'gfa-money', aside));
  box.append(head);
  root.append(box, closeButton(onBack, 'screen'));
  host.container.append(root);
  const said = el('p', 'gfa-said');
  said.setAttribute('role', 'status');
  const keys = el('div', 'gfa-keys');
  const captured = pointerHolder();
  releasePointer();

  function nameKeys(from: MenuPad): void {
    const onPad = from.device === 'pad';
    const hint = (key: string, what: string): HTMLElement => {
      const one = el('span');
      one.append(el('span', 'gfa-key', key), what);
      return one;
    };
    keys.replaceChildren(
      hint(onPad ? from.labels.south : 'Enter', 'Choose'),
      hint(onPad ? from.labels.east : 'Esc', 'Back'),
    );
  }
  const pad = createMenuPad({
    root,
    hoverFocus: true,
    onBack,
    onFeedback: (kind) => {
      host.haptics.play(kind === 'move' ? 'menuMove' : 'menuConfirm');
    },
    onDeviceChange: nameKeys,
  });
  return {
    root,
    box,
    pad,
    say(text, tone) {
      said.textContent = text;
      if (tone === undefined) delete said.dataset['tone'];
      else said.dataset['tone'] = tone;
    },
    foot() {
      const foot = el('div', 'gfa-foot');
      foot.append(said, keys);
      box.append(foot);
      nameKeys(pad);
    },
    dispose() {
      pad.dispose();
      root.remove();
      // Only a click may capture the mouse, and closing by one, or by a key, still counts.
      if (captured instanceof HTMLElement && captured.isConnected) captured.click();
    },
  };
}

/** The tail of whoever flies it, in their colours. */
const tail = ({ airline }: Flight): string =>
  `<svg viewBox="0 0 52 44" aria-hidden="true"><path d="M6 40L24 4h16l6 36z" fill="${hexOf(airline.main)}"/><path d="M15 22l4.500-9H42l1.500 9z" fill="${hexOf(airline.accent)}"/><path d="M2 40h48v3H2z" fill="${INK}"/></svg>`;

export interface Counter {
  readonly title: string;
  /** What they hold already. */
  readonly now: Flight | null;
  readonly skyMs: number;
  price(flight: Flight): number;
  /** What is in their pocket, and what they would get back for the ticket they have. */
  mayPay(flight: Flight): boolean;
  /** Takes the money and prints the pass. */
  buy(flight: Flight): boolean;
}

const dollarsOf = (amount: number): string => (amount === 0 ? 'Free' : `$${String(amount)}`);

/** Nine pictures, and behind each whoever flies there. */
export function openBooking(host: WorldHost, counter: Counter, close: () => void): AirportPanel {
  let chosen: City | null = null;
  const places = el('div', 'gfa-places');
  const choice = el('div', 'gfa-choice');
  const sheet = openSheet(
    host,
    counter.title,
    counter.now === null ? 'Where to?' : `You are booked to ${counter.now.to.name}.`,
    `$${String(host.wallet.dollars)}`,
    () => {
      if (chosen === null) close();
      else back(chosen);
    },
  );
  sheet.box.classList.add('gfa-wide');
  const cards = new Map<City, HTMLButtonElement>();

  function back(from: City): void {
    chosen = null;
    choice.replaceWith(places);
    sheet.say('');
    sheet.pad.focus(cards.get(from));
  }

  function pick(flight: Flight): void {
    if (counter.buy(flight)) {
      close();
      return;
    }
    sheet.say(
      `That is $${String(flight.dollars)}, and you have $${String(host.wallet.dollars)}.`,
      'bad',
    );
    host.haptics.play('menuMove');
    host.mixer.cue('refused');
  }

  function look(to: City): void {
    chosen = to;
    const view = el('div', 'gfa-view');
    view.innerHTML = postcard(to.id, 'view');
    const tag = el('div', 'gfa-tag');
    tag.append(el('span', '', to.name), el('em', '', to.code));
    view.append(tag);
    const list = el('div', 'gfa-flights');
    for (const flight of flightsTo(to.id)) {
      const button = el('button', 'gfa-fly');
      button.type = 'button';
      if (!counter.mayPay(flight)) button.dataset['short'] = '';
      if (flight === counter.now) button.dataset['yours'] = '';
      button.innerHTML = tail(flight);
      const words = el('div');
      const { atMin } = departureOf(flight, counter.skyMs, flight === counter.now);
      words.append(
        el('b', '', flight.airline.name),
        el('span', '', clockOf(atMin)),
        el('span', '', `${terminalOf(flight.terminal).name}, gate ${flight.gate}`),
      );
      button.append(words, el('em', '', dollarsOf(counter.price(flight))));
      button.addEventListener('click', () => {
        pick(flight);
      });
      list.append(button);
    }
    choice.replaceChildren(view, list);
    places.replaceWith(choice);
    sheet.say('');
    sheet.pad.focus(list.querySelector('button'));
  }

  for (const to of CITIES) {
    const card = el('button', 'gfa-place');
    card.type = 'button';
    card.innerHTML = postcard(to.id, to.id);
    const tag = el('div', 'gfa-tag');
    const from = Math.min(...flightsTo(to.id).map((one) => counter.price(one)));
    tag.append(el('span', '', to.name), el('em', '', dollarsOf(from)));
    card.append(tag);
    card.addEventListener('click', () => {
      look(to);
    });
    cards.set(to, card);
    places.append(card);
  }
  sheet.box.append(places);
  sheet.foot();
  const [first] = CITIES;
  const at = counter.now?.to ?? first;
  sheet.pad.focus(at === undefined ? null : cards.get(at));
  return sheet;
}

/** Outlines as the machine sees them. Drawn, because the machine has no photographs either. */
const OUTLINES: Readonly<Record<string, string>> = Object.freeze({
  laptop:
    '<path d="M22 8h56v34H22z" fill="#3d7fa6"/><path d="M12 44h76l5 9H7z" fill="#27607f"/><path d="M30 15h22M30 22h34M30 29h16" stroke="#bfe0ec" stroke-width="3"/>',
  burrito:
    '<g transform="rotate(-18 50 30)"><rect x="12" y="17" width="76" height="27" rx="13" fill="#d98a3a"/><path d="M50 15h30a14 14 0 0 1 0 31H50z" fill="#93a8ac"/><path d="M20 26q8 9 16 0t12 3" stroke="#8a4f17" stroke-width="3" fill="none"/></g>',
  water:
    '<path d="M42 4h16v8H42z" fill="#27607f"/><path d="M39 14h22l5 9v30a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4V23z" fill="#8cc4dc"/><path d="M34 32h32v13H34z" fill="#3d7fa6"/>',
  starter:
    '<path d="M31 6h38v8H31z" fill="#8a4f17"/><path d="M28 16h44v36a5 5 0 0 1-5 5H33a5 5 0 0 1-5-5z" fill="#e2a45e"/><g fill="#fbe3c0"><circle cx="40" cy="30" r="5"/><circle cx="57" cy="26" r="4"/><circle cx="52" cy="41" r="6"/><circle cx="37" cy="46" r="3"/></g>',
  chargers:
    '<g fill="none" stroke="#27607f" stroke-width="4"><path d="M14 44c0-30 26-30 26-8s26 20 26-6 20-14 20 4"/><path d="M20 14c18 0 18 34 38 32s12-34 28-30"/></g><g fill="#3d7fa6"><path d="M6 42h16v12H6zM78 32h16v12H78zM10 8h14v12H10z"/></g>',
  deck: '<path d="M16 8h68v40H16z" fill="#d98a3a"/><path d="M24 40l14-10 12 5 24-20" stroke="#fff3df" stroke-width="4" fill="none"/><path d="M66 14h9v9" stroke="#fff3df" stroke-width="4" fill="none"/><path d="M48 48h4v9h-4z" fill="#8a4f17"/>',
});

export function openBag(
  host: WorldHost,
  /** Something went down the hatch. */
  eaten: (thing: BagThing) => void,
  cleared: () => void,
  close: () => void,
): AirportPanel {
  const search = createSearch();
  const sheet = openSheet(
    host,
    'Your bag, as the machine sees it',
    'Pick whatever has to come out. There are three.',
    '',
    close,
  );
  const ray = el('div', 'gfa-ray');
  const does = el('div', 'gfa-does');
  const things = new Map<string, HTMLButtonElement>();

  function firstLeft(): HTMLElement | null {
    for (const [id, button] of things) if (!search.gone.has(id)) return button;
    return null;
  }

  function after(): void {
    for (const [id, button] of things) {
      button.setAttribute('aria-disabled', String(search.gone.has(id)));
    }
    does.replaceChildren();
    if (!search.done) return;
    const go = el('button', 'gfa-do', 'Take the bag and walk through');
    go.type = 'button';
    go.dataset['go'] = '';
    go.addEventListener('click', cleared);
    does.append(go);
    sheet.pad.focus(go);
  }

  function ask(thing: BagThing): void {
    does.replaceChildren(
      ...(thing.choices ?? []).map((choice) => {
        const button = el('button', 'gfa-do', choice.name);
        button.type = 'button';
        button.addEventListener('click', () => {
          search.settle(thing.id);
          sheet.say(choice.said, 'good');
          if (choice.eats === true) eaten(thing);
          host.haptics.play(choice.eats === true ? 'eat' : 'menuConfirm');
          after();
          if (!search.done) sheet.pad.focus(firstLeft());
        });
        return button;
      }),
    );
    sheet.pad.focus(does.querySelector('button'));
  }

  for (const thing of BAG) {
    const button = el('button', 'gfa-thing');
    button.type = 'button';
    button.innerHTML = `<svg viewBox="0 0 100 60" aria-hidden="true">${OUTLINES[thing.id] ?? ''}</svg>`;
    button.append(el('span', '', thing.name));
    button.addEventListener('click', () => {
      const picked = search.pick(thing.id);
      if (picked === null) return;
      sheet.say(picked.said, picked.wanted ? 'good' : undefined);
      if (picked.choices !== undefined) ask(picked);
      else after();
    });
    things.set(thing.id, button);
    ray.append(button);
  }
  sheet.box.append(ray, does);
  sheet.say('Shoes on. Actually, off. Actually, we changed it. On.');
  sheet.foot();
  sheet.pad.focus(firstLeft());
  return sheet;
}
