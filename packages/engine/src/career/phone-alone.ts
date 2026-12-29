/**
 * Nobody to write to: what the phone shows in place of a list with nothing in it. The button that
 * asks somebody in stands with it, and belongs to the app it is in.
 */

import { el } from '../places/panel.js';
import { addStyle } from '../ui/paper.js';
import { FIELD, GO, SCREEN, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-alone-style';

const STYLE = `
.gpl{margin:auto;display:flex;flex-direction:column;align-items:center;gap:20px;padding:0 20px 22px;text-align:center}
.gpl>svg{display:block;width:228px;height:auto}
.gpl p{margin:0;font-size:17px;font-weight:600;color:${TEXT_SOFT}}
@media (max-height:640px){.gpl{gap:12px;padding-bottom:10px}.gpl>svg{width:170px}}
`;

/** Two phones, and a line going across from one to the other: somebody to write to. */
const ALONE = `<svg viewBox="0 0 228 132" aria-hidden="true" focusable="false"><path d="M66 56C92 18 138 16 160 50" fill="none" stroke="${TINT}" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 9"/><g transform="rotate(-8 42 78)"><rect x="17" y="34" width="50" height="90" rx="12" fill="#2b2f38"/><rect x="21" y="38" width="42" height="82" rx="8.5" fill="${SCREEN}"/><rect x="34" y="42" width="16" height="4.5" rx="2.25" fill="#2b2f38"/><rect x="26" y="56" width="22" height="10" rx="5" fill="${FIELD}"/><rect x="33" y="71" width="25" height="10" rx="5" fill="${TINT}"/><rect x="38" y="86" width="20" height="10" rx="5" fill="${TINT}"/></g><g transform="rotate(8 186 78)" fill="none" stroke="#a9b0bd" stroke-width="3" stroke-dasharray="7 6"><rect x="161" y="34" width="50" height="90" rx="12"/></g><g transform="translate(186 79)"><circle r="17" fill="${GO}"/><path d="M0-7.5V7.5M-7.5 0H7.5" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></g></svg>`;

export function nobodyHere(): HTMLElement {
  addStyle(STYLE_ID, STYLE);
  const box = el('div', 'gpl');
  box.innerHTML = ALONE;
  box.append(el('p', '', 'Nobody else is here yet'));
  return box;
}
