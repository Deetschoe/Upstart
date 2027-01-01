/**
 * The stove, beside whoever stands at it: four plates to choose from, then one picture and one
 * button. What to do is in the picture, and the word on the button says it again.
 */

import { uiSound } from '../audio/ui-sound.js';
import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { addStyle, INK, INK_SOFT, PARK, WELL, WELL_OVER } from '../ui/paper.js';
import {
  CUTS_EACH,
  DISHES,
  pressCooking,
  READY,
  startCooking,
  steamOf,
  STEPS,
  waitCooking,
  type Cooking,
  type CookingStep,
  type Dish,
} from './cooking.js';
import { boardSvg, dishSvg, heatSvg, plateSvg, stirSvg, toolSvg } from './dish-art.js';
import { playHomeSound, type HomeSound } from './sounds.js';

const STYLE = `
.ghc .gfp-box{width:min(420px,100%);padding:18px 20px 20px;background:linear-gradient(#fff9ea,#fbeed3)}
.ghc h2{margin-bottom:14px}
.ghc-menu{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ghc .ghc-dish{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px 10px;border-radius:14px;background:${WELL};font-weight:700;font-size:16px}
.ghc .ghc-dish:hover{background:${WELL_OVER}}
.ghc-dish svg{width:112px;height:112px}
.ghc-steps{display:flex;justify-content:center;gap:10px;margin-bottom:10px}
.ghc-steps i{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;color:${INK_SOFT};background:${WELL}}
.ghc-steps i svg{width:19px;height:19px}
.ghc-steps i[data-is=now]{color:#fff;background:${INK}}
.ghc-steps i[data-is=over]{color:#fff;background:${PARK}}
.ghc-picture{border-radius:14px;background:#f3dfb9;overflow:hidden}
.ghc-picture svg{display:block;width:100%;height:auto}
.ghc .ghc-do{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:58px;margin-top:14px;border-radius:14px;background:${INK};color:#fff;font-weight:750;font-size:20px;transition:transform .06s}
.ghc .ghc-do:active{transform:scale(.97)}
.ghc .ghc-do[data-ready]{background:${PARK}}
.ghc-do svg{width:26px;height:26px}
.ghc-hand{transform-box:view-box;transform-origin:160px 110px}
@media (max-height:620px){.ghc .gfp-box{zoom:.8}}
[data-touch] .ghc .gfp-box{overflow-y:auto;overscroll-behavior:contain}
@media (orientation:landscape) and (max-height:560px){[data-touch] .ghc .gfp-box{zoom:1;padding:10px 14px}[data-touch] .ghc .gfp-box:has(.ghc-menu){width:min(600px,100%)}[data-touch] .ghc h2{margin-bottom:8px}[data-touch] .ghc-menu{grid-template-columns:repeat(4,1fr)}[data-touch] .ghc-dish svg{width:88px;height:88px}}
@media (prefers-reduced-motion:no-preference){
.ghc[data-moves] .ghc-turn,.ghc[data-moves] .ghc-upright{transition:transform .3s ease-out}
.ghc[data-moves] .ghc-knife{animation:ghc-cut .14s ease-out}
.ghc[data-moves] .ghc-knife[data-cut="1"]{animation-name:ghc-cut-too}
.ghc[data-moves] .ghc-bubble{animation:ghc-bubble 1.3s ease-in infinite;transform-box:fill-box;transform-origin:center}
.ghc[data-moves] .ghc-steam{animation:ghc-steam 1.9s ease-in-out infinite alternate}
.ghc[data-moves] .ghc-star{animation:ghc-star .5s cubic-bezier(.3,1.6,.5,1);transform-box:fill-box;transform-origin:center}
}
@keyframes ghc-cut{from{transform:translateY(26px)}}
@keyframes ghc-cut-too{from{transform:translateY(27px)}}
@keyframes ghc-bubble{0%{transform:scale(.1)}85%{transform:scale(1);opacity:1}100%{transform:scale(1.25);opacity:0}}
@keyframes ghc-steam{to{transform:translateY(-6px);opacity:.45}}
@keyframes ghc-star{from{transform:scale(0) rotate(-90deg)}}
`;

const NAMES: Readonly<Record<Dish, string>> = Object.freeze({
  curry: 'Curry',
  ramen: 'Ramen',
  pancakes: 'Pancakes',
  pasta: 'Pasta',
});
const WORDS: Readonly<Record<Exclude<CookingStep, 'done'>, string>> = Object.freeze({
  cut: 'Chop',
  stir: 'Stir',
  heat: 'Wait for green',
  eat: 'Eat',
});
/** An empty plate is looked at for a moment. */
const FULL_S = 0.7;

export interface StovePanelOptions {
  readonly host: WorldHost;
  /** How much steam there is over the pot, `0`–`1`. */
  readonly onSteam: (much: number) => void;
  readonly onEaten: () => void;
  readonly onClose: () => void;
}

/** What is heard of a press, given what it has done. */
export function soundOf(before: Cooking, now: Cooking): HomeSound {
  if (before.step === 'cut') return now.pressed % CUTS_EACH === 0 ? 'chopped' : 'chop';
  if (before.step === 'stir') return now.step === 'heat' ? 'sizzle' : 'stir';
  if (before.step === 'eat') return 'bite';
  if (now.step === 'heat') return 'lid';
  return now.isPerfect ? 'perfect' : 'served';
}

