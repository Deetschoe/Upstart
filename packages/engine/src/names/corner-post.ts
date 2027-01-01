/**
 * The street one is on, on the post that stands at every corner in San Francisco: a plate with
 * its name, and over it, turned the other way, the street that crosses it next.
 *
 * It grows out of the bottom right corner of the picture, where nothing else is. A plate that
 * changes turns on its edge and comes round with the new name on it. In a park the plate is green
 * and alone, on a freeway it is the number in its shield.
 */

import { uiSound } from '../audio/ui-sound.js';
import { addPaperStyle, addStyle, PARK, spoken } from '../ui/paper.js';

import { letteringOf } from './lettering.js';
import { shieldMarkup } from './shields.js';

export interface CornerPostSays {
  readonly street: { readonly name: string; readonly isFreeway: boolean } | null;
  readonly cross: { readonly name: string } | null;
  readonly place: string | null;
}

export interface CornerPost {
  /** Told every frame. Writes nothing while nothing has changed. */
  show(says: CornerPostSays, isWanted: boolean, isStill: boolean): void;
  dispose(): void;
}

const FONT = "'Avenir Next','Helvetica Neue',ui-sans-serif,system-ui,'Segoe UI',sans-serif";
const PLATE_WHITE = '#fbfaf5';
const PLATE_INK = '#14161a';
/** Longer than this and the letters get narrower, or the plate would reach across the picture. */
const LETTERS_FIT = 11;
const FLIP_MS = 130;
const SHIELD_PX = 74;

const plate = (width: number): string =>
  `box-shadow:0 0 0 1px ${PLATE_INK},inset 0 0 0 ${String(width)}px ${PLATE_WHITE},inset 0 0 0 ${String(width + 1.5)}px ${PLATE_INK}`;

const STYLE = `
.up-post{position:absolute;right:40px;bottom:0;width:10px;height:168px;perspective:620px;perspective-origin:-150px 40%;pointer-events:none;color:${PLATE_INK};font:800 27px/1 ${FONT};transform-origin:100% 100%;transition:transform .32s cubic-bezier(.2,1.1,.4,1),opacity .2s}
.up-post[data-out=true]{transform:translateY(176px);opacity:0;transition-timing-function:ease-in}
.up-post[data-still=true]{transition:none}
.up-post-pole{position:absolute;inset:0;border-radius:4px 4px 0 0;background:linear-gradient(90deg,#5d646c,#c3c9cd 32%,#a5acb2 58%,#4c535b);box-shadow:0 0 0 1px rgba(20,22,26,.75)}
.up-post-pole::before{content:'';position:absolute;left:-2px;right:-2px;top:-5px;height:8px;border-radius:5px 5px 2px 2px;background:linear-gradient(90deg,#5d646c,#d5dadd 34%,#4c535b);box-shadow:0 0 0 1px rgba(20,22,26,.75)}
.up-post-arm{position:absolute;right:7px;transform-origin:calc(100% + 2px) 50%;transform-style:preserve-3d}
.up-post-street{top:62px;transform:rotateY(9deg)}
.up-post-cross{top:14px;font-size:20px;transform:rotateY(-47deg)}
.up-post-arm::after{content:'';position:absolute;right:-4px;top:50%;width:9px;height:18px;margin-top:-9px;border-radius:2px;background:linear-gradient(90deg,#8d949a,#e1e5e7 45%,#6d747b);box-shadow:0 0 0 1px rgba(20,22,26,.7)}
.up-post-plate{display:flex;align-items:center;white-space:nowrap;height:48px;padding:1px 18px 0 16px;border-radius:7px;letter-spacing:.045em;background:linear-gradient(180deg,#fff,${PLATE_WHITE} 45%,#eae7dd);${plate(3)};transition:transform ${String(FLIP_MS)}ms ease-out}
.up-post-cross .up-post-plate{height:35px;padding:1px 15px 0 12px;border-radius:5px;${plate(2.5)}}
.up-post-arm[data-edge=true] .up-post-plate{transform:rotateX(90deg);transition-timing-function:ease-in}
.up-post-plate sup{align-self:flex-start;margin:.42em 0 0 .06em;font-size:.5em;line-height:1}
.up-post-plate small{align-self:flex-end;margin:0 0 .5em .4em;font-size:.55em;line-height:1}
.up-post-arm[data-park=true] .up-post-plate{color:#fff;letter-spacing:.01em;font-weight:700;background:${PARK};box-shadow:0 0 0 1px ${PLATE_INK},inset 0 0 0 3px ${PARK},inset 0 0 0 4.5px rgba(255,255,255,.85)}
.up-post-arm[data-road=true]{right:-32px;top:-2px;transform:none}
.up-post-arm[data-road=true]::after{display:none}
.up-post-arm[data-road=true] .up-post-plate{height:auto;padding:0;background:none;box-shadow:none}
.up-post-arm[data-none=true]{visibility:hidden}
.up-post[data-still=true] .up-post-plate{transition:none}
@media (max-width:900px),(max-height:560px){.up-post{right:30px;transform:scale(.74)}.up-post[data-out=true]{transform:scale(.74) translateY(176px)}}
[data-touch] .up-post{display:flex;align-items:center;gap:5px;top:calc(58px + var(--sa-t));right:calc(10px + var(--sa-r));bottom:auto;width:auto;height:auto;perspective:none;transform:none;font-size:14px}
[data-touch] .up-post-pole,[data-touch] .up-post-arm::after,[data-touch] .up-post-arm[data-none=true],.up-touch[data-builds]~.up-post{display:none}
[data-touch] .up-post .up-post-arm{position:static;transform:none}
[data-touch] .up-post-plate{height:24px;padding:0 9px;border-radius:5px;${plate(1.5)}}
[data-touch] .up-post-cross{font-size:11px}
[data-touch] .up-post-cross .up-post-plate{height:19px;padding:0 6px;${plate(1)}}
[data-touch] .up-post svg{width:36px;height:36px}
@media (orientation:portrait){[data-touch] .up-post{top:calc(184px + var(--sa-t));right:calc(66px + var(--sa-r))}}
@media (orientation:portrait) and (min-width:371px){[data-touch] .upc[data-size=stack]:not([hidden]):has(.upc-tab:not([hidden]))~.up-post{top:calc(217px + var(--sa-t))}}
@media (orientation:landscape) and (max-width:640px){[data-touch] .up-post-cross{display:none}}
@media (prefers-reduced-motion:reduce){.up-post,.up-post-plate{transition:none!important}}
`;

