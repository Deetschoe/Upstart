/** How the phone looks: metal, glass, the hand round them, the home screen and what an app is on. */

import { addStyle } from '../ui/paper.js';
import { ALERT, FIELD, GLASS, GO, HAIR, SCREEN, TEXT, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-style';

/** As long as the camera takes to get behind the eyes, so both arrive together. */
export const LEAVE_MS = 200;

/** A corner that starts to turn early and slowly, where the browser can draw one. */
const smooth = (what: string, radiusPx: number): string =>
  `${what}{border-radius:${String(Math.round(radiusPx * 1.55))}px;corner-shape:squircle}`;

const METAL = `linear-gradient(calc(90deg + var(--gph-side)*32deg),var(--gph-metal-dim),var(--gph-metal-lit) 5%,var(--gph-metal) 14%,var(--gph-metal-dim) 38%,var(--gph-metal) 64%,var(--gph-metal-lit) 94%,var(--gph-metal-dim))`;

// An i is an icon's box here. Slanted, it has the browser look up a slanted font to size it by.
const STYLE = `
.gph :is(i,em){font-style:normal}
.gfp.gph{justify-content:flex-end;padding:0 clamp(28px,9vw,150px) 0 24px;overflow:hidden;overflow:clip;touch-action:none;cursor:grab}
.gph [hidden]{display:none!important}
.gph-hold{--gph-top:42px;--gph-foot:38px;position:relative;flex:none;width:344px;height:min(640px,calc(100% - 64px));cursor:default}
.gph-hand{position:absolute;inset:0;pointer-events:none}
.gph-hand svg{position:absolute;left:0;bottom:0;display:block;width:344px;height:640px;overflow:visible}
.gph-hold[data-wide]{--gph-top:0px;--gph-foot:0px;width:min(980px,calc(100vw - 150px));height:min(496px,calc(100% - 70px));margin:0 auto}
.gph-hold[data-wide]::before{content:'';position:absolute;inset:20px;border-radius:40px;box-shadow:0 0 0 200vmax rgba(9,14,25,.36);pointer-events:none}
.gfp.gph[data-wide]{padding:0}
.gph-hold[data-wide] .gph-hand svg{width:160px;height:360px}
.gph-hold[data-wide] .gph-hand svg+svg{left:auto;right:0;transform:scaleX(-1)}
.gph-hold[data-wide] .gph-palm+*~.gph-hand svg{left:-20px}
.gph-hold[data-wide] .gph-palm+*~.gph-hand svg+svg{left:auto;right:-20px}

.gph-frame{position:absolute;inset:-4px;border-radius:50px;padding:4px;background:${METAL};box-shadow:inset 0 0 0 1px var(--gph-metal-dim),inset 0 0 0 1.75px var(--gph-metal-lit);-webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);pointer-events:none}
.gph-keys{position:absolute;inset:-6.5px;pointer-events:none}
.gph-keys i{position:absolute;width:4px;border-radius:2px;background:linear-gradient(90deg,var(--gph-metal-lit),var(--gph-metal-dim));box-shadow:inset 0 1px 0 var(--gph-metal-lit),inset 0 -1px 0 var(--gph-metal-dim)}
.gph-keys i:nth-child(1){left:0;top:112px;height:26px}
.gph-keys i:nth-child(2){left:0;top:158px;height:50px}
.gph-keys i:nth-child(3){left:0;top:219px;height:50px}
.gph-keys i:nth-child(4){right:0;top:172px;height:76px;transform:scaleX(-1)}
.gph-hold[data-wide] .gph-keys{display:none}
.gph-case{position:absolute;inset:0;isolation:isolate;display:flex;flex-direction:column;border-radius:46px;border:8px solid ${GLASS};box-shadow:0 0 0 1px ${GLASS},0 26px 44px 2px rgba(6,10,20,.3),0 6px 14px rgba(6,10,20,.24);background:${SCREEN};background-clip:padding-box;color:${TEXT};overflow:hidden;overflow:clip}
.gph-hold[data-wide] .gph-case{background:none}
.gph-hold[data-wide] .gph-status{position:absolute;inset:0;height:auto;align-items:flex-start;padding:13px 28px 0 38px;pointer-events:none}
.gph-hold[data-wide] .gph-status::after{top:50%;left:9px;width:25px;height:88px;margin:-44px 0 0;background:radial-gradient(circle at 12.5px 14px,#5a7bd0 0 1px,#1b2a55 1.6px 3.4px,#0f1424 3.8px 5.6px,transparent 6.2px),#000}
.gph-hold[data-wide] .gph-foot{position:absolute;inset:auto 0 0;height:36px;pointer-events:none}
.gph-shine{position:absolute;inset:1px;border-radius:45px;overflow:hidden;pointer-events:none;opacity:var(--gph-glare)}
.gph-shine::before{content:'';position:absolute;inset:-12% -70%;background:linear-gradient(112deg,transparent 31%,rgba(255,255,255,.2) 31.2%,rgba(255,255,255,.06) 44%,transparent 44.3%,transparent 46%,rgba(255,255,255,.11) 46.2%,rgba(255,255,255,.03) 51%,transparent 51.2%);transform:translateX(calc(var(--gph-side)*18%))}
.gph-shine::after{content:'';position:absolute;inset:0;border-radius:inherit;corner-shape:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
.gph-hold[data-wide] .gph-shine{opacity:.12}
.gph-status{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:6px;height:var(--gph-top);padding:4px 26px 0 32px;font-size:15px;font-weight:650;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.gph-status span:first-child{flex:1}
.gph-status::after{content:'';position:absolute;top:9px;left:50%;width:88px;height:25px;margin-left:-44px;border-radius:13px;background:radial-gradient(circle at 74px 12.5px,#5a7bd0 0 1px,#1b2a55 1.6px 3.4px,#0f1424 3.8px 5.6px,transparent 6.2px),${GLASS}}
.gph-bars{display:flex;align-items:flex-end;gap:2px;height:12px}
.gph-bars i{width:3.500px;border-radius:1px;background:currentColor;opacity:.3}
.gph-bars i:nth-child(1){height:4px}.gph-bars i:nth-child(2){height:6.5px}.gph-bars i:nth-child(3){height:9px}.gph-bars i:nth-child(4){height:11.5px}
.gph-bars i[data-on=true]{opacity:1}
.gph-cell{position:relative;width:25px;height:12.5px;margin-right:2px;border-radius:4px;box-shadow:inset 0 0 0 1px currentColor}
.gph-cell::after{content:'';position:absolute;right:-2.5px;top:4px;width:1.500px;height:4.5px;border-radius:0 1px 1px 0;background:currentColor;opacity:.6}
.gph-cell i{position:absolute;inset:2px;border-radius:2.5px;background:currentColor;transform-origin:left}
.gph-cell[data-low=true] i{background:#ff5a45}
.gph-status,.gph-foot{transition:color .16s linear}
.gph-case[data-at=home] :is(.gph-status,.gph-now,.gph-foot){color:#fff}

.gph-screen{position:relative;z-index:1;flex:1;min-height:0}
.gph-homes{position:absolute;inset:0;display:flex;flex-direction:column}
.gph-homes[data-under],.gph-hold[data-wide] .gph-homes{visibility:hidden}
.gph-wall{position:absolute;inset:calc(var(--gph-top)*-1) 0 calc(var(--gph-foot)*-1);line-height:0;background:#3d6ea8}
.gph-wall svg{width:100%;height:100%}
.gph-now{position:relative;flex:none;padding:12px 0 20px;text-align:center;text-shadow:0 1px 12px rgba(8,20,48,.28)}
.gph-now b{display:block;font-size:66px;line-height:1;font-weight:600;letter-spacing:-.035em;font-variant-numeric:tabular-nums}
.gph-now span{display:block;margin-top:1px;font-size:16px;font-weight:600}
.gph-tiles,.gph-dock{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px 0;padding:0 9px}
.gph-dock{flex:none;margin:auto 8px 0;padding:11px 1px 7px;border-radius:30px;background:rgba(255,255,255,.26);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22),inset 0 1px 0 rgba(255,255,255,.3)}
.gfp .gph-tile{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0;border-radius:16px;background:none;font-size:13px;line-height:1.2;font-weight:600;color:#fff;text-align:center}
.gph-tile>i{position:relative;display:block;width:60px;height:60px;border-radius:14px;background-image:linear-gradient(rgba(255,255,255,.26),rgba(255,255,255,0) 46%,rgba(0,0,0,.13));color:#fff;box-shadow:inset 0 .75px 0 rgba(255,255,255,.5),inset 0 0 0 .75px rgba(255,255,255,.14),0 3px 8px rgba(5,14,36,.26);line-height:0}
.gph-picture{display:block;width:60px;height:60px;border-radius:inherit;corner-shape:inherit;overflow:hidden}
.gph-tile>span{padding:0 5px;border-radius:7px;text-shadow:0 0 3px rgba(6,16,40,.6),0 1px 5px rgba(6,16,40,.55)}
.gph .gph-badge{position:absolute;top:-7px;right:-7px;min-width:23px;height:23px;padding:0 6px;border-radius:12px;background:#dd2f22;color:#fff;box-shadow:0 1px 4px rgba(5,14,36,.35);font-size:14px;font-weight:650;line-height:23px;text-align:center}
.gfp.gph .gph-tile:focus-visible,.gfp.gph[data-menu-device=pad] .gph-tile:focus,.gfp.gph[data-menu-device=keyboard] .gph-tile:focus{outline:none}
.gph-tile:focus-visible>i,.gph[data-menu-device=pad] .gph-tile:focus>i,.gph[data-menu-device=keyboard] .gph-tile:focus>i{box-shadow:0 0 0 3px #fff,0 0 0 4.5px rgba(8,20,48,.5),0 4px 14px rgba(5,14,36,.4)}
.gph-tile:focus-visible>span,.gph[data-menu-device=pad] .gph-tile:focus>span,.gph[data-menu-device=keyboard] .gph-tile:focus>span{background:#fff;color:${TEXT};text-shadow:none}

.gfc.gfp.gph :focus-visible,.gfc.gfp.gph[data-menu-device=pad] :focus,.gfc.gfp.gph[data-menu-device=keyboard] :focus{outline-color:${TINT}}
.gph .gfc-top{margin:0 16px;padding:5px 0 9px;border-bottom:1px solid ${HAIR}}
.gph .gfc-top h2{font-size:23px}
.gph .gph-band{flex:none;margin:calc(var(--gph-top)*-1) 0 0;padding:calc(var(--gph-top) + 7px) 18px 9px;min-height:calc(var(--gph-top) + 52px);background:${SCREEN};color:${TEXT}}
.gph .gph-band h2{font-size:28px;line-height:1.15;font-weight:700;letter-spacing:-.022em}
.gph .gph-band p{color:${TEXT};font-size:34px;line-height:1.15;font-weight:650;letter-spacing:-.025em}
.gph .gfc-line{border-radius:12px}
.gph .gfc-line b{font-weight:600}
.gph .gfc-line em{font-weight:600}
.gph .gfc-line :is(.gfc-off,.gfc-more){color:${TEXT_SOFT}}
.gph .gfc-line .gfc-off,.gph .gfc-do small{font-size:14px;font-weight:500}
.gph .gfc-line[aria-expanded=true] .gfc-more{color:${TEXT}}
.gfp.gph button.gfc-line:hover,.gfp.gph .gfc-line[aria-expanded=true]{background:${FIELD}}
.gph .gfc-row[data-unread] b::before{background:${TINT}}
.gph .gfc-progress i{box-shadow:inset 0 0 0 1.5px ${TEXT_SOFT}}
.gph .gfc-progress i[data-on=true]{background:${GO};box-shadow:none}
.gph .gfc-progress[data-whole]{height:7px;border-radius:4px;background:${HAIR};box-shadow:none}
.gph .gfc-progress[data-whole] i{border-radius:4px}
.gfp.gph .gfc-do{border-radius:22px;background:${FIELD};box-shadow:none;color:${TINT};font-weight:600}
.gfp.gph .gfc-do:hover:not([aria-disabled=true]){background:#e1e5ec}
.gfp.gph .gfc-do[data-main]{background:${GO};color:#fff}
.gfp.gph .gfc-do[data-main]:hover{background:#146539}
.gfp.gph .gfc-do[aria-disabled=true]{background:${FIELD};box-shadow:none;color:${TEXT_SOFT}}
.gph .gfc-empty{color:rgba(20,23,31,.2)}
.gph-foot{position:relative;z-index:2;flex:none;display:flex;align-items:center;justify-content:space-between;height:var(--gph-foot);padding:0 18px 3px}
.gph .up-key{background:rgba(20,23,31,.09);color:${TEXT_SOFT};box-shadow:none}
.gph-foot .up-key{min-width:24px;height:24px;font-size:13px}
.gph-case[data-at=home] .gph-foot .up-key{background:rgba(10,24,56,.42);color:#fff}
.gfp .gph-home{flex:1;align-self:stretch;display:grid;place-items:center;margin:0 6px;border-radius:12px;background:none}
.gph-home i{width:118px;height:5px;border-radius:3px;background:currentColor}
.gph-home:hover i{height:7px}
.gph-case[data-at=home] .gph-home{pointer-events:none}

.gph-away{position:absolute;top:2px;right:-64px;display:flex;flex-direction:column;align-items:center;gap:7px}
.gfp .gph-away .gfc-close{width:44px;height:44px;background:rgba(16,20,30,.62);color:#fff}
.gfp .gph-away .gfc-close:hover{background:#10141e}
.gph .gph-away .up-key{background:rgba(16,20,30,.62);color:#fff}
.gph-gone{position:absolute;inset:0;z-index:44;display:flex;align-items:center;pointer-events:none}

@supports (corner-shape:squircle){
${smooth('.gph-case', 46)}
${smooth('.gph-frame', 50)}
${smooth('.gph-shine', 45)}
${smooth('.gph-dock', 30)}
${smooth('.gph-tile>i', 14)}
}
@media (max-height:640px){.gph-wall svg{overflow:visible;transform:translateY(60px)}.gph-now{padding:2px 0 12px}.gph-now b{font-size:44px}.gph-now span{font-size:14.500px}.gph-tiles{gap:8px 0}.gph-dock{padding:8px 1px 5px;border-radius:26px}.gph-tile>i,.gph-picture{width:52px;height:52px}.gph-away{top:46px}.gph .gph-band{padding-bottom:6px}.gph-keys i{translate:0 -34px}}
@media (max-width:640px){.gfp.gph{justify-content:center;padding:0}.gph-away{right:8px;top:-54px;flex-direction:row}}
[data-touch] .gfp.gph{cursor:auto}
[data-touch] .gph canvas{touch-action:inherit}
[data-touch] .gph-hold{--gph-foot:44px}
[data-touch] .gfp .gpa-round{width:44px;height:44px}
[data-touch] .gpa-search{flex:none;height:44px}
[data-touch] .gph-away{display:none}
[data-touch] .gfp.gph[data-wide] .gph-home{flex:none;width:200px;height:44px;margin:0 auto;pointer-events:auto}
[data-touch] .gfp.gph:has(input:focus){padding-bottom:var(--kb)}
[data-touch] .gph:has(input:focus) .gph-hold{--gph-foot:10px}
[data-touch] .gph:has(input:focus) .gph-home{visibility:hidden}
[data-touch]:has(.gph[data-wide]) .up-touch{visibility:hidden}
@media (max-height:560px){
[data-touch] .gph-hold{height:calc(100% - 14px)}
[data-touch] .gph-hold:not([data-wide]){--gph-top:34px}
[data-touch] .gph:has(input:focus) .gph-hold:not([data-wide]){--gph-top:6px}
[data-touch] .gph:has(input:focus) .gph-status{visibility:hidden}
[data-touch] .gph-now{padding:0 0 8px}
[data-touch] .gph-now b{font-size:30px}
[data-touch] .gph-now span{margin:0;font-size:14px}
[data-touch] .gph-tiles{grid-template-columns:repeat(6,minmax(0,1fr));min-height:0;overflow-y:auto;padding:7px 3px 0;overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .gph-dock{padding-top:7px}
[data-touch] :is(.gph-tile>i,.gph-picture){width:44px;height:44px}
[data-touch] .gfp .gph-tile{gap:2px;font-size:12px;letter-spacing:-.03em}
}
@media (orientation:portrait) and (max-width:640px){
[data-touch]:has(.gph) .up-touch{visibility:hidden}
[data-touch] .gph-hold[data-wide]{width:min(420px,calc(100vw - 20px));height:min(560px,calc(100% - 20px))}
[data-touch] .gph-hold[data-wide] .gph-hand{display:none}
[data-touch] .gph-hold[data-wide] .gph-status::after{top:9px;left:50%;width:88px;height:25px;margin:0 0 0 -44px;background:#000}
}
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
.gph-tile:active>i{transform:scale(.9);filter:brightness(.8);transition-duration:.05s}
.gph button:not(.gph-tile):not(.gfc-line):not(.gph-home){transition:transform .12s ease-out}
.gph button:not(.gph-tile):not(.gfc-line):not(.gph-home):active{transform:scale(.95);transition-duration:.04s}
}
.gph-app{position:absolute;inset:calc(var(--gph-top)*-1) 0 calc(var(--gph-foot)*-1);padding:var(--gph-top) 0 var(--gph-foot);display:flex;flex-direction:column;background:${SCREEN};overflow:hidden;overflow:clip}
.gph-cover{position:absolute;inset:0;pointer-events:none;opacity:0}
.gph-hold[data-wide] .gph-app{background:none}
@keyframes gph-up{from{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-down{to{transform:translate(60px,112%) rotate(9deg)}}
@keyframes gph-wake{from{opacity:0;transform:translateY(70px) scale(1.12)}}
@keyframes gph-pop{from{opacity:0;transform:translateY(22px) scale(.6)}}
@keyframes gph-row{from{opacity:0;transform:translateY(16px)}}
@keyframes gph-turn{from{opacity:.2;transform:rotate(-24deg) scale(.72)}}
.gph .gfc-row+.gfc-row{border-top:1px solid ${HAIR}}
.gfp :is(.gpm-hit+.gpm-hit,.gms-talk+.gms-talk,.gpr-one+.gpr-one,.gpa-row+.gpa-row):not(:hover){background-image:linear-gradient(${HAIR},${HAIR});background-size:calc(100% - 70px) 1px;background-position:100% 0;background-repeat:no-repeat}
.gfp .gpa-round{flex:none;display:grid;place-items:center;width:38px;height:38px;padding:0;border-radius:50%;background:${FIELD};color:${TINT};line-height:0}
.gfp .gpa-round:hover{background:#e1e5ec}
.gfp .gpa-round[aria-pressed=true],.gfp .gpa-round[aria-checked=true]{background:${TINT};color:#fff}
.gpa-search{display:flex;align-items:center;gap:8px;margin:11px 14px 0;height:38px;padding:0 8px 0 11px;border-radius:12px;background:${FIELD};color:${TEXT_SOFT}}
.gph[data-menu-device=pad] .gpa-search .up-key{display:none}
.gpa-search:focus-within{box-shadow:inset 0 0 0 2px ${TINT}}
.gfp.gph .gpa-search input:focus{outline:none!important}
.gfp .gpa-search input{flex:1;min-width:0;height:100%;border:0;padding:0;background:none;color:${TEXT};font:inherit;font-size:16px;font-weight:500;outline:none;user-select:text;-webkit-user-select:text}
.gpa-search input::placeholder{color:${TEXT_SOFT};opacity:1}
.gpa-search input::-webkit-search-cancel-button{display:none}
.gpa-map{position:relative;flex:1;min-height:0;overflow:hidden;background:#a9cbd6;cursor:grab;touch-action:none}
.gpa-map[data-hand=drag]{cursor:grabbing}
.gpa-map canvas{position:absolute;inset:0;width:100%;height:100%}
.gfp.gph .gpa-map canvas:focus-visible{outline-offset:-4px}
.gpa-cross{display:none;position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;box-shadow:0 0 0 2px ${TEXT},inset 0 0 0 2px ${SCREEN};pointer-events:none}
.gpa-map[data-hand=aim] .gpa-cross{display:block}
.gpa-tools{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:8px}
.gfp .gpa-tools button{background:${SCREEN};box-shadow:0 1px 6px rgba(10,20,40,.28)}
.gfp .gpa-tools button:hover{background:${FIELD}}
.gph-soft{color:${TEXT_SOFT}}
.gph-shade{background:${FIELD}}
.gph-alert{color:${ALERT}}
`;

export function addPhoneStyle(): void {
  addStyle(STYLE_ID, STYLE);
}
