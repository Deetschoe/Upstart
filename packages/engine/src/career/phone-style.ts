/** How the phone looks: the case, the hand round it, the home screen and what an app stands on. */

import { BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE, addStyle } from '../ui/paper.js';

const STYLE_ID = 'upstart-phone-style';

/** As long as the camera takes to get behind the eyes, so both arrive together. */
export const LEAVE_MS = 200;

// An i is an icon's box here. Slanted, it has the browser look up a slanted font to size it by.
const STYLE = `
.gph :is(i,em){font-style:normal}
.gfp.gph{justify-content:flex-end;padding:0 clamp(28px,9vw,150px) 0 24px;overflow:hidden;overflow:clip;touch-action:none;cursor:grab}
.gph [hidden]{display:none!important}
.gph-hold{position:relative;flex:none;width:344px;height:min(640px,calc(100% - 64px));cursor:default}
.gph-hand{position:absolute;inset:0;pointer-events:none}
.gph-hand svg{display:block;width:100%;height:100%;overflow:visible}
.gph-hold[data-wide]{width:min(900px,calc(100vw - 150px));height:min(560px,calc(100% - 70px));margin:0 auto}
.gfp.gph[data-wide]{padding:0}
.gph-hold[data-wide] .gph-palm{display:none}

.gph-case{position:absolute;inset:0;display:flex;flex-direction:column;border-radius:42px;border:9px solid ${INK};box-shadow:0 0 0 1.5px ${PAPER};background:${PAPER};color:${INK};overflow:hidden;overflow:clip}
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
.gph-status,.gph-foot{transition:color .16s linear}
.gph-case[data-band] .gph-status{color:${PAPER}}
.gph-case[data-at=home][data-sky=night] :is(.gph-status,.gph-now,.gph-foot){color:${PAPER}}
.gph-case[data-at=home][data-sky=night] .gph-foot .up-key{background:${PAPER};color:${INK};box-shadow:none}

.gph-screen{position:relative;z-index:1;flex:1;min-height:0}
.gph-homes{position:absolute;inset:0}
.gph-homes[data-under],.gph-hold[data-wide] .gph-homes{visibility:hidden}
.gph-wall{position:absolute;inset:-32px 0 -42px;line-height:0}
.gph-wall svg{width:100%;height:100%}
.gph-now{position:relative;padding:16px 0 18px;text-align:center}
.gph-now b{display:block;font-size:54px;line-height:1;font-weight:800;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.gph-now span{font-size:15px;font-weight:700}
.gph-tiles{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 4px;padding:0 12px}
.gfp .gph-tile{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0 5px;border-radius:14px;background:none;font-size:14px;line-height:1.2;font-weight:750;color:${INK}}
.gph-tile>i{position:relative;display:grid;place-items:center;width:66px;height:66px;border-radius:19px;color:${PAPER};box-shadow:0 0 0 2px ${INK},inset 0 0 0 2px rgba(247,240,223,.3);line-height:0}
.gph-picture{display:block;width:54px;height:54px}
.gph-tile>span{padding:1px 7px;border-radius:7px;background:${PAPER}}
.gph .gph-badge{position:absolute;top:-7px;right:-7px;min-width:24px;height:24px;padding:0 6px;border-radius:12px;background:${BRIDGE};color:${PAPER};box-shadow:0 0 0 2px ${PAPER};font-size:14px;font-weight:800;line-height:24px;text-align:center;font-style:normal}
.gfp.gph .gph-tile:focus-visible,.gfp.gph[data-menu-device=pad] .gph-tile:focus,.gfp.gph[data-menu-device=keyboard] .gph-tile:focus{outline:none}
.gph-tile:focus-visible>i,.gph[data-menu-device=pad] .gph-tile:focus>i,.gph[data-menu-device=keyboard] .gph-tile:focus>i{box-shadow:0 0 0 2px ${INK},0 0 0 6px ${PAPER},0 0 0 8px ${INK}}
.gph-tile:focus-visible>span,.gph[data-menu-device=pad] .gph-tile:focus>span,.gph[data-menu-device=keyboard] .gph-tile:focus>span{background:${INK};color:${PAPER}}

.gph .gfc-top{margin:0 14px;padding:5px 0 9px}
.gph .gfc-top h2{font-size:23px}
.gph .gph-band{flex:none;margin:-32px 0 0;padding:35px 18px 11px;min-height:84px;border:0;border-bottom:2px solid ${INK};color:${PAPER}}
.gph .gph-band h2{font-size:26px}
.gph .gph-band p{color:${PAPER};font-size:32px;line-height:1.1;letter-spacing:-.02em}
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

@media (max-height:640px){.gph-wall svg{overflow:visible;transform:translateY(72px)}.gph-now{padding:4px 0 10px}.gph-now b{font-size:38px}.gph-tiles{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 2px;padding:0 8px}.gfp .gph-tile{font-size:13px}.gph-tile>span{padding:1px 4px}.gph-tile>i{width:58px;height:58px;border-radius:17px}.gph-picture{width:47px;height:47px}.gph-away{top:46px}.gph .gph-band{min-height:74px;padding-bottom:7px}}
@media (max-width:640px){.gfp.gph{justify-content:center;padding:0}.gph-away{right:8px;top:-52px;flex-direction:row}}
@media (prefers-reduced-motion:no-preference){
.gph-hold{animation:gph-up .3s cubic-bezier(.2,.85,.3,1)}
.gph-homes[data-new] .gph-now{animation:gph-wake .42s cubic-bezier(.2,.85,.25,1)}
.gph-homes[data-new] .gph-tile{animation:gph-pop .3s cubic-bezier(.2,1.15,.35,1) backwards}
${Array.from({ length: 12 }, (_, at) => `.gph-homes[data-new] .gph-tile:nth-child(${String(at + 1)}){animation-delay:${String(60 + at * 22)}ms}`).join('\n')}
.gfc-rows[data-new]>*{animation:gph-row .26s cubic-bezier(.2,.85,.25,1) backwards}
${Array.from({ length: 9 }, (_, at) => `.gfc-rows[data-new]>:nth-child(${String(at + 1)}){animation-delay:${String(40 + at * 24)}ms}`).join('\n')}
.gph-gone .gph-hold{animation:gph-down ${String(LEAVE_MS)}ms ease-in forwards}
.gph-hold[data-turned]{animation:gph-turn .26s cubic-bezier(.2,.8,.3,1)}
.gph-tile>i{transition:transform .12s ease-out}
.gph-tile:hover>i,.gph-tile:focus>i{transform:scale(1.05)}
.gph-tile:active>i{transform:scale(.9);transition-duration:.05s}
.gph button:not(.gph-tile):not(.gfc-line):not(.gph-home){transition:transform .12s ease-out}
.gph button:not(.gph-tile):not(.gfc-line):not(.gph-home):active{transform:scale(.95);transition-duration:.04s}
}
.gph-app{position:absolute;inset:-32px 0 -42px;padding:32px 0 42px;display:flex;flex-direction:column;background:${PAPER};overflow:hidden;overflow:clip}
.gph-cover{position:absolute;inset:0;pointer-events:none;opacity:0}
.gph-hold[data-wide] .gph-app{background:none}
@keyframes gph-up{from{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-down{to{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-wake{from{opacity:0;transform:translateY(70px) scale(1.12)}}
@keyframes gph-pop{from{opacity:0;transform:translateY(22px) scale(.6)}}
@keyframes gph-row{from{opacity:0;transform:translateY(16px)}}
@keyframes gph-turn{from{opacity:.2;transform:rotate(-24deg) scale(.72)}}
.gph .gfc-row+.gfc-row{border-top:1px solid rgba(23,35,58,.17)}
.gfp :is(.gpm-hit+.gpm-hit,.gms-talk+.gms-talk,.gpr-one+.gpr-one,.gpa-row+.gpa-row):not(:hover){background-image:linear-gradient(rgba(23,35,58,.17),rgba(23,35,58,.17));background-size:calc(100% - 70px) 1px;background-position:100% 0;background-repeat:no-repeat}
.gfp .gpa-round{flex:none;display:grid;place-items:center;width:38px;height:38px;padding:0;border-radius:50%;background:${PAPER_SHADE};color:${INK};line-height:0}
.gfp .gpa-round:hover,.gfp .gpa-round[aria-pressed=true],.gfp .gpa-round[aria-checked=true]{background:${INK};color:${PAPER}}
.gpa-search{display:flex;align-items:center;gap:8px;margin:11px 14px 0;height:40px;padding:0 9px 0 12px;border-radius:20px;box-shadow:inset 0 0 0 1.5px ${INK}}
.gph[data-menu-device=pad] .gpa-search .up-key{display:none}
.gpa-search:focus-within{box-shadow:inset 0 0 0 2.5px ${BRIDGE}}
.gfp.gph .gpa-search input:focus{outline:none!important}
.gfp .gpa-search input{flex:1;min-width:0;height:100%;border:0;padding:0;background:none;color:${INK};font:inherit;font-size:16px;font-weight:650;outline:none;user-select:text;-webkit-user-select:text}
.gpa-search input::placeholder{color:${INK_SOFT};opacity:1}
.gpa-search input::-webkit-search-cancel-button{display:none}
.gpa-map{position:relative;flex:1;min-height:0;overflow:hidden;background:#a9cbd6;cursor:grab;touch-action:none}
.gpa-map[data-hand=drag]{cursor:grabbing}
.gpa-map canvas{position:absolute;inset:0;width:100%;height:100%}
.gfp.gph .gpa-map canvas:focus-visible{outline-offset:-4px}
.gpa-cross{display:none;position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;box-shadow:0 0 0 2px ${INK},inset 0 0 0 2px ${PAPER};pointer-events:none}
.gpa-map[data-hand=aim] .gpa-cross{display:block}
.gpa-tools{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:7px}
.gfp .gpa-tools button{background:${PAPER};box-shadow:0 0 0 1.5px ${INK}}
.gfp .gpa-tools button:hover{background:${INK};color:${PAPER}}
.gph-soft{color:${INK_SOFT}}
.gph-shade{background:${PAPER_SHADE}}
`;

export function addPhoneStyle(): void {
  addStyle(STYLE_ID, STYLE);
}
