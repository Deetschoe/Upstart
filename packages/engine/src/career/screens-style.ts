/** How the career's screens look. They sit on the frame every panel over the game shares. */

import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  DAY_SKY,
  HAIR,
  INK,
  INK_SOFT,
  inkVeil,
  MIST,
  NIGHT_SKY,
  ON_STREET_BAD,
  ON_STREET_GOOD,
  ON_STREET_SHADOW,
  PAPER,
  PAPER_SHADE,
  PARK,
  PLATE,
} from '../ui/paper.js';

const STYLE_ID = 'upstart-career-style';

const STYLE = `
.gfc{align-items:center;justify-content:center}
.gfc [hidden]{display:none}
.gfc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

.gfc-side{justify-content:flex-end}
.gfc.gfp :focus-visible,.gfc.gfp[data-menu-device=pad] :focus,.gfc.gfp[data-menu-device=keyboard] :focus{outline:3px solid ${BRIDGE};outline-offset:2px}
.gfc-phone{position:relative;display:flex;flex-direction:column;width:min(372px,100%);height:min(700px,100%);border-radius:34px;background:${PAPER};color:${INK};border:9px solid ${INK};box-shadow:0 0 0 1.5px ${PAPER};overflow:hidden}
.gfc-top{display:flex;align-items:center;gap:10px;margin:0 16px;padding:15px 0 12px;border-bottom:1.5px dashed rgba(23,35,58,.38)}
.gfc-top>div{flex:1;min-width:0}
.gfc-top h2{font-size:25px;font-weight:800;letter-spacing:-.02em}
.gfc-top p{font-size:19px;font-weight:750;color:${PARK};font-variant-numeric:tabular-nums}
.gfp .gfc-close{flex:none;width:40px;height:40px;border-radius:50%;background:${PAPER_SHADE};display:grid;place-items:center}
.gfp .gfc-close:hover{background:${INK};color:${PAPER}}
.gfc-close svg,.gfc-tab svg{display:block}
.gfc-rows{flex:1;min-height:0;overflow-y:auto;padding:4px 9px 14px;display:flex;flex-direction:column;scrollbar-width:thin;scrollbar-color:rgba(23,35,58,.35) transparent}
.gfc-empty{margin:auto;color:rgba(23,35,58,.22)}
.gfc-row{flex:none;border-radius:7px}
.gfc-row+.gfc-row{border-top:1.5px dashed rgba(23,35,58,.2)}
.gfp .gfc-line{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:4px 12px;width:100%;min-height:52px;padding:9px 9px;border-radius:7px;background:none;scroll-margin:12px}
.gfp button.gfc-line:hover,.gfp .gfc-line[aria-expanded=true]{background:${PAPER_SHADE}}
.gfc-line b{grid-column:2;font-size:16px;line-height:1.25;font-weight:700;overflow-wrap:anywhere}
.gfc-line em{grid-column:3;font-style:normal;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfc-line .gfc-off{font-size:13px;font-weight:600;color:${INK_SOFT}}
.gfc-line .gfc-more{grid-column:2/4;font-size:14.5px;line-height:1.4;color:${INK_SOFT};overflow-wrap:anywhere;white-space:pre-line}
.gfc-line[aria-expanded=true] .gfc-more{color:${INK}}
.gfc-line .gfc-sr{grid-area:auto}
.gfc-row[data-unread] b::before{content:'';display:inline-block;width:10px;height:10px;margin-right:8px;border-radius:50%;background:${BRIDGE}}
.gfc-progress{display:flex;gap:4px;grid-column:3}
.gfc-progress i{display:block;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 1.5px ${INK}}
.gfc-progress i[data-on=true]{background:${PARK};box-shadow:none}
.gfc-line em:not(.gfc-sr)~.gfc-progress{grid-column:2/4}
.gfc-progress[data-whole]{width:64px;height:9px;border-radius:2px;background:rgba(23,35,58,.16);box-shadow:inset 0 0 0 1px rgba(23,35,58,.45);overflow:hidden}
.gfc-line em:not(.gfc-sr)~.gfc-progress[data-whole]{width:100%}
.gfc-progress[data-whole] i{width:100%;height:100%;border-radius:0;box-shadow:none;background:${PARK};transform-origin:left}
.gfc-does{display:flex;flex-direction:column;gap:8px;padding:9px 9px 14px}
.gfp .gfc-do{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 8px;min-height:44px;padding:9px 16px;border-radius:7px;background:${PAPER};box-shadow:inset 0 0 0 1.5px ${INK};color:${INK};font-weight:700;font-size:15px;text-align:center}
.gfp .gfc-do:hover:not([aria-disabled=true]){background:${PAPER_SHADE}}
.gfp .gfc-do[data-main]{background:${PARK};color:${PAPER};box-shadow:none}
.gfp .gfc-do[data-main]:hover{background:#17573a}
.gfp .gfc-do[aria-disabled=true]{background:none;box-shadow:inset 0 0 0 1.5px rgba(23,35,58,.35);color:${INK_SOFT};cursor:default}
.gfc-do small{flex-basis:100%;font-size:13px;font-weight:550}
.gfp .gfc-do[data-pictured]{flex-wrap:nowrap;justify-content:flex-start;gap:12px;min-height:48px}
.gfc-do[data-pictured] .up-icon,.gfc-fact .up-icon{flex:none;display:block;line-height:0}
.gfc-do[data-pictured] b{font-size:16px}
.gfc-marks{margin-left:auto;display:flex;align-items:center;gap:14px;font-size:14px;font-variant-numeric:tabular-nums}
.gfc-mark{display:flex;align-items:center;gap:4px;white-space:nowrap}
.gfc-way-up,.gfc-way-down{display:block;line-height:0}
.gfc-way-down{transform:rotate(180deg)}
.gfc-page .gfc-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 18px;padding:2px 0 8px}
.gfc-page .gfc-fact{position:relative;color:${INK};font-variant-numeric:tabular-nums}
.gfc-fact .gfc-progress{flex:1;min-width:0}
.gfc-dock{display:flex;align-items:center;gap:4px;padding:7px 10px 9px;border-top:1.5px solid ${INK};background:${PAPER_SHADE}}
.gfc-tabs{flex:1;display:flex}
.gfp .gfc-tab{position:relative;flex:1;min-width:0;height:44px;display:grid;place-items:center;border-radius:7px;background:none;color:${INK_SOFT}}
.gfp .gfc-tab:hover{color:${INK}}
.gfp .gfc-tab[aria-selected=true]{color:${PAPER};background:${INK}}
.gfc-badge{position:absolute;top:-1px;left:calc(50% + 5px);min-width:18px;padding:0 5px;border-radius:9px;background:${BRIDGE};color:${PAPER};font-size:12px;font-weight:750;line-height:18px;text-align:center}

.gfc-dim{background:${MIST}}
.gfp .gfc-paper{${PLATE}}
.gfc-paper .gfp-muted,.gfc-paper .gfp-ware span{color:${INK_SOFT}}
.gfp .gfc-paper .gfp-ware{background:none;border-radius:7px}
.gfp .gfc-paper .gfp-ware:hover{background:${PAPER_SHADE}}
.gfc-paper .gfp-ware b{font-size:16px;font-weight:700}
.gfc-paper .gfp-status[data-tone=bad]{color:${BRIDGE}}
.gfc-page{width:min(460px,100%);padding:24px 26px 22px;gap:12px;overflow-y:auto}
.gfc-page h2{font-size:27px;font-weight:800;letter-spacing:-.02em}
.gfc-page>div{display:flex;flex-direction:column;gap:8px;font-size:16.5px}
.gfc-page>.gfc-does{padding:6px 0 0;font-size:15px}
.gfc-page blockquote{margin:0;padding:10px 0 10px 14px;border-left:4px solid ${BRIDGE};font-size:16.5px;font-weight:600}
.gfc-page ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.gfc-page li{display:flex;align-items:center;gap:8px;font-weight:700;color:${PARK}}
.gfc-page .gfp-big{display:flex;align-items:center;gap:9px;color:${PARK}}

.gfc-queue{flex:1;min-height:0;display:grid;grid-template-columns:232px minmax(0,1fr)}
.gfc-line-up{padding:14px 12px;background:${inkVeil(0.05)};display:flex;flex-direction:column;gap:8px;overflow-y:auto}
.gfp .gfc-who{flex:none;min-height:62px;padding:9px 12px 10px;border-radius:11px;background:${PAPER}}
.gfp .gfc-who:hover{background:#fff}
.gfp .gfc-who[aria-current=true]{background:#fff;box-shadow:0 0 0 1.5px ${INK}}
.gfc-who b{display:block;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfc-who small{display:block;font-size:13px;color:${INK_SOFT}}
.gfc-mood{display:block;height:6px;margin-top:6px;border-radius:3px;background:${inkVeil(0.14)};overflow:hidden}
.gfc-mood i{display:block;height:100%;border-radius:3px;background:${PARK};transform-origin:left}
[data-mood=restless] .gfc-mood i{background:#d98a22}
[data-mood=leaving] .gfc-mood i{background:${BRIDGE}}
[data-mood=leaving] small{color:${BRIDGE}}
.gfc-coming{display:flex;align-items:center;gap:6px;margin-top:auto;font-size:13px;color:${INK_SOFT}}
.gfc-talk{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;padding:20px 24px 16px;overflow-y:auto}
.gfc-bubble{max-width:88%;align-self:flex-start;padding:13px 17px;border-radius:18px 18px 18px 5px;background:${PAPER};box-shadow:0 0 0 1px ${HAIR};font-size:19px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
.gfc-bubble[data-mine]{align-self:flex-end;border-radius:18px 18px 5px 18px;background:#2c5f9e;color:#fff;font-size:16px}
.gfc-bubble[data-tone=wrong]{background:#f3d3c8}
.gfc-bubble[data-tone=best]{background:#cfe6d0}
.gfc-answers{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.gfp .gfc-answer{display:flex;align-items:center;gap:8px;min-height:46px;padding:10px 14px;border-radius:11px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};font-size:15.5px;font-weight:600}
.gfp .gfc-answer:hover:not([aria-disabled=true]){background:${INK};color:${PAPER}}
.gfp .gfc-answer[aria-disabled=true]{background:none;box-shadow:0 0 0 1.5px ${inkVeil(0.35)};color:${INK_SOFT};text-decoration:line-through}
.gfc-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:22px}
.gfc-step{display:flex;align-items:center;gap:6px}
.gfc-foot>b{font-weight:700}

.gfc-hud{position:absolute;top:16px;left:16px;width:min(272px,calc(100% - 96px));display:flex;flex-direction:column;gap:10px;font:600 14px/1.3 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;color:${INK};pointer-events:none}
[data-touch] .gfc-hud{top:calc(32px + var(--hud-l,0px) + var(--sa-t));left:calc(12px + var(--sa-l));transform:scale(.85);transform-origin:0 0}
@media (orientation:landscape) and (max-width:640px){[data-touch] .gfc-hud{transform:scale(.77)}}
.gfc-hud[hidden],.gfc-hud [hidden]{display:none!important}
.gfc-panel{${PLATE}}
.gfc-ticket{color:${PAPER};text-shadow:${ON_STREET_SHADOW};transition:opacity .6s}
.gfc-ticket svg{filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.7))}
.gfc-hud[data-read=true] .gfc-ticket{opacity:.72}
[data-touch] .gfc-hud[data-read=true] .gfc-ticket{opacity:.92}
[data-touch] .gfc-ticket{border-radius:8px;background:${inkVeil(0.62)};box-shadow:0 0 0 6px ${inkVeil(0.62)}}
@media (prefers-contrast:more){.gfc-hud[data-read=true] .gfc-ticket{opacity:1}}
.gfc-today{display:flex;align-items:center;gap:12px;min-height:44px}
.gfc-stub{display:flex;flex-direction:column;align-items:center;width:36px}
.gfc-stub b{font-size:11px;line-height:1;font-weight:750;letter-spacing:.09em;text-transform:uppercase}
.gfc-stub strong{font-size:21px;line-height:1.05;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.gfc-punches{display:flex;gap:4px;margin-top:2px}
.gfc-punches i{width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1.5px ${PAPER},0 0 2px rgba(0,0,0,.6)}
.gfc-punches i[data-used=true]{background:${PAPER}}
.gfc-dial{position:relative;width:62px;height:34px;border-radius:31px 31px 3px 3px;background:${DAY_SKY};box-shadow:inset 0 0 0 1.5px ${INK};overflow:hidden}
.gfc-dial[data-sky=night]{background:${NIGHT_SKY}}
.gfc-orb{position:absolute;left:23px;bottom:0;width:16px;height:16px;line-height:0;color:${INK}}
.gfc-orb svg{display:block}
[data-sky=day] .gfc-orb svg{fill:#ffd23f}
[data-sky=night] .gfc-orb{color:#fff3c4}
.gfc-clock{font-size:17px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfc-todo{display:flex;align-items:center;gap:8px;padding:7px 0 0}
.gfc-what,.gfc-coin,.gfc-house,.gfc-arrow{flex:none;display:block;line-height:0}
.gfc-goal{min-width:0;font-size:14.5px;line-height:1.2;font-weight:700}
.gfc-way{flex:none;display:flex;align-items:center;gap:3px;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfc-news{padding:5px 0 0;font-size:13.5px;color:${ON_STREET_GOOD};font-weight:700}
.gfc-purse{display:flex;align-items:center;gap:6px;padding:7px 0 0;font-variant-numeric:tabular-nums}
.gfc-purse b{font-size:16px;font-weight:800;letter-spacing:-.01em}
.gfc-due{display:flex;align-items:center;gap:6px;margin-left:8px;font-size:13px;white-space:nowrap}
.gfc-saved{width:44px;height:6px;border-radius:3px;background:rgba(0,0,0,.38);overflow:hidden}
.gfc-saved i{display:block;height:100%;background:${PAPER};transform-origin:left}
[data-state=covered] .gfc-saved i{background:${ON_STREET_GOOD}}
.gfc-due[data-state=late]{color:${ON_STREET_BAD};font-weight:750}
.gfc-round{padding:9px 13px 11px}
.gfc-small{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}
.gfc-drop{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1.5px dashed rgba(23,35,58,.3);font-variant-numeric:tabular-nums;color:${INK_SOFT}}
.gfc-drop>div{flex:1;min-width:0}
.gfc-drop small{display:block;font-size:12.5px;font-weight:500}
.gfc-drop[data-state=carried]:not([data-next]) small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.gfc-drop[data-next]{color:${INK};font-weight:750}
.gfc-far{white-space:nowrap}
.gfc-drop[data-state=delivered]{color:${PARK}}
.gfc-drop[data-state=late]{color:${BRIDGE}}
.gfc-note{padding-top:6px;color:${BRIDGE};font-size:13.5px}
.gfc-hurry{color:${BRIDGE}}

@media (max-width:760px){.gfc-queue{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.gfc-line-up{flex-direction:row;overflow-x:auto}.gfp .gfc-who{min-width:130px}.gfc-coming{margin:auto 0}}
@media (max-height:560px){.gfc-phone{border-width:4px;border-radius:24px}.gfc-top{padding:8px 0 6px}.gfc-top h2{font-size:20px}.gfc-talk{padding:10px 16px;gap:8px}.gfc-bubble{font-size:16px;padding:9px 13px}}
[data-touch] .gfc-page{overflow:hidden;padding:16px 18px}
[data-touch] .gfc-page>#gfc-page-text{min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .gfc-page>.gfc-does{flex:none}
@media (orientation:portrait){[data-touch] .gfc-page h2{font-size:23px}}
@media (orientation:landscape) and (max-height:560px){
[data-touch] .gfc-page{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1.15fr) minmax(0,1fr);gap:8px 18px;width:min(640px,100%);padding:14px 16px}
[data-touch] .gfc-page h2{grid-column:1/3;font-size:21px}
[data-touch] .gfc-page>div,[data-touch] .gfc-page blockquote{font-size:15px}
[data-touch] .gfc-page>.gfc-does{min-height:0;padding:4px;overflow-y:auto;justify-content:safe end}
[data-touch] .gfc-queue{grid-template:minmax(0,1fr)/150px minmax(0,1fr)}
[data-touch] .gfc-line-up{flex-direction:column;overflow-x:hidden;padding:8px}
[data-touch] .gfp .gfc-who{min-width:0;min-height:52px;padding:6px 10px}
[data-touch] .gfc-talk{display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr) minmax(0,1.1fr);gap:6px 12px;padding:10px 12px;overflow:hidden}
[data-touch] .gfc-talk>h2{display:none}
[data-touch] .gfc-talk>div:not([class]){display:flex!important;flex-direction:column;gap:8px;min-height:0;overflow-y:auto;overscroll-behavior:contain;grid-row:1}
[data-touch] .gfc-bubble{max-width:100%;font-size:15px}
[data-touch] .gfc-answers{grid-area:1/2;margin:0;padding:2px;min-height:0;overflow-y:auto;overscroll-behavior:contain;gap:7px}
[data-touch] .gfp .gfc-answer{flex:none;padding:7px 12px;font-size:14px;line-height:1.3}
[data-touch] .gfc-foot{grid-column:1/3;min-height:0}
[data-touch] .gfc-round{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 12px;align-items:center;padding:5px 11px}
[data-touch] .gfc-round>div:nth-child(2){grid-area:2/1/3/3}
[data-touch] .gfc-round .gfc-drop{padding:0;border:0}
[data-touch] .gfc-round .gfc-drop:not([data-next]),[data-touch] .gfc-round small{display:none}
[data-touch] .gfc-round .gfc-note{grid-area:1/2;margin:0}
}
@media (orientation:portrait) and (max-width:760px){
[data-touch] .gfc-talk{padding:10px 12px;gap:9px}
[data-touch] .gfc-bubble{font-size:16px;padding:9px 13px}
[data-touch] .gfp .gfc-answer{flex:none;font-size:15px;line-height:1.3}
}
@media (prefers-reduced-motion:no-preference){
.gfc-phone{animation:gfc-rise .2s cubic-bezier(.2,.8,.3,1)}
.gfc-page{animation:gfc-rise .2s ease-out}
.gfc-bubble{animation:gfc-pop .16s ease-out}
[data-mood=leaving] .gfc-mood{animation:gfc-urge .5s ease-in-out infinite alternate}
}
@keyframes gfc-rise{from{opacity:0;transform:translateY(24px)}}
@keyframes gfc-pop{from{opacity:0;transform:translateY(6px) scale(.97)}}
@keyframes gfc-urge{to{opacity:.45}}
`;

export function addCareerStyle(): void {
  addPaperStyle();
  addStyle(STYLE_ID, STYLE);
}

/** "$1,240", and "-$40" for a debt. */
export function dollarsText(dollars: number): string {
  const whole = Math.round(dollars);
  return `${whole < 0 ? '-' : ''}$${Math.abs(whole).toLocaleString('en-US')}`;
}

/** Writes only what has changed, so that a screen reader is not told the same thing again. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
