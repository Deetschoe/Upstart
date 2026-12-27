/** What the people behind the desks put in front of you: fares, the bag on the belt, the delay. */

import type { WorldHost } from '../runtime/world-layer.js';
import { createMenuPad, type MenuPad } from '../ui/menu-pad.js';

import {
  flightTo,
  BAG,
  createSearch,
  FARES,
  STANDBY,
  type BagThing,
  type Fare,
} from './journey.js';

const STYLE_ID = 'grandfun-airport-style';

const STYLE = `
.gfa{position:absolute;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;padding:20px;color:#e8edf7;background:rgba(8,11,18,.34);font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none}
.gfa *{box-sizing:border-box}
.gfa[data-menu-device=pad]{cursor:none}
.gfa :focus{outline:0}
.gfa :focus-visible,.gfa[data-menu-device=pad] :focus,.gfa[data-menu-device=keyboard] :focus{outline:3px solid #fff;outline-offset:2px}
.gfa button{border:0;font:inherit;color:inherit;cursor:inherit;text-align:left}
.gfa[data-menu-device=mouse] button{cursor:pointer}
.gfa h2{margin:0;font-size:22px;line-height:1.2;font-weight:750;letter-spacing:-.01em}
.gfa p{margin:0}
.gfa-box{display:flex;flex-direction:column;width:min(620px,100%);max-height:100%;border-radius:14px;background:#131926;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.gfa-head{display:flex;gap:16px;align-items:flex-start;padding:20px 22px 12px}
.gfa-head>div:first-child{flex:1;min-width:0}
.gfa-soft{color:rgba(232,237,247,.8);font-size:13.5px}
.gfa-money{font-variant-numeric:tabular-nums;font-weight:700;font-size:16px;color:#9fe0b0;white-space:nowrap}
.gfa-list{overflow-y:auto;min-height:0;padding:4px 18px 8px;display:grid;grid-template-columns:1fr 1fr;gap:8px;scrollbar-width:thin;scrollbar-color:rgba(232,237,247,.3) transparent}
.gfa .gfa-fare{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px;padding:10px 14px;border-radius:10px;background:#222a3a}
.gfa .gfa-fare:hover{background:#2c3549}
.gfa-fare b{font-size:15.5px;font-weight:700}
.gfa-fare em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums;color:#9fe0b0}
.gfa-fare[data-short] em{color:#ffb9a8}
.gfa-fare span{grid-column:1/3;font-size:13px;color:rgba(232,237,247,.8)}
.gfa-foot{padding:10px 22px 16px}
.gfa-said{min-height:42px;margin-bottom:8px;font-size:15px;font-weight:600}
.gfa-said[data-tone=bad]{color:#ffb9a8}
.gfa-said[data-tone=good]{color:#9fe0b0}
.gfa-keys{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:rgba(232,237,247,.82)}
.gfa-key{display:inline-block;min-width:22px;padding:1px 6px;margin-right:6px;border-radius:6px;background:rgba(232,237,247,.14);color:#fff;font-weight:650;text-align:center}
.gfa-ray{margin:4px 22px 6px;padding:14px;border-radius:12px;background:#dfe9ea;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.gfa .gfa-thing{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px 7px;border-radius:9px;background:rgba(24,60,80,.08);color:#12313f;text-align:center;font-weight:650;font-size:13.5px}
.gfa .gfa-thing:hover{background:rgba(24,60,80,.18)}
.gfa .gfa-thing:focus,.gfa .gfa-thing:focus-visible{outline-color:#0b3a52!important}
.gfa-thing svg{width:92px;height:60px;display:block}
.gfa-thing[aria-disabled=true]{opacity:.38}
.gfa-does{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px;padding:4px 22px 6px}
.gfa .gfa-do{padding:11px 14px;border-radius:10px;background:#2b3140;font-weight:650;font-size:15px;text-align:center}
.gfa .gfa-do:hover{background:#394154}
.gfa .gfa-do[data-go]{background:#5ec27a;color:#0d1119;font-weight:750}
.gfa-delay{margin:4px 22px 10px;padding:16px 18px;border-radius:12px;background:#0b0f17;font:600 15px/1.7 ui-monospace,Menlo,Consolas,monospace;color:#ffcf70}
.gfa-delay div{display:flex;justify-content:space-between;gap:16px}
.gfa-delay span{color:rgba(232,237,247,.8)}
@media (max-width:560px){.gfa-list{grid-template-columns:1fr}.gfa-thing svg{width:64px;height:42px}}
@media (max-height:560px){.gfa{padding:8px}.gfa-head{padding:12px 18px 8px}.gfa-foot{padding:6px 18px 10px}.gfa-thing svg{height:38px}}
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
  const root = el('div', 'gfa');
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
  root.append(box);
  host.container.append(root);
  const said = el('p', 'gfa-said');
  said.setAttribute('role', 'status');
  const keys = el('div', 'gfa-keys');
  const captured = document.pointerLockElement;
  if (captured !== null) document.exitPointerLock();

  function nameKeys(from: MenuPad): void {
    const onPad = from.device === 'pad';
    const hint = (key: string, what: string): HTMLElement => {
      const one = el('span');
      one.append(el('span', 'gfa-key', key), what);
      return one;
    };
    keys.replaceChildren(
      hint(onPad ? from.labels.south : 'Enter', 'Choose'),
      hint(onPad ? from.labels.east : 'Esc', 'Step away'),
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

export function openBooking(
  host: WorldHost,
  self: boolean,
  now: string | null,
  /** Takes the money and prints the pass. False when there is not enough. */
  buy: (fare: Fare) => boolean,
  close: () => void,
): AirportPanel {
  const sheet = openSheet(
    host,
    self ? 'Karl Air self service' : 'Karl Air',
    now === null
      ? 'Where would you like to not go today?'
      : `You are booked to ${now}. Changing is free of guilt.`,
    `$${String(host.wallet.dollars)}`,
    close,
  );
  const list = el('div', 'gfa-list');
  for (const fare of [...FARES, STANDBY]) {
    const button = el('button', 'gfa-fare');
    button.type = 'button';
    const short = host.wallet.dollars < fare.dollars;
    if (short) button.dataset['short'] = '';
    button.append(
      el('b', '', fare.to),
      el('em', '', fare.dollars === 0 ? 'Free' : `$${String(fare.dollars)}`),
      el('span', '', fare.line),
    );
    button.addEventListener('click', () => {
      if (buy(fare)) {
        close();
        return;
      }
      sheet.say(
        `$${String(fare.dollars)} is more than you have. Standby is free, and exactly as fast.`,
        'bad',
      );
      host.haptics.play('menuMove');
      host.mixer.cue('refused');
    });
    list.append(button);
  }
  sheet.box.append(list);
  sheet.say(
    self
      ? 'Please select a language. English selected. Good choice.'
      : 'All fares include one (1) personal item and the fog.',
  );
  sheet.foot();
  sheet.pad.focus(list.querySelector('button'));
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

const EXCUSES: readonly string[] = Object.freeze([
  'The fog has a name and it is not answering.',
  'We asked the fog for an ETA. It said "soon", in founder.',
  'The plane is here. The sky is not.',
  'Visibility is one burrito. We need two.',
  'The pilot has gone outside to check, and we have lost the pilot.',
  'It will clear by noon. We did not say which noon.',
]);

export function openGate(
  host: WorldHost,
  destination: string | null,
  home: () => void,
  close: () => void,
): AirportPanel {
  const sheet = openSheet(
    host,
    'You made it to the gate',
    'You did everything right. The fog did not.',
    '',
    close,
  );
  const board = el('div', 'gfa-delay');
  const row = (name: string, value: string): HTMLElement => {
    const line = el('div');
    line.append(el('span', '', name), el('b', '', value));
    return line;
  };
  const due = row('New time', 'WHEN IT LIFTS');
  board.append(
    row('Flight', flightTo(destination)),
    row('To', (destination ?? 'Somewhere').toUpperCase()),
    row('Status', 'DELAYED BY FOG'),
    due,
  );
  const does = el('div', 'gfa-does');
  let asked = 0;
  const add = (name: string, run: () => void, go = false): HTMLButtonElement => {
    const button = el('button', 'gfa-do', name);
    button.type = 'button';
    if (go) button.dataset['go'] = '';
    button.addEventListener('click', run);
    does.append(button);
    return button;
  };
  add('Ask again', () => {
    asked += 1;
    sheet.say(EXCUSES[asked % EXCUSES.length] ?? '');
    const minutes = asked * 45;
    const value = due.lastElementChild;
    if (value !== null) {
      value.textContent =
        asked > 7
          ? 'FOGUST'
          : `+${String(Math.floor(minutes / 60))} H ${String(minutes % 60).padStart(2, '0')}`;
    }
  });
  add('Wait at the window', close);
  const ride = add('Ride home', home, true);
  sheet.box.append(board, does);
  sheet.say(EXCUSES[0] ?? '');
  sheet.foot();
  sheet.pad.focus(ride);
  return sheet;
}
