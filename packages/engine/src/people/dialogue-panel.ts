/**
 * The box somebody talks in: their face, their name, the line, and what can be said back.
 *
 * Built on `ui/menu-pad.ts` like every other panel, so the D-pad, the stick, the arrow keys, Tab
 * and the mouse all work in it. The mouse stays captured while it is open: letting go of it would
 * cost a click on the world afterwards, and everything here has a key.
 */

import type { SpeechPace } from '../audio/gibberish.js';
import type { Haptics } from '../input/haptics.js';
import { touchMode } from '../input/touch-mode.js';
import { createMenuPad, type MenuPad } from '../ui/menu-pad.js';
import { BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE, PLATE } from '../ui/paper.js';
import { drawPortrait, type PortraitMood } from './portrait.js';
import type { CharacterLook } from '../character/look.js';
import { pointerHolder } from '../input/pointer-lock.js';
import type { Talk } from './talk.js';

const LETTERS_PER_S = 52;
/** A comma is a breath and a full stop is two. */
const PAUSES: Readonly<Record<string, number>> = Object.freeze({
  ',': 0.09,
  '.': 0.17,
  '!': 0.17,
  '?': 0.2,
  ':': 0.12,
});
/** For a voice to keep time with the letters. */
const PACE: SpeechPace = Object.freeze({ lettersPerS: LETTERS_PER_S, pauses: PAUSES });
const PORTRAIT_PX = 84;
/** The mouth moves about this often while there are still letters coming. */
const MOUTH_S = 0.13;

const STYLE = `
.gft{position:absolute;left:50%;bottom:92px;transform:translateX(-50%);width:min(620px,calc(100% - 32px));box-sizing:border-box;z-index:30;display:grid;grid-template-columns:${String(PORTRAIT_PX)}px 1fr;gap:0 16px;padding:14px 16px 12px;${PLATE};font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}
.gft-face{width:${String(PORTRAIT_PX)}px;height:${String(PORTRAIT_PX)}px;border-radius:4px;box-shadow:0 0 0 1.5px ${INK};display:block}
.gft-who{display:flex;align-items:baseline;gap:9px;margin:0;font-size:15px;font-weight:750}
.gft-who>:first-child{border-bottom:3px solid}
.gft-role{color:${INK_SOFT};font-size:12.5px;font-weight:500}
.gft-line{margin:5px 0 0;min-height:2.9em;font-size:17px;line-height:1.45;font-weight:500;white-space:pre-wrap;overflow-wrap:anywhere}
.gft-rest{visibility:hidden}
.gft-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.gft-answers{grid-column:1/-1;display:flex;flex-direction:column;gap:5px;margin-top:9px}
.gft-answers button{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:8px 11px;border:0;border-radius:5px;text-align:left;font:inherit;font-size:15px;font-weight:600;color:${INK};background:${PAPER_SHADE};cursor:pointer}
.gft-answers button:focus{background:${INK};color:${PAPER};outline:none}
.gft-answers button:focus-visible{outline:3px solid ${BRIDGE};outline-offset:2px}
.gft-answers .gft-key{min-width:15px;text-align:center}
.gft-answers button:focus .gft-key{background:${PAPER};color:${INK}}
.gft-foot{grid-column:1/-1;display:flex;justify-content:flex-end;align-items:center;gap:14px;margin-top:9px;min-height:22px;color:${INK};font-size:12.5px}
.gft-foot button{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:6px;padding:2px 4px;font:inherit;color:inherit;background:none;cursor:pointer}
.gft-foot button:focus-visible{outline:3px solid ${BRIDGE};outline-offset:2px}
.gft-key{display:inline-block;padding:1px 6px;border-radius:5px;background:${INK};color:${PAPER};font-size:12px;font-weight:700;line-height:1.5}
@media (max-height:560px){.gft{bottom:14px}}
@media (prefers-reduced-motion:no-preference){.gft{animation:gft-in .16s ease-out}@keyframes gft-in{from{opacity:0;transform:translate(-50%,10px)}}}
[data-touch] .gft{bottom:calc(10px + var(--sa-b));width:min(620px,calc(100% - 20px - var(--sa-l) - var(--sa-r)));max-height:calc(100dvh - 20px - var(--sa-t) - var(--sa-b));overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding:12px;gap:0 12px}
[data-touch] .gft-key{display:none}
[data-touch] .gft-who{flex-wrap:wrap;gap:2px 9px}
[data-touch] .gft-answers button{min-height:44px}
[data-touch] .gft-foot{gap:10px;margin-top:6px}
[data-touch] .gft-foot button{min-width:88px;min-height:44px;justify-content:center;font-size:15px;font-weight:650;background:${PAPER_SHADE}}
[data-touch] .gft-foot button:first-child{order:2;background:${INK};color:${PAPER}}
@media (max-width:480px),(max-height:480px){[data-touch] .gft{grid-template-columns:56px 1fr}[data-touch] .gft-face{width:56px;height:56px}[data-touch] .gft-line{font-size:16px;line-height:1.35;min-height:2.7em}}
`;

