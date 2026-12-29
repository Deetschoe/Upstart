/**
 * The sign that time is slowed: a little stopwatch with one hand, which goes as slowly as the
 * street does and leaves a trace of where it has just been.
 *
 * Nothing is written on it. The colour has gone from the picture and the sound has dropped, so
 * all this has to do is say that it is still on, and that it is not the game that is slow.
 */

import { addStyle, BRIDGE, INK, PAPER, spoken } from '../ui/paper.js';

/** One turn of the hand, in seconds of the world. Four times that for whoever is watching. */
const TURN_S = 2;
/** The hand and what it leaves behind, in degrees. */
const TRACE = Object.freeze([0, 13, 26, 39]);

const STYLE = `
.up-slow{position:absolute;left:50%;bottom:18px;width:38px;height:44px;margin-left:-19px;pointer-events:none;filter:drop-shadow(0 1px 2px rgba(8,12,20,.45))}
.up-slow[hidden]{display:none}
`;

const FACE = `
<svg width="38" height="44" viewBox="-19 -25 38 44" aria-hidden="true" style="display:block">
<path d="M-3.4 -21.8h6.8M0 -21.5v5.5M10.7 -14.7l2.6 -2.6" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
<path d="M-3.4 -21.8h6.8M0 -21.5v5.5M10.7 -14.7l2.6 -2.6" fill="none" stroke="${PAPER}" stroke-width="2.4" stroke-linecap="round"/>
<circle r="16.2" fill="${PAPER}" stroke="${INK}" stroke-width="1.5"/>
<path d="M0 -13.2v2.4M0 13.2v-2.4M-13.2 0h2.4M13.2 0h-2.4" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>
<g>${TRACE.map(
  (behind, index) =>
    `<path d="M0 0V-10.5" transform="rotate(${String(-behind)})" stroke="${BRIDGE}" stroke-width="${index === 0 ? '2.6' : '2'}" stroke-linecap="round" opacity="${String([1, 0.34, 0.18, 0.08][index])}"/>`,
).join('')}</g>
<circle r="2" fill="${INK}"/>
</svg>`;

export interface SlowSign {
  /** @param amount How far in, 0 to 1. @param worldS The clock of the world. */
  update(amount: number, worldS: number, still: boolean): void;
  dispose(): void;
}

export function createSlowSign(container: HTMLElement): SlowSign {
  addStyle('upstart-slow-style', STYLE);
  const root = document.createElement('div');
  root.className = 'up-slow';
  root.hidden = true;
  root.innerHTML = FACE;
  root.append(spoken('Focus: time is slowed'));
  container.append(root);
  const hand = root.querySelector('g');
  let drawn = 0;
  let fromS = 0;

  return {
    update(amount, worldS, still): void {
      if (amount === 0 && drawn === 0) return;
      if (drawn === 0) fromS = worldS;
      if (amount !== drawn) {
        drawn = amount;
        root.hidden = amount === 0;
        root.style.opacity = amount.toFixed(3);
        root.style.transform = still ? '' : `scale(${(0.7 + 0.3 * amount).toFixed(3)})`;
      }
      const turned = still ? 45 : (((worldS - fromS) / TURN_S) % 1) * 360;
      hand?.setAttribute('transform', `rotate(${turned.toFixed(1)})`);
    },
    dispose(): void {
      root.remove();
    },
  };
}
