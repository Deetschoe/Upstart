/** How the phone looks: the case, the hand round it, the home screen and what an app stands on. */

import { BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE, addStyle } from '../ui/paper.js';

const STYLE_ID = 'upstart-phone-style';

/** As long as the camera takes to get behind the eyes, so both arrive together. */
export const LEAVE_MS = 200;

const STYLE = `
.gfp.gph{justify-content:flex-end;padding:0 clamp(28px,9vw,150px) 0 24px;overflow:hidden;touch-action:none;cursor:grab}
.gph [hidden]{display:none!important}
.gph-hold{position:relative;flex:none;width:344px;height:min(640px,calc(100% - 64px));cursor:default}
.gph-hand{position:absolute;inset:0;pointer-events:none}
.gph-hand svg{display:block;width:100%;height:100%;overflow:visible}
.gph-hold[data-wide]{width:min(900px,calc(100vw - 150px));height:min(560px,calc(100% - 70px));margin:0 auto}
.gfp.gph[data-wide]{padding:0}
.gph-hold[data-wide] .gph-palm{display:none}

.gph-case{position:absolute;inset:0;display:flex;flex-direction:column;border-radius:42px;border:9px solid ${INK};box-shadow:0 0 0 1.5px ${PAPER};background:${PAPER};color:${INK};overflow:hidden}
.gph-hold[data-wide] .gph-case{background:none}
.gph-status{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:7px;height:32px;padding:3px 20px 0 22px;font-size:14px;font-weight:750;font-variant-numeric:tabular-nums}
.gph-status span:first-child{flex:1}
.gph-status::after{content:'';position:absolute;top:8px;left:50%;width:74px;height:18px;margin-left:-37px;border-radius:9px;background:${INK}}
.gph-bars{display:flex;align-items:flex-end;gap:2px;height:12px}
.gph-bars i{width:4px;border-radius:1px;background:currentColor;opacity:.28}
.gph-bars i:nth-child(1){height:4px}.gph-bars i:nth-child(2){height:7px}.gph-bars i:nth-child(3){height:9.5px}.gph-bars i:nth-child(4){height:12px}
.gph-bars i[data-on=true]{opacity:1}
.gph-cell{position:relative;width:24px;height:12px;border-radius:4px;box-shadow:inset 0 0 0 1.5px currentColor}
.gph-cell::after{content:'';position:absolute;right:-3px;top:4px;width:2px;height:4px;background:currentColor}
.gph-cell i{position:absolute;inset:3px;border-radius:1px;background:currentColor;transform-origin:left}
.gph-cell[data-low=true] i{background:${BRIDGE}}
.gph-case[data-at=home] .gph-status,.gph-case[data-at=home] .gph-foot{color:${INK}}
.gph-case[data-at=home][data-sky=night] :is(.gph-status,.gph-now,.gph-foot){color:${PAPER}}
.gph-case[data-at=home][data-sky=night] .gph-foot .up-key{background:${PAPER};color:${INK};box-shadow:none}

.gph-screen{position:relative;z-index:1;flex:1;min-height:0;display:flex;flex-direction:column}
.gph-wall{position:absolute;inset:-32px 0 -42px;line-height:0}
.gph-wall svg{width:100%;height:100%}
.gph-now{padding:16px 0 18px;text-align:center}
.gph-now b{display:block;font-size:54px;line-height:1;font-weight:800;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.gph-now span{font-size:15px;font-weight:700}
.gph-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 4px;padding:0 12px}
.gfp .gph-tile{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0 5px;border-radius:14px;background:none;font-size:14px;line-height:1.2;font-weight:750;color:${INK}}
.gph-tile>i{position:relative;display:grid;place-items:center;width:66px;height:66px;border-radius:19px;color:${PAPER};box-shadow:0 0 0 2px ${INK},inset 0 0 0 2.5px rgba(247,240,223,.55);line-height:0}
.gph-tile>span{padding:1px 7px;border-radius:7px;background:${PAPER}}
.gph .gph-badge{position:absolute;top:-7px;right:-7px;min-width:24px;height:24px;padding:0 6px;border-radius:12px;background:${BRIDGE};color:${PAPER};box-shadow:0 0 0 2px ${PAPER};font-size:14px;font-weight:800;line-height:24px;text-align:center;font-style:normal}
.gfp.gph .gph-tile:focus-visible,.gfp.gph[data-menu-device=pad] .gph-tile:focus,.gfp.gph[data-menu-device=keyboard] .gph-tile:focus{outline:none}
.gph-tile:focus-visible>i,.gph[data-menu-device=pad] .gph-tile:focus>i,.gph[data-menu-device=keyboard] .gph-tile:focus>i{box-shadow:0 0 0 2px ${INK},0 0 0 6px ${PAPER},0 0 0 8px ${INK}}
.gph-tile:focus-visible>span,.gph[data-menu-device=pad] .gph-tile:focus>span,.gph[data-menu-device=keyboard] .gph-tile:focus>span{background:${INK};color:${PAPER}}

.gph .gfc-top{margin:0 14px;padding:5px 0 9px}
.gph .gfc-top h2{font-size:23px}
.gph-mark{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:11px;color:${PAPER};line-height:0}
.gph .gfc-line .gfc-off,.gph .gfc-do small{font-size:14px}
.gph-foot{position:relative;z-index:2;flex:none;display:flex;align-items:center;justify-content:space-between;height:42px;padding:0 14px}
.gph-foot .up-key{min-width:26px;height:26px}
.gfp .gph-home{flex:1;align-self:stretch;display:grid;place-items:center;margin:0 6px;border-radius:12px;background:none}
.gph-home i{width:112px;height:6px;border-radius:3px;background:currentColor}
.gph-home:hover i{height:9px}
.gph-case[data-at=home] .gph-home{pointer-events:none}
.gph-case[data-at=home] .gph-home i{opacity:.55}

.gph-away{position:absolute;top:2px;right:-62px;display:flex;flex-direction:column;align-items:center;gap:7px}
.gfp .gph-away .gfc-close{width:44px;height:44px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK}}
.gfp .gph-away .gfc-close:hover{background:${INK};color:${PAPER}}
.gph-gone{position:absolute;inset:0;z-index:44;display:flex;align-items:center;pointer-events:none}

@media (max-height:640px){.gph-now{padding:4px 0 8px}.gph-now b{font-size:38px}.gph-tiles{gap:6px 4px}.gph-tile>i{width:56px;height:56px;border-radius:16px}}
@media (max-width:640px){.gfp.gph{justify-content:center;padding:0}.gph-away{right:8px;top:-52px;flex-direction:row}}
@media (prefers-reduced-motion:no-preference){
.gph-hold{animation:gph-up .3s cubic-bezier(.2,.85,.3,1)}
.gph-app{animation:gph-open .2s cubic-bezier(.2,.8,.3,1)}
.gph-tiles,.gph-now{animation:gph-home .2s ease-out}
.gph-gone .gph-hold{animation:gph-down ${String(LEAVE_MS)}ms ease-in forwards}
.gph-hold[data-turned]{animation:gph-turn .26s cubic-bezier(.2,.8,.3,1)}
.gph-tile>i{transition:transform .12s ease-out}
.gph-tile:hover>i,.gph-tile:focus>i{transform:scale(1.05)}
.gph-tile:active>i{transform:scale(.93)}
}
.gph-app{flex:1;min-height:0;display:flex;flex-direction:column;background:${PAPER};transform-origin:var(--from-x,50%) var(--from-y,50%)}
.gph-hold[data-wide] .gph-app{background:none}
@keyframes gph-up{from{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-down{to{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-open{from{opacity:0;transform:scale(.24)}}
@keyframes gph-home{from{opacity:0;transform:scale(1.06)}}
@keyframes gph-turn{from{opacity:.2;transform:rotate(-24deg) scale(.72)}}
.gph-soft{color:${INK_SOFT}}
.gph-shade{background:${PAPER_SHADE}}
`;

export function addPhoneStyle(): void {
  addStyle(STYLE_ID, STYLE);
}
