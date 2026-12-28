/** What the shop counter and the laptop have in common: a style, a frame, and one pad. */

import { faceSymbolColour } from '../input/gamepad.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createMenuPad, type MenuPad, type MenuPadOptions } from '../ui/menu-pad.js';

const STYLE_ID = 'upstart-places-style';

const STYLE = `
.gfp{position:absolute;inset:0;z-index:45;display:flex;color:#e8edf7;font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none;padding:24px}
.gfp *{box-sizing:border-box}
.gfp[data-menu-device=pad]{cursor:none}
.gfp :focus{outline:0}
.gfp :focus-visible,.gfp[data-menu-device=pad] :focus,.gfp[data-menu-device=keyboard] :focus{outline:3px solid #fff;outline-offset:2px}
.gfp button{border:0;font:inherit;color:inherit;cursor:inherit;text-align:left}
.gfp[data-menu-device=mouse] button{cursor:pointer}
.gfp h2{margin:0;font-size:22px;line-height:1.2;font-weight:750;letter-spacing:-.01em}
.gfp p{margin:0}
.gfp-box{display:flex;flex-direction:column;min-height:0;max-height:100%;border-radius:14px;background:#131926;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.gfp-muted{color:rgba(232,237,247,.78);font-size:13px}
.gfp-keys{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:rgba(232,237,247,.82)}
.gfp-key[data-face]{font-size:1.18em;line-height:1;padding:3px 6px;font-family:ui-sans-serif,system-ui,sans-serif}
.gfp-key{display:inline-block;min-width:22px;padding:1px 6px;margin-right:6px;border-radius:6px;background:rgba(232,237,247,.14);color:#fff;font-weight:650;text-align:center}
.gfp-money{font-variant-numeric:tabular-nums;font-weight:700;font-size:16px;color:#9fe0b0;white-space:nowrap}

.gfp-shop{justify-content:flex-end;align-items:center}
.gfp-shop .gfp-box{width:min(430px,100%)}
.gfp-head{display:flex;align-items:flex-start;gap:14px;padding:20px 22px 12px}
.gfp-head>div:first-child{flex:1;min-width:0}
.gfp-list{overflow-y:auto;min-height:0;padding:6px 16px 12px;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin;scrollbar-color:rgba(232,237,247,.3) transparent}
.gfp .gfp-ware{scroll-margin:12px;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:0 12px;align-items:center;padding:9px 14px 9px 10px;border-radius:10px;background:#222a3a}
.gfp .gfp-ware:hover{background:#2c3549}
.gfp-ware[data-worn]{box-shadow:inset 0 0 0 2px #5ec27a}
.gfp-ware b{display:block;font-size:14.5px;font-weight:650}
.gfp-ware span{display:block;font-size:13px;line-height:17px;color:rgba(232,237,247,.78)}
.gfp-ware i{display:block;width:44px;height:44px;border-radius:9px;background:rgba(232,237,247,.09) center/36px no-repeat}
.gfp-ware i[data-swatch]{background-size:100%;box-shadow:inset 0 0 0 2px rgba(255,255,255,.22)}
.gfp-ware em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfp-foot{padding:10px 22px 16px}
.gfp-status{min-height:20px;margin-bottom:8px;font-weight:600}
.gfp-status[data-tone=bad]{color:#ffb9a8}
.gfp-status[data-tone=good]{color:#9fe0b0}

.gfp-laptop{align-items:center;justify-content:center;background:rgba(8,11,18,.42)}
.gfp-lid{width:min(980px,100%);height:min(620px,100%);display:flex;flex-direction:column;border-radius:16px;background:#0d121c;border:9px solid #2b3140;box-shadow:0 24px 70px rgba(0,0,0,.6);overflow:hidden}
.gfp-bar{display:flex;align-items:center;gap:18px;padding:10px 18px;background:#1a2130;font-size:13px}
.gfp-bar strong{flex:1;font-weight:650;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfp-meter{display:flex;align-items:center;gap:8px;white-space:nowrap}
.gfp-meter>span{display:block;width:92px;height:9px;border-radius:5px;background:rgba(232,237,247,.16);overflow:hidden}
.gfp-meter>span>span{display:block;height:100%;width:100%;border-radius:5px;background:#5ec27a;transform-origin:left}
.gfp-meter[data-low]>span>span{background:#e8604c}
.gfp-pick{flex:1;min-height:0;overflow-y:auto;padding:22px 26px;display:flex;flex-direction:column;gap:8px}
.gfp-pick h2{margin-bottom:2px}
.gfp-pick>p{margin-bottom:8px}
.gfp .gfp-project{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 18px;align-items:center;padding:11px 16px;border-radius:10px;background:#1c2434}
.gfp .gfp-project:hover{background:#273147}
.gfp-project b{font-size:15.5px;font-weight:700}
.gfp-project b small{margin-left:9px;font-size:13px;font-weight:500;color:rgba(232,237,247,.72)}
.gfp-project span{grid-column:1;color:rgba(232,237,247,.84);font-size:13.5px}
.gfp-project em{grid-column:2;grid-row:1/3;font-style:normal;text-align:right;font-weight:700;color:#9fe0b0;font-variant-numeric:tabular-nums}
.gfp-project em small{display:block;font-size:12px;font-weight:600;color:rgba(232,237,247,.76)}
.gfp-work{flex:1;min-height:0;display:grid;grid-template-columns:212px minmax(0,1fr);gap:0}
.gfp-side{padding:18px;background:#111827;display:flex;flex-direction:column;gap:14px;min-height:0}
.gfp-tests{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}
.gfp-tests i{display:block;aspect-ratio:1;border-radius:3px;background:#3a2b33}
.gfp-tests i[data-on]{background:#5ec27a}
.gfp-side dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:5px 8px;font-size:13.5px}
.gfp-side dt{color:rgba(232,237,247,.78)}
.gfp-side dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}
.gfp-big{font-size:34px;line-height:1;font-weight:760;font-variant-numeric:tabular-nums}
.gfp-main{position:relative;display:flex;flex-direction:column;min-width:0;padding:18px 24px 16px}
.gfp-desk{position:relative;flex:1;min-height:190px}
.gfp-card{position:absolute;inset:0 0 auto;border-radius:12px;background:#1c2434;box-shadow:0 8px 26px rgba(0,0,0,.4);overflow:hidden}
.gfp-card[data-under]{transform:translateY(10px) scale(.965);opacity:.5;box-shadow:none}
.gfp-card header{display:flex;justify-content:space-between;padding:10px 16px;font:600 13px/1.4 ui-monospace,Menlo,Consolas,monospace;color:rgba(232,237,247,.84);background:#232d40}
.gfp-card p{padding:20px 18px 16px;font-size:24px;line-height:1.35;font-weight:600}
.gfp-card pre{margin:0;padding:11px 18px;font:500 18.5px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.gfp-card pre[data-sign=minus]{background:#3b2229;color:#ffc2b8}
.gfp-card pre[data-sign=plus]{background:#1b3a2a;color:#b5f0c4}
.gfp-card pre:last-of-type{margin-bottom:20px}
.gfp-fuse{height:5px;background:rgba(232,237,247,.12)}
.gfp-fuse span{display:block;height:100%;background:#f0b95a;transform-origin:left}
.gfp-fuse[data-calm] span{background:#7cc3e8}
.gfp-fuse[data-low] span{background:#e8604c}
.gfp-said{min-height:46px;padding:4px 0 8px;font-size:14px}
.gfp-said b{display:block;font-weight:700}
.gfp-said[data-tone=good] b{color:#9fe0b0}
.gfp-said[data-tone=bad] b{color:#ffb9a8}
.gfp-does{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.gfp .gfp-do{padding:11px 14px;border-radius:10px;background:#2b3140;font-weight:650;font-size:15px;text-align:center}
.gfp .gfp-do:hover:not([aria-disabled=true]){background:#394154}
.gfp .gfp-do[data-kind=yes]{background:#2f6b48}
.gfp .gfp-do[data-kind=yes]:hover{background:#38805a}
.gfp .gfp-do[data-kind=no]{background:#74363a}
.gfp .gfp-do[data-kind=no]:hover{background:#8a4146}
.gfp .gfp-do[data-kind=ship]:not([aria-disabled=true]){background:#5ec27a;color:#0d1119;font-weight:750}
.gfp .gfp-do[aria-disabled=true]{color:rgba(232,237,247,.6);cursor:default}
.gfp-term{background:#07090e;font-family:ui-monospace,Menlo,Consolas,monospace}
.gfp-term .gfp-bar{background:#11151d;font-family:inherit}
.gfp-term .gfp-bar strong::before{content:'~/ ';color:#5ec27a}
.gfp-term h2{font:700 20px/1.3 ui-monospace,Menlo,Consolas,monospace;color:#9fe0b0}
.gfp-guide{display:flex;flex-direction:column;gap:5px;margin:2px 0 10px;padding:12px 14px;border-radius:8px;background:#0f141c;box-shadow:inset 0 0 0 1px rgba(94,194,122,.28);font-size:13.5px;line-height:1.55;color:rgba(232,237,247,.9)}
.gfp-guide b{display:inline-block;width:20px;color:#5ec27a}
.gfp-guide .gfp-key{margin:0 4px 0 0}
.gfp-gate{font-size:12.5px;line-height:1.4;color:rgba(232,237,247,.75)}
.gfp-gate[data-ready]{color:#9fe0b0;font-weight:700}
.gfp-term .gfp-side,.gfp-term .gfp-card header{background:#0c1118}
.gfp-term .gfp-said{display:flex;flex-direction:column;justify-content:flex-end;gap:2px;min-height:78px;padding:6px 10px;margin:6px 0 10px;border-radius:6px;background:#0b0f15;font:500 12.5px/1.45 ui-monospace,Menlo,Consolas,monospace;color:rgba(232,237,247,.7)}
.gfp-term .gfp-said>div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gfp-term .gfp-said>div:last-child{color:#e8edf7}
.gfp-term .gfp-said b{display:inline;color:#5ec27a}
.gfp-term .gfp-said [data-tone=bad] b{color:#ffb9a8}
.gfp-term .gfp-do{font-family:ui-sans-serif,system-ui,sans-serif}
.gfp-end{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:26px;text-align:center}
.gfp-end h2{font-size:30px}
.gfp-end>p{max-width:520px;font-size:16px}
.gfp-end .gfp-big{font-size:54px;color:#9fe0b0}
.gfp-end .gfp-does{margin-top:10px;width:min(420px,100%)}
@media (max-width:760px){.gfp{padding:10px}.gfp-work{grid-template-columns:minmax(0,1fr)}.gfp-side{display:none}.gfp-shop{align-items:flex-end}.gfp-shop .gfp-box{max-height:70%}}
@media (max-height:560px){.gfp{padding:8px}.gfp-lid{border-width:4px}.gfp-main{padding:10px 16px}.gfp-card p{padding:9px 14px 6px;font-size:17px}.gfp-card pre{padding:6px 14px;font-size:15px}.gfp-card pre:last-of-type{margin-bottom:8px}.gfp-said{min-height:40px;font-size:13px}}
@media (prefers-reduced-motion:no-preference){
.gfp-box,.gfp-lid{animation:gfp-in .18s ease-out}
.gfp-card[data-fresh]{animation:gfp-deal .16s ease-out}
.gfp-card[data-gone=yes]{animation:gfp-yes .26s ease-in forwards}
.gfp-card[data-gone=no]{animation:gfp-no .26s ease-in forwards}
.gfp-tests i{transition:background-color .25s}
.gfp [data-kind=ship]:not([aria-disabled=true]){animation:gfp-glow 1.1s ease-in-out infinite alternate}
}
@media (prefers-reduced-motion:reduce){.gfp-card[data-gone]{display:none}}
@keyframes gfp-in{from{opacity:0;transform:translateY(10px)}}
@keyframes gfp-deal{from{transform:translateY(10px) scale(.965);opacity:.6}}
@keyframes gfp-yes{to{transform:translate(55%,-14px) rotate(7deg);opacity:0}}
@keyframes gfp-no{to{transform:translate(-55%,22px) rotate(-8deg);opacity:0}}
@keyframes gfp-glow{to{box-shadow:0 0 0 5px rgba(94,194,122,.35)}}
`;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

