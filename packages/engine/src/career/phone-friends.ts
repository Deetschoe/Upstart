/**
 * The Friends app: who is in the city, how far off, and the link that brings somebody else.
 *
 * Inviting and talking are what the pause menu has: the same card with the link, and the same few
 * buttons with a picture on each.
 */

import type { PlayerId } from '@upstart/shared';

import { playPhoneSound } from '../audio/phone-sound.js';
import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { FriendsHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import type { PauseEntry } from '../ui/pause-menu.js';
import { addStyle } from '../ui/paper.js';
import { nobodyHere } from './phone-alone.js';
import { bandOf, roundButton, type PhoneAppView } from './phone-app.js';
import { popIn, shake } from './phone-motion.js';
import { letterFace } from './phone-faces.js';
import { createPhoneInvite } from './phone-invite.js';
import { FIELD, GO, SCREEN, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-friends-style';
const LOOK_S = 0.5;

const STYLE = `
.gpr{position:absolute;inset:0;padding:var(--gph-top) 0 var(--gph-foot);display:flex;flex-direction:column}
.gpr-body{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;padding:10px 12px 18px;scrollbar-width:none}
.gpr-one{flex:none;display:grid;grid-template-columns:50px minmax(0,1fr) auto auto;align-items:center;gap:0 9px;min-height:70px;padding:0 4px}
.gpr-one b{display:block;font-size:17px;line-height:1.2;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpr-one small{font-size:14px;font-weight:550;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gfp .gpr-one .gpa-round{width:44px;height:44px}
.gpr-does{flex:none;display:flex;flex-wrap:wrap;gap:9px;padding:9px 14px 12px}
.gfp .gpr-do{flex:1 1 44%;display:flex;align-items:center;justify-content:center;gap:9px;min-height:50px;padding:0 13px;border-radius:25px;background:${FIELD};color:${TINT};font-size:16px;font-weight:700}
.gfp .gpr-do[data-main]{flex-basis:100%;background:${GO};color:${SCREEN}}
.gfp .gpr-do:hover{filter:brightness(.95)}
.gpr-do .up-icon{line-height:0}
`;

const ICONS: Readonly<Record<string, IconName>> = Object.freeze({
  invite: 'link',
  talk: 'talk',
  hush: 'cross',
});

export interface PhoneFriendsOptions {
  readonly friends: FriendsHost;
  readonly player: () => { readonly x: number; readonly z: number };
  readonly onMessage: (name: string) => void;
  readonly close: () => void;
  readonly focus: (node: HTMLElement) => void;
}

export function addFriendsStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneFriends(options: PhoneFriendsOptions): PhoneAppView {
  const { friends, player, onMessage, close, focus } = options;
  addFriendsStyle();
  const root = el('div', 'gpr');
  const body = el('div', 'gpr-body');
  const does = el('div', 'gpr-does');
  root.append(bandOf('friends'), body, does);
  let madeOf = '';
  let lookS = 0;
  let off = new Map<PlayerId, HTMLElement>();
  let stops = new Map<string, HTMLElement>();
  const card = createPhoneInvite();

  function rowOf([playerId, name]: readonly [PlayerId, string]): HTMLElement {
    const row = el('div', 'gpr-one');
    const words = el('div');
    const far = el('small');
    off.set(playerId, far);
    words.append(el('b', '', name), far);
    const message = roundButton('message', `Write to ${name}`, () => {
      onMessage(name);
    });
    const go = roundButton('run', `Go to ${name}`, () => {
      if (friends.goTo(playerId)) close();
      else {
        playPhoneSound('error');
        shake(go);
      }
    });
    stops.set(`message ${playerId}`, message);
    stops.set(`go ${playerId}`, go);
    row.append(letterFace(name), words, message, go);
    return row;
  }

  function doOf(entry: PauseEntry): HTMLElement {
    const { id, label, description, run } = entry;
    if (card.isOpen && entry.invite !== undefined) {
      stops.set(id, card.open(entry.invite).first);
      return card.open(entry.invite).root;
    }
    const button = el('button', 'gpr-do');
    button.type = 'button';
    button.title = description;
    if (id === 'invite') button.dataset['main'] = '';
    const picture = icon(ICONS[id] ?? 'people', 23);
    button.append(picture, label, el('span', 'gfc-sr', `. ${description}`));
    button.addEventListener('click', () => {
      run();
      playPhoneSound('mark');
      if (entry.invite === undefined) {
        popIn(picture);
        return;
      }
      const { root: opened, first: link } = card.open(entry.invite);
      stops.set(id, link);
      button.replaceWith(opened);
      popIn(opened);
      focus(link);
    });
    stops.set(id, button);
    return button;
  }

  function measure(): void {
    const { x, z } = player();
    const pins = friends.pins();
    for (const [playerId, node] of off) {
      const at = pins.find(({ id }) => id === `friend:${String(playerId)}`);
      const text = at === undefined ? '' : formatDistance(Math.hypot(at.x - x, at.z - z));
      if (node.textContent !== text) node.textContent = text;
    }
  }

  const made = (entries: readonly PauseEntry[]): string =>
    JSON.stringify([[...friends.names], entries.map(({ id }) => id)]);

  function draw(): void {
    // Whatever would be asked about first is only in the pause menu, which can ask.
    const entries = friends.entries().filter(({ confirm }) => confirm === undefined);
    const is = made(entries);
    if (is === madeOf) return;
    madeOf = is;
    const held = [...stops].find(([, node]) => node === document.activeElement)?.[0];
    off = new Map();
    stops = new Map();
    body.replaceChildren(...[...friends.names].map(rowOf));
    if (friends.names.size === 0) {
      body.append(nobodyHere());
    }
    does.replaceChildren(...entries.map(doOf));
    measure();
    if (held !== undefined) focus(stops.get(held) ?? first() ?? root);
  }
  const first = (): HTMLElement | null => stops.get('invite') ?? [...stops.values()][0] ?? null;

  draw();

  return {
    root,
    first,
    update(deltaS): void {
      lookS += deltaS;
      if (lookS < LOOK_S) return;
      lookS = 0;
      draw();
      measure();
    },
    dispose(): void {
      card.dispose();
      root.remove();
    },
  };
}
