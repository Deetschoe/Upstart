/**
 * The keypad beside the residents' door, held up to the face: a steel plate with twelve keys that
 * go down and a small red or green light. HOME stands over it, because it looks like the way into a
 * bank otherwise. The code is on the note from the landlord in the corner, and in Story Mode so is
 * what the room costs and until when it is paid. After a wrong try the key to press next glows.
 */

import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { CareerCard } from '../career/contract.js';
import { icon } from '../ui/icons.js';
import { addStyle, spoken } from '../ui/paper.js';
import {
  FRESH_KEYPAD,
  HOME_CODE,
  KEYPAD_KEYS,
  keypadKeyOf,
  nextKey,
  pressKeypad,
  settleKeypad,
  type KeypadKey,
} from './keypad.js';
import { playHomeSound } from './sounds.js';

const STYLE = `
.ghk{align-items:center;justify-content:center;background:radial-gradient(circle at 50% 50%,rgba(9,14,18,.36),rgba(6,9,12,.74))}
.ghk-plate{position:relative;width:282px;padding:26px 28px 30px;border-radius:15px;background:linear-gradient(100deg,rgba(255,255,255,.2),transparent 24%,rgba(255,255,255,.12) 46%,transparent 68%,rgba(0,0,0,.12)),repeating-linear-gradient(0deg,#a9afb0 0 1px,#b2b7b7 1px 2px,#aab0b0 2px 3px);box-shadow:0 0 0 2px #6d7576,inset 0 2px 1px rgba(255,255,255,.75),inset 0 -3px 3px rgba(0,0,0,.3),0 26px 50px rgba(0,0,0,.55)}
.ghk-screw{position:absolute;width:11px;height:11px;border-radius:50%;background:linear-gradient(48deg,transparent 43%,#4e5556 43% 57%,transparent 57%),radial-gradient(circle at 35% 30%,#dfe3e2,#8d9495);box-shadow:0 1px 1px rgba(0,0,0,.45)}
.ghk-window{display:flex;align-items:center;justify-content:center;gap:15px;height:46px;margin-bottom:22px;border-radius:8px;background:#121716;box-shadow:inset 0 2px 7px #000,0 1px 0 rgba(255,255,255,.6)}
.ghk-window i{width:11px;height:11px;border-radius:50%;background:#2b322f;transition:background .08s,box-shadow .08s}
.ghk-window i[data-on]{background:#ffc45e;box-shadow:0 0 10px 1px rgba(255,180,70,.75)}
.ghk[data-light=wrong] .ghk-window i{background:#ff4b38;box-shadow:0 0 13px 2px rgba(255,60,40,.85)}
.ghk[data-light=open] .ghk-window i{background:#56ec83;box-shadow:0 0 14px 3px rgba(60,240,120,.85)}
.ghk-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:15px}
.ghk .ghk-key{position:relative;height:60px;padding:0;border-radius:11px;color:#1c2322;font:700 27px/60px 'Avenir Next',ui-sans-serif,system-ui,sans-serif;text-align:center;text-shadow:0 1px 0 rgba(255,255,255,.65);background:linear-gradient(#f3f4f1,#c7cccb);box-shadow:0 6px 0 #7b8384,0 7px 1px 1px #434a4b,0 10px 9px rgba(0,0,0,.38),inset 0 1px 0 #fff;transition:transform .05s,box-shadow .05s}
.ghk .ghk-key:hover{background:linear-gradient(#fbfbf8,#d2d7d5)}
.ghk .ghk-key[data-next]{background:linear-gradient(#fff6dc,#ffd98a);box-shadow:0 6px 0 #a88444,0 7px 1px 1px #434a4b,0 10px 9px rgba(0,0,0,.3),0 0 20px 5px rgba(255,190,80,.7),inset 0 1px 0 #fff}
.ghk .ghk-key[data-down],.ghk .ghk-key:active{transform:translateY(5px);box-shadow:0 1px 0 #7b8384,0 2px 1px 1px #434a4b,inset 0 2px 4px rgba(0,0,0,.25);background:linear-gradient(#ffeec6,#e8d5a5)}
.ghk .ghk-key:focus-visible,.ghk[data-menu-device=pad] .ghk-key:focus,.ghk[data-menu-device=keyboard] .ghk-key:focus{outline:3px solid #ffc45e;outline-offset:4px}
.ghk-key svg{position:absolute;inset:0;margin:auto;width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.ghk-home{display:flex;align-items:center;justify-content:center;gap:9px;margin:-6px 0 14px;color:#1c2322;font:800 21px/1 'Avenir Next',ui-sans-serif,system-ui,sans-serif;letter-spacing:.16em;text-shadow:0 1px 0 rgba(255,255,255,.6)}
.ghk-note{position:absolute;right:clamp(14px,5vw,80px);bottom:clamp(14px,8vh,80px);width:216px;min-height:196px;padding:26px 20px 20px;transform:rotate(-3deg);background:linear-gradient(172deg,#ffe97f,#ffdf5c 70%,#f5cf45);color:#2b2a1c;font:600 19px/1.28 'Bradley Hand','Segoe Print','Comic Sans MS',cursive;box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 16px 22px -8px rgba(0,0,0,.5);border-radius:1px 1px 14px 2px/1px 1px 5px 2px}
.ghk-note b{display:block;font-size:52px;line-height:1;letter-spacing:.06em}
.ghk-note p{margin:4px 0 0}
.ghk-note .ghk-rent{margin-top:13px;padding-top:11px;border-top:1.5px solid rgba(43,42,28,.35);font-size:17px}
@media (max-width:760px){.ghk-note{width:164px;min-height:0;padding:14px 13px;font-size:15px}.ghk-note b{font-size:34px}.ghk-note .ghk-rent{margin-top:8px;padding-top:7px;font-size:14px}}
@media (max-height:560px){.ghk-plate{zoom:.72}.ghk-note{zoom:.8}}
@media (orientation:landscape) and (max-height:560px){[data-touch] .ghk-plate{zoom:.8;padding:16px 28px 20px}[data-touch] .ghk-window{height:34px;margin-bottom:12px}[data-touch] .ghk-keys{gap:11px 15px}[data-touch] .ghk-home{margin:-4px 0 9px}}
@media (orientation:portrait) and (max-width:600px){[data-touch] .ghk{flex-direction:column;gap:12px}[data-touch] .ghk-note{position:relative;order:-1;flex:none;right:auto;bottom:auto;width:226px;padding:9px 16px 10px}[data-touch] .ghk-note .ghk-rent{margin-top:4px;padding-top:4px}}
@media (orientation:portrait) and (max-height:620px){[data-touch] .ghk-plate{zoom:.84}}
@media (prefers-reduced-motion:no-preference){
.ghk-plate{animation:ghk-in .16s ease-out}
.ghk .ghk-key[data-next]:not([data-down]){animation:ghk-next 1.5s ease-in-out infinite}
}
.ghk-shake{animation:ghk-shake .36s ease-in-out}
@keyframes ghk-in{from{opacity:0;transform:scale(.9)}}
@keyframes ghk-next{50%{box-shadow:0 6px 0 #a88444,0 7px 1px 1px #434a4b,0 10px 9px rgba(0,0,0,.3),0 0 9px 1px rgba(255,190,80,.35),inset 0 1px 0 #fff}}
@keyframes ghk-shake{15%{transform:translateX(-9px)}35%{transform:translateX(8px)}55%{transform:translateX(-6px)}75%{transform:translateX(4px)}}
`;

