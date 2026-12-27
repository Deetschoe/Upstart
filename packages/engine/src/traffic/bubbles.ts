/** Speech over the roofs: a few labels that follow whoever is talking. */

import { Vector3, type PerspectiveCamera } from 'three';

import type { Car } from './driving.js';

const MOST = 3;
const WITHIN_M = 32;
const STACK_PX = 62;
const STYLE_ID = 'grandfun-traffic-style';
const STYLE = `
.gft-bubbles{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:5}
.gft-say{position:absolute;left:0;top:0;max-width:230px;padding:7px 12px;border-radius:14px;background:rgba(250,251,252,.96);color:#14181f;
font:600 14px/1.3 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;box-shadow:0 2px 10px rgba(8,11,18,.28);opacity:0;transition:opacity .16s;will-change:transform}
.gft-say[data-robot]{background:rgba(16,24,28,.94);color:#eafcf8;box-shadow:inset 0 0 0 1.5px #2fb7a3,0 2px 10px rgba(8,11,18,.28)}
.gft-say[data-on]{opacity:1}
.gft-say::after{content:'';position:absolute;left:50%;bottom:-5px;width:11px;height:11px;margin-left:-5px;background:inherit;transform:rotate(45deg);border-radius:2px}
.gft-say[data-robot]::after{box-shadow:1.5px 1.5px 0 #2fb7a3}
@media (prefers-reduced-motion:reduce){.gft-say{transition:none}}
`;

export interface Bubbles {
  /** False when it is too far away to be heard, or everybody is talking already. */
  say(car: Car, text: string, awayM: number): boolean;
  isTalking(car: Car): boolean;
  update(deltaS: number, camera: PerspectiveCamera): void;
  clear(): void;
  dispose(): void;
}

interface Slot {
  readonly node: HTMLElement;
  car: Car | null;
  leftS: number;
  /** On screen, so the next one can keep clear of it. */
  x: number;
  y: number;
}

/** Long enough to read, short enough not to follow anybody down the street. */
export function readingTimeS(text: string): number {
  return Math.min(5.5, 1.7 + text.length * 0.052);
}

export function createBubbles(container: HTMLElement): Bubbles {
  if (document.getElementById(STYLE_ID) === null) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.className = 'gft-bubbles';
  root.setAttribute('role', 'log');
  root.setAttribute('aria-label', 'What the traffic is saying');
  container.append(root);
  const slots: Slot[] = [];
  const at = new Vector3();
  let width = container.clientWidth;
  let height = container.clientHeight;
  const sized = new ResizeObserver(() => {
    width = container.clientWidth;
    height = container.clientHeight;
  });
  sized.observe(container);

  function hush(slot: Slot): void {
    slot.car = null;
    slot.node.removeAttribute('data-on');
  }

  return {
    isTalking: (car) => slots.some((slot) => slot.car === car),

    say(car, text, awayM): boolean {
      if (awayM > WITHIN_M) return false;
      let slot = slots.find((one) => one.car === car) ?? slots.find((one) => one.car === null);
      if (slot === undefined && slots.length < MOST) {
        const node = document.createElement('div');
        node.className = 'gft-say';
        root.append(node);
        slot = { node, car: null, leftS: 0, x: 0, y: 0 };
        slots.push(slot);
      }
      if (slot === undefined) return false;
      slot.car = car;
      slot.leftS = readingTimeS(text);
      slot.node.textContent = text;
      slot.node.toggleAttribute('data-robot', car.kind === 'waymore');
      return true;
    },

    update(deltaS, camera): void {
      for (const slot of slots) {
        const { car, node } = slot;
        if (car === null) continue;
        slot.leftS -= deltaS;
        if (slot.leftS <= 0) {
          hush(slot);
          continue;
        }
        at.set(car.x, car.y + car.spec.heightM + (car.kind === 'waymore' ? 0.75 : 0.4), car.z);
        const away = at.distanceTo(camera.position);
        at.project(camera);
        const isShown = at.z < 1 && Math.abs(at.x) < 1 && at.y > -1 && away < WITHIN_M * 1.6;
        node.toggleAttribute('data-on', isShown);
        if (!isShown) continue;
        // Close to the edge it stays readable instead of leaving with the car.
        const x = Math.min(width - 125, Math.max(125, ((at.x + 1) / 2) * width));
        let y = Math.max(70, ((1 - at.y) / 2) * height);
        // Cars in a queue line up behind each other. What they say goes one over the other.
        for (const other of slots) {
          if (other === slot) break;
          if (other.car === null || Math.abs(other.x - x) > 220) continue;
          if (Math.abs(other.y - y) < STACK_PX) y = other.y - STACK_PX;
        }
        slot.x = x;
        slot.y = y;
        node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      }
    },

    clear(): void {
      slots.forEach(hush);
    },

    dispose(): void {
      sized.disconnect();
      root.remove();
    },
  };
}
