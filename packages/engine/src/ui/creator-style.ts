/** The creator's stylesheet: the main menu's colours and type, laid out as a workbench. */

const STYLE_ID = 'grandfun-creator-style';

/** Over the main menu, which is still there behind it. */
const CREATOR_Z = 41;

const STYLE = `
.gfc{position:fixed;inset:0;z-index:${String(CREATOR_Z)};display:grid;grid-template-columns:minmax(0,1fr) clamp(452px,44vw,640px);grid-template-rows:minmax(0,1fr);overflow:hidden;color:#e8edf7;background:#0f1420;
font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none}
.gfc *{box-sizing:border-box}
.gfc[data-menu-device=pad]{cursor:none}
.gfc :focus{outline:0}
.gfc :focus-visible,.gfc[data-menu-device=pad] :focus,.gfc[data-menu-device=keyboard] :focus{outline:3px solid #fff;outline-offset:2px}
.gfc button,.gfc input{font:inherit;color:inherit}
.gfc button{border:0;background:none;padding:0;cursor:inherit}
.gfc[data-menu-device=mouse] button,.gfc[data-menu-device=mouse] input[type=range]{cursor:pointer}
.gfc h1{margin:0;font-size:26px;line-height:1.2;font-weight:750;letter-spacing:-.015em}
.gfc h2{margin:0;font-size:14px;line-height:20px;font-weight:650}
.gfc p{margin:0}
.gfc-view{position:relative;min-width:0;background:radial-gradient(ellipse 75% 62% at 50% 44%,#34455f 0%,#1d2738 58%,#121826 100%);touch-action:none;cursor:grab}
.gfc-view[data-turning]{cursor:grabbing}
.gfc-head{position:absolute;left:28px;top:24px;right:28px;pointer-events:none}
.gfc-head p{margin-top:4px;color:rgba(232,237,247,.8);font-size:13px;min-height:19px}
.gfc-tools{position:absolute;left:0;right:0;bottom:22px;display:flex;gap:8px;justify-content:center;cursor:default}
.gfc-view::after{content:'';position:absolute;left:0;right:0;bottom:0;height:150px;background:linear-gradient(0deg,rgba(13,18,28,.94) 25%,rgba(13,18,28,0));pointer-events:none}
.gfc-view::before{content:'';position:absolute;left:0;right:0;top:0;height:96px;background:linear-gradient(180deg,rgba(13,18,28,.82) 30%,rgba(13,18,28,0));pointer-events:none}
.gfc-tools,.gfc-hint,.gfc-head{z-index:1}
.gfc-hint{position:absolute;left:12px;right:12px;bottom:74px;text-align:center;font-size:13px;color:rgba(232,237,247,.82);pointer-events:none}
.gfc .gfc-button{padding:9px 14px;border-radius:8px;background:#2b3140;font-weight:600;white-space:nowrap}
.gfc .gfc-button:hover:not(:disabled){background:#394154}
.gfc button:disabled{color:rgba(232,237,247,.45)}
.gfc[data-menu-device=mouse] button:disabled{cursor:default}
.gfc .gfc-go{background:#5ec27a;color:#0d1119;font-weight:700}
.gfc .gfc-go:hover:not(:disabled){background:#74d28e}
.gfc .gfc-small{padding:6px 11px;font-size:13px;border-radius:7px}
.gfc-side{display:flex;flex-direction:column;min-height:0;background:#131926;box-shadow:inset 1px 0 0 rgba(232,237,247,.12)}
.gfc-name{padding:18px 24px 6px;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}
.gfc-name label{flex:1 0 100%;font-size:13px;color:rgba(232,237,247,.8)}
.gfc-field{flex:1;min-width:0;padding:8px 12px;border-radius:8px;border:1px solid rgba(232,237,247,.34);background:rgba(255,255,255,.06);user-select:text;-webkit-user-select:text}
.gfc-field:read-only{border-color:transparent;font-weight:650}
.gfc-reason{flex:1 0 100%;min-height:18px;font-size:12px;line-height:18px;color:#f0b95a}
.gfc-tabs{display:flex;gap:4px;margin:0 24px;padding:4px;border-radius:10px;background:rgba(232,237,247,.08)}
.gfc .gfc-tab{flex:1 1 auto;padding:7px 6px;border-radius:7px;font-weight:600;font-size:13px;text-align:center;color:rgba(232,237,247,.86)}
.gfc .gfc-tab:hover{background:rgba(232,237,247,.1)}
.gfc .gfc-tab[aria-selected=true],.gfc .gfc-tab[aria-checked=true]{background:#e8edf7;color:#0d1119}
.gfc-page{flex:1;min-height:0;overflow-y:auto;padding:18px 24px 24px;scrollbar-width:thin;scrollbar-color:rgba(232,237,247,.3) transparent}
.gfc-section+.gfc-section{margin-top:20px}
.gfc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gfc-section>h2,.gfc-section>.gfc-row:first-child{margin-bottom:8px}
.gfc-note{font-size:13px;color:rgba(232,237,247,.76)}
.gfc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.gfc-tiles[data-large]{grid-template-columns:repeat(auto-fill,minmax(124px,1fr))}
.gfc .gfc-tile{position:relative;display:block;width:100%;padding:0 0 7px;border-radius:10px;overflow:hidden;background:#222a3a;font-size:12.5px;line-height:17px;font-weight:600;text-align:center}
.gfc .gfc-tile:hover{background:#2c3549}
.gfc .gfc-tile[aria-checked=true]{background:#2d3a4a;box-shadow:inset 0 0 0 2px #5ec27a}
.gfc-tile canvas{display:block;width:100%;aspect-ratio:1;margin-bottom:3px}
.gfc-tile span{display:block;padding:0 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfc-slot{position:relative}
.gfc .gfc-remove{position:absolute;right:5px;top:5px;width:26px;height:26px;border-radius:13px;background:rgba(13,17,25,.82);display:grid;place-items:center}
.gfc .gfc-remove:hover{background:#c94f4a}
.gfc-empty{display:grid;place-items:center;min-height:148px;border-radius:10px;border:1px dashed rgba(232,237,247,.36);font-size:13px;font-weight:600}
.gfc button.gfc-empty{border:1px dashed rgba(232,237,247,.36);width:100%}
.gfc-tiles+.gfc-slide,.gfc-slide+.gfc-swatches,.gfc-layers+.gfc-slide{margin-top:10px}
.gfc-swatches{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.gfc .gfc-swatch{width:30px;height:30px;border-radius:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
.gfc .gfc-swatch[aria-checked=true]{box-shadow:0 0 0 2px #131926,0 0 0 4px #5ec27a}
.gfc-custom{margin-top:10px;padding:10px 14px;border-radius:10px;background:rgba(232,237,247,.07)}
.gfc-slide{display:grid;grid-template-columns:92px minmax(0,1fr) 40px;gap:10px;align-items:center;min-height:32px;font-size:13px}
.gfc-slide output{text-align:right;font-variant-numeric:tabular-nums;color:rgba(232,237,247,.76)}
.gfc-slide input{width:100%;height:22px;margin:0;accent-color:#5ec27a;border-radius:6px}
.gfc-hex{width:104px;padding:5px 9px;border-radius:7px;border:1px solid rgba(232,237,247,.34);background:rgba(255,255,255,.06);font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}
.gfc-foot{display:flex;gap:10px;align-items:center;padding:12px 24px 16px;border-top:1px solid rgba(232,237,247,.12)}
.gfc-foot .gfc-status{flex:1;min-width:0;font-size:13px;line-height:18px;color:rgba(232,237,247,.9)}
.gfc-status[data-tone=bad]{color:#ffb9a8}
.gfc-foot .gfc-button{padding:11px 20px}
.gfc-shirt{display:grid;grid-template-columns:minmax(0,400px) minmax(148px,1fr);gap:14px;align-items:start;margin-top:12px}
.gfc-flat{position:relative;width:100%;max-width:400px;border-radius:12px;overflow:hidden;background:#0d121c;touch-action:none}
.gfc-flat canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.gfc-does{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.gfc-does .gfc-button{padding:7px 4px;font-size:12.5px;text-align:center;border-radius:7px}
.gfc-does .gfc-wide{grid-column:1/-1}
.gfc-layers{display:flex;flex-wrap:wrap;gap:8px}
.gfc .gfc-layer{width:52px;height:52px;border-radius:9px;background:repeating-conic-gradient(#323b4d 0 25%,#283142 0 50%) 0 0/14px 14px;padding:4px}
.gfc .gfc-layer[aria-checked=true]{box-shadow:0 0 0 2px #5ec27a}
.gfc-layer canvas{width:100%;height:100%;display:block}
.gfc-stickers{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px}
.gfc .gfc-sticker{aspect-ratio:1;border-radius:10px;background:#222a3a;padding:5px}
.gfc .gfc-sticker:hover{background:#303a50}
.gfc-sticker img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}
.gfc-fonts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0 10px}
.gfc .gfc-font{padding:7px 4px;border-radius:8px;background:#222a3a;font-size:16px;line-height:22px}
.gfc .gfc-font[aria-checked=true]{box-shadow:inset 0 0 0 2px #5ec27a}
.gfc-drop{position:absolute;inset:14px;z-index:3;display:none;place-items:center;border-radius:16px;border:3px dashed #5ec27a;background:rgba(13,17,25,.5);font-size:22px;font-weight:700;pointer-events:none}
.gfc[data-dropping] .gfc-drop{display:grid;align-items:start;padding-top:40px}
.gfc.gfc-ask{z-index:${String(CREATOR_Z + 1)};grid-template-columns:minmax(0,1fr);place-items:center;background:rgba(8,11,18,.68)}
.gfc-ask>div{width:min(420px,88%);padding:24px;border-radius:14px;background:#1a2130;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.gfc-ask h2{font-size:20px;line-height:26px}
.gfc-ask p{margin:6px 0 18px;color:rgba(232,237,247,.82)}
@media (max-width:1100px){.gfc h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.gfc{grid-template-columns:minmax(0,1fr) 500px}.gfc-name{padding:14px 18px 4px}.gfc-tabs{margin:0 18px}.gfc-page{padding:14px 18px 20px}.gfc-foot{padding:10px 18px 12px}
.gfc-head{left:18px;top:16px;right:18px}.gfc-head h1{font-size:22px}.gfc-tools{gap:6px;bottom:16px}.gfc-tools .gfc-button{padding:8px 10px;font-size:13px}.gfc-hint{bottom:60px}}
@media (max-width:760px){.gfc{grid-template-columns:minmax(0,1fr);grid-template-rows:38vh minmax(0,1fr)}}
@media (prefers-reduced-motion:no-preference){.gfc .gfc-button,.gfc .gfc-tile,.gfc .gfc-tab,.gfc .gfc-sticker{transition:background-color .12s}}
`;

export function installCreatorStyle(): void {
  if (document.getElementById(STYLE_ID) !== null) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.append(style);
}
