/**
 * The sign over the place somebody is going to, on the picture itself, houses or no houses.
 *
 * The beam stands in the street and is behind whatever is in front of it, which in a city is
 * nearly always something. This is not: it is drawn over everything, pale while the place is out
 * of sight, and gone by the time the beam and its ring are there to walk into.
 */

import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';

import { iconMarkup, type IconName } from '../ui/icons.js';
import { addStyle, INK, PAPER } from '../ui/paper.js';

export interface MarkerTarget {
  readonly icon: IconName;
  readonly colour: string;
  readonly ink?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface TargetMarker {
  /** `null` takes it away. `isHidden` is whether something stands in front of the place. */
  update(target: MarkerTarget | null, camera: PerspectiveCamera, isHidden: boolean): void;
  dispose(): void;
}

/** The sign is over people's heads, and under the first cornice. */
const OVER_M = 4.2;
/** From here in, the beam is what is seen, and at the end of it the sign is gone. */
const FADE_FROM_M = 58;
const FADE_TO_M = 26;
const PALE = 0.62;
/** Clear of the compass above and of the bag below. */
const TOP_PX = 112;
const BOTTOM_PX = 150;
const SIDE_PX = 22;

const STYLE = `
.upt{position:absolute;left:0;top:0;width:32px;height:40px;margin:-40px 0 0 -16px;pointer-events:none;will-change:transform}
.upt[hidden]{display:none}
.upt-disc{position:relative;display:grid;place-items:center;width:32px;height:32px;border-radius:10px;box-shadow:0 0 0 1.8px ${PAPER},0 0 0 3.2px ${INK};transition:opacity .25s}
.upt-disc::after{content:'';position:absolute;left:50%;bottom:-9px;margin-left:-6px;border:6px solid transparent;border-top-color:${INK};border-bottom:0}
`;

/** How strongly the sign is drawn from so far away. */
export function markerOpacity(awayM: number): number {
  return Math.min(1, Math.max(0, (awayM - FADE_TO_M) / (FADE_FROM_M - FADE_TO_M)));
}

const spot = new Vector3();

export function createTargetMarker(container: HTMLElement): TargetMarker {
  addStyle('upstart-target-style', STYLE);
  const root = document.createElement('div');
  root.className = 'upt';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
  const disc = document.createElement('div');
  disc.className = 'upt-disc';
  root.append(disc);
  container.append(root);
  let icon = '';
  let paint = '';
  let moved = '';
  let shade = '';
  let isShown = false;

  function show(isWanted: boolean): void {
    if (isShown !== isWanted) root.hidden = !(isShown = isWanted);
  }

  return {
    update(target, camera, isHidden): void {
      if (target === null) {
        show(false);
        return;
      }
      const awayM = Math.hypot(target.x - camera.position.x, target.z - camera.position.z);
      const strength = markerOpacity(awayM);
      spot.set(target.x, target.y + OVER_M, target.z).project(camera);
      const isAhead = spot.z > -1 && spot.z < 1 && Math.abs(spot.x) < 1;
      if (strength === 0 || !isAhead) {
        show(false);
        return;
      }
      const { clientWidth: wide, clientHeight: high } = container;
      const px = Math.min(wide - SIDE_PX, Math.max(SIDE_PX, ((spot.x + 1) / 2) * wide));
      const py = Math.min(high - BOTTOM_PX, Math.max(TOP_PX, ((1 - spot.y) / 2) * high));
      show(true);
      if (icon !== target.icon) disc.innerHTML = iconMarkup((icon = target.icon) as IconName, 20);
      const colours = `${target.colour} ${target.ink ?? PAPER}`;
      if (paint !== colours) {
        paint = colours;
        disc.style.background = target.colour;
        disc.style.color = target.ink ?? PAPER;
      }
      const at = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
      if (moved !== at) root.style.transform = moved = at;
      const opacity = (strength * (isHidden ? PALE : 1)).toFixed(2);
      if (shade !== opacity) disc.style.opacity = shade = opacity;
    },
    dispose(): void {
      root.remove();
    },
  };
}
