/**
 * Small badges at the edge of the screen for police who are near and out of the picture. Never
 * one for somebody who can be seen, and never more than three: it is a feeling, not a radar.
 */

import type { PerspectiveCamera } from 'three';

import { icon } from '../ui/icons.js';
import { addPaperStyle, addStyle, INK, PAPER } from '../ui/paper.js';
import { edgeHint } from '../world/beacon.js';
import type { PoliceMark } from './force.js';

export const POLICE_RED = '#d8402f';
export const POLICE_BLUE = '#2f6fe0';
const MOST = 3;
const WITHIN_M = 150;
/** Two this close together on the edge are one badge. */
const APART_PX = 40;
/** Clear of the stars and the card at the top, which the game's other arrow never meets. */
const TOP_PX = 74;

const STYLE = `
.up-cop{position:absolute;left:0;top:0;display:none;width:30px;height:30px;margin:-15px 0 0 -15px;pointer-events:none;z-index:4}
.up-cop b{position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;background:${INK};color:${PAPER};box-shadow:inset 0 0 0 2.5px ${POLICE_RED},0 0 0 1.5px rgba(247,240,223,.85)}
.up-cop[data-is-blue] b{box-shadow:inset 0 0 0 2.5px ${POLICE_BLUE},0 0 0 1.5px rgba(247,240,223,.85)}
.up-cop i{position:absolute;left:50%;top:50%;width:0;height:0;margin:-5px 0 0 -4px;border:5px solid transparent;border-right:0;border-left:8px solid ${PAPER}}
`;

export interface EdgeMarks {
  update(
    marks: readonly PoliceMark[],
    from: { readonly x: number; readonly z: number },
    camera: PerspectiveCamera,
    /** Which of the two lamps is on. */
    isBlue: boolean,
    isShown: boolean,
  ): void;
  dispose(): void;
}

export function createEdgeMarks(container: HTMLElement): EdgeMarks {
  addPaperStyle();
  addStyle('upstart-wanted-marks', STYLE);
  const badges = Array.from({ length: MOST }, () => {
    const root = document.createElement('div');
    root.className = 'up-cop';
    root.setAttribute('aria-hidden', 'true');
    const disc = document.createElement('b');
    const car = icon('car', 17);
    const person = icon('person', 17);
    disc.append(car, person);
    const tip = document.createElement('i');
    root.append(tip, disc);
    container.append(root);
    return { root, tip, car, person, x: 0, y: 0, isOn: false };
  });
  const near: { mark: PoliceMark; awayM: number }[] = [];

  return {
    update(marks, from, camera, isBlue, isShown): void {
      near.length = 0;
      if (isShown) {
        for (const mark of marks) {
          const awayM = Math.hypot(mark.x - from.x, mark.z - from.z);
          if (awayM < WITHIN_M) near.push({ mark, awayM });
        }
        near.sort((a, b) => a.awayM - b.awayM);
      }
      let used = 0;
      const { clientWidth, clientHeight } = container;
      for (const { mark, awayM } of near) {
        const badge = badges[used];
        if (badge === undefined) break;
        const at = { x: mark.x, y: mark.y + 1, z: mark.z };
        const hint = edgeHint(camera, at, clientWidth, clientHeight);
        if (hint === null) continue;
        const y = Math.max(TOP_PX, hint.y);
        const isTaken = badges.some(
          (other, index) => index < used && Math.hypot(other.x - hint.x, other.y - y) < APART_PX,
        );
        if (isTaken) continue;
        badge.x = hint.x;
        badge.y = y;
        // Nearer is bigger, down to three quarters at the far end.
        const size = 1.12 - 0.37 * (awayM / WITHIN_M);
        const { root, tip, car, person } = badge;
        root.style.transform = `translate(${hint.x.toFixed(0)}px,${y.toFixed(0)}px) scale(${size.toFixed(2)})`;
        tip.style.transform = `rotate(${hint.angleRad.toFixed(2)}rad) translateX(18px)`;
        car.style.display = mark.isCar ? '' : 'none';
        person.style.display = mark.isCar ? 'none' : '';
        if (isBlue === ((used & 1) === 0)) root.dataset['isBlue'] = '';
        else delete root.dataset['isBlue'];
        if (!badge.isOn) root.style.display = 'block';
        badge.isOn = true;
        used += 1;
      }
      for (const badge of badges.slice(used)) {
        if (!badge.isOn) continue;
        badge.isOn = false;
        badge.root.style.display = 'none';
      }
    },
    dispose(): void {
      for (const { root } of badges) root.remove();
    },
  };
}
