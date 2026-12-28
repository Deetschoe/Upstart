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
.gfp-big{font-size:34px;line-height:1;font-weight:760;font-variant-numeric:tabular-nums}
@media (max-width:760px){.gfp{padding:10px}.gfp-shop{align-items:flex-end}.gfp-shop .gfp-box{max-height:70%}}
@media (max-height:560px){.gfp{padding:8px}.gfp-lid{border-width:4px}}
@media (prefers-reduced-motion:no-preference){
.gfp-box,.gfp-lid{animation:gfp-in .18s ease-out}
}
@keyframes gfp-in{from{opacity:0;transform:translateY(10px)}}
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