export function createStovePanel(options: StovePanelOptions): PlacePanel {
  const { host, onSteam, onEaten, onClose } = options;
  addStyle('upstart-stove-style', STYLE);
  let state: Cooking | null = null;
  let fullS = 0;

  const box = el('div', 'gfp-box');
  const picture = el('div', 'ghc-picture');
  const steps = el('div', 'ghc-steps');
  const button = el('button', 'ghc-do');
  button.type = 'button';

  const frame = openPanel(host, 'Cooking at home', 'gfp-shop ghc', {
    onBack: onClose,
    // Chopping and stirring make sounds of their own.
    sound: (kind) => {
      if (state === null || kind !== 'confirm') uiSound.menu(kind);
    },
    // Held down, a key would cook the whole of it in a second.
    onKey: (event) => event.repeat && /^(?:Enter|NumpadEnter|Space)$/.test(event.code),
  });
  frame.root.append(box);
  if (host.lessMotion?.() !== true) frame.root.dataset['moves'] = '';
  frame.root.addEventListener('click', (event) => {
    if (event.target === frame.root) onClose();
  });

  function showMenu(): void {
    const menu = el('div', 'ghc-menu');
    for (const dish of DISHES) {
      const card = el('button', 'ghc-dish');
      card.type = 'button';
      card.innerHTML = dishSvg(dish);
      card.append(NAMES[dish]);
      card.addEventListener('click', () => {
        begin(dish);
      });
      menu.append(card);
    }
    box.append(el('h2', '', 'Cook something'), menu);
    const first = menu.firstElementChild;
    if (first instanceof HTMLElement) frame.pad.focus(first);
  }

  function begin(dish: Dish): void {
    state = startCooking(dish);
    box.replaceChildren(steps, picture, button);
    draw(state);
    frame.pad.focus(button);
  }

  function pictureOf(now: Cooking): string {
    switch (now.step) {
      case 'cut':
        return boardSvg(now.dish, now.pressed, CUTS_EACH);
      case 'stir':
        return stirSvg(now.dish, now.pressed);
      case 'heat':
        return heatSvg(now.dish, READY);
      case 'eat':
        return plateSvg(now.dish, now.pressed, now.isPerfect);
      case 'done':
        return plateSvg(now.dish, Infinity, now.isPerfect);
    }
  }

  function draw(now: Cooking): void {
    picture.innerHTML = pictureOf(now);
    const at = now.step === 'done' ? STEPS.length : STEPS.indexOf(now.step);
    steps.replaceChildren(
      ...STEPS.map((step, i) => {
        const dot = el('i');
        dot.dataset['is'] = i < at ? 'over' : i === at ? 'now' : 'later';
        dot.innerHTML = toolSvg(step);
        return dot;
      }),
    );
    if (now.step !== 'done') {
      button.innerHTML = toolSvg(now.step);
      button.append(WORDS[now.step]);
    }
    turnHand(now);
  }

  function turnHand(now: Cooking): void {
    const isReady = now.step === 'heat' && now.heat >= READY.from && now.heat <= READY.to;
    if (button.hasAttribute('data-ready') !== isReady) {
      button.toggleAttribute('data-ready', isReady);
      if (now.step === 'heat') {
        button.lastChild?.replaceWith(isReady ? 'Take it off!' : WORDS.heat);
        if (isReady) host.haptics.play('menuMove');
      }
    }
    const hand = picture.querySelector<SVGElement>('.ghc-hand');
    if (hand !== null) hand.style.transform = `rotate(${(now.heat * 360).toFixed(1)}deg)`;
  }

  function show(before: Cooking, now: Cooking): void {
    // The spoon goes round in the pot that is there, not in a new one, or it would only jump.
    if (before.step === 'stir' && now.step === 'stir') {
      const next = document.createElement('div');
      next.innerHTML = pictureOf(now);
      const turned = [...next.querySelectorAll<SVGElement>('.ghc-turn,.ghc-upright')];
      picture.querySelectorAll<SVGElement>('.ghc-turn,.ghc-upright').forEach((part, i) => {
        part.style.transform = turned[i]?.style.transform ?? '';
      });
      return;
    }
    if (before.step === now.step && before.pressed === now.pressed) turnHand(now);
    else draw(now);
  }

  button.addEventListener('click', () => {
    if (state === null || state.step === 'done') return;
    const before = state;
    state = pressCooking(before);
    playHomeSound(soundOf(before, state));
    show(before, state);
    if (state.step === 'done') {
      fullS = FULL_S;
      onEaten();
    }
  });

  showMenu();

  return {
    update(deltaS): void {
      if (state === null) return;
      const before = state;
      state = waitCooking(before, deltaS);
      if (state !== before) {
        show(before, state);
        if (state.step === 'eat') playHomeSound('served');
      }
      onSteam(steamOf(state));
      if (state.step !== 'done' || fullS <= 0) return;
      fullS -= deltaS;
      if (fullS <= 0) onClose();
    },
    dispose(): void {
      onSteam(0);
      frame.dispose();
    },
  };
}
