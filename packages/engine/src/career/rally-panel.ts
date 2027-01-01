/** A pad in the player's hands: the big screen, from the sofa. */

import { MENU_CONFIRM_EVENT, type MenuPad } from '../ui/menu-pad.js';
import { el, keyHint, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { BAT, COURT, type RallyEvent } from './rally.js';
import type { Cup } from './rally-cup.js';
import { paintCup, PICTURE_SHAPE } from './rally-picture.js';
import { addCareerStyle } from './screens-style.js';

const WIDE_PX = 1120;
const UP: ReadonlySet<string> = new Set(['ArrowUp', 'KeyW']);
const DOWN: ReadonlySet<string> = new Set(['ArrowDown', 'KeyS']);
const CONFIRM: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter', 'Space']);
/** As close to where the mouse points as the bat goes. */
const CLOSE = 0.008;

export interface RallyPanel extends PlacePanel {
  /** What the player does with his bat right now, -1 up to 1 down. */
  readonly move: number;
  heard(event: RallyEvent): void;
}

export function createRallyPanel(options: {
  readonly host: WorldHost;
  readonly cup: Cup;
  readonly onClose: () => void;
}): RallyPanel {
  const { host, cup, onClose } = options;
  addCareerStyle();

  const box = el('div', 'gfp-box');
  Object.assign(box.style, { width: 'min(860px,100%)', background: '#1b1d38', color: '#f1efff' });
  const picture = el('canvas');
  picture.width = WIDE_PX;
  picture.height = Math.round(WIDE_PX / PICTURE_SHAPE);
  Object.assign(picture.style, {
    display: 'block',
    width: '100%',
    minHeight: '0',
    objectFit: 'contain',
    borderRadius: '12px 12px 0 0',
    touchAction: 'none',
  });
  picture.setAttribute('role', 'img');
  // Has the focus during a game, so that no key in the heat of it is on a button.
  picture.tabIndex = -1;
  picture.style.outline = 'none';
  picture.setAttribute('aria-label', 'A ball and two bats. Yours is the left one. First to three.');
  const foot = el('div', 'gfp-foot');
  Object.assign(foot.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    paddingTop: '14px',
  });
  const keys = el('div', 'gfp-keys');
  Object.assign(keys.style, { flex: '1', color: '#c9c8ec' });
  const again = el('button', 'gfc-do', 'Again');
  again.type = 'button';
  again.dataset['main'] = '';
  const leave = el('button', 'gfc-do', 'Put the pad down');
  leave.type = 'button';
  foot.append(keys, again, leave);
  const status = el('p', 'gfc-sr');
  status.setAttribute('role', 'status');
  box.append(picture, foot, status);
  const brush = picture.getContext('2d');

  /** Held on the keyboard. */
  const held = new Set<string>();
  let stick = 0;
  /** Frames until it counts as let go: a stick at rest is not reported at all. */
  let stickFor = 0;
  /** Where the mouse points, in the court's own metres, until something else is used. */
  let aim: number | null = null;

  const frame = openPanel(host, 'The tournament', 'gfc gfp-laptop', {
    onBack: onClose,
    onKey: ({ code }) => {
      if (CONFIRM.has(code)) return !isOver();
      if (cup.stage !== 'playing' || !(UP.has(code) || DOWN.has(code))) return false;
      held.add(code);
      aim = null;
      return true;
    },
    onSticks: ({ left, right }) => {
      const y = Math.abs(left.y) > Math.abs(right.y) ? left.y : right.y;
      if (cup.stage !== 'playing') return false;
      stick = y;
      stickFor = 2;
      aim = null;
      return true;
    },
    // Told of a connected pad while it is being made, which is before there is a frame.
    onDeviceChange: (pad) => {
      hint(pad);
    },
  });
  frame.root.append(box);
  const letGo = ({ code }: KeyboardEvent): void => {
    held.delete(code);
  };
  const point = ({ clientY }: PointerEvent): void => {
    const { top, height } = picture.getBoundingClientRect();
    if (height === 0) return;
    // The court is the lower four fifths of the picture.
    aim = ((clientY - top) / height - 0.17) / 0.8;
  };
  window.addEventListener('keyup', letGo, true);
  // A finger drags the bat, and nothing else may take the drag for its own.
  frame.root.style.touchAction = 'none';
  for (const kind of ['pointerdown', 'pointermove'] as const) {
    frame.root.addEventListener(kind, point);
  }
  again.addEventListener('click', () => {
    cup.join();
    show();
  });
  leave.addEventListener('click', onClose);
  // Cross as well: whoever has had enough says so with Circle, or with the mouse.
  leave.addEventListener(MENU_CONFIRM_EVENT, (event) => {
    if (!isOver()) event.preventDefault();
  });

  function isOver(): boolean {
    return cup.stage === 'out' || cup.stage === 'cup';
  }
  let shown = '';
  function hint({ device, labels }: MenuPad): void {
    const isPad = device === 'pad';
    keys.replaceChildren(
      ...(isPad
        ? [keyHint('L', 'Move'), keyHint(labels.east, 'Leave')]
        : [
            keyHint('W', 'Up'),
            keyHint('S', 'Down'),
            keyHint('Mouse', 'Both'),
            keyHint('Esc', 'Leave'),
          ]),
    );
  }
  function show(): void {
    const { stage } = cup;
    if (shown === `${stage} ${String(cup.round)}`) return;
    shown = `${stage} ${String(cup.round)}`;
    again.style.display = isOver() ? '' : 'none';
    keys.style.visibility = isOver() ? 'hidden' : '';
    held.clear();
    stick = 0;
    (isOver() ? again : picture).focus();
    const rival = cup.sides[1].name;
    status.textContent =
      stage === 'cup'
        ? 'The cup is yours.'
        : stage === 'out'
          ? `${rival} wins.`
          : `Against ${rival}.`;
  }

  hint(frame.pad);
  show();
  return {
    get move(): number {
      if (aim !== null) {
        const to = Math.min(COURT.h - BAT.half, Math.max(BAT.half, aim));
        const way = to - cup.rally.bats[0];
        return Math.abs(way) < CLOSE ? 0 : Math.max(-1, Math.min(1, way * 25));
      }
      const isUp = [...held].some((code) => UP.has(code));
      const isDown = [...held].some((code) => DOWN.has(code));
      if (isUp !== isDown) return isUp ? -1 : 1;
      return stick;
    },
    heard(event): void {
      if (event === 'hit' || event === 'point') {
        host.haptics.play(event === 'hit' ? 'menuMove' : 'menuConfirm');
      }
    },
    update(): void {
      stickFor -= 1;
      if (stickFor < 0) stick = 0;
      show();
      if (brush !== null) paintCup(brush, picture.width, picture.height, cup);
    },
    dispose(): void {
      window.removeEventListener('keyup', letGo, true);
      frame.dispose();
    },
  };
}