/** A thumb on enamel, more felt than heard. */
function tick(context: BaseAudioContext, out: AudioNode): void {
  const at = context.currentTime;
  for (const [hz, delayS, loud] of [
    [2100, 0, 0.016],
    [1480, 0.055, 0.022],
  ] as const) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(hz, at + delayS);
    tone.frequency.exponentialRampToValueAtTime(hz * 0.72, at + delayS + 0.05);
    gain.gain.setValueAtTime(0, at + delayS);
    gain.gain.linearRampToValueAtTime(loud, at + delayS + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + delayS + 0.09);
    tone.connect(gain).connect(out);
    tone.start(at + delayS);
    tone.stop(at + delayS + 0.1);
  }
}

interface Arm {
  /** Turns to what is said, or away when there is nothing to say. */
  set(key: string, isStill: boolean, write: (plate: HTMLElement, arm: HTMLElement) => void): void;
  dispose(): void;
}

function createArm(root: HTMLElement, className: string): Arm {
  const arm = document.createElement('div');
  arm.className = `up-post-arm ${className}`;
  arm.dataset['none'] = 'true';
  const face = document.createElement('div');
  face.className = 'up-post-plate';
  arm.append(face);
  root.append(arm);
  let key = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    set(next, isStill, write): void {
      if (next === key) return;
      const wasEmpty = key === '';
      key = next;
      if (timer !== null) clearTimeout(timer);
      const turn = (): void => {
        timer = null;
        arm.dataset['none'] = String(next === '');
        if (next !== '') write(face, arm);
        arm.dataset['edge'] = 'false';
      };
      if (isStill || wasEmpty) {
        turn();
        return;
      }
      arm.dataset['edge'] = 'true';
      timer = setTimeout(turn, FLIP_MS);
    },
    dispose(): void {
      if (timer !== null) clearTimeout(timer);
    },
  };
}

function writeName(plateNode: HTMLElement, name: string): void {
  const { big, raised, small } = letteringOf(name);
  plateNode.textContent = big;
  if (raised !== '')
    plateNode.append(Object.assign(document.createElement('sup'), { textContent: raised }));
  if (small !== '')
    plateNode.append(Object.assign(document.createElement('small'), { textContent: small }));
  const letters = big.length + (raised.length + small.length) * 0.5;
  plateNode.style.fontSize = letters > LETTERS_FIT ? `${(LETTERS_FIT / letters) ** 0.75}em` : '';
}

export function createCornerPost(container: HTMLElement): CornerPost {
  addPaperStyle();
  addStyle('upstart-corner-post-style', STYLE);
  const root = document.createElement('div');
  root.className = 'up-post';
  root.dataset['out'] = 'true';
  const pole = document.createElement('div');
  pole.className = 'up-post-pole';
  root.append(pole);
  // The one the eye should find last is behind.
  const cross = createArm(root, 'up-post-cross');
  const street = createArm(root, 'up-post-street');
  const words = spoken('');
  words.setAttribute('aria-live', 'off');
  root.append(words);
  for (const node of [pole, ...root.querySelectorAll('.up-post-arm')]) {
    node.setAttribute('aria-hidden', 'true');
  }
  container.append(root);

  let shown: CornerPostSays | null = null;
  let isOut = true;
  let main = '';

  return {
    show(says, isWanted, isStill): void {
      const hasAny = says.street !== null || says.place !== null;
      const out = !isWanted || !hasAny;
      if (out !== isOut) {
        isOut = out;
        root.dataset['out'] = String(out);
      }
      // What it said last goes down with it, rather than an empty post.
      if (!hasAny || says === shown) return;
      shown = says;
      root.dataset['still'] = String(isStill);
      const isFreeway = says.street?.isFreeway === true;
      const name = says.place ?? says.street?.name ?? '';
      const next = `${isFreeway ? '#' : says.place === null ? '' : '~'}${name}`;
      if (next !== main && main !== '' && !out && uiSound.isAwake()) uiSound.synth(tick);
      main = next;
      street.set(next, isStill || out, (face, arm) => {
        arm.dataset['park'] = String(says.place !== null);
        arm.dataset['road'] = String(isFreeway);
        if (isFreeway) {
          face.innerHTML = shieldMarkup(name, SHIELD_PX);
          face.style.fontSize = '';
        } else if (says.place !== null) {
          face.textContent = name;
          face.style.fontSize = name.length > 14 ? '.74em' : '.88em';
        } else {
          writeName(face, name);
        }
      });
      const other = says.cross?.name ?? '';
      cross.set(other, isStill || out, (face) => {
        writeName(face, other);
      });
      words.textContent = isFreeway
        ? `Highway ${name}`
        : other === ''
          ? name
          : `${name}, near ${other}`;
    },
    dispose(): void {
      street.dispose();
      cross.dispose();
      root.remove();
    },
  };
}
