/** What a chilli does to the edges of what you see. Fades by itself; milk is quicker. */

import { addStyle } from '../ui/paper.js';

const STYLE_ID = 'upstart-ct-heat';
const STYLE = `
.ct-heat{position:absolute;inset:0;z-index:16;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 38%,rgba(255,84,20,.5) 74%,rgba(190,16,8,.92))}
.ct-heat[data-cool]{background:radial-gradient(ellipse at center,transparent 46%,rgba(214,240,255,.85))}
`;

export interface Heat {
  /** @param much From 0 to 1. */
  show(much: number, isCool: boolean): void;
  dispose(): void;
}

export function createHeat(container: HTMLElement): Heat {
  addStyle(STYLE_ID, STYLE);
  const node = document.createElement('div');
  node.className = 'ct-heat';
  node.setAttribute('aria-hidden', 'true');
  container.append(node);
  let shown = 0;
  return {
    show(much, isCool): void {
      if (node.hasAttribute('data-cool') !== isCool) node.toggleAttribute('data-cool', isCool);
      if (Math.abs(much - shown) < 0.01 && (much > 0 || shown === 0)) return;
      shown = much;
      node.style.opacity = much.toFixed(2);
    },
    dispose: () => {
      node.remove();
    },
  };
}
