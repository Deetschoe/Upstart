/** A pad in the player's hands: the big screen, from the sofa. */

import { el, keyHint, openPanel, type PlacePanel } from '../places/panel.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { BAT, COURT, type RallyEvent } from './rally.js';
import type { Cup } from './rally-cup.js';
import { paintCup, PICTURE_SHAPE } from './rally-picture.js';
import { addCareerStyle } from './screens-style.js';

const WIDE_PX = 1120;
const UP: ReadonlySet<string> = new Set(['ArrowUp', 'KeyW']);
const DOWN: ReadonlySet<string> = new Set(['ArrowDown', 'KeyS']);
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
    onDeviceChange: () => {
      hint();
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
  frame.root.addEventListener('pointermove', point);
  again.addEventListener('click', () => {
    cup.join();
    show();
  });
  leave.addEventListener('click', onClose);

  let shown = '';
  function hint(): void {
    const isPad = frame.pad.device === 'pad';
    keys.replaceChildren(
      ...(isPad
        ? [keyHint('L', 'Move')]
        : [keyHint('W', 'Up'), keyHint('S', 'Down'), keyHint('Mouse', 'Both')]),
    );
  }
  function show(): void {
    const { stage } = cup;
    if (shown === `${stage} ${String(cup.round)}`) return;
    shown = `${stage} ${String(cup.round)}`;
    const isOver = stage === 'out' || stage === 'cup';
    again.style.display = isOver ? '' : 'none';
    keys.style.visibility = isOver ? 'hidden' : '';
    held.clear();
    stick = 0;
    if (isOver) again.focus();
    else frame.pad.focus();
    const rival = cup.sides[1].name;
    status.textContent =
      stage === 'cup'
        ? 'The cup is yours.'
        : stage === 'out'
          ? `${rival} wins.`
          : `Against ${rival}.`;
  }

  frame.pad.focus();
  hint();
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
