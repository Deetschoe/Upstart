/**
 * The paper somebody is let go with: a line, a price and a stamp, torn off a pad.
 *
 * The joke is always on the jail, which is full, and on its paperwork. Never on who is in it.
 */

import { openPanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { icon } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { addPaperStyle, addStyle, BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE } from '../ui/paper.js';

/** In turn, so that nobody reads the same one twice running. */
export const SLIP_LINES: readonly string[] = Object.freeze([
  'No room. Out you go.',
  'The jail is full. Try later.',
  'We ran out of forms.',
  'Nobody could find the key.',
  'The printer is down again.',
  'Your cell is double-booked.',
]);

/** Long enough to be read, and for the button that was held down to come up again. */
const LEAST_S = 0.9;
/** Until then only a key that says yes does it, and after that any. */
const ANY_KEY_S = 3;
const CONFIRM_KEYS: ReadonlySet<string> = new Set(['Space', 'Enter', 'NumpadEnter']);
/** It puts itself away for somebody who has let go of the keyboard. */
const MOST_S = 8;
/** The paper is out before the stamp comes down on it. */
const STAMP_AT_S = 0.55;

const STYLE = `
.gfp.up-slip{z-index:59;align-items:center;justify-content:center;color:${INK}}
.up-slip button{display:block;width:min(310px,100%);padding:0;border-radius:7px 7px 0 0;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK},0 14px 40px rgba(0,0,0,.45);text-align:center;position:relative}
.up-slip .up-slip-top{display:flex;align-items:center;gap:9px;padding:13px 18px 11px;border-bottom:2px dashed rgba(23,35,58,.4);font-weight:800;font-size:19px;letter-spacing:.08em}
.up-slip .up-slip-no{margin-left:auto;font:600 13px/1 ui-monospace,Menlo,monospace;letter-spacing:.04em;color:${INK_SOFT}}
.up-slip .up-slip-line{display:block;padding:22px 20px 10px;font-size:23px;font-weight:750;line-height:1.2;letter-spacing:-.01em}
.up-slip .up-slip-cost{display:flex;align-items:center;justify-content:center;gap:8px;padding:2px 0 64px;font-size:30px;font-weight:800;font-variant-numeric:tabular-nums;color:${BRIDGE}}
.up-slip .up-slip-mark{position:absolute;right:20px;bottom:46px;padding:5px 11px 4px;border:3px solid ${BRIDGE};border-radius:6px;color:${BRIDGE};font-weight:850;font-size:20px;letter-spacing:.12em;transform:rotate(-11deg);opacity:0;mix-blend-mode:multiply}
.up-slip[data-is-stamped] .up-slip-mark{opacity:.88}
.up-slip .up-slip-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:8px 14px;background:${PAPER_SHADE};color:${INK_SOFT}}
@media (prefers-reduced-motion:no-preference){
.up-slip button{animation:up-slip-out .5s cubic-bezier(.2,.8,.3,1)}
.up-slip[data-is-stamped] .up-slip-mark{animation:up-slip-stamp .26s cubic-bezier(.4,0,.3,1)}
}
@keyframes up-slip-out{0%{transform:translateY(-70vh) rotate(3deg)}80%{transform:translateY(6px) rotate(-.6deg)}100%{transform:none}}
@keyframes up-slip-stamp{0%{transform:rotate(-24deg) scale(2.6);opacity:0}100%{transform:rotate(-11deg);opacity:.88}}
`;

export interface Slip {
  /** False once it has been put away. */
  step(deltaS: number): boolean;
  dispose(): void;
}

export function openSlip(host: WorldHost, line: string, fineDollars: number): Slip {
  addPaperStyle();
  addStyle('upstart-slip-style', STYLE);
  let atS = 0;
  let isDone = false;
  let isStamped = false;
  const putAway = (): void => {
    if (atS >= LEAST_S) isDone = true;
  };
  const cost = `-$${String(fineDollars)}`;
  const frame = openPanel(host, `Released. ${line} Fine ${cost}`, 'up-slip', {
    onBack: putAway,
    onKey: (event) => {
      // Whoever was steering a moment ago still is. Those keys do not throw the joke away.
      const isMeant = CONFIRM_KEYS.has(event.code) || atS >= ANY_KEY_S;
      if (!event.repeat && isMeant) putAway();
      return true;
    },
    // The stamp is the sound of this one.
    onFeedback: () => undefined,
  });
  const paper = document.createElement('button');
  paper.type = 'button';
  paper.dataset['menuInitial'] = '';
  const part = (name: string, ...inside: (Node | string)[]): HTMLElement => {
    const node = document.createElement('span');
    node.className = `up-slip-${name}`;
    node.append(...inside);
    return node;
  };
  const serial = String(1000 + (Math.floor(performance.now()) % 9000));
  paper.append(
    part('top', icon('siren', 24), 'SFPD', part('no', `No. ${serial}`)),
    part('line', line),
    part('cost', icon('coin', 26), cost),
    part('mark', 'RELEASED'),
    part('foot', keyPicture(host.padLabels()?.south ?? 'Space'), icon('leave', 20)),
  );
  paper.addEventListener('click', putAway);
  frame.root.append(paper);
  frame.pad.focus(paper);
  host.mixer.cue('releaseSlip');

  return {
    step(deltaS): boolean {
      atS += deltaS;
      if (!isStamped && atS > STAMP_AT_S) {
        isStamped = true;
        frame.root.dataset['isStamped'] = '';
        host.mixer.cue('stamp');
        host.haptics.play('menuConfirm');
      }
      return !isDone && atS < MOST_S;
    },
    dispose: () => {
      frame.dispose();
    },
  };
}
