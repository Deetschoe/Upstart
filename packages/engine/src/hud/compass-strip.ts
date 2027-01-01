/**
 * The compass at the top of the screen, there while there is somewhere to go.
 *
 * It is a slip of the same paper as everything else, and it says one thing without a word: the
 * sign of the place slides along it as the camera turns, waits at the end that is the shorter way
 * round, and when it is in the middle the slip turns green, the sign gets a tick, and that is the
 * way. How far it still is hangs under it on a tab, and in a car the next corner beside it.
 *
 * It is told everything on every frame and writes only what has changed. The one thing that moves
 * is moved by a transform, so turning round costs no layout.
 */

import { iconMarkup, type IconName } from '../ui/icons.js';
import {
  addPaperStyle,
  addStyle,
  BRIDGE,
  INK,
  INK_SOFT,
  PAPER,
  PARK,
  PLATE,
  spoken,
} from '../ui/paper.js';
import { COMPASS_SPAN_RAD, offCentre, placeOnStrip, type Side } from '../world/compass.js';
import type { TurnKind } from '../world/route.js';

/** Something else worth a look round for: the police, a friend. Read every frame, never kept. */
export interface CompassMark {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly icon: IconName;
  /** Of the sign the icon is on. Dark enough for white. */
  readonly colour?: string;
}

export interface CompassTarget {
  /** Changes when it is somewhere else to go, which is when nothing slides across from the last. */
  readonly id: string;
  readonly name: string;
  readonly icon: IconName;
  readonly colour: string;
  /** Ink for a light sign. */
  readonly ink?: string;
  /** How far off the middle of the picture to go, in radians, to the right. */
  readonly offRad: number;
  readonly isOnTrack: boolean;
  /** What to write under it. Empty for a place whose card already says how far it is. */
  readonly away: string;
  readonly turn: {
    readonly kind: TurnKind;
    readonly away: string;
    readonly isSoon: boolean;
  } | null;
}

export interface CompassStripFrame {
  readonly yawRad: number;
  readonly deltaS: number;
  readonly x: number;
  readonly z: number;
  readonly target: CompassTarget | null;
  readonly marks: readonly CompassMark[];
}

export interface CompassStrip {
  update(frame: CompassStripFrame): void;
  /** There. The sign is stamped, and goes. */
  arrive(target: Pick<CompassTarget, 'name' | 'icon' | 'colour'>): void;
  dispose(): void;
}

const FONT = "ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";
const WIDE_PX = 348;
const NARROW_PX = 236;
/** Under this many pixels across, the card at the top left would be under it. */
const NARROW_BELOW_PX = 1060;
/** And under this many they cannot stand beside each other at all. */
const STACK_BELOW_PX = 700;
const STAMP_MS = 1700;
/** How fast the sign follows where it belongs, a second. */
const FOLLOW = 16;
/** In the middle it holds on a little, so that a hand that is not quite still does not shake it. */
const HOLD = 0.3;
const EXTRA_SIGNS = 6;
const TURN = Math.PI * 2;