const SIGNS: Partial<Record<KeypadKey, { readonly path: string; readonly says: string }>> = {
  clear: { path: 'M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4', says: 'Clear' },
  enter: { path: 'M19 6v6H6M10 8l-4 4 4 4', says: 'Enter' },
};
const DOWN_MS = 110;
const RED_S = 0.62;
/** From the bolt to the door swinging away from under the hand. */
const OPENING_S = 0.42;

function keyButton(key: KeypadKey): HTMLButtonElement {
  const button = el('button', 'ghk-key');
  button.type = 'button';
  const sign = SIGNS[key];
  if (sign === undefined) {
    button.textContent = key;
    return button;
  }
  const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  picture.setAttribute('viewBox', '0 0 24 24');
  picture.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  line.setAttribute('d', sign.path);
  picture.append(line);
  button.append(picture, spoken(sign.says));
  return button;
}

/** The code, and what happens to whoever does not pay. The same words the landlady uses. */
export function landlordsNote(rent: CareerCard['rent'] | null): HTMLElement {
  const note = el('div', 'ghk-note');
  const from = el('p');
  from.textContent = 'from your landlord';
  const code = el('b');
  code.textContent = HOME_CODE;
  note.append(code, from);
  if (rent != null) {
    const due = el('p', 'ghk-rent');
    due.textContent = `Rent: $${rent.dollars.toLocaleString('en-US')} by ${rent.by}, or you're out!`;
    note.append(due);
  }
  return note;
}

