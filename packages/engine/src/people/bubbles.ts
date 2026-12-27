/** Short lines over people's heads. A handful of elements, moved about and never added to. */

import { Vector3, type PerspectiveCamera } from 'three';

const POOL = 5;
const FADE_S = 0.18;
/** Read at about three words a second, and nobody reads instantly. */
const BASE_S = 1.3;
const PER_LETTER_S = 0.055;
const FAR_M = 34;

const STYLE = `
.gfb{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3}
.gfb-one{position:absolute;left:0;top:0;max-width:230px;width:max-content;padding:6px 11px 7px;border-radius:12px;color:#0d1119;background:rgba(245,248,253,0.95);box-shadow:0 2px 10px rgba(0,0,0,0.25);font:600 14px/1.35 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;will-change:transform,opacity;opacity:0}
.gfb-one::after{content:'';position:absolute;left:50%;bottom:-6px;width:12px;height:12px;margin-left:-6px;background:inherit;transform:rotate(45deg);border-radius:0 0 3px 0;z-index:-1}
.gfb-one[data-loud]{background:#ffd48a}
`;

/** Something with a head to hang a line over. */
export interface Mouth {
  /** Whether there is a head there to be seen. A line over nobody is worse than no line. */
  readonly visible: boolean;
  /** World position of just above the head. Read every frame while the line is up. */
  headAt(out: Vector3): void;
}

export interface Bubbles {
  /** Replaces whatever the same person was saying. `loud` is for being run over. */
  say(who: Mouth, text: string, loud?: boolean): void;
  isTalking(who: Mouth): boolean;
  hush(who: Mouth): void;
  update(deltaS: number, camera: PerspectiveCamera, width: number, height: number): void;
  clear(): void;
  dispose(): void;
}

export function lineSeconds(text: string): number {
  return BASE_S + text.length * PER_LETTER_S;
}

export function createBubbles(container: HTMLElement): Bubbles {
  const style = document.createElement('style');
  style.textContent = STYLE;
  const layer = document.createElement('div');
  layer.className = 'gfb';
  layer.setAttribute('role', 'log');
  layer.setAttribute('aria-label', 'Said nearby');
  container.append(style, layer);
  const pool = Array.from({ length: POOL }, () => {
    const element = document.createElement('div');
    element.className = 'gfb-one';
    layer.append(element);
    return { element, who: null as Mouth | null, age: 0, lasts: 0 };
  });
  const at = new Vector3();

  const drop = (one: (typeof pool)[number]): void => {
    if (one.who === null) return;
    one.who = null;
    one.element.style.opacity = '0';
    one.element.textContent = '';
  };

  return {
    say(who, text, loud = false) {
      let one = pool.find((each) => each.who === who) ?? pool.find((each) => each.who === null);
      // Full: whoever has been talking longest has been heard.
      one ??= pool.reduce((oldest, each) => (each.age > oldest.age ? each : oldest));
      one.who = who;
      one.age = 0;
      one.lasts = lineSeconds(text);
      one.element.textContent = text;
      one.element.toggleAttribute('data-loud', loud);
    },
    isTalking: (who) => pool.some((one) => one.who === who),
    hush(who) {
      for (const one of pool) if (one.who === who) drop(one);
    },
    update(deltaS, camera, width, height) {
      for (const one of pool) {
        if (one.who === null) continue;
        one.age += deltaS;
        if (one.age >= one.lasts) {
          drop(one);
          continue;
        }
        one.who.headAt(at);
        const distance = at.distanceTo(camera.position);
        at.project(camera);
        const seen =
          one.who.visible &&
          at.z < 1 &&
          Math.abs(at.x) < 1.15 &&
          Math.abs(at.y) < 1.3 &&
          distance < FAR_M;
        if (!seen) {
          one.element.style.opacity = '0';
          continue;
        }
        const shown = Math.min(1, one.age / FADE_S, (one.lasts - one.age) / FADE_S);
        const x = ((at.x + 1) / 2) * width;
        const y = ((1 - at.y) / 2) * height;
        const size = Math.max(0.72, Math.min(1, 9 / distance));
        one.element.style.opacity = shown.toFixed(2);
        one.element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,calc(-100% - 8px)) scale(${size.toFixed(3)})`;
      }
    },
    clear() {
      pool.forEach(drop);
    },
    dispose() {
      layer.remove();
      style.remove();
    },
  };
}
