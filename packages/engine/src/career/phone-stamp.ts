/** A postmark with the name of a place on it, for a picture that has the place in it. */

import { el } from '../places/panel.js';
import { icon } from '../ui/icons.js';
import { BRIDGE, PAPER, addStyle } from '../ui/paper.js';

const STYLE_ID = 'upstart-phone-stamp-style';
const STYLE = `
.gpz{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:12px;border-radius:50%;transform:rotate(-13deg);background:rgba(247,240,223,.9);box-shadow:0 0 0 3px ${PAPER},inset 0 0 0 3px ${BRIDGE},inset 0 0 0 6px ${PAPER},inset 0 0 0 7.5px ${BRIDGE};color:${BRIDGE};text-align:center;font-size:14px;font-weight:850;line-height:1.05;pointer-events:none}
.gpz .up-icon{line-height:0}
`;

export function addStampStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function stampOf(name: string): HTMLElement {
  const stamp = el('div', 'gpz');
  stamp.append(icon('tower', 30), el('span', '', name));
  return stamp;
}
