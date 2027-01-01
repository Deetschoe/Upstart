/** The boarding pass, held up to be read. It lies beside the player and never stops the game. */

import type { WorldHost } from '../runtime/world-layer.js';
import { INK, INK_SOFT, PAPER } from '../ui/paper.js';

import { clockOf, departureOf, type Flight } from './flights.js';
import { postcard } from './postcards.js';
import { terminalOf } from './terminals.js';

const STYLE_ID = 'upstart-pass-style';
const STYLE = `
.upbp{position:absolute;right:20px;bottom:24px;z-index:16;width:372px;max-width:calc(100% - 24px);border-radius:14px;overflow:hidden;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};font:600 13px/1.3 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;pointer-events:none;font-variant-numeric:tabular-nums}
.upbp-top{display:flex;justify-content:space-between;align-items:center;padding:8px 14px;color:#fff;font-weight:700;font-size:14px}
.upbp-main{position:relative;display:flex;align-items:center;gap:12px;padding:12px 14px 10px}
.upbp-main b{font-size:34px;line-height:1;font-weight:800;letter-spacing:-.02em}
.upbp-main small{display:block;margin-top:3px;font-size:12.5px;font-weight:600;color:${INK_SOFT}}
.upbp-main i{flex:1;height:0;border-top:2px dashed #b9bcc3;position:relative}
.upbp-main i svg{position:absolute;left:50%;top:-11px;margin-left:-14px;width:28px;height:20px;background:${PAPER};padding:0 3px}
.upbp-art{width:84px;height:56px;border-radius:8px;overflow:hidden;flex:none}
.upbp-art svg{width:100%;height:100%;display:block}
.upbp-row{display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:10px;padding:0 14px 10px}
.upbp-row span{display:block;font-size:12px;color:${INK_SOFT}}
.upbp-row b{font-size:19px;font-weight:800}
.upbp-bars{height:26px;margin:0 14px 12px}
.upbp-bars svg{width:100%;height:100%;display:block}
.upbp[data-blank]{background:${PAPER}}
.upbp[data-blank] .upbp-top{background:${INK_SOFT}}
.upbp-need{display:flex;align-items:center;gap:14px;padding:14px;font-size:15px;font-weight:650}
.upbp-need svg{width:58px;height:40px;flex:none}
@media (max-width:900px){.upbp{bottom:132px}}
@media (max-height:560px){.upbp-bars{display:none}}
[data-touch] .upbp{left:0;right:0;bottom:84px;margin:0 auto}
@media (max-height:560px){[data-touch] .upbp{width:290px;right:90px}[data-touch] .upbp-art{display:none}[data-touch] .upbp-row b{font-size:17px;white-space:nowrap}}
@media (orientation:portrait){[data-touch] .upbp{bottom:300px}}
@media (prefers-reduced-motion:no-preference){.upbp{animation:upbp-in .22s ease-out}}
@keyframes upbp-in{from{opacity:0;transform:translateY(16px)}}
`;
const PLANE =
  '<svg viewBox="0 0 28 20" aria-hidden="true"><path d="M3 11.500l2.200-1L7 12h5L8 3h2.600L17 12h5.500c2 0 3.500.7 3.500 1.500S24.500 15 22.500 15H6z" fill="#1c2333"/></svg>';

/** Long enough to read, and not long enough to be in the way. */
const SHOWN_S = 7;

export const hexOf = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

function bars(code: string): string {
  let path = '';
  let x = 0;
  for (let n = 0; x < 340; n += 1) {
    const wide = 1 + ((code.charCodeAt(n % code.length) * (n + 3)) % 4);
    if (n % 2 === 0) path += `M${String(x)} 0h${String(wide)}v26h-${String(wide)}z`;
    x += wide + 1;
  }
  return `<svg viewBox="0 0 340 26" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" fill="#1c2333"/></svg>`;
}

export interface PassCard {
  /** Holds it up. Without a flight it is the outline of one, which is what is missing. */
  show(flight: Flight | null): void;
  readonly isUp: boolean;
  update(deltaS: number): void;
  hide(): void;
}

export function createPassCard(host: WorldHost, skyMs: () => number): PassCard {
  let card: HTMLElement | null = null;
  let leftS = 0;

  function hide(): void {
    card?.remove();
    card = null;
  }

  function face(flight: Flight): string {
    const { airline, to, gate } = flight;
    const at = clockOf(departureOf(flight, skyMs(), true).atMin);
    return (
      `<div class="upbp-top" style="background:${hexOf(airline.main)}"><span>${airline.name}</span><span>${flight.code}</span></div>` +
      `<div class="upbp-main"><div><b>SFO</b><small>San Francisco</small></div><i>${PLANE}</i><div><b>${to.code}</b><small>${to.name}</small></div><div class="upbp-art">${postcard(to.id, 'pass')}</div></div>` +
      `<div class="upbp-row"><div><span>Terminal</span><b>${flight.terminal.startsWith('intl') ? 'Intl ' : ''}${terminalOf(flight.terminal).short}</b></div><div><span>Gate</span><b>${gate}</b></div><div><span>Leaves</span><b>${at}</b></div></div>` +
      `<div class="upbp-bars">${bars(flight.code)}</div>`
    );
  }

  return {
    get isUp() {
      return card !== null;
    },
    show(flight) {
      hide();
      if (document.getElementById(STYLE_ID) === null) {
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = STYLE;
        document.head.append(style);
      }
      card = document.createElement('div');
      card.className = 'upbp';
      card.setAttribute('role', 'status');
      if (flight === null) card.dataset['blank'] = '';
      card.innerHTML =
        flight === null
          ? '<div class="upbp-top"><span>Boarding pass needed</span></div>' +
            '<div class="upbp-need"><svg viewBox="0 0 58 40" aria-hidden="true"><path d="M3 5h52v9a6 6 0 0 0 0 12v9H3v-9a6 6 0 0 0 0-12z" fill="none" stroke="#5d6472" stroke-width="2.400" stroke-dasharray="5 4"/></svg><span>Buy a ticket at a machine by the doors, or at the desks.</span></div>'
          : face(flight);
      host.container.append(card);
      leftS = SHOWN_S;
    },
    update(deltaS) {
      if (card === null) return;
      leftS -= deltaS;
      if (leftS <= 0) hide();
    },
    hide,
  };
}