const STYLE = `
.upc{position:absolute;left:50%;top:18px;width:${String(WIDE_PX)}px;height:30px;margin-left:-${String(WIDE_PX / 2)}px;pointer-events:none;color:${INK};font:750 13px/1 ${FONT};transition:opacity .18s,transform .25s cubic-bezier(.2,1.3,.5,1)}
.upc[hidden]{display:none}
.upc[data-size=narrow]{width:${String(NARROW_PX)}px;margin-left:0;left:auto;right:16px}
.upc[data-size=stack]{width:${String(NARROW_PX)}px;margin-left:-${String(NARROW_PX / 2)}px;top:148px}
.upc-slip{position:absolute;inset:0;${PLATE};transition:box-shadow .2s,background-color .2s}
.upc[data-on=true] .upc-slip{background:#e4efd9;box-shadow:0 0 0 1.5px ${INK},inset 0 0 0 3px ${PARK},0 0 0 5px rgba(79,224,208,.55),0 0 22px 6px rgba(79,224,208,.5)}
.upc-window{position:absolute;inset:4px;overflow:hidden;-webkit-mask:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);mask:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)}
.upc-tape{position:absolute;left:50%;top:0;height:22px;will-change:transform}
.upc-tape i{position:absolute;bottom:0;width:1.5px;height:6px;margin-left:-.75px;background:${INK_SOFT};opacity:.75}
.upc-tape b{position:absolute;top:3px;width:20px;margin-left:-10px;text-align:center;font-weight:800;font-size:14px}
.upc-tape b[data-north]{color:${BRIDGE}}
.upc-notch{position:absolute;left:50%;top:-1px;margin-left:-6px;border:6px solid transparent;border-top-color:${INK};border-bottom:0;transition:border-top-color .15s}
.upc[data-on=true] .upc-notch{border-top-color:${PARK}}
.upc-sign{position:absolute;left:50%;top:-4px;width:38px;height:38px;margin-left:-19px;will-change:transform}
.upc-disc{position:absolute;inset:0;display:grid;place-items:center;border-radius:11px;box-shadow:0 0 0 2px ${PAPER},0 0 0 3.5px ${INK};transition:transform .28s cubic-bezier(.2,1.9,.45,1)}
.upc[data-on=true] .upc-disc{transform:scale(1.14)}
.upc-tick{position:absolute;right:-9px;bottom:-9px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:${PARK};color:#fff;box-shadow:0 0 0 1.5px ${PAPER};transform:scale(0);transition:transform .28s cubic-bezier(.2,2.1,.45,1)}
.upc[data-on=true] .upc-tick,.upc[data-there=true] .upc-tick{transform:none}
.upc-point{position:absolute;top:5px;display:none;width:28px;height:28px;color:${PAPER};filter:drop-shadow(0 0 0 ${INK}) drop-shadow(0 1px 2px rgba(10,14,22,.9));animation:upc-nudge .8s ease-in-out infinite alternate}
.upc-sign[data-side='-1'] .upc-point{display:block;right:43px;--upc-r:-90deg}
.upc-sign[data-side='1'] .upc-point{display:block;left:43px;--upc-r:90deg}
@keyframes upc-nudge{from{transform:rotate(var(--upc-r)) translateY(3px)}to{transform:rotate(var(--upc-r)) translateY(-4px)}}
.upc-extra{position:absolute;left:50%;top:4px;display:none;place-items:center;width:22px;height:22px;margin-left:-11px;border-radius:7px;color:${PAPER};box-shadow:0 0 0 1.5px ${PAPER}}
.upc-tab{position:absolute;left:50%;top:39px;display:flex;align-items:center;gap:7px;height:24px;padding:0 9px;transform:translateX(-50%);background:${PAPER};border-radius:6px;box-shadow:0 0 0 1.5px ${INK};white-space:nowrap;font-size:14px;font-variant-numeric:tabular-nums}
.upc-tab[hidden],.upc-turn[hidden]{display:none}
.upc-turn{display:flex;align-items:center;gap:4px;align-self:stretch;margin-left:-9px;padding:0 8px 0 5px;border-radius:5px 0 0 5px;background:${INK};color:${PAPER}}
.upc-turn span:empty{display:none}
.upc-turn[data-soon=true]{background:${BRIDGE}}
.upc[data-there=true]{animation:upc-there ${String(STAMP_MS)}ms ease-in both}
.upc[data-there=true] .upc-slip,.upc[data-there=true] .upc-window,.upc[data-there=true] .upc-notch,.upc[data-there=true] .upc-tab,.upc[data-there=true] .upc-point{display:none!important}
.upc[data-there=true] .upc-sign{transform:none!important;top:10px}
.upc[data-there=true] .upc-disc{animation:upc-stamp .34s cubic-bezier(.3,1.5,.5,1) both}
.upc-ring{position:absolute;inset:-19px;display:none;border-radius:50%;color:${PARK}}
.upc[data-there=true] .upc-ring{display:block;animation:upc-stamp .34s .05s cubic-bezier(.3,1.5,.5,1) both}
.upc-ring::before{content:'';position:absolute;inset:0;border-radius:50%;background:${PAPER};box-shadow:0 0 0 2px ${PARK},inset 0 0 0 4px ${PAPER},inset 0 0 0 5.5px ${PARK}}
@keyframes upc-stamp{from{transform:scale(2.3) rotate(-16deg);opacity:0}to{transform:rotate(-7deg)}}
@keyframes upc-there{0%,82%{opacity:1}to{opacity:0;transform:translateY(-10px)}}
[data-touch] .upc[data-size=narrow]{top:calc(14px + var(--sa-t));right:calc(232px + var(--sa-r))}
@media (orientation:landscape) and (max-height:480px){[data-touch] .upc[data-size=narrow]{zoom:.9;right:calc(294px + var(--sa-r))}[data-touch] :has(>.up-touch [data-do=buildRemove]:not([hidden])) .upc-tab{display:none}}
@media (orientation:portrait){[data-touch] .upc[data-size=narrow]{right:calc(74px + var(--sa-r))}[data-touch] .upc[data-size=stack]{left:calc(50% - 31px);top:calc(150px + var(--sa-t))}}
@media (orientation:portrait) and (max-width:370px){[data-touch] .upc[data-size=stack]{zoom:.8;top:calc(168px + var(--sa-t))}}
@media (orientation:landscape){[data-touch] .upc[data-size=stack]{left:auto;right:calc(184px + var(--sa-r));top:calc(80px + var(--sa-t));margin:0;zoom:.75}}
@media (prefers-reduced-motion:reduce){.upc,.upc *{animation-duration:.01s!important;transition:none!important}.upc[data-there=true]{animation:none}}
`;

