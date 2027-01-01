/**
 * The introductions: what the game is about and which key does what, told while the player is already
 * standing in the street and may do all of it. Story Mode takes a minute and a half, Online Mode less
 * than a minute. Whoever has had the keys told in one is not told them again in the other.
 *
 * It takes nothing away. The steps follow one another by themselves, and a key goes to the next one
 * for whoever knows it already. Whoever does what a step is about is told "Done" and is on to the
 * next at once; the clock stands while they are at it, in the map or in the middle of a line. A minute and a half in all is
 * as long as anybody listens, and `welcome.test.ts` holds that.
 */

import { key, picture, promptNodes } from '../hud/prompt-text.js';
import type { PadLabels } from '../input/gamepad.js';
import { isTouchLabels } from '../ui/touch-labels.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { icon, iconMarkup, type IconName } from '../ui/icons.js';
import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  INK,
  INK_SOFT,
  inkVeil,
  PAPER,
  PARK,
  PLATE,
  spoken,
} from '../ui/paper.js';
import type { CareerCard } from './contract.js';

/** How long the last card stays. */
export const END_S = 5;
/** How long what has been done says so, before the next step. */
export const DONE_S = 1.3;
/** So that nobody misses a step they happen to be doing already. */
const LOOK_S = 0.7;
const NEXT_CODE = 'Enter';
const WALKING_MPS = 0.8;
const RUNNING_MPS = 5;

/** What the player has just been seen doing. */
export interface Seen {
  readonly frame: WorldFrame;
  readonly isPhoneUp: boolean;
  /** At a lock or on the way through a door. */
  readonly isInADoor: boolean;
}

export interface WelcomeStep {
  readonly icon: IconName;
  /** Keys and pictures, in the notation of `prompt-text.ts`. */
  readonly keys: string;
  /** One line, read once. */
  readonly line: string;
  /** How long it is told for. Less for whoever does it, and longer while they are at it. */
  readonly s: number;
  /** Which introduction it is a part of. Left out, both, and it is about a key. */
  readonly only?: CareerKind;
  readonly isDone?: (seen: Seen) => boolean;
  /** It is about opening this, and done when that has been looked at and shut again. */
  readonly opens?: 'map' | 'bag' | 'phone' | 'door';
}

type CareerKind = 'career' | 'free';

