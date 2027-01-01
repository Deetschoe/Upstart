/** The end of the jet bridge: black, three lines, and the only way is back. */

import type { WorldHost } from '../runtime/world-layer.js';
import { pointerHolder, releasePointer } from '../input/pointer-lock.js';
import { createMenuPad } from '../ui/menu-pad.js';

const STYLE_ID = 'upstart-escape-style';
const STYLE = `
.gfe{position:absolute;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;background:#000;color:#f4f1e8;text-align:center;font:500 16px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;opacity:0;transition:opacity 1.3s ease;user-select:none;-webkit-user-select:none}
.gfe[data-dark]{opacity:1}
.gfe[data-lift]{opacity:0;transition-duration:.9s;pointer-events:none}
.gfe>*{opacity:0;margin:0;transition:opacity 1.1s ease}
.gfe>[data-on]{opacity:1}
.gfe h1{max-width:20em;font-size:clamp(24px,3.4vw,42px);line-height:1.2;font-weight:700;letter-spacing:-.015em;text-wrap:balance}
.gfe p{font-size:clamp(17px,1.9vw,24px);color:rgba(244,241,232,.82)}
.gfe button{margin-top:34px;padding:14px 38px;border:0;border-radius:12px;background:#f4f1e8;color:#101318;font:700 19px/1.2 inherit;font-family:inherit;cursor:pointer;visibility:hidden}
.gfe button[data-on]{visibility:visible}
.gfe button:focus{outline:3px solid #7fb7ff;outline-offset:4px}
.gfe small{font-size:14px;color:rgba(244,241,232,.66)}
`;

/** When each comes up, in seconds from the aircraft door. The second waits to be read. */
const COMES_S = Object.freeze({ first: 1.5, second: 4.3, button: 6.4 });

export interface Escape {
  /** Lets the picture back in, once there is somewhere to look at. */
  lift(): void;
  dispose(): void;
}

export function openEscape(host: WorldHost, goHome: () => void): Escape {
  if (document.getElementById(STYLE_ID) === null) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.className = 'gfe';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'You have escaped San Francisco');
  const first = document.createElement('h1');
  first.textContent = 'Congratulations, you’ve managed to escape San Francisco.';
  const second = document.createElement('p');
  second.textContent = 'That’s actually been the goal all along.';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Go home';
  const soon = document.createElement('small');
  soon.textContent = 'Actual locations coming soon';
  root.append(first, second, button, soon);
  host.container.append(root);
  const captured = pointerHolder();
  releasePointer();
  // Asked for once, so that the transition has a beginning.
  void root.offsetWidth;
  root.dataset['dark'] = '';

  const pad = createMenuPad({
    root,
    onFeedback: () => {
      host.haptics.play('menuConfirm');
    },
  });
  const show = (what: HTMLElement): void => {
    what.dataset['on'] = '';
  };
  const timers = [
    setTimeout(() => {
      show(first);
      host.haptics.play('objectiveDone');
    }, COMES_S.first * 1000),
    setTimeout(() => {
      show(second);
    }, COMES_S.second * 1000),
    setTimeout(() => {
      show(button);
      show(soon);
      pad.focus(button);
    }, COMES_S.button * 1000),
  ];
  let isLeaving = false;
  button.addEventListener('click', () => {
    if (isLeaving) return;
    isLeaving = true;
    for (const line of [first, second, button, soon]) delete line.dataset['on'];
    if (captured instanceof HTMLElement && captured.isConnected) captured.click();
    goHome();
  });

  function dispose(): void {
    timers.forEach(clearTimeout);
    pad.dispose();
    root.remove();
  }
  return {
    lift() {
      timers.forEach(clearTimeout);
      pad.dispose();
      root.dataset['lift'] = '';
      setTimeout(() => {
        root.remove();
      }, 1000);
    },
    dispose,
  };
}
