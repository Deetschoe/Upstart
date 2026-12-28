/**
 * The slip of paper that drops in from the top when something has come: whose it is and the first
 * words of it.
 *
 * On a phone that is out it can be pressed and leads there. Over the street it is only to be
 * seen, with the key that takes the phone out beside it.
 */

import { playPhoneSound, playRing, type PhoneRing } from '../audio/phone-sound.js';
import { el } from '../places/panel.js';
import { INK, PAPER, addStyle } from '../ui/paper.js';
import { TILES, type PhoneScreen } from './phone-app.js';
import { appPicture } from './phone-icons.js';

const STYLE_ID = 'upstart-phone-notice-style';
/** Long enough to read a name and a line. */
const SHOWN_S = 4.6;
const LEAVES_S = 0.24;

const STYLE = `
.gpn,.gpn>*{box-sizing:border-box}
.gpn{position:absolute;z-index:5;display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:0 10px;padding:8px 12px 8px 8px;border:0;border-radius:18px;background:${PAPER};color:${INK};box-shadow:0 0 0 2px ${INK},0 4px 0 1px rgba(23,35,58,.5);font:600 14px/1.25 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-align:left}
.gpn>i{width:40px;height:40px;padding:4px;border-radius:12px;line-height:0;box-shadow:0 0 0 1.5px ${INK}}
.gpn>canvas{width:40px;height:40px;border-radius:50%}
.gpn b{display:block;font-size:15px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpn span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gph-case .gpn{left:9px;right:9px;top:30px}
.gfp.gph .gpn:hover{background:#fffaf0}
.gpn-street{left:50%;top:88px;width:min(330px,calc(100vw - 40px));margin-left:max(-165px,calc(20px - 50vw));pointer-events:none}
@media (prefers-reduced-motion:no-preference){
.gpn{animation:gpn-in .38s cubic-bezier(.2,1.2,.35,1)}
.gpn[data-gone]{opacity:0;transform:translateY(-120%);transition:transform ${String(LEAVES_S)}s ease-in,opacity ${String(LEAVES_S)}s ease-in}
}
@keyframes gpn-in{from{transform:translateY(-140%)}}
`;

export interface PhoneNotice {
  readonly app: PhoneScreen;
  readonly title: string;
  readonly text: string;
  /** What to go to in the app. */
  readonly at?: string;
  /** A picture of who it is from. Without one it is the app's own. */
  readonly face?: HTMLElement;
}

export interface NoticeSlip {
  show(notice: PhoneNotice): void;
  /** Whether there is one to be seen. */
  readonly isUp: boolean;
  update(deltaS: number): void;
  /** The app has been opened, so there is nothing left to tell about it. */
  opened(app: PhoneScreen): void;
  clear(): void;
}

export interface NoticeSlipOptions {
  readonly onto: HTMLElement;
  /** Left out, it cannot be pressed. */
  readonly onPress?: (notice: PhoneNotice) => void;
  /** What stands at its end: the key that takes the phone out. */
  readonly end?: () => HTMLElement | null;
  /** Only where the phone is not in the hand already. */
  readonly ring?: () => PhoneRing;
}

export function addNoticeStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createNoticeSlip(options: NoticeSlipOptions): NoticeSlip {
  const { onto, onPress, end, ring } = options;
  addNoticeStyle();
  let slip: HTMLElement | null = null;
  let leftS = 0;
  let about: PhoneScreen | null = null;

  function clear(): void {
    slip?.remove();
    slip = null;
  }

  return {
    get isUp() {
      return slip !== null;
    },
    show(notice): void {
      clear();
      const { app, title, text, face } = notice;
      const node = el(onPress === undefined ? 'div' : 'button', 'gpn');
      if (onPress === undefined) {
        node.className = 'gpn gpn-street';
        node.setAttribute('role', 'status');
      } else {
        node.setAttribute('type', 'button');
        node.addEventListener('click', () => {
          clear();
          onPress(notice);
        });
      }
      const words = el('div');
      words.append(el('b', '', title), el('span', '', text));
      let picture = face;
      if (picture === undefined) {
        picture = el('i');
        picture.style.background = TILES[app].colour;
        picture.innerHTML = appPicture(app);
      }
      node.append(picture, words);
      const last = end?.() ?? null;
      if (last !== null) node.append(last);
      onto.append(node);
      slip = node;
      about = app;
      leftS = SHOWN_S;
      if (ring === undefined) playPhoneSound('receive');
      else playRing(ring());
    },
    update(deltaS): void {
      if (slip === null) return;
      // Not from under a finger that is about to press it.
      if (slip === document.activeElement && leftS > LEAVES_S) return;
      leftS -= deltaS;
      if (leftS <= LEAVES_S) slip.dataset['gone'] = '';
      if (leftS <= 0) clear();
    },
    opened(app): void {
      if (app === about) clear();
    },
    clear,
  };
}
