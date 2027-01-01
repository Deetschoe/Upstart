/**
 * Who sits where: a small car from above, nose up, with a place for everybody.
 *
 * Friends are the first letter of their name, the player is the one in colour, and the key that
 * changes seats is drawn on the seat it goes to. That is all of the explanation there is.
 */

import { keyPicture } from '../ui/key-picture.js';
import { touchKey } from '../ui/touch-labels.js';
import { addStyle, BRIDGE, INK, PAPER, spoken } from '../ui/paper.js';

const STYLE = `
.up-seats{position:absolute;right:26px;bottom:184px;width:92px;height:128px;pointer-events:none;filter:drop-shadow(0 1px 3px rgba(8,12,20,.5))}
.up-seats[hidden]{display:none}
[data-touch] .up-seats{right:calc(248px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:3}
@media (orientation:landscape) and (max-height:480px){[data-touch] .up-seats{right:calc(238px + env(safe-area-inset-right,0px));transform:scale(.85);transform-origin:100% 100%}}
@media (orientation:landscape) and (max-width:640px){[data-touch] .up-seats{right:auto;bottom:auto;left:calc(10px + env(safe-area-inset-left,0px));top:40px;transform-origin:0 0}}
@media (orientation:portrait){[data-touch] .up-seats{right:94px;bottom:258px}}
.up-seats i .up-key[data-touch]{width:24px;min-width:24px;height:24px}
.up-seats svg{display:block;position:absolute;inset:0}
.up-seats i{position:absolute;box-sizing:border-box;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:9px 9px 11px 11px;border:1.5px dashed ${INK}66;display:grid;place-items:center;font:700 15px/1 system-ui,sans-serif;font-style:normal;color:${INK}}
.up-seats i[data-who=friend]{border:1.5px solid ${INK};background:${INK};color:${PAPER}}
.up-seats i .up-key{min-width:0;height:24px;padding:0 7px;font-size:13px;}
.up-seats i svg{inset:2px;width:23px;height:23px}
.up-seats i[data-who=me]{border:1.5px solid ${INK};background:${BRIDGE};color:${PAPER}}
.up-seats i[data-who=me]::after{content:'';width:9px;height:9px;border-radius:50%;background:${PAPER}}
`;

const SHELL = `
<svg width="92" height="128" viewBox="0 0 92 128" aria-hidden="true">
<path d="M46 3c14 0 28 2 33 9 4 6 4 14 4 22v62c0 10 0 17-4 22-5 6-19 7-33 7s-28-1-33-7c-4-5-4-12-4-22V34c0-8 0-16 4-22 5-7 19-9 33-9Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>
<path d="M17 38c8-8 50-8 58 0l-4 8c-9-4-41-4-50 0Z" fill="${INK}" opacity=".18"/>
<path d="M15 15l9-4M77 15l-9-4" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".45"/>
</svg>`;

/** The word is longer than the seat is wide. */
const PAD_RIGHT = `
<svg viewBox="0 0 24 24" aria-hidden="true">
<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z" fill="${PAPER}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M14 9h8v6h-8l-2-3Z" fill="${INK}"/>
</svg>`;

/** The middles of the seats: the wheel is on the left, as it is over here. */
const PLACES = Object.freeze([
  [28, 64],
  [64, 64],
  [28, 102],
  [64, 102],
] as const);
const SEAT_NAMES = Object.freeze(['at the wheel', 'in front', 'behind left', 'behind right']);

export interface SeatsPicture {
  /** By name, `null` for a free one. */
  readonly seats: readonly (string | null)[];
  readonly mine: number;
  readonly next: number | null;
}

export interface SeatPicture {
  /** `null` outside of a car, or with nothing to choose in it. */
  show(picture: SeatsPicture | null, keyName: string): void;
  dispose(): void;
}

export interface SeatDrawn {
  readonly who: 'me' | 'friend' | 'nobody';
  readonly letter: string;
  readonly isNext: boolean;
  readonly says: string;
}

export function seatsDrawn(picture: SeatsPicture, keyName: string): readonly SeatDrawn[] {
  return picture.seats.map((name, seat) => {
    const where = SEAT_NAMES[seat] ?? '';
    if (seat === picture.mine) {
      return { who: 'me', letter: '', isNext: false, says: `You ${where}` };
    }
    if (name !== null) {
      const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
      return { who: 'friend', letter, isNext: false, says: `${name} ${where}` };
    }
    const isNext = seat === picture.next;
    return {
      who: 'nobody',
      letter: '',
      isNext,
      says: `${isNext ? `${touchKey(keyName) === null ? keyName : 'Tap'} to the free seat` : 'free'} ${where}`,
    };
  });
}

export function createSeatPicture(container: HTMLElement): SeatPicture {
  addStyle('upstart-seats-style', STYLE);
  const root = document.createElement('div');
  root.className = 'up-seats';
  root.hidden = true;
  container.append(root);
  let drawn = '';

  return {
    show(picture, keyName): void {
      const next = picture === null ? '' : JSON.stringify([picture, keyName]);
      if (next === drawn) return;
      drawn = next;
      root.hidden = picture === null;
      if (picture === null) return;
      // A seat is smaller than a fingertip, so for fingers it is the whole car that is pressed.
      const does = picture.next === null ? undefined : touchKey(keyName)?.button;
      if (does == null) delete root.dataset['do'];
      else root.dataset['do'] = does;
      root.innerHTML = SHELL;
      const drawnSeats = seatsDrawn(picture, keyName);
      drawnSeats.forEach(({ who, letter, isNext }, seat) => {
        const [x, y] = PLACES[seat] ?? [0, 0];
        const place = document.createElement('i');
        place.style.left = `${String(x)}px`;
        place.style.top = `${String(y)}px`;
        place.dataset['who'] = who;
        place.textContent = letter;
        if (isNext && keyName.startsWith('D-pad')) place.innerHTML = PAD_RIGHT;
        else if (isNext) place.append(keyPicture(keyName));
        root.append(place);
      });
      root.append(spoken(drawnSeats.map(({ says }) => says).join(', ')));
    },

    dispose(): void {
      root.remove();
    },
  };
}
