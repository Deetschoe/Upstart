/** How the career's screens look. They sit on the frame every panel over the game shares. */

const STYLE_ID = 'grandfun-career-style';

const STYLE = `
.gfc{align-items:center;justify-content:center}
.gfc [hidden]{display:none}
.gfc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

.gfc-side{justify-content:flex-end}
.gfc-phone{position:relative;display:flex;flex-direction:column;width:min(390px,100%);height:min(760px,100%);border-radius:38px;background:#0f1420;border:8px solid #272d3b;box-shadow:0 24px 70px rgba(0,0,0,.55);overflow:hidden}
.gfc-top{display:flex;align-items:flex-start;gap:12px;padding:20px 20px 12px}
.gfc-top>div{flex:1;min-width:0}
.gfc-top h2{font-size:28px;letter-spacing:-.02em}
.gfc-top p{margin-top:3px;font-size:14px;color:#b4bfd2;font-variant-numeric:tabular-nums}
.gfp .gfc-close{flex:none;width:44px;height:44px;border-radius:50%;background:#1d2433;display:grid;place-items:center}
.gfp .gfc-close:hover{background:#2a3347}
.gfc-close svg,.gfc-tabs svg{display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.gfc-rows{flex:1;min-height:0;overflow-y:auto;padding:6px 14px 16px;display:flex;flex-direction:column;gap:8px;scrollbar-width:thin;scrollbar-color:rgba(232,237,247,.3) transparent}
.gfc-rows>p{margin:auto;padding:24px;text-align:center;color:#b4bfd2}
.gfc-row{flex:none;border-radius:14px;background:#1a2130}
.gfp .gfc-line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 12px;width:100%;min-height:52px;align-content:center;padding:11px 14px;border-radius:14px;background:none;scroll-margin:12px}
.gfp button.gfc-line:hover{background:#232c3f}
.gfc-line b{font-size:15px;font-weight:650;overflow-wrap:anywhere}
.gfc-line em{font-style:normal;font-weight:600;color:#cfd8e8;font-variant-numeric:tabular-nums;white-space:nowrap}
.gfc-line span{grid-column:1/3;font-size:14px;color:#b4bfd2;overflow-wrap:anywhere}
.gfc-line[aria-expanded=false] span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfc-line[aria-expanded=true] span{color:#dfe6f2}
.gfc-row[data-unread] b::before{content:'';display:inline-block;width:9px;height:9px;margin-right:8px;border-radius:50%;background:#6fb1ff}
.gfc-does{display:flex;flex-direction:column;gap:8px;padding:8px 14px 14px}
.gfp .gfc-do{min-height:44px;padding:10px 16px;border-radius:11px;background:#2b3549;font-weight:650;font-size:15px;text-align:center}
.gfp .gfc-do:hover:not([aria-disabled=true]){background:#394560}
.gfp .gfc-do[data-main]{background:#2f6b48}
.gfp .gfc-do[data-main]:hover{background:#38805a}
.gfp .gfc-do[aria-disabled=true]{background:#1f2635;color:#aab5c8;cursor:default}
.gfc-do small{display:block;font-size:13px;font-weight:500}
.gfc-tabs{display:flex;padding:6px 8px 10px;background:#151b29;box-shadow:inset 0 1px 0 rgba(232,237,247,.1)}
.gfc-keys{justify-content:center;padding:0 12px 10px;background:#151b29}
.gfp .gfc-tab{position:relative;flex:1;min-width:0;min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border-radius:12px;background:none;color:#aab5c8;font-size:11.5px;font-weight:600}
.gfp .gfc-tab:hover{color:#fff}
.gfp .gfc-tab[aria-selected=true]{color:#fff;background:#263046}
.gfc-badge{position:absolute;top:3px;left:calc(50% + 6px);min-width:18px;padding:0 5px;border-radius:9px;background:#c93a30;color:#fff;font-size:11.5px;line-height:18px;text-align:center}

.gfc-dim{background:rgba(8,11,18,.5)}
.gfc-page{width:min(520px,100%);padding:26px 28px 24px;gap:14px;overflow-y:auto}
.gfc-page h2{font-size:26px}
.gfc-page>div{display:flex;flex-direction:column;gap:9px;font-size:16px}
.gfc-page>.gfc-does{padding:6px 0 0;font-size:15px}
.gfc-page blockquote{margin:0;padding:11px 15px;border-radius:12px;background:#222a3a;font-size:16px}
.gfc-page ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.gfc-page li{padding-left:18px;position:relative}
.gfc-page li::before{content:'';position:absolute;left:3px;top:.6em;width:7px;height:7px;border-radius:50%;background:#5ec27a}
.gfc-page .gfp-big{color:#9fe0b0}

.gfc-queue{flex:1;min-height:0;display:grid;grid-template-columns:232px minmax(0,1fr)}
.gfc-line-up{padding:14px 12px;background:#111827;display:flex;flex-direction:column;gap:8px;overflow-y:auto}
.gfp .gfc-who{flex:none;min-height:62px;padding:9px 12px 10px;border-radius:11px;background:#1c2434}
.gfp .gfc-who:hover{background:#273147}
.gfp .gfc-who[aria-current=true]{background:#2f3d5a;box-shadow:inset 3px 0 0 #6fb1ff}
.gfc-who b{display:block;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfc-who small{display:block;font-size:13px;color:#b4bfd2}
.gfc-mood{display:block;height:6px;margin-top:6px;border-radius:3px;background:rgba(232,237,247,.14);overflow:hidden}
.gfc-mood i{display:block;height:100%;border-radius:3px;background:#5ec27a;transform-origin:left}
[data-mood=restless] .gfc-mood i{background:#f0b95a}
[data-mood=leaving] .gfc-mood i{background:#e8604c}
[data-mood=leaving] small{color:#ffb9a8}
.gfc-coming{margin-top:auto;font-size:13px;color:#b4bfd2}
.gfc-talk{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;padding:20px 24px 16px;overflow-y:auto}
.gfc-bubble{max-width:88%;align-self:flex-start;padding:13px 17px;border-radius:18px 18px 18px 5px;background:#26304a;font-size:19px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
.gfc-bubble[data-mine]{align-self:flex-end;border-radius:18px 18px 5px 18px;background:#2c5f9e;font-size:16px}
.gfc-bubble[data-tone=wrong]{background:#6a3034}
.gfc-bubble[data-tone=best]{background:#275a3d}
.gfc-answers{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.gfp .gfc-answer{display:flex;align-items:center;gap:8px;min-height:46px;padding:10px 14px;border-radius:11px;background:#2b3549;font-size:15.5px;font-weight:600}
.gfp .gfc-answer:hover:not([aria-disabled=true]){background:#394560}
.gfp .gfc-answer[aria-disabled=true]{background:#1a2130;color:#9aa6bb;text-decoration:line-through}
.gfc-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:22px}
.gfc-foot>b{font-weight:700}

.gfc-hud{position:absolute;top:16px;left:16px;width:min(320px,calc(100% - 96px));display:flex;flex-direction:column;gap:8px;font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;color:#e8edf7;pointer-events:none}
.gfc-hud[hidden],.gfc-hud [hidden]{display:none}
.gfc-panel{padding:12px 14px;border-radius:10px;background:rgba(10,14,22,.78);box-shadow:inset 0 0 0 1px rgba(232,237,247,.2)}
.gfc-small{display:flex;justify-content:space-between;gap:12px;font-size:12px;color:#b4bfd2;font-variant-numeric:tabular-nums}
.gfc-goal{margin:2px 0 4px;font-size:15px;font-weight:600}
.gfc-cash{font-weight:700;color:#9fe0b0}
.gfc-note{color:#ffd48a}
.gfc-drop{display:flex;justify-content:space-between;gap:12px;font-variant-numeric:tabular-nums}
.gfc-drop small{display:block;font-size:12px;font-weight:400;color:#b4bfd2}
.gfc-far{white-space:nowrap}
.gfc-drop+.gfc-drop{margin-top:4px}
.gfc-drop[data-state]{color:#b4bfd2}
.gfc-drop[data-next]{font-weight:650}
.gfc-hurry{color:#ffb27a;font-weight:700}

@media (max-width:760px){.gfc-queue{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.gfc-line-up{flex-direction:row;overflow-x:auto}.gfp .gfc-who{min-width:130px}.gfc-coming{margin:auto 0}}
@media (max-height:560px){.gfc-phone{border-width:4px;border-radius:24px}.gfc-top{padding:12px 16px 8px}.gfc-top h2{font-size:22px}.gfc-talk{padding:10px 16px;gap:8px}.gfc-bubble{font-size:16px;padding:9px 13px}}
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
  if (document.getElementById(STYLE_ID) !== null) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.append(style);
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