/** A keycap, with a PlayStation symbol drawn bigger and in the colour printed on the button. */
export function keyCap(key: string): HTMLElement {
  const cap = el('span', 'gfp-key', key);
  const colour = faceSymbolColour(key);
  if (colour !== undefined) {
    cap.dataset['face'] = '';
    cap.style.color = colour;
  }
  return cap;
}

/** A button's name and what it does, e.g. a keycap reading `A` and then "Refuse". */
export function keyHint(key: string, what: string): HTMLElement {
  const hint = el('span');
  hint.append(keyCap(key), what);
  return hint;
}

export interface PlacePanel {
  /** Every frame, whether or not anything is moving. Time stops while the game is held. */
  update(deltaS: number): void;
  dispose(): void;
}

export interface PanelFrame {
  readonly root: HTMLElement;
  readonly pad: MenuPad;
  dispose(): void;
}

/** Puts a panel over the game, frees the mouse for it, and gives the mouse back afterwards. */
export function openPanel(
  host: WorldHost,
  label: string,
  className: string,
  options: Omit<MenuPadOptions, 'root'>,
): PanelFrame {
  if (document.getElementById(STYLE_ID) === null) {
    const style = el('style', '', STYLE);
    style.id = STYLE_ID;
    document.head.append(style);
  }
  const root = el('div', `gfp ${className}`);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', label);
  host.container.append(root);
  const captured = document.pointerLockElement;
  if (captured !== null) document.exitPointerLock();
  const pad = createMenuPad({
    root,
    hoverFocus: true,
    onFeedback: (kind) => {
      host.haptics.play(kind === 'move' ? 'menuMove' : 'menuConfirm');
    },
    ...options,
  });
  return {
    root,
    pad,
    dispose(): void {
      pad.dispose();
      root.remove();
      // Only a click may capture the mouse, and closing by one, or by a key, still counts.
      if (captured instanceof HTMLElement && captured.isConnected) captured.click();
    },
  };
}
