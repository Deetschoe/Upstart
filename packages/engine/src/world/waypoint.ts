/**
 * The place the player picked on the map: a teal beam over it, and an arrow at the edge of the
 * screen with how far it is while it is out of sight. It goes when he gets there.
 */

import type { PerspectiveCamera } from 'three';

import type { SceneBudget } from '../render/scene-budget.js';
import { WAYPOINT_COLOUR, type MapPin } from '../ui/map-pins.js';
import { createBeacon, edgeHint } from './beacon.js';

/** This near, he can see the door for himself. A park or a tower says for itself how near. */
const ARRIVED_M = 7;
const TEAL = [0.15, 0.85, 0.78] as const;

export interface WaypointFrame {
  /** The pins of the world the player is in. A waypoint in the other one is forgotten. */
  readonly pins: readonly MapPin[];
  readonly x: number;
  readonly z: number;
  readonly groundY: (x: number, z: number) => number;
  readonly camera: PerspectiveCamera;
  /** Where to point while the player has picked nothing: the career's next step. */
  readonly otherwise?: { readonly x: number; readonly z: number } | null;
  /** Under a roof, behind a menu, or while the story is pointing somewhere itself. */
  readonly quiet: boolean;
}

export interface Waypoint {
  readonly at: MapPin | null;
  /** Goes to a pin, or stops going there if it is already the one. */
  toggle(pin: MapPin): void;
  /** Nowhere to go to any more: the player is there, or in another world. */
  clear(): void;
  update(frame: WaypointFrame): void;
  dispose(): void;
}

/** `120 m`, `1.4 km`: whole tens, because a flicker of digits is not information. */
export function formatAway(metres: number): string {
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  return `${String(Math.max(10, Math.round(metres / 10) * 10))} m`;
}

export function createWaypoint(budget: SceneBudget, container: HTMLElement): Waypoint {
  const beam = createBeacon(budget, { id: 'waypoint-beacon', colour: TEAL });
  const root = document.createElement('div');
  root.style.cssText = `position:absolute;left:0;top:0;display:none;flex-direction:column;align-items:center;gap:3px;width:80px;margin:-20px 0 0 -40px;pointer-events:none;color:#e8edf7;font:650 12px/1.2 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-shadow:0 1px 3px #0a0e16`;
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:rgba(10,14,22,.78);box-shadow:inset 0 0 0 2px ${WAYPOINT_COLOUR}"><svg width="18" height="18" viewBox="0 0 18 18"><path d="M3 9h10M9 4l5 5-5 5" fill="none" stroke="${WAYPOINT_COLOUR}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  const away = document.createElement('div');
  root.append(away);
  container.append(root);
  let at: MapPin | null = null;

  return {
    get at(): MapPin | null {
      return at;
    },
    toggle(pin): void {
      at = at?.id === pin.id ? null : pin;
    },
    clear(): void {
      at = null;
    },
    update({ pins, x, z, groundY, camera, quiet, otherwise = null }): void {
      if (at !== null) {
        const { id } = at;
        const now = pins.find((pin) => pin.id === id);
        // A friend walks on while somebody is on the way to them.
        if (now?.kind === 'friend') at = now;
        const nearM = at.nearM ?? ARRIVED_M;
        const arrived = [at, at.stand ?? at].some(
          (there) => Math.hypot(there.x - x, there.z - z) < nearM,
        );
        // A bare spot is on nobody's list. It is there for as long as somebody wants to go to it.
        const isGone = at.kind !== 'spot' && now === undefined;
        if (arrived || isGone) at = null;
      }
      const goal = at ?? otherwise;
      if (goal === null || quiet) {
        beam.update(null, 0, camera);
        root.style.display = 'none';
        return;
      }
      const y = groundY(goal.x, goal.z);
      beam.update(goal, y, camera);
      const { clientWidth, clientHeight } = container;
      const hint = edgeHint(camera, { x: goal.x, y: y + 2, z: goal.z }, clientWidth, clientHeight);
      root.style.display = hint === null ? 'none' : 'flex';
      if (hint === null) return;
      root.style.transform = `translate(${hint.x.toFixed(0)}px,${hint.y.toFixed(0)}px)`;
      const arrow = root.querySelector('svg');
      if (arrow !== null) arrow.style.transform = `rotate(${hint.angleRad.toFixed(2)}rad)`;
      const text = formatAway(Math.hypot(goal.x - x, goal.z - z));
      if (away.textContent !== text) away.textContent = text;
    },
    dispose(): void {
      beam.dispose();
      root.remove();
    },
  };
}
