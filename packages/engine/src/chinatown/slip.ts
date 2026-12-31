/** The strip of paper out of a fortune cookie, held up to be read, and then it is gone. */

import { again } from '../gus/chalk-card.js';
import { addStyle, INK } from '../ui/paper.js';

const STYLE_ID = 'upstart-ct-slip';
const STYLE = `
.ct-slip{position:absolute;left:50%;top:33%;z-index:18;pointer-events:none;user-select:none;-webkit-user-select:none;box-sizing:border-box;width:min(430px,82vw);margin-left:max(-215px,-41vw);padding:15px 34px;background:#fdfaf0;color:#b3261d;border:1.5px solid ${INK};text-align:center;font:600 18px/1.35 ui-monospace,'SF Mono',Menlo,Consolas,monospace;transform:rotate(-1.6deg);box-shadow:4px 5px 0 rgba(36,26,22,.32)}
.ct-slip[hidden]{display:none}
.ct-slip::before,.ct-slip::after{content:'';position:absolute;top:50%;width:11px;height:11px;margin-top:-5.5px;border-radius:50%;border:2.5px solid #b3261d}
.ct-slip::before{left:10px}
.ct-slip::after{right:10px}
@media (prefers-reduced-motion:no-preference){.ct-slip[data-out]{animation:ct-slip .42s cubic-bezier(.2,1.3,.4,1)}}
@keyframes ct-slip{0%{transform:rotate(9deg) translateY(56px) scaleX(.12);opacity:0}100%{transform:rotate(-1.6deg);opacity:1}}
`;

export interface Slip {
  show(text: string): void;
  hide(): void;
  dispose(): void;
}

export function createSlip(container: HTMLElement): Slip {
  addStyle(STYLE_ID, STYLE);
  const node = document.createElement('div');
  node.className = 'ct-slip';
  node.setAttribute('role', 'status');
  node.hidden = true;
  container.append(node);
  return {
    show(text): void {
      node.textContent = text;
      node.hidden = false;
      again(node, 'out');
    },
    hide(): void {
      node.hidden = true;
    },
    dispose(): void {
      node.remove();
    },
  };
}