export interface KeypadPanelOptions {
  readonly host: WorldHost;
  /** What is due for the room, where anybody has to pay for it. */
  readonly rent: CareerCard['rent'] | null;
  readonly onOpen: () => void;
  readonly onClose: () => void;
}

export function createKeypadPanel(options: KeypadPanelOptions): PlacePanel {
  const { host, rent, onOpen, onClose } = options;
  addStyle('upstart-keypad-style', STYLE);
  let state = FRESH_KEYPAD;
  let redS = 0;
  let openingS = 0;
  /** Digits come from the keyboard, so its Enter means the plate's and not whatever has focus. */
  let isTyping = false;

  const plate = el('div', 'ghk-plate');
  for (const [side, edge] of [
    ['left', 'top'],
    ['right', 'top'],
    ['left', 'bottom'],
    ['right', 'bottom'],
  ] as const) {
    const screw = el('span', 'ghk-screw');
    screw.style[side] = '9px';
    screw.style[edge] = '9px';
    plate.append(screw);
  }
  const label = el('div', 'ghk-home');
  label.append(icon('rent', 24), 'HOME');
  const strip = el('div', 'ghk-window');
  strip.setAttribute('role', 'status');
  const dots = [...HOME_CODE].map(() => el('i'));
  const heard = spoken('');
  strip.append(...dots, heard);
  const keys = el('div', 'ghk-keys');
  const buttons = new Map(KEYPAD_KEYS.map((key) => [key, keyButton(key)]));
  keys.append(...buttons.values());
  plate.append(label, strip, keys);

  const frame = openPanel(host, 'Home: keypad at the street door', 'ghk', {
    onBack: onClose,
    // The keys make their own.
    sound: (kind) => {
      if (kind === 'move') playHomeSound('key');
    },
    onKey: (event) => {
      const key = keypadKeyOf(event.code);
      if (key === null && !(isTyping && /^(?:Numpad)?Enter$/.test(event.code))) {
        isTyping = false;
        return false;
      }
      isTyping = true;
      if (!event.repeat) press(key ?? 'enter');
      return true;
    },
  });
  frame.root.append(plate, landlordsNote(rent));
  frame.root.dataset['light'] = 'idle';
  frame.root.addEventListener('click', (event) => {
    if (event.target === frame.root) onClose();
  });
  for (const [key, button] of buttons) {
    button.addEventListener('click', () => {
      press(key);
    });
  }

  function show(): void {
    frame.root.dataset['light'] = state.light;
    dots.forEach((dot, i) => {
      dot.toggleAttribute('data-on', i < state.typed.length);
    });
    const next = nextKey(state);
    for (const [key, button] of buttons) button.toggleAttribute('data-next', key === next);
    // Under the thumb already, for whoever goes from key to key.
    if (next !== null && state.light === 'idle') frame.pad.focus(buttons.get(next));
  }

  show();

  function press(key: KeypadKey): void {
    const before = state;
    if (before.light === 'open') return;
    const button = buttons.get(key);
    button?.setAttribute('data-down', '');
    setTimeout(() => button?.removeAttribute('data-down'), DOWN_MS);
    playHomeSound('key');
    state = pressKeypad(before, key);
    if (state.wrong > before.wrong) {
      redS = RED_S;
      heard.textContent = 'Wrong code';
      playHomeSound('wrong');
      host.haptics.play('binWobble');
      if (host.lessMotion?.() !== true) {
        plate.classList.remove('ghk-shake');
        // Read, so that the same shake begins again on a second wrong try.
        void plate.offsetWidth;
        plate.classList.add('ghk-shake');
      }
    } else if (state.light === 'open') {
      openingS = OPENING_S;
      heard.textContent = 'Open';
      playHomeSound('unlock');
      host.haptics.play('menuConfirm');
    }
    show();
  }

  return {
    update(deltaS): void {
      if (state.light === 'wrong') {
        redS -= deltaS;
        if (redS <= 0) {
          state = settleKeypad(state);
          show();
        }
      }
      if (openingS > 0) {
        openingS -= deltaS;
        if (openingS <= 0) onOpen();
      }
    },
    dispose(): void {
      frame.dispose();
    },
  };
}
