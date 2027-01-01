/** The creator's stylesheet: the main menu's colours and type, laid out as a workbench. */

import {
  BRIDGE,
  FOCUS,
  FOG,
  HAIR,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_SHADE,
  PARK,
  WELL,
  WELL_OVER,
  addPaperStyle,
  inkVeil,
  paperVeil,
} from './paper.js';

const STYLE_ID = 'upstart-creator-style';

/** Over the main menu, which is still there behind it. */
const CREATOR_Z = 41;

const STYLE = `
.gfc{position:fixed;inset:0;z-index:${String(CREATOR_Z)};display:grid;grid-template-columns:minmax(0,1fr) clamp(452px,44vw,640px);grid-template-rows:minmax(0,1fr);overflow:hidden;color:${INK};background:${PAPER_SHADE};
font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none}
.gfc *{box-sizing:border-box}
.gfc[data-menu-device=pad]{cursor:none}
.gfc :focus{outline:0}
.gfc :focus-visible,.gfc[data-menu-device=pad] :focus,.gfc[data-menu-device=keyboard] :focus{outline:3px solid ${FOCUS};outline-offset:2px}
.gfc button,.gfc input{font:inherit;color:inherit}
.gfc button{border:0;background:none;padding:0;cursor:inherit}
.gfc[data-menu-device=mouse] button,.gfc[data-menu-device=mouse] input[type=range]{cursor:pointer}
.gfc h1{margin:0;font-size:26px;line-height:1.2;font-weight:750;letter-spacing:-.015em}
.gfc h2{margin:0;font-size:14px;line-height:20px;font-weight:650}
.gfc p{margin:0}
.gfc-view{position:relative;min-width:0;background:radial-gradient(ellipse 75% 62% at 50% 44%,#f4f8fa 0%,#cddde6 58%,#a9c0cd 100%);touch-action:none;cursor:grab}
.gfc-view[data-turning]{cursor:grabbing}
.gfc-head{position:absolute;left:28px;top:24px;right:28px;pointer-events:none}
.gfc-head p{margin-top:4px;color:${INK_SOFT};font-size:13px;min-height:19px}
.gfc-tools{position:absolute;left:0;right:0;bottom:22px;display:flex;gap:8px;justify-content:center;cursor:default}
.gfc-view::after{content:'';position:absolute;left:0;right:0;bottom:0;height:150px;background:linear-gradient(0deg,${paperVeil(0.94)} 25%,${paperVeil(0)});pointer-events:none}
.gfc-view::before{content:'';position:absolute;left:0;right:0;top:0;height:96px;background:linear-gradient(180deg,${paperVeil(0.86)} 30%,${paperVeil(0)});pointer-events:none}
.gfc-tools,.gfc-hint,.gfc-head{z-index:1}
.gfc-hint{position:absolute;left:12px;right:12px;bottom:74px;text-align:center;font-size:13px;color:${INK_SOFT};pointer-events:none}
.gfc .gfc-button{padding:9px 14px;border-radius:8px;background:${PAPER};box-shadow:inset 0 0 0 1.5px ${inkVeil(0.5)};font-weight:600;white-space:nowrap}
.gfc .gfc-button:hover:not(:disabled){background:${PAPER_SHADE}}
.gfc button:disabled{color:${inkVeil(0.45)}}
.gfc[data-menu-device=mouse] button:disabled{cursor:default}
.gfc .gfc-go{background:${PARK};color:${PAPER};box-shadow:none;font-weight:700}
.gfc .gfc-go:hover:not(:disabled){background:#17573a}
.gfc .gfc-small{padding:6px 11px;font-size:13px;border-radius:7px}
.gfc-side{display:flex;flex-direction:column;min-height:0;background:${PAPER};box-shadow:inset 1px 0 0 ${HAIR}}
.gfc-name{padding:18px 24px 6px;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}
.gfc-name label{flex:1 0 100%;font-size:13px;color:${INK_SOFT}}
.gfc-field{flex:1;min-width:0;padding:8px 12px;border-radius:8px;border:1px solid ${inkVeil(0.5)};background:#fff;user-select:text;-webkit-user-select:text}
.gfc-field::placeholder{color:${INK_SOFT};opacity:1}
.gfc-reason{flex:1 0 100%;min-height:18px;font-size:12px;line-height:18px;color:${BRIDGE}}
.gfc-tabs{display:flex;gap:4px;margin:0 24px;padding:4px;border-radius:10px;background:${WELL}}
.gfc .gfc-tab{flex:1 1 auto;padding:7px 6px;border-radius:7px;font-weight:600;font-size:13px;text-align:center;color:${INK_SOFT}}
.gfc .gfc-tab:hover{background:${WELL_OVER}}
.gfc .gfc-tab[aria-selected=true],.gfc .gfc-tab[aria-checked=true]{background:${INK};color:${PAPER}}
.gfc-page{flex:1;min-height:0;overflow-y:auto;padding:18px 24px 24px;scrollbar-width:thin;scrollbar-color:${inkVeil(0.35)} transparent}
.gfc-section+.gfc-section{margin-top:20px}
.gfc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gfc-section>h2,.gfc-section>.gfc-row:first-child{margin-bottom:8px}
.gfc-note{font-size:13px;color:${INK_SOFT}}
.gfc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.gfc-tiles[data-large]{grid-template-columns:repeat(auto-fill,minmax(124px,1fr))}
.gfc .gfc-tile{position:relative;display:block;width:100%;padding:0 0 7px;border-radius:10px;overflow:hidden;background:${WELL};font-size:12.5px;line-height:17px;font-weight:600;text-align:center}
.gfc .gfc-tile:hover{background:${WELL_OVER}}
.gfc .gfc-tile[aria-checked=true]{background:${paperVeil(1)};box-shadow:inset 0 0 0 2px ${PARK}}
.gfc-tile canvas{display:block;width:100%;aspect-ratio:1;margin-bottom:3px}
.gfc-tile span{display:block;padding:0 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfc-slot{position:relative}
.gfc .gfc-remove{position:absolute;right:5px;top:5px;width:26px;height:26px;border-radius:13px;background:${paperVeil(0.92)};display:grid;place-items:center}
.gfc .gfc-remove:hover{background:${BRIDGE};color:${PAPER}}
.gfc-empty{display:grid;place-items:center;min-height:148px;border-radius:10px;border:1px dashed ${inkVeil(0.4)};font-size:13px;font-weight:600}
.gfc button.gfc-empty{border:1px dashed ${inkVeil(0.4)};width:100%}
.gfc-tiles+.gfc-slide,.gfc-slide+.gfc-swatches,.gfc-layers+.gfc-slide{margin-top:10px}
.gfc-swatches{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.gfc .gfc-swatch{width:30px;height:30px;border-radius:15px;box-shadow:inset 0 0 0 1px ${inkVeil(0.3)}}
.gfc .gfc-swatch[aria-checked=true]{box-shadow:0 0 0 2px ${PAPER},0 0 0 4px ${PARK}}
.gfc-custom{margin-top:10px;padding:10px 14px;border-radius:10px;background:${WELL}}
.gfc-slide{display:grid;grid-template-columns:92px minmax(0,1fr) 40px;gap:10px;align-items:center;min-height:32px;font-size:13px}
.gfc-slide output{text-align:right;font-variant-numeric:tabular-nums;color:${INK_SOFT}}
.gfc-slide input{width:100%;height:22px;margin:0;accent-color:${PARK};border-radius:6px}
.gfc-hex{width:104px;padding:5px 9px;border-radius:7px;border:1px solid ${inkVeil(0.5)};background:#fff;font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}
.gfc-foot{display:flex;gap:10px;align-items:center;padding:12px 24px 16px;border-top:1px solid ${HAIR}}
.gfc-foot .gfc-status{flex:1;min-width:0;font-size:13px;line-height:18px;color:${INK_SOFT}}
.gfc-status[data-tone=bad]{color:${BRIDGE}}
.gfc-foot .gfc-button{padding:11px 20px}
.gfc-shirt{display:grid;grid-template-columns:minmax(0,400px) minmax(148px,1fr);gap:14px;align-items:start;margin-top:12px}
.gfc-flat{position:relative;width:100%;max-width:400px;border-radius:12px;overflow:hidden;background:${PAPER_SHADE};touch-action:none}
.gfc-flat canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.gfc-does{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.gfc-does .gfc-button{padding:7px 4px;font-size:12.5px;text-align:center;border-radius:7px}
.gfc-does .gfc-wide{grid-column:1/-1}
.gfc-layers{display:flex;flex-wrap:wrap;gap:8px}
.gfc .gfc-layer{width:52px;height:52px;border-radius:9px;background:repeating-conic-gradient(#fff 0 25%,#dfe3e8 0 50%) 0 0/14px 14px;padding:4px}
.gfc .gfc-layer[aria-checked=true]{box-shadow:0 0 0 2px ${PARK}}
.gfc-layer canvas{width:100%;height:100%;display:block}
.gfc-stickers{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px}
.gfc .gfc-sticker{aspect-ratio:1;border-radius:10px;background:${WELL};padding:5px}
.gfc .gfc-sticker:hover{background:${WELL_OVER}}
.gfc-sticker img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}
.gfc-fonts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0 10px}
.gfc .gfc-font{padding:7px 4px;border-radius:8px;background:${WELL};font-size:16px;line-height:22px}
.gfc .gfc-font[aria-checked=true]{box-shadow:inset 0 0 0 2px ${PARK}}
.gfc-drop{position:absolute;inset:14px;z-index:3;display:none;place-items:center;border-radius:16px;border:3px dashed ${PARK};background:${paperVeil(0.8)};font-size:22px;font-weight:700;pointer-events:none}
.gfc[data-dropping] .gfc-drop{display:grid;align-items:start;padding-top:40px}
.gfc.gfc-ask{z-index:${String(CREATOR_Z + 1)};grid-template-columns:minmax(0,1fr);place-items:center;background:${FOG}}
.gfc-ask>div{width:min(420px,88%);padding:24px;border-radius:14px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK}}
.gfc-ask h2{font-size:20px;line-height:26px}
.gfc-ask p{margin:6px 0 18px;color:${INK_SOFT}}
@media (max-width:1100px){.gfc h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.gfc{grid-template-columns:minmax(0,1fr) 500px}.gfc-name{padding:14px 18px 4px}.gfc-tabs{margin:0 18px}.gfc-page{padding:14px 18px 20px}.gfc-foot{padding:10px 18px 12px}
.gfc-head{left:18px;top:16px;right:18px}.gfc-head h1{font-size:22px}.gfc-tools{gap:6px;bottom:16px}.gfc-tools .gfc-button{padding:8px 10px;font-size:13px}.gfc-hint{bottom:60px}}
@media (max-width:760px){.gfc{grid-template-columns:minmax(0,1fr);grid-template-rows:38vh minmax(0,1fr)}}
@media (prefers-reduced-motion:no-preference){.gfc .gfc-button,.gfc .gfc-tile,.gfc .gfc-tab,.gfc .gfc-sticker{transition:background-color .12s}}
[data-touch] .gfc .gfc-button{min-width:44px;min-height:44px}
[data-touch] .gfc-field{min-height:44px;font-size:16px}
[data-touch] .gfc-name{flex-wrap:wrap;padding:6px 10px 0}
[data-touch] .gfc-name label{flex:none}
[data-touch] .gfc-reason{min-height:0}
[data-touch] .gfc-tabs{position:relative;margin:6px 10px 0;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:none}
[data-touch] .gfc .gfc-tab{flex:1 0 auto;min-height:44px;padding:7px 8px}
[data-touch] .gfc-page{padding:10px 10px 14px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
[data-touch] .gfc .gfc-swatch{width:44px;height:44px;border-radius:22px}
[data-touch] .gfc-slide{min-height:44px}
[data-touch] .gfc-slide input{height:44px}
[data-touch] .gfc .gfc-remove{right:0;top:0;width:44px;height:44px;border-radius:0 10px 0 22px;background:${INK}}
[data-touch] .gfc-hint{bottom:56px}
[data-touch] .gfc-view[data-turned] .gfc-hint{display:none}
[data-touch] .gfc-head{top:calc(8px + var(--sa-t))}
[data-touch] .gfc-tools{bottom:6px;gap:6px}
[data-touch] .gfc-tools .gfc-button{padding:8px}
[data-touch] .gfc-foot{padding:8px 10px calc(8px + var(--sa-b))}
[data-touch] .gfc-foot .gfc-button{flex:1;padding:8px 12px;text-align:center}
[data-touch] .gfc-foot .gfc-status{position:absolute;z-index:2;left:calc(8px + var(--sa-l));top:calc(6px + var(--sa-t));flex:none;max-width:calc(100% - 16px);padding:6px 10px;border-radius:8px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};color:${INK}}
[data-touch] .gfc-status:empty{display:none}
[data-touch] .gfc-shirt{grid-template-columns:minmax(0,1fr)}
[data-touch] .gfc-flat{max-width:min(80%,300px);justify-self:center}
@media (max-width:760px){[data-touch] .gfc{grid-template-rows:min(34vh,280px) minmax(0,1fr)}}
@media (orientation:landscape) and (max-height:540px){
[data-touch] .gfc{grid-template-columns:minmax(0,42%) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;padding:0 var(--sa-r) 0 var(--sa-l);background:${PAPER}}
[data-touch] .gfc-side{display:contents}
[data-touch] .gfc-view{grid-column:1;grid-row:1/4}
[data-touch] .gfc-foot{grid-column:1;grid-row:4;border-top:0}
[data-touch] .gfc-name{grid-column:2;grid-row:1}
[data-touch] .gfc-tabs{grid-column:2;grid-row:2}
[data-touch] .gfc-page{grid-column:2;grid-row:3/5;padding-bottom:calc(14px + var(--sa-b))}
[data-touch] .gfc-foot .gfc-status{max-width:calc(42% - 16px)}
}
`;

export function installCreatorStyle(): void {
  // The safe areas a phone's layout keeps clear of are declared there.
  addPaperStyle();
  if (document.getElementById(STYLE_ID) !== null) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.append(style);
}
