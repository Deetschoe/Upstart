/** How the laptop looks: a light desk, with the agent's changes lying on it as paper. */

import {
  ON_STREET_BAD,
  ON_STREET_GOOD,
  addStyle,
  BRIDGE,
  FOCUS,
  HAIR,
  INK,
  INK_SOFT,
  inkVeil,
  PAPER,
  PAPER_SHADE,
  paperVeil,
  PARK,
  WELL,
} from '../ui/paper.js';

const STYLE = `
.gfl-pick{flex:1;min-height:0;overflow-y:auto;padding:20px 26px;display:flex;flex-direction:column;gap:8px}
.gfl-how{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 8px;padding:0;list-style:none}
.gfl-how li{display:flex;align-items:center;justify-content:center;gap:9px;padding:11px 8px;border-radius:9px;background:${WELL};font-weight:700;font-size:15px}
.gfl-how li svg{flex:none}
.gfl-how .gfp-key{margin:0}
.gfp .gfl-job{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:0 14px;align-items:center;padding:10px 16px 10px 12px;border-radius:9px;background:${PAPER};box-shadow:0 0 0 1px ${HAIR}}
.gfp .gfl-job:hover{background:#fff;box-shadow:0 0 0 1.5px ${INK}}
.gfl-job>i{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:${PAPER};color:${INK}}
.gfp .gfl-job:disabled{background:${WELL};cursor:default}
.gfl-job:disabled b,.gfl-job:disabled em{opacity:.5}
.gfl-job>i.gfl-moon{background:#1d2a4d;color:#ffe9a8}
.gfl-job b{font-size:16px;font-weight:700}
.gfl-job b small{margin-left:9px;font-size:14px;font-weight:500;color:${INK_SOFT}}
.gfl-job>span{grid-column:2;color:${INK_SOFT};font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfl-job>i,.gfl-job em{grid-row:1/3}
.gfl-job em{grid-column:3;font-style:normal;font-weight:800;font-size:22px;color:${PARK};text-align:right;font-variant-numeric:tabular-nums}
.gfl-dots{display:flex;gap:4px;justify-content:flex-end;margin-top:3px}
.gfl-dots i{width:8px;height:8px;border-radius:50%;background:${inkVeil(0.2)}}
.gfl-dots i[data-on]{background:#d98a22}

.gfl-run{flex:1;min-height:0;display:flex;flex-direction:column;padding:14px 22px 16px;gap:10px}
.gfl-goal{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 20px;align-items:end}
.gfl-pay{display:flex;align-items:center;gap:8px;min-width:112px;font-size:32px;font-weight:800;line-height:1;color:${PARK};font-variant-numeric:tabular-nums}
.gfl-pay small{font-size:14px;font-weight:650;color:${INK_SOFT}}
.gfl-track{position:relative;padding-top:23px}
.gfl-cells{display:grid;grid-template-columns:repeat(50,1fr);gap:2px}
.gfl-cells i{display:block;height:17px;border-radius:3px;background:${inkVeil(0.14)}}
.gfl-cells i[data-on]{background:${PARK}}
.gfl-flag{position:absolute;top:0;bottom:-3px;border-left:2px solid ${INK};display:flex;align-items:flex-start;gap:4px;padding-left:5px;font-size:14px;line-height:18px;font-weight:700;white-space:nowrap}
.gfl-flag[data-on]{color:${PARK};border-color:${PARK}}
.gfl-green{position:absolute;left:0;top:0;font-size:14px;line-height:18px;font-weight:700}
.gfl-tally{display:flex;gap:14px;font-size:17px;font-weight:800;font-variant-numeric:tabular-nums}
.gfl-tally span{display:flex;align-items:center;gap:5px}
.gfl-tally [data-kind=streak]{color:#8a5410}
.gfl-tally [data-kind=slop]{color:${BRIDGE}}
.gfl-tally [data-none]{opacity:.45}

.gfl-desk{flex:1;min-height:0;display:grid;grid-template-columns:148px minmax(0,1fr) 148px;gap:18px;align-items:stretch}
.gfp .gfl-say{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;border-radius:14px;text-align:center;color:#fff;font-weight:800;font-size:19px;transition:transform .09s,background-color .15s}
.gfl-say .gfp-key{margin:0}
.gfl-say[data-kind=no]{background:#74302f}
.gfl-say[data-kind=no]:hover{background:#8c3b39}
.gfl-say[data-kind=yes]{background:#245f42}
.gfl-say[data-kind=yes]:hover{background:#2c7350}
.gfl-say:active,.gfl-say[data-hit]{transform:scale(.955)}
.gfl-desk:has([data-try]) .gfl-say:not([data-try]){opacity:.4;outline:none!important}
.gfl-say[data-try]{box-shadow:0 0 0 4px ${FOCUS}}
.gfl-say dl{margin:5px 0 0;display:grid;grid-template-columns:auto auto;gap:2px 8px;font-size:14px;line-height:1.35;font-weight:650;text-align:left}
.gfl-say dt{color:rgba(255,255,255,.86)}
.gfl-say dd{margin:0;text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
.gfl-say dd[data-tone=good]{color:#b5f0c4}
.gfl-say dd[data-tone=bad]{color:#ffd0c4}
.gfl-pile{position:relative;min-height:0}
.gfl-card{position:absolute;inset:0 0 auto;max-height:100%;border-radius:5px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};overflow:hidden}
.gfl-card[data-under]{transform:translateY(9px) rotate(1.1deg) scale(.985);filter:brightness(.93);box-shadow:none}
.gfl-card header{display:flex;align-items:center;gap:8px;padding:9px 18px;background:${PAPER_SHADE};font:700 14px/1.4 ui-monospace,Menlo,Consolas,monospace}
.gfl-card h3{margin:0;padding:14px 18px 0;display:flex;align-items:center;gap:7px;font-size:14px;font-weight:700;color:${INK_SOFT}}
.gfl-card p{padding:3px 18px 0;font-size:23px;line-height:1.3;font-weight:750;letter-spacing:-.01em}
.gfl-card pre{margin:6px 12px 0;padding:8px 10px;border-radius:4px;font:600 17px/1.4 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.gfl-card pre[data-sign=minus]{background:#f3d3c8;color:#7c2413;text-decoration:line-through;text-decoration-thickness:1px}
.gfl-card pre[data-sign=plus]{background:#cfe6d0;color:#0f4a2f}
.gfl-card pre:last-of-type{margin-bottom:18px}
.gfl-fuse{height:7px;background:rgba(23,35,58,.16)}
.gfl-fuse span{display:block;height:100%;background:#d98a22;transform-origin:left}
.gfl-fuse[data-calm] span{background:#3c87b8}
.gfl-fuse[data-low] span{background:${BRIDGE}}
.gfl-stamp{position:absolute;right:20px;top:52px;padding:5px 14px;border:4px solid;border-radius:7px;font-size:30px;font-weight:850;letter-spacing:.04em;line-height:1.1;transform:rotate(-9deg);background:${paperVeil(0.86)}}
.gfl-stamp[data-tone=good]{color:${PARK}}
.gfl-stamp[data-tone=bad]{color:${BRIDGE}}
.gfl-gain{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);display:flex;gap:10px;padding:6px 16px;border-radius:7px;background:${INK};font-size:21px;font-weight:850;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfl-gain[data-tone=good]{color:${ON_STREET_GOOD}}
.gfl-gain[data-tone=bad]{color:${ON_STREET_BAD}}
.gfl-said{display:flex;align-items:center;justify-content:center;gap:9px;min-height:28px;font-size:16px;line-height:1.35;font-weight:650;text-align:center}
.gfl-said svg{flex:none}
.gfl-said[data-tone=good] svg{color:${PARK}}
.gfl-said[data-tone=bad]{color:${BRIDGE}}
.gfl-foot{display:grid;grid-template-columns:1fr 1.7fr;gap:14px}
.gfp .gfl-foot button,.gfp .gfl-end button{display:flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:9px 14px;border-radius:11px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};font-weight:750;font-size:16px;text-align:center}
.gfl-foot .gfp-key{margin:0}
.gfp .gfl-foot button:hover:not([aria-disabled=true]),.gfp .gfl-end button:hover{background:${PAPER_SHADE}}
.gfp .gfl-foot button[aria-disabled=true]{color:${INK_SOFT};cursor:default}
.gfp .gfl-foot [data-kind=ship]:not([aria-disabled=true]){background:${PARK};color:${PAPER};font-size:18px;font-weight:850}
.gfp .gfl-foot [data-kind=ship]:hover:not([aria-disabled=true]){background:#17573a}

.gfl-end{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;overflow:hidden}
.gfl-slip{width:min(390px,100%);padding:20px 26px 24px;background:${PAPER};color:${INK};box-shadow:0 0 0 1.5px ${INK};
clip-path:polygon(0 0,100% 0,100% calc(100% - 8px),95% 100%,90% calc(100% - 8px),85% 100%,80% calc(100% - 8px),75% 100%,70% calc(100% - 8px),65% 100%,60% calc(100% - 8px),55% 100%,50% calc(100% - 8px),45% 100%,40% calc(100% - 8px),35% 100%,30% calc(100% - 8px),25% 100%,20% calc(100% - 8px),15% 100%,10% calc(100% - 8px),5% 100%,0 calc(100% - 8px))}
.gfl-slip h2{display:flex;align-items:center;gap:10px;font-size:29px;font-weight:850;letter-spacing:-.02em}
.gfl-slip[data-tone=good] h2{color:${PARK}}
.gfl-slip[data-tone=bad] h2{color:${BRIDGE}}
.gfl-slip>p{margin:5px 0 12px;font-size:16px;font-weight:550}
.gfl-slip dl{margin:0;display:grid;grid-template-columns:22px 1fr auto;gap:6px 9px;align-items:center;padding:11px 0;border-top:2px dashed rgba(23,35,58,.35);font-size:16px;font-weight:650}
.gfl-slip dt{margin:0}
.gfl-slip dd{margin:0;font-weight:800;font-variant-numeric:tabular-nums}
.gfl-slip dd[data-tone=bad]{color:${BRIDGE}}
.gfl-slip [data-wait]{visibility:hidden}
.gfl-total{display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:3px solid ${INK};font-size:44px;line-height:1;font-weight:850;color:${PARK};font-variant-numeric:tabular-nums}
.gfl-end>div:last-child{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:min(420px,100%)}
@media (max-width:760px){
.gfl-run{padding:10px 12px}.gfl-goal{grid-template-columns:auto minmax(0,1fr);gap:8px 12px}.gfl-tally{grid-column:1/3}
.gfl-desk{grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1fr) auto}.gfl-pile{grid-column:1/3;grid-row:1}.gfl-how{grid-template-columns:1fr}
}
@media (max-height:600px){
.gfl-run{gap:6px;padding:8px 16px 10px}.gfl-card h3{padding-top:8px}.gfl-card p{font-size:18px}.gfl-card pre{font-size:15px;padding:5px 10px}.gfl-card pre:last-of-type{margin-bottom:10px}
}
@media (prefers-reduced-motion:reduce){.gfl-card[data-gone]{display:none}}
[data-touch] .gfl-pick{padding:10px 14px}
[data-touch] .gfl-how{grid-template-columns:repeat(3,auto);gap:6px;margin:0 0 4px}
[data-touch] .gfl-how li{gap:6px;padding:6px 4px;font-size:13px;line-height:1.2}
[data-touch] .gfl-card{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
[data-touch] .gfl-card p{font-size:17px}
[data-touch] .gfl-card pre{margin:4px 8px 0;padding:5px 8px;font-size:14px}
[data-touch] .gfl-card pre:last-of-type{margin-bottom:8px}
[data-touch] .gfl-card header{padding:4px 12px}
[data-touch] .gfl-card h3{padding:6px 12px 0}
[data-touch] .gfl-card p{padding:1px 12px 0}
[data-touch] .gfl-said{font-size:14px}
[data-touch] .gfl-flag{flex-direction:row-reverse;transform:translateX(-100%);padding:0 5px 0 0;border-width:0 2px 0 0;border-right-style:solid}
[data-touch] .gfp-meter[style*=hidden]{display:none}
[data-touch] .gfl-end{gap:10px;padding:10px;overflow-y:auto;justify-content:safe center}
[data-touch] .gfl-say svg{width:30px;height:30px}
@media (orientation:landscape) and (max-height:560px){
[data-touch] .gfp-bar{padding:5px 14px}
[data-touch] .gfl-run{display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) minmax(118px,22%);gap:6px 10px;padding:6px 10px 8px}
[data-touch] .gfl-goal{grid-column:1/3;grid-template-columns:auto minmax(0,1fr) auto;gap:0 14px}
[data-touch] .gfl-tally{grid-column:3;font-size:15px;gap:10px}
[data-touch] .gfl-card :is(header,h3){padding-top:3px;font-size:13px}
[data-touch] .gfl-pay{font-size:24px;min-width:84px}
[data-touch] .gfl-desk{grid-row:2/4;grid-template:minmax(0,1fr)/84px minmax(0,1fr) 84px;gap:8px}
[data-touch] .gfl-pile{grid-area:1/2}
[data-touch] .gfl-say{font-size:16px}
[data-touch] .gfl-say dl{font-size:12px;gap:0 5px}
[data-touch] .gfl-foot{grid-template-columns:1fr;gap:6px}
[data-touch] .gfp .gfl-foot button{padding:5px 8px;font-size:14px}
[data-touch] .gfl-end{flex-direction:row}
[data-touch] .gfl-end>div:last-child{grid-template-columns:1fr;width:190px}
[data-touch] .gfl-slip{padding:12px 20px 18px}
[data-touch] .gfl-slip h2{font-size:22px}
[data-touch] .gfl-slip>p{margin:2px 0 6px;font-size:14px}
[data-touch] .gfl-slip dl{gap:3px 9px;padding:6px 0;font-size:14px}
[data-touch] .gfl-total{padding-top:6px;font-size:30px}
}
@media (orientation:portrait) and (max-width:760px){
[data-touch] .gfp-bar{gap:10px;padding:8px 12px}
[data-touch] .gfp-bar .gfp-meter>span{width:44px}
[data-touch] .gfl-tally{grid-area:1/2;justify-content:end}
[data-touch] .gfl-track{grid-area:2/1/3/3}
[data-touch] .gfl-pay{font-size:26px}
[data-touch] .gfl-how li{flex-direction:column;text-align:center}
[data-touch] .gfl-job b small{display:block;margin:0}
[data-touch] .gfl-desk{gap:10px}
[data-touch] .gfp .gfl-say{display:grid;grid-template-columns:auto auto;justify-content:center;gap:0 7px;padding:7px 4px;font-size:17px}
[data-touch] .gfl-say>span:has(.gfp-key){display:none}
[data-touch] .gfl-say dl{grid-column:1/3;margin:2px 0 0;font-size:13px}
[data-touch] .gfl-foot{gap:10px}
[data-touch] .gfp .gfl-foot button{padding:6px 8px;font-size:14px;line-height:1.2}
}
@media (orientation:landscape) and (max-width:600px){
[data-touch] .gfl-flag{font-size:0}
[data-touch] .gfl-card header{display:none}
[data-touch] .gfl-run{grid-template-columns:minmax(0,1fr) 104px}
[data-touch] .gfl-desk{grid-template-columns:68px minmax(0,1fr) 68px;gap:6px}
[data-touch] .gfl-card p{font-size:15px}
}
@media (max-width:350px){
[data-touch] .gfl-flag{font-size:0}
[data-touch] .gfl-card :is(header,h3){display:none}
[data-touch] .gfl-run{gap:6px}
}
@media (prefers-reduced-motion:no-preference){
.gfl-cells i{transition:background-color .25s}
.gfl-card[data-fresh]{animation:gfl-deal .16s ease-out}
.gfl-card[data-gone=yes]{animation:gfl-yes .46s ease-in forwards}
.gfl-card[data-gone=no]{animation:gfl-no .46s ease-in forwards}
.gfl-stamp{animation:gfl-stamp .1s ease-in}
.gfl-gain{animation:gfl-gain 1s ease-out forwards}
.gfl-foot [data-kind=ship]:not([aria-disabled=true]),.gfl-say[data-try]{animation:gfl-glow .8s ease-in-out infinite alternate}
.gfl-slip{animation:gfl-print .42s ease-out}
.gfl-slip dt:not([data-wait]),.gfl-slip dd:not([data-wait]){animation:gfl-line .16s ease-out}
}
@keyframes gfl-deal{from{transform:translateY(9px) rotate(1.1deg) scale(.985);filter:brightness(.93)}}
@keyframes gfl-yes{35%{transform:none;opacity:1}to{transform:translate(62%,-14px) rotate(7deg);opacity:0}}
@keyframes gfl-no{35%{transform:none;opacity:1}to{transform:translate(-62%,22px) rotate(-8deg);opacity:0}}
@keyframes gfl-stamp{from{transform:rotate(-3deg) scale(1.9);opacity:0}}
@keyframes gfl-gain{0%{opacity:0;transform:translate(-50%,16px)}14%,70%{opacity:1;transform:translate(-50%,0)}to{opacity:0;transform:translate(-50%,-14px)}}
@keyframes gfl-glow{to{box-shadow:0 0 0 6px rgba(29,106,71,.35)}}
@keyframes gfl-print{from{transform:translateY(-60px);opacity:0}}
@keyframes gfl-line{from{transform:translateX(-8px);opacity:0}}
`;

export function addLaptopStyle(): void {
  addStyle('upstart-laptop-style', STYLE);
}
