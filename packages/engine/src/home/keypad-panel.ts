/**
 * The keypad beside the residents' door, held up to the face: a steel plate with twelve keys that
 * go down and a small red or green light. Somebody has taped the code up beside it, and the key
 * to press next glows, so that nobody has to know anything to come home.
 */

import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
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
.ghk-tape{position:absolute;left:50%;top:-13px;width:58px;height:24px;margin-left:-29px;transform:rotate(-3deg);background:rgba(238,232,208,.72);box-shadow:0 1px 2px rgba(0,0,0,.18)}
.ghk-note{position:absolute;left:calc(100% + 26px);top:92px;width:136px;height:132px;display:grid;place-items:center;transform:rotate(5deg);background:linear-gradient(178deg,#f2d95c,#fbe983 22%,#f9e574);color:#273a68;font:700 45px/1 'Marker Felt','Segoe Print','Chalkboard SE',cursive;letter-spacing:.03em;box-shadow:0 1px 1px rgba(0,0,0,.25),6px 14px 18px rgba(0,0,0,.34);border-bottom-right-radius:26px 7px}
@media (max-width:700px){.ghk-note{left:auto;right:-14px;top:-76px;width:112px;height:92px;font-size:36px}}
@media (max-height:560px){.ghk-plate{zoom:.72}}
@media (prefers-reduced-motion:no-preference){
.ghk-plate{animation:ghk-in .16s ease-out}
.ghk-note{animation:ghk-note .3s .1s cubic-bezier(.2,1.3,.5,1) backwards}
.ghk .ghk-key[data-next]:not([data-down]){animation:ghk-next 1.5s ease-in-out infinite}
}
.ghk-shake{animation:ghk-shake .36s ease-in-out}
@keyframes ghk-in{from{opacity:0;transform:scale(.9)}}
@keyframes ghk-note{from{opacity:0;transform:rotate(-9deg) translateY(-26px) scale(1.15)}}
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

export interface KeypadPanelOptions {
  readonly host: WorldHost;
  readonly onOpen: () => void;
  readonly onClose: () => void;
}

export function createKeypadPanel(options: KeypadPanelOptions): PlacePanel {
  const { host, onOpen, onClose } = options;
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
  const strip = el('div', 'ghk-window');
  strip.setAttribute('role', 'status');
  const dots = [...HOME_CODE].map(() => el('i'));
  const heard = spoken('');
  strip.append(...dots, heard);
  const keys = el('div', 'ghk-keys');
  const buttons = new Map(KEYPAD_KEYS.map((key) => [key, keyButton(key)]));
  keys.append(...buttons.values());
  // Read out with the panel, for whoever does not see it.
  const note = el('div', 'ghk-note', HOME_CODE);
  note.append(el('span', 'ghk-tape'));
  plate.append(strip, keys, note);

  const frame = openPanel(host, `Keypad at the street door. The code is ${HOME_CODE}`, 'ghk', {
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
  frame.root.append(plate);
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