function part(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

export function createCompassStrip(
  container: HTMLElement,
  nowMs: () => number = () => performance.now(),
): CompassStrip {
  addPaperStyle();
  addStyle('upstart-compass-style', STYLE);
  const root = part('upc', container);
  root.hidden = true;
  const slip = part('upc-slip', root);
  slip.setAttribute('aria-hidden', 'true');
  const tape = part('upc-tape', part('upc-window', root));
  tape.setAttribute('aria-hidden', 'true');
  part('upc-notch', root);
  const extras = Array.from({ length: EXTRA_SIGNS }, () => {
    const node = part('upc-extra', root);
    node.setAttribute('aria-hidden', 'true');
    return { node, icon: '', colour: '', shown: false, moved: '' };
  });
  const sign = part('upc-sign', root);
  sign.setAttribute('aria-hidden', 'true');
  part('upc-ring', sign);
  const point = part('upc-point', sign);
  point.innerHTML = iconMarkup('arrow', 28).replace('stroke-width="1.9"', 'stroke-width="3.6"');
  const disc = part('upc-disc', sign);
  const tick = part('upc-tick', sign);
  tick.innerHTML = iconMarkup('check', 14).replace('stroke-width="1.9"', 'stroke-width="3.2"');
  const tab = part('upc-tab', root);
  tab.setAttribute('aria-hidden', 'true');
  const turn = part('upc-turn', tab, 'span');
  const turnIcon = part('up-icon', turn, 'span');
  const turnAway = part('', turn, 'span');
  const away = part('', tab, 'span');
  // Said once for each place, and once more when it is reached. Not the metres: nothing else
  // would ever be heard.
  const words = spoken('');
  words.setAttribute('aria-live', 'polite');
  root.append(words);

  /** Pixels from the middle to an end, for the width the slip has now. */
  let halfPx = WIDE_PX / 2;
  let perRad = 0;
  function layOut(widthPx: number): void {
    const size = widthPx < STACK_BELOW_PX ? 'stack' : widthPx < NARROW_BELOW_PX ? 'narrow' : 'wide';
    if (root.dataset['size'] === size) return;
    root.dataset['size'] = size;
    halfPx = (size === 'wide' ? WIDE_PX : NARROW_PX) / 2;
    perRad = (halfPx - 10) / COMPASS_SPAN_RAD;
    tape.replaceChildren();
    // A little more than once round, so that there is paper behind south on either side.
    for (let degrees = -270; degrees <= 270; degrees += 15) {
      const letter = ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' } as Record<number, string>)[
        (degrees + 360) % 360
      ];
      const mark = part('', tape, letter === undefined ? 'i' : 'b');
      mark.style.left = `${((degrees * Math.PI * perRad) / 180).toFixed(1)}px`;
      if (letter === undefined) continue;
      mark.textContent = letter;
      if (letter === 'N') mark.dataset['north'] = '';
    }
  }
  layOut(container.clientWidth || NARROW_BELOW_PX);
  const watch =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(([entry]) => {
          if (entry !== undefined) layOut(entry.contentRect.width);
        });
  watch?.observe(container);

  const written = new Map<string, string>();
  /** True when that is news. */
  function news(key: string, value: string): boolean {
    if (written.get(key) === value) return false;
    written.set(key, value);
    return true;
  }
  const slide = (node: HTMLElement, key: string, px: number): void => {
    const value = `translateX(${px.toFixed(1)}px)`;
    if (news(key, value)) node.style.transform = value;
  };
  function dress(target: Pick<CompassTarget, 'icon' | 'colour'> & { readonly ink?: string }): void {
    if (news('icon', target.icon)) disc.innerHTML = iconMarkup(target.icon, 24);
    if (news('colour', `${target.colour} ${target.ink ?? ''}`)) {
      disc.style.background = target.colour;
      disc.style.color = target.ink ?? PAPER;
    }
  }

  let shownId: string | null = null;
  let side: Side = 0;
  let across = 0;
  let thereUntil = 0;

  function show(isWanted: boolean): void {
    if (news('shown', String(isWanted))) root.hidden = !isWanted;
  }

  function place(target: CompassTarget, deltaS: number): void {
    const spot = placeOnStrip(target.offRad, side);
    if (news('side', String(spot.side))) sign.dataset['side'] = String(spot.side);
    const goal = target.isOnTrack ? spot.across * HOLD : spot.across;
    // Not across the strip from one end to the other, and not from where the last place was.
    const isJump = target.id !== shownId || (spot.side !== 0 && spot.side === -side);
    side = spot.side;
    across = isJump ? goal : across + (goal - across) * Math.min(1, deltaS * FOLLOW);
    slide(sign, 'sign', across * (halfPx - 19));
    if (target.id !== shownId) {
      shownId = target.id;
      words.textContent = `On the way to ${target.name}`;
    }
    dress(target);
    if (news('away', target.away)) {
      away.textContent = target.away;
      away.style.display = target.away === '' ? 'none' : '';
    }
    const { turn: next } = target;
    if (news('turn', next === null ? '' : next.kind)) {
      turn.hidden = next === null;
      if (next !== null) turnIcon.innerHTML = iconMarkup(next.kind, 20);
    }
    if (next !== null && news('turnAway', next.away)) turnAway.textContent = next.away;
    const isSoon = String(next?.isSoon ?? false);
    if (news('soon', isSoon)) turn.dataset['soon'] = isSoon;
    if (news('tab', String(target.away === '' && next === null))) {
      tab.hidden = target.away === '' && next === null;
    }
  }

  return {
    update({ yawRad, deltaS, x, z, target, marks }): void {
      const isThere = thereUntil > nowMs();
      if (news('there', String(isThere))) root.dataset['there'] = String(isThere);
      show(isThere || target !== null || marks.length > 0);
      if (isThere || (target === null && marks.length === 0)) {
        shownId = null;
        return;
      }
      if (news('sign', String(target !== null))) {
        sign.style.display = target === null ? 'none' : '';
      }
      if (news('on', String(target?.isOnTrack ?? false))) {
        root.dataset['on'] = String(target?.isOnTrack ?? false);
      }
      // The bearing the camera looks along, clockwise from north, is its yaw backwards.
      const bearing = -yawRad - TURN * Math.round(-yawRad / TURN);
      slide(tape, 'tape', -bearing * perRad);
      if (target === null) {
        shownId = null;
        if (news('tab', 'true')) tab.hidden = true;
      } else {
        place(target, deltaS);
      }
      extras.forEach((extra, at) => {
        const mark = marks[at];
        if (extra.shown !== (mark !== undefined)) {
          extra.shown = mark !== undefined;
          extra.node.style.display = extra.shown ? 'grid' : 'none';
        }
        if (mark === undefined) return;
        if (extra.icon !== mark.icon) {
          extra.icon = mark.icon;
          extra.node.innerHTML = iconMarkup(mark.icon, 15);
        }
        const colour = mark.colour ?? BRIDGE;
        if (extra.colour !== colour) extra.node.style.background = extra.colour = colour;
        const spot = placeOnStrip(offCentre(yawRad, mark.x - x, mark.z - z), 0);
        const moved = `translateX(${(spot.across * (halfPx - 12)).toFixed(0)}px)${spot.side === 0 ? '' : ' scale(.8)'}`;
        if (extra.moved !== moved) extra.node.style.transform = extra.moved = moved;
      });
    },
    arrive(target): void {
      dress(target);
      thereUntil = nowMs() + STAMP_MS;
      words.textContent = `You are at ${target.name}`;
      // The next frame may be long in coming, and this is the moment for it.
      written.set('there', 'true');
      root.dataset['there'] = 'true';
      sign.style.display = '';
      written.set('sign', 'true');
      show(true);
    },
    dispose(): void {
      watch?.disconnect();
      root.remove();
    },
  };
}