function dollars(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

/** What is said, with the names of the keys the player has in hand. */
export function welcomeSteps(
  card: CareerCard | null,
  code: string,
  pad: PadLabels | null,
  kind: CareerKind,
  knowsKeys: boolean,
): readonly WelcomeStep[] {
  const rent = card?.rent;
  const use = pad?.north ?? 'E';
  const isTouch = isTouchLabels(pad);
  // A button on the glass is a picture already, and the same one twice says nothing more.
  const repeated = (name: IconName): string => (isTouch ? '' : picture(name));
  const steps: readonly WelcomeStep[] = [
    {
      icon: 'coin',
      only: 'career',
      s: 7,
      keys: `${dollars(card?.dollars ?? 0)} → ${picture('work', 'work')} → ${picture('company', 'your own company')}`,
      line: 'That is all you have. Find work, pay the rent, start a company.',
    },
    {
      icon: 'person',
      s: 6,
      keys: pad
        ? `${key(pad.leftStick)}Walk ${key(pad.rightStick)}Look`
        : `${key('W')}${key('A')}${key('S')}${key('D')}Walk`,
      line: pad ? 'Go on, try the street.' : 'The mouse looks around. Click the street first.',
      isDone: ({ frame }) => frame.player.mode === 'onFoot' && frame.player.speedMps > WALKING_MPS,
    },
    {
      icon: 'run',
      s: 6,
      keys: isTouch
        ? `${key('touch:stick')}All the way: run ${key('touch:jump')}Jump`
        : pad
          ? `${key(pad.leftStickPress)}Run ${key(pad.south)}Jump`
          : `${key('Shift')}Run ${key('Space')}Jump`,
      line: 'The hills are steep. You will get used to them.',
      isDone: ({ frame: { player } }) =>
        player.mode === 'onFoot' && (player.speedMps > RUNNING_MPS || player.jumping === true),
    },
    pad
      ? {
          icon: 'talk',
          s: 9,
          keys: `${key(use)}${repeated('talk')}Talk to people`,
          line: 'Go up to somebody first. Everybody here has something to say.',
        }
      : {
          icon: 'talk',
          s: 13,
          keys: `${key('T')}or${key('/')}Type ${key('Enter')}Say it`,
          line:
            kind === 'career'
              ? 'Go up to somebody and type anything, like "hey". They answer.'
              : 'Go up to somebody and type anything, like "hey". They answer, and friends see it too.',
          isDone: ({ frame }) => (frame.linesSaid ?? 0) > 0,
        },
    {
      icon: 'door',
      s: 7,
      keys: `${key(use)}${picture('door', 'doors')}${picture('drink', 'food')}${picture('car', 'cars')}`,
      line:
        kind === 'career'
          ? `One ${isTouch ? 'button' : 'key'} for all of it, when you are close. The police may mind the car.`
          : `One ${isTouch ? 'button' : 'key'} for all of it, when you are close. In a friend's car you ride along.`,
      isDone: ({ frame }) => frame.ride !== null,
      opens: 'door',
    },
    {
      icon: 'map',
      s: 7,
      keys: `${key(pad?.create ?? 'M')}${repeated('map')}Map`,
      line:
        kind === 'career'
          ? 'Pick a place on it, and the way there is drawn in the street.'
          : 'Pick a place on it, press Go here, and you are there.',
      opens: 'map',
    },
    {
      icon: 'bag',
      s: 6,
      keys: `${key(pad?.east ?? 'Tab')}${repeated('bag')}Bag`,
      line: 'What you find and buy. Eat something when you are hurt.',
      opens: 'bag',
    },
    {
      icon: 'phone',
      s: 9,
      keys: isTouch
        ? `${key('touch:phone')}Phone`
        : pad
          ? `${key(`Hold ${pad.create}`)}Phone ${key(pad.leftShoulder)}${key(pad.rightShoulder)}Next app`
          : `${key('P')}Phone ${key('Q')}${key('E')}Next app`,
      line:
        kind === 'career'
          ? `Messages, jobs, your bank, maps and a camera.${isTouch ? '' : ' The same key puts it away.'}`
          : 'Messages, jobs, a camera, and Friends, with the link that brings them here.',
      opens: 'phone',
    },
    {
      icon: 'sun',
      only: 'career',
      s: 7,
      keys: `${picture('sun', 'morning')} → ${picture('clock', 'afternoon')} → ${picture('moon', 'evening')} → ${picture('bed', 'bed')}`,
      line: 'A shift uses up a part of the day. Your bed ends it.',
    },
    {
      icon: 'rent',
      only: 'career',
      s: 8,
      keys: `${picture('rent')}Home ${picture('lock', 'door code')}${code}`,
      line:
        rent === undefined
          ? 'The red door by the sushi shop is yours.'
          : `The red door by the sushi shop is yours. ${dollars(rent.dollars)} by ${rent.by}, or you are out.`,
    },
    {
      icon: 'work',
      only: 'career',
      s: 6,
      keys: `${picture('work')}${card?.short ?? 'Ask for work'}`,
      line: 'Your first job is where the marker is. Good luck.',
    },
  ];
  return steps.filter(({ only }) => (only === undefined ? !knowsKeys : only === kind));
}

const STYLE = `
.up-welcome{position:absolute;left:50%;top:92px;width:min(430px,calc(100% - 32px));transform:translateX(-50%);display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 14px;padding:14px 16px 12px;pointer-events:none;font:600 15px/1.35 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;${PLATE}}
.up-welcome[hidden]{display:none}
.up-welcome-face{grid-row:1/3;display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:${INK};color:${PAPER}}
.up-welcome[data-beside]{left:32%;max-width:min(56vw,calc(64vw - 32px))}
.up-welcome[data-done]{box-shadow:0 0 0 3px ${PARK}}
.up-welcome[data-done] .up-welcome-face{background:${PARK}}
.up-welcome[data-done] .up-welcome-keys{color:${PARK};font-size:23px}
.up-welcome[data-done] .up-welcome-foot>span{visibility:hidden}
.up-welcome-next{display:grid;place-items:center;width:44px;height:44px;margin:-12px -10px -12px 0;pointer-events:auto;cursor:pointer}
.up-welcome-keys{display:flex;flex-wrap:wrap;align-items:center;gap:6px 7px;min-height:30px;font-size:19px;font-weight:760}
.up-welcome-pair{display:contents}
.up-welcome-keys .up-icon{color:${BRIDGE}}
.up-welcome-line{margin-top:4px;color:${INK_SOFT}}
.up-welcome-foot{grid-column:1/3;display:flex;align-items:center;gap:10px;margin-top:11px;font-size:13px;color:${INK_SOFT}}
.up-welcome-foot .up-key{min-width:0;height:22px;font-size:12px}
.up-welcome-pips{flex:1;display:flex;gap:3px}
.up-welcome-pips i{flex:1;height:5px;border-radius:2px;background:${inkVeil(0.17)};overflow:hidden}
.up-welcome-pips i::after{content:'';display:block;height:100%;background:${PARK};transform:scaleX(var(--up-part,0));transform-origin:left}
.up-welcome[data-unlocked]{align-items:center;padding:18px 20px}
.up-welcome[data-unlocked] .up-welcome-face{background:#f0c34e;color:${INK};box-shadow:0 0 0 1.5px ${INK}}
.up-welcome[data-unlocked] .up-welcome-foot{display:none}
@media (max-height:560px){.up-welcome{top:64px;zoom:.82}}
[data-touch] .up-welcome{zoom:1;z-index:1;top:calc(80px + var(--sa-t));left:calc(252px + var(--sa-l));right:calc(86px + var(--sa-r));width:auto;max-width:360px;transform:none;animation:none!important;gap:0 10px;padding:6px 52px 7px 10px;font-size:13px}
[data-touch] .up-welcome-face{width:42px;height:42px}
[data-touch] .up-welcome-face svg{width:26px;height:26px}
[data-touch] .up-welcome .up-welcome-keys{font-size:16px}
[data-touch] .up-welcome-pair{display:flex;align-items:center;gap:5px}
[data-touch] .up-welcome-line{margin-top:1px}
[data-touch] .up-welcome-foot{margin-top:5px}
[data-touch] .up-welcome-next{position:absolute;right:0;top:0;bottom:0;width:50px;height:auto;margin:0}
@media (orientation:landscape) and (max-height:480px){[data-touch] .up-welcome{top:calc(58px + var(--sa-t));left:calc(80px + var(--sa-l))}[data-touch] :has(>.up-welcome:not([hidden])) :is(.gfc-hud,.upc){visibility:hidden}}
@media (orientation:landscape) and (max-width:640px){[data-touch] .up-welcome{left:calc(10px + var(--sa-l))}}
@media (orientation:portrait){[data-touch] .up-welcome{top:calc(214px + var(--sa-t));left:10px;right:10px}[data-touch] :has(>.up-welcome:not([hidden]))>.gf-hud>.gf-chat+*{visibility:hidden}}
@media (orientation:portrait) and (max-width:370px){[data-touch] .up-welcome{top:calc(31px + var(--sa-t));right:66px;padding-right:44px;gap:0 8px;font-size:12px}[data-touch] .up-welcome-face{width:34px;height:34px}[data-touch] .up-welcome .up-welcome-keys{font-size:14px;gap:4px}[data-touch] .up-welcome-next{width:44px}[data-touch] :has(>.up-welcome:not([hidden])) :is(.gfc-hud,.upc){visibility:hidden}}
@media (prefers-reduced-motion:no-preference){.up-welcome[data-done] .up-welcome-face{animation:up-welcome-pop .32s cubic-bezier(.2,1.6,.5,1)}.up-welcome[data-unlocked]{animation:up-welcome-in .4s cubic-bezier(.2,1.5,.5,1)}}
@keyframes up-welcome-pop{from{transform:scale(.6)}}
@keyframes up-welcome-in{from{opacity:0;transform:translateX(-50%) scale(.8)}}
`;

/** A button with the word that belongs to it, so that a narrow card does not break between them. */
export function paired(nodes: readonly HTMLElement[]): readonly HTMLElement[] {
  const out: HTMLElement[] = [];
  let pair: HTMLElement | null = null;
  for (const node of nodes) {
    const isKey = node.className === 'up-key';
    if (isKey && pair === null) {
      pair = document.createElement('span');
      pair.className = 'up-welcome-pair';
      out.push(pair);
    }
    if (pair === null) out.push(node);
    else pair.append(node);
    if (!isKey) pair = null;
  }
  return out;
}

export interface WelcomeOptions {
  readonly host: WorldHost;
  readonly card: () => CareerCard | null;
  /** Of the street door. */
  readonly code: string;
  readonly kind: CareerKind;
  /** Told already, in the other mode or before there was an introduction. */
  readonly knowsKeys: boolean;
  /** The last step is over, or was gone past. Called once. */
  readonly onDone: () => void;
}

export interface Welcome {
  /** @param isInTheWay Something else has the screen or the keys: it waits, out of sight. */
  update(seen: Seen, isInTheWay: boolean): void;
  /** Everything has been said and taken down again. */
  readonly isOver: boolean;
  dispose(): void;
}

function part(className: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  return node;
}

function whatIsOpen({ frame, isPhoneUp, isInADoor }: Seen): string | null {
  if (isInADoor) return 'door';
  return isPhoneUp ? 'phone' : (frame.open ?? null);
}

export function createWelcome(options: WelcomeOptions): Welcome {
  const { host, card, code, kind, knowsKeys, onDone } = options;
  addPaperStyle();
  addStyle('upstart-welcome-style', STYLE);
  let pad = host.padLabels();
  let steps = welcomeSteps(card(), code, pad, kind, knowsKeys);
  let at = 0;
  let shownS = 0;
  let isTicked = false;
  /** What the step is about has been opened. */
  let wasOpened = false;
  let phase: 'telling' | 'ending' | 'over' = 'telling';

  const root = part('up-welcome');
  root.setAttribute('role', 'status');
  root.hidden = true;
  const face = part('up-welcome-face');
  face.setAttribute('aria-hidden', 'true');
  const keys = part('up-welcome-keys');
  const line = part('up-welcome-line');
  const foot = part('up-welcome-foot');
  const pips = part('up-welcome-pips');
  pips.setAttribute('aria-hidden', 'true');
  const pip = steps.map(() => document.createElement('i'));
  pips.append(...pip);
  const next = document.createElement('span');
  next.onclick = (): void => {
    if (isTouchLabels(pad)) goOn();
  };
  foot.append(pips, next);
  root.append(face, keys, line, foot);
  host.container.append(root);

  function tell(): void {
    const step = steps[at];
    if (step === undefined) return;
    face.innerHTML = iconMarkup(isTicked ? 'check' : step.icon, 34);
    if (isTicked) keys.textContent = 'Done';
    else keys.replaceChildren(...paired(promptNodes(step.keys)));
    line.textContent = step.line;
    // A controller has no key to spare for it, and the steps go on by themselves.
    const isTouch = isTouchLabels(pad);
    next.className = isTouch ? 'up-welcome-next' : '';
    next.style.display = isTouch ? '' : 'contents';
    next.replaceChildren(
      ...(isTouch
        ? [icon('skip', 22), spoken('next')]
        : pad === null
          ? [...promptNodes(key(NEXT_CODE)), icon('skip', 18), spoken('next')]
          : []),
    );
    root.toggleAttribute('data-done', isTicked);
    pip.forEach((one, i) => {
      one.style.setProperty('--up-part', i < at || (i === at && isTicked) ? '1' : '0');
    });
  }

  function over(): void {
    phase = 'over';
    root.remove();
    window.removeEventListener('keydown', onKey);
  }

  function goOn(): void {
    if (phase === 'ending') {
      over();
      return;
    }
    at += 1;
    shownS = 0;
    isTicked = false;
    wasOpened = false;
    if (at < steps.length) {
      host.mixer.cue('note');
      tell();
      return;
    }
    onDone();
    phase = 'ending';
    root.removeAttribute('data-done');
    root.dataset['unlocked'] = '';
    face.innerHTML = iconMarkup('star', 34);
    keys.textContent = 'Achievement unlocked';
    line.textContent =
      kind === 'career'
        ? 'You know your way around. The rest is up to you.'
        : 'The whole city is open, and friends can come too.';
    host.mixer.cue('chapterDone');
    host.haptics.play('menuConfirm');
  }

  function onKey(event: KeyboardEvent): void {
    if (event.code !== NEXT_CODE || event.repeat || event.defaultPrevented) return;
    // Out of sight it is not what the key is for, and somebody may be in the middle of a line.
    if (root.hidden || pad !== null) return;
    if (event.target instanceof HTMLElement && event.target.closest('input,textarea') !== null) {
      return;
    }
    goOn();
  }
  window.addEventListener('keydown', onKey);
  tell();

  function tick(): void {
    isTicked = true;
    shownS = 0;
    host.mixer.cue('uiSelect');
    tell();
  }

  return {
    update(seen, isInTheWay): void {
      if (phase === 'over') return;
      const { deltaS, open = null } = seen.frame;
      // The map and the bag have the screen to themselves, and are what is being learnt.
      // So does the phone on a phone, and what is told behind it nobody reads.
      const isHidden =
        isInTheWay ||
        open === 'map' ||
        open === 'bag' ||
        (seen.isPhoneUp && isTouchLabels(host.padLabels()));
      if (root.hidden !== isHidden) root.hidden = isHidden;
      root.toggleAttribute('data-beside', seen.isPhoneUp);
      const step = phase === 'telling' ? steps[at] : undefined;
      if (step?.opens !== undefined && whatIsOpen(seen) === step.opens) {
        wasOpened = true;
      }
      if (isHidden) return;
      if (phase === 'ending') {
        shownS += deltaS;
        if (shownS >= END_S) over();
        return;
      }
      const inHand = host.padLabels();
      if (inHand !== pad) {
        pad = inHand;
        steps = welcomeSteps(card(), code, pad, kind, knowsKeys);
        tell();
      }
      // Nobody is hurried in the middle of a line.
      if (open === 'chat' && !isTicked) return;
      shownS += deltaS;
      if (isTicked) {
        if (shownS >= DONE_S) goOn();
        return;
      }
      const isOut = step?.opens === 'phone' && seen.isPhoneUp;
      const isDone = step?.isDone?.(seen) === true || (wasOpened && !isOut);
      const wholeS = step?.s ?? 0;
      if (isDone && shownS >= LOOK_S) tick();
      else if (shownS < wholeS) {
        pip[at]?.style.setProperty('--up-part', (shownS / wholeS).toFixed(3));
      } else if (wasOpened) tick();
      else goOn();
    },
    get isOver() {
      return phase === 'over';
    },
    dispose(): void {
      if (phase !== 'over') over();
    },
  };
}