export interface Speaker {
  readonly name: string;
  readonly role: string;
  readonly colour: string;
  readonly look: CharacterLook;
}

export interface DialogueHooks {
  /** Every line, as it starts: for the hands and the face of whoever is saying it. */
  readonly onLine: (cross: boolean, text: string, pace: SpeechPace) => void;
  /** The rest of a line was called up at once, so whoever was saying it need not go on. */
  readonly onSkip?: () => void;
  /** Whether the mouth is open just now, or `null` where there is no voice to go by. */
  readonly mouth?: () => boolean | null;
  /** `heardAll` is false when the player walked off in the middle. */
  readonly onClose: (heardAll: boolean) => void;
}

export interface DialoguePanel {
  readonly open: boolean;
  /** Letters are still coming. */
  readonly speaking: boolean;
  /** The line on screen is an angry one. */
  readonly cross: boolean;
  start(speaker: Speaker, talk: Talk, hooks: DialogueHooks): void;
  update(deltaS: number): void;
  /** Shuts it without a goodbye. Does nothing when it is shut. */
  close(): void;
  dispose(): void;
}

interface Session {
  readonly speaker: Speaker;
  readonly talk: Talk;
  readonly hooks: DialogueHooks;
}

export function createDialoguePanel(container: HTMLElement, haptics: Haptics): DialoguePanel {
  const style = document.createElement('style');
  style.textContent = STYLE;
  const root = document.createElement('section');
  root.className = 'gft';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-labelledby', 'gft-who');
  root.hidden = true;
  root.style.display = 'none';

  const face = document.createElement('canvas');
  face.className = 'gft-face';
  face.width = PORTRAIT_PX * 2;
  face.height = PORTRAIT_PX * 2;
  face.setAttribute('aria-hidden', 'true');

  const words = document.createElement('div');
  const who = document.createElement('h2');
  who.className = 'gft-who';
  who.id = 'gft-who';
  const name = document.createElement('span');
  const role = document.createElement('span');
  role.className = 'gft-role';
  who.append(name, role);
  const line = document.createElement('p');
  line.className = 'gft-line';
  // Read out whole. The letter by letter one is for eyes.
  line.setAttribute('aria-hidden', 'true');
  const shown = document.createElement('span');
  const rest = document.createElement('span');
  rest.className = 'gft-rest';
  line.append(shown, rest);
  const said = document.createElement('p');
  said.className = 'gft-said';
  said.setAttribute('aria-live', 'polite');
  words.append(who, line, said);

  const answers = document.createElement('div');
  answers.className = 'gft-answers';
  answers.setAttribute('role', 'group');
  answers.setAttribute('aria-label', 'Your answer');

  const foot = document.createElement('div');
  foot.className = 'gft-foot';
  const control = (label: string, act: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    const key = document.createElement('span');
    key.className = 'gft-key';
    const text = document.createElement('span');
    text.textContent = label;
    button.append(key, text);
    button.addEventListener('click', act);
    foot.append(button);
    return { button, key };
  };
  const goOn = control('Next', () => {
    press();
  });
  const leave = control('Leave', () => {
    finish(false);
  });
  leave.button.setAttribute('data-menu-back', '');
  // Fingers go on anywhere on the box, as the mouse does anywhere at all.
  root.addEventListener('click', ({ target }) => {
    if (touchMode().active && !(target instanceof Element && target.closest('button'))) press();
  });
  root.append(face, words, answers, foot);
  container.append(style, root);

  let session: Session | null = null;
  let menu: MenuPad | null = null;
  let text = '';
  let letters = 0;
  let waitS = 0;
  let mouthS = 0;
  let drawn: PortraitMood | null = null;

  const showFace = (mood: PortraitMood): void => {
    if (session === null || drawn === mood) return;
    drawn = mood;
    drawPortrait(face, session.speaker.look, mood);
  };

  const showKeys = (): void => {
    const pad = menu !== null && menu.device === 'pad' ? menu.labels : null;
    goOn.key.textContent = pad?.south ?? 'Space';
    leave.key.textContent = pad?.east ?? 'Esc';
    for (const [index, button] of [...answers.children].entries()) {
      const key = button.firstElementChild;
      if (key instanceof HTMLElement) {
        key.textContent = String(index + 1);
        key.hidden = pad !== null;
      }
    }
  };

  const reveal = (): void => {
    shown.textContent = text.slice(0, letters);
    rest.textContent = text.slice(letters);
  };

  const offerAnswers = (): void => {
    const { choices } = session?.talk.moment ?? { choices: [] };
    if (choices.length === 0) return;
    answers.replaceChildren(
      ...choices.map((choice, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        const key = document.createElement('span');
        key.className = 'gft-key';
        const label = document.createElement('span');
        label.textContent = choice;
        button.append(key, label);
        button.addEventListener('click', () => {
          advance(index);
        });
        return button;
      }),
    );
    answers.hidden = false;
    answers.style.display = '';
    goOn.button.style.display = 'none';
    showKeys();
    const first = answers.firstElementChild;
    menu?.focus(first instanceof HTMLElement ? first : null);
  };

  const settle = (): void => {
    letters = text.length;
    reveal();
    showFace(session?.talk.moment.cross === true ? 'cross' : 'calm');
    offerAnswers();
  };

  const showLine = (): void => {
    if (session === null) return;
    const { moment } = session.talk;
    text = moment.text;
    letters = 0;
    waitS = 0;
    mouthS = 0;
    said.textContent = text;
    answers.replaceChildren();
    answers.hidden = true;
    answers.style.display = 'none';
    goOn.button.style.display = '';
    menu?.focus(goOn.button);
    session.hooks.onLine(moment.cross, text, PACE);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) settle();
    else reveal();
  };

  const advance = (choice?: number): void => {
    if (session === null) return;
    if (session.talk.next(choice)) showLine();
    else finish(true);
  };

  /** Finishes the line that is being said, or goes on to the next one. */
  function press(): void {
    if (session === null) return;
    if (letters < text.length) {
      session.hooks.onSkip?.();
      settle();
    } else if (session.talk.moment.choices.length === 0) advance();
  }

  function finish(heardAll: boolean): void {
    if (session === null) return;
    const { hooks } = session;
    session = null;
    menu?.dispose();
    menu = null;
    root.hidden = true;
    root.style.display = 'none';
    hooks.onClose(heardAll);
  }

  const onKey = (event: KeyboardEvent): boolean => {
    if (event.code === 'Space' || event.code === 'KeyF' || event.code === 'KeyE') {
      if (event.repeat) return true;
      const focused = document.activeElement;
      if (focused instanceof HTMLButtonElement && answers.contains(focused)) focused.click();
      else press();
      return true;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
    const { choices } = session?.talk.moment ?? { choices: [] };
    if (digit === undefined || letters < text.length || Number(digit) > choices.length)
      return false;
    advance(Number(digit) - 1);
    return true;
  };

  // With the mouse captured the browser keeps Escape for itself, and the freed pointer is the
  // only sign of it.
  const onLockChange = (): void => {
    if (pointerHolder() === null) finish(false);
  };
  // And a click goes to the world, where there is nothing to click while somebody is talking.
  const onMouseDown = (event: MouseEvent): void => {
    if (session !== null && pointerHolder() !== null && event.button === 0) press();
  };
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('mousedown', onMouseDown);

  return {
    get open() {
      return session !== null;
    },
    get speaking() {
      return session !== null && letters < text.length;
    },
    get cross() {
      return session?.talk.moment.cross ?? false;
    },
    start(speaker, talk, hooks) {
      finish(false);
      session = { speaker, talk, hooks };
      drawn = null;
      name.textContent = speaker.name;
      // Under the name and not in it: most of these colours cannot be read on paper.
      name.style.borderBottomColor = speaker.colour;
      role.textContent = speaker.role;
      face.style.background = `linear-gradient(${speaker.colour}66,${speaker.colour}2e)`;
      root.hidden = false;
      root.style.display = '';
      menu = createMenuPad({
        root,
        onBack: () => {
          finish(false);
        },
        onKey,
        onFeedback: (kind, device) => {
          if (device !== 'pad') return;
          haptics.play(kind === 'move' || kind === 'denied' ? 'menuMove' : 'menuConfirm');
        },
        onDeviceChange: showKeys,
        hoverFocus: true,
      });
      showLine();
      showKeys();
    },
    update(deltaS) {
      if (session === null || letters >= text.length) return;
      waitS -= deltaS;
      while (waitS <= 0 && letters < text.length) {
        const letter = text[letters] ?? '';
        letters += 1;
        // Not after a stop inside an ellipsis or at the very end.
        const next = text[letters];
        waitS += 1 / LETTERS_PER_S + (next === ' ' ? (PAUSES[letter] ?? 0) : 0);
      }
      reveal();
      mouthS += deltaS;
      const cross = session.talk.moment.cross;
      const open = session.hooks.mouth?.() ?? Math.floor(mouthS / MOUTH_S) % 2 === 0;
      showFace(open ? 'talking' : cross ? 'cross' : 'calm');
      if (letters >= text.length) settle();
    },
    close() {
      finish(false);
    },
    dispose() {
      finish(false);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('mousedown', onMouseDown);
      root.remove();
      style.remove();
    },
  };
}
