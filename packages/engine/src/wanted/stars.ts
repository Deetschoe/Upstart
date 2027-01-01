/**
 * The stars, beside the settings button: four places on a paper plate, filled by a stamp.
 *
 * Not there at all for somebody nobody is looking for. While the police have lost the player the
 * stars blink, quicker the nearer they are to giving up. Somebody who has asked for less movement
 * sees them hollow instead, and thinner as it goes.
 */

import { icon } from '../ui/icons.js';
import { addPaperStyle, addStyle, BRIDGE, INK, PLATE } from '../ui/paper.js';
import { MOST_STARS, type Phase } from './rules.js';

const STYLE = `
.up-wanted{position:absolute;top:16px;right:16px;z-index:20;display:flex;align-items:center;gap:1px;box-sizing:border-box;height:34px;padding:0 7px;pointer-events:none;${PLATE};transition:transform .22s cubic-bezier(.2,.9,.3,1.2),opacity .22s}
@media (min-width:700px) and (max-width:1059px){.up-wanted{top:88px}}
[data-touch] .up-wanted{top:calc(82px + var(--sa-t));right:auto;left:50%;margin-left:-62px}
@media (orientation:landscape) and (max-width:640px){[data-touch] .up-wanted{top:calc(12px + var(--sa-t));left:auto;right:calc(228px + var(--sa-r))}}
@media (orientation:portrait){[data-touch] .up-wanted{zoom:.85;top:calc(4px + var(--sa-t));left:auto;right:calc(84px + var(--sa-r))}}
.up-wanted[data-is-off]{transform:translateY(-54px);opacity:0;visibility:hidden;transition:transform .3s ease-in,opacity .3s,visibility 0s .3s}
.up-wanted span{position:relative;display:grid;place-items:center;width:22px;height:22px;color:${INK}}
.up-wanted span .up-icon{opacity:.26}
.up-wanted span[data-is-on] .up-icon{opacity:1;color:${BRIDGE}}
.up-wanted span[data-is-on] path{fill:${BRIDGE}}
.up-wanted[data-phase=called] span[data-is-on] path{fill-opacity:.85}
.up-wanted span[data-is-new] .up-icon{animation:up-wanted-stamp .42s cubic-bezier(.3,0,.2,1)}
.up-wanted span[data-is-new]::after{content:'';position:absolute;inset:-3px;border-radius:50%;border:2.5px solid ${BRIDGE};animation:up-wanted-ring .5s .16s ease-out both}
.up-wanted[data-is-hit]{animation:up-wanted-jolt .3s .15s}
.up-wanted[data-is-hidden] span[data-is-on] .up-icon{opacity:.2}
.up-wanted[data-is-calm] .up-icon,.up-wanted[data-is-calm] span::after,.up-wanted[data-is-calm]{animation:none!important;transition:none!important}
.up-wanted[data-is-calm] span::after{display:none}
.up-wanted[data-is-calm][data-is-hidden] span[data-is-on] .up-icon{opacity:1}
.up-wanted[data-is-calm][data-is-hidden] span[data-is-on] path{fill:none;stroke-dasharray:2.4 2.4}
@keyframes up-wanted-stamp{0%{transform:scale(3.1) rotate(-24deg);opacity:0}45%{transform:scale(.82) rotate(5deg);opacity:1}70%{transform:scale(1.12) rotate(-2deg)}100%{transform:none}}
@keyframes up-wanted-ring{0%{transform:scale(.5);opacity:.9}100%{transform:scale(1.9);opacity:0}}
@keyframes up-wanted-jolt{0%,100%{transform:none}30%{transform:translate(1px,2.5px) rotate(.8deg)}65%{transform:translate(-1px,-1px)}}
`;

/** One blink, when they have only just lost the player and when they are about to give up. */
const SLOW_S = 1.1;
const QUICK_S = 0.42;

/** How far through a blink, `0`–`1`. `share` is how much of getting away is done. */
export function nextBlink(atS: number, share: number, deltaS: number): number {
  const periodS = SLOW_S + (QUICK_S - SLOW_S) * share;
  return (atS + deltaS / periodS) % 1;
}

export interface StarsView {
  update(view: {
    readonly deltaS: number;
    readonly stars: number;
    readonly phase: Phase;
    readonly lostShare: number;
    readonly isShown: boolean;
    readonly isCalm: boolean;
  }): void;
  dispose(): void;
}

export function createStars(container: HTMLElement): StarsView {
  addPaperStyle();
  addStyle('upstart-wanted-style', STYLE);
  const root = document.createElement('div');
  root.className = 'up-wanted';
  root.setAttribute('role', 'img');
  root.dataset['isOff'] = '';
  const places = Array.from({ length: MOST_STARS }, () => {
    const place = document.createElement('span');
    place.append(icon('star', 20));
    root.append(place);
    return place;
  });
  container.append(root);
  let shown = 0;
  let blink = 0;
  let isOff = true;
  let isHidden = false;
  let phaseShown: Phase = 'clear';
  let isCalmShown = false;

  const flag = (node: HTMLElement, name: string, isOn: boolean): void => {
    if (isOn) node.dataset[name] = '';
    else delete node.dataset[name];
  };

  return {
    update({ deltaS, stars, phase, lostShare, isShown, isCalm }): void {
      const isNowOff = stars === 0 || !isShown;
      if (isNowOff !== isOff) {
        isOff = isNowOff;
        flag(root, 'isOff', isOff);
      }
      if (isCalm !== isCalmShown) {
        isCalmShown = isCalm;
        flag(root, 'isCalm', isCalm);
      }
      if (phase !== phaseShown) {
        phaseShown = phase;
        blink = 0;
        root.dataset['phase'] = phase;
      }
      // What was there stays on the plate while it slides away.
      if (stars !== shown && stars > 0) {
        places.forEach((place, index) => {
          flag(place, 'isOn', index < stars);
          flag(place, 'isNew', index >= shown && index < stars);
        });
        if (stars > shown) {
          delete root.dataset['isHit'];
          // Read back, or the browser sees no change and plays the jolt only once.
          void root.offsetWidth;
          root.dataset['isHit'] = '';
        }
        root.setAttribute('aria-label', `Wanted: ${String(stars)} of ${String(MOST_STARS)} stars`);
      }
      shown = stars;
      if (phase === 'searching') blink = nextBlink(blink, lostShare, deltaS);
      const isDark = phase === 'searching' && (isCalm || blink > 0.5);
      if (isDark !== isHidden) {
        isHidden = isDark;
        flag(root, 'isHidden', isDark);
      }
    },
    dispose(): void {
      root.remove();
    },
  };
}
