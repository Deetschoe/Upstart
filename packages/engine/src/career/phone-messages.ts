/**
 * The Messages app: who has written, and the conversation with one of them.
 *
 * What somebody can answer stands under the conversation as the answers themselves, each with what
 * it is known to cost. To friends in the room anything can be written, and a place can be sent,
 * which they press to be led there. Nothing is ever sent without a press.
 */

import { playPhoneSound } from '../audio/phone-sound.js';
import { placeText } from '../gameplay/place-text.js';
import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import type { PhoneHost } from '../runtime/world-layer.js';
import { icon, type IconName } from '../ui/icons.js';
import { PIN_COLOURS, WAYPOINT_COLOUR } from '../ui/map-look.js';
import { pinIcon, type MapPin } from '../ui/map-pins.js';
import { BRIDGE, INK, INK_SOFT, PAPER, PAPER_SHADE, PARK, addStyle } from '../ui/paper.js';
import type { CareerDirector, CareerTarget } from './contract.js';
import { actionButton } from './page-panel.js';
import { bandOf, isTyping, roundButton, TILES, type PhoneAppView } from './phone-app.js';
import { faceOf } from './phone-faces.js';
import { isCalm, popIn, shake, slidePast } from './phone-motion.js';
import type { PhonePrefs } from './phone-prefs.js';
import { FRIENDS_TALK, type PhoneTalks, type Talk, type TalkLine } from './phone-talks.js';

const STYLE_ID = 'upstart-phone-messages-style';
/** As long as somebody who knows what to say takes to type it. */
const TYPING_S = 0.85;
/** The protocol cuts a line of the chat here. */
const MOST_LETTERS = 140;
/** A place this near is where somebody is, and says it better than two numbers. */
const NEAR_M = 45;

const STYLE = `
.gms{position:absolute;inset:0;overflow:hidden}
.gms-page{position:absolute;inset:0;padding:32px 0 42px;display:flex;flex-direction:column;background:${PAPER}}
.gms-list{flex:1;min-height:0;overflow-y:auto;padding:6px 9px 14px;scrollbar-width:none}
.gfp .gms-talk{display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:center;gap:1px 12px;width:100%;min-height:70px;padding:9px 8px;border-radius:14px;background:none;text-align:left;scroll-margin:10px}
.gfp .gms-talk:hover{background:${PAPER_SHADE}}
.gms-talk .gpf{grid-row:1/3}
.gms-talk b{align-self:end;font-size:17px;line-height:1.2;font-weight:750;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gms-talk>span{grid-column:2;align-self:start;font-size:15px;line-height:1.3;color:${INK_SOFT};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gms-talk[data-new] b{font-weight:850}
.gms-talk[data-new]>span{color:${INK};font-weight:650}
.gms-talk time{align-self:end;font-size:13px;font-weight:650;color:${INK_SOFT};white-space:nowrap}
.gms-talk em{grid-column:3;grid-row:2;justify-self:end;align-self:start;display:flex;gap:5px;font-style:normal;line-height:0;color:${INK_SOFT}}
.gms-dot{display:block;width:13px;height:13px;margin:3px 1px;border-radius:50%;background:${BRIDGE}}
.gph .gms-head{display:grid;grid-template-columns:38px 44px minmax(0,1fr) 38px;align-items:center;gap:0 10px;padding:36px 12px 9px;min-height:0}
.gms-head .gpf{width:44px;height:44px;box-shadow:0 0 0 2px ${PAPER}}
.gph .gms-head h2{font-size:19px;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gph .gms-head p{margin:0;font-size:13.5px;line-height:1.25;font-weight:600;letter-spacing:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gfp .gms-head .gpa-round{background:rgba(247,240,223,.2);color:${PAPER}}
.gfp .gms-head .gpa-round:hover,.gfp .gms-head .gpa-round[aria-pressed=true]{background:${PAPER};color:${INK}}
.gms-said{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;scrollbar-width:none}
.gms-said>:first-child{margin-top:auto}
.gms-said time{align-self:center;margin:9px 0 3px;font-size:13px;font-weight:700;color:${INK_SOFT}}
.gms-said small{margin:6px 0 0 13px;font-size:13px;font-weight:700;color:${INK_SOFT}}
.gms-line{align-self:flex-start;max-width:82%;padding:9px 14px 10px;border-radius:20px 20px 20px 6px;background:${PAPER_SHADE};font-size:16px;line-height:1.32;font-weight:550;overflow-wrap:anywhere;white-space:pre-line;transform-origin:0 100%}
.gms-line[data-mine]{align-self:flex-end;border-radius:20px 20px 6px 20px;background:${PARK};color:${PAPER};transform-origin:100% 100%}
.gms-typing{display:flex;gap:5px;padding:15px 16px}
.gms-typing i{width:8px;height:8px;border-radius:50%;background:${INK_SOFT}}
.gfp .gms-place{align-self:flex-start;flex:none;width:228px;padding:0;border-radius:20px 20px 20px 6px;overflow:hidden;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};text-align:left;margin:2px 1.5px}
.gfp .gms-place[data-mine]{align-self:flex-end;border-radius:20px 20px 6px 20px}
.gms-map{position:relative;display:block;height:92px;background:#d9dcc6;overflow:hidden}
.gms-map svg{display:block;width:100%;height:100%}
.gms-map i{position:absolute;left:50%;top:50%;display:grid;place-items:center;width:42px;height:42px;margin:-23px 0 0 -21px;border-radius:50% 50% 50% 8px;rotate:-45deg;color:#fff;box-shadow:0 0 0 2px ${PAPER},0 0 0 3.5px ${INK};line-height:0}
.gms-map .up-icon{rotate:45deg}
.gms-place>span{display:grid;grid-template-columns:minmax(0,1fr) 34px;align-items:center;gap:0 8px;padding:8px 10px 9px 13px}
.gms-place b{font-size:15.5px;line-height:1.2;font-weight:750;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gms-place small{grid-row:2;margin:0;font-size:13.5px;font-weight:650;color:${INK_SOFT};font-variant-numeric:tabular-nums}
.gfp.gph .gms-said:focus-visible{outline-offset:-5px;border-radius:14px}
.gms-place em{grid-row:1/3;grid-column:2;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:${INK};color:${WAYPOINT_COLOUR};line-height:0}
.gms-answers{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:7px;max-height:46%;overflow-y:auto;padding:8px 12px 10px;border-top:1.5px dashed rgba(23,35,58,.3);scrollbar-width:none}
.gfp .gms-answers .gfc-do{width:auto;max-width:100%;min-height:44px;padding:8px 15px 8px 11px;border-radius:22px;text-align:left;scroll-margin:8px}
.gfp .gms-answers .gfc-do b{font-size:15.5px;line-height:1.25}
.gfp .gms-answers .gfc-do[data-main]{box-shadow:none}
.gms-why{align-self:stretch;margin:0;text-align:center;font-size:14px;font-weight:650;color:${BRIDGE}}
.gms-quick{flex:none;display:flex;gap:6px;padding:7px 12px 6px;overflow-x:auto;scrollbar-width:none}
.gfp .gms-quick button{flex:none;display:flex;align-items:center;gap:6px;height:36px;padding:0 13px 0 9px;border-radius:18px;background:none;box-shadow:inset 0 0 0 1.5px ${INK};font-size:14.5px;font-weight:700;scroll-margin:12px}
.gfp .gms-quick button:hover{background:${INK};color:${PAPER}}
.gms-write{flex:none;display:flex;gap:8px;padding:2px 12px 9px}
.gfp .gms-write input{flex:1;min-width:0;height:42px;border:0;padding:0 16px;border-radius:21px;background:none;box-shadow:inset 0 0 0 1.5px ${INK};color:${INK};font:inherit;font-size:16px;font-weight:600;outline:none;user-select:text;-webkit-user-select:text}
.gfp.gph .gms-write input:focus{outline:none!important;box-shadow:inset 0 0 0 3px ${BRIDGE}}
.gfp .gms-write .gpa-round{width:42px;height:42px;background:${PARK};color:${PAPER}}
.gms-none{margin:auto;color:${INK_SOFT};opacity:.45}
@media (max-height:640px){.gfp .gms-talk{min-height:60px;padding:5px 8px}.gms-answers{max-height:54%}.gms-map{height:72px}}
@media (prefers-reduced-motion:no-preference){
.gms-list[data-new] .gms-talk{animation:gph-row .24s cubic-bezier(.2,.85,.25,1) backwards}
.gms-typing i{animation:gms-type .9s ease-in-out infinite}
.gms-typing i:nth-child(2){animation-delay:.14s}.gms-typing i:nth-child(3){animation-delay:.28s}
}
@keyframes gms-type{0%,60%,100%{transform:none;opacity:.45}30%{transform:translateY(-5px);opacity:1}}
`;

/** What friends say to each other in a hurry. */
const QUICK: readonly (readonly [IconName, string])[] = Object.freeze([
  ['talk', 'Hey!'],
  ['search', 'Where are you?'],
  ['run', 'On my way'],
  ['heart', 'Nice'],
]);

/** The streets on the card of a place: a few blocks, and not any in particular. */
const BLOCKS = `<svg viewBox="0 0 228 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path d="M-10 30L240 6M-10 74L240 50M34 -10L52 104M104 -10L122 104M172 -10L190 104" fill="none" stroke="${PAPER}" stroke-width="9"/><path d="M128 57L181 52L188 92H133Z" fill="#a9c48f"/></svg>`;

export interface PhoneMessagesOptions {
  readonly talks: PhoneTalks;
  readonly director: Pick<CareerDirector, 'act' | 'page'>;
  readonly prefs: Pick<PhonePrefs, 'isHushed' | 'toggleHush'>;
  readonly lens: Pick<PhoneHost, 'waypoint' | 'toggleWaypoint'>;
  readonly player: () => { readonly x: number; readonly z: number };
  readonly pins: () => readonly MapPin[];
  readonly distanceTo: (target: CareerTarget) => number | null;
  readonly onTarget: (target: CareerTarget) => void;
  readonly close: () => void;
  readonly focus: (node: HTMLElement) => void;
}

/** What to call where somebody stands. Nothing of theirs is told: no home and no star. */
export function whereabouts(
  at: { readonly x: number; readonly z: number },
  pins: readonly MapPin[],
): string {
  let best: MapPin | null = null;
  let bestM = NEAR_M;
  for (const pin of pins) {
    if (pin.mark === 'home') continue;
    if (['home', 'saved', 'friend', 'spot'].includes(pin.kind)) continue;
    const awayM = Math.hypot(pin.x - at.x, pin.z - at.z);
    if (awayM < bestM) [best, bestM] = [pin, awayM];
  }
  return best?.name ?? 'I am here';
}

export function addMessagesStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneMessages(options: PhoneMessagesOptions): PhoneAppView {
  const { talks, director, prefs, lens, player, pins, distanceTo, onTarget, close, focus } =
    options;
  addMessagesStyle();
  const root = el('div', 'gms');
  let page: HTMLElement = el('div', 'gms-page');
  let openId: string | null = null;
  let version = NaN;
  /** The lines of the open conversation that are on the screen. */
  let shown = new Set<string>();
  let waitS = 0;
  let unreadShown = 0;
  let stops = new Map<string, HTMLElement>();
  const field = el('input');
  field.type = 'text';
  field.maxLength = MOST_LETTERS;
  field.autocomplete = 'off';
  field.setAttribute('aria-label', 'Message');
  field.placeholder = 'Message';

  const talkNow = (): Talk | undefined => talks.list.find(({ id }) => id === openId);
  /** Nobody types for the city or for a story that is over, and a friend has typed already. */
  const isTypedOut = (talk: Talk): boolean => talk.id !== FRIENDS_TALK && !isCalm();

  // --- The list ----------------------------------------------------------------------------------

  function rowOf(talk: Talk): HTMLElement {
    const row = el('button', 'gms-talk');
    row.type = 'button';
    // A place that sends where it is would only say its own name twice.
    const last = talk.lines.filter(({ text }) => text !== talk.name).at(-1);
    const isNew = talk.unread > 0;
    if (isNew) row.dataset['new'] = '';
    const marks = el('em');
    if (prefs.isHushed(talk.hushId)) marks.append(icon('bellOff', 17));
    if (isNew) marks.append(el('i', 'gms-dot'), el('span', 'gfc-sr', 'Unread'));
    const text = last === undefined ? '' : `${last.isMine ? 'You: ' : ''}${last.text}`;
    row.append(
      faceOf(talk.face),
      el('b', '', talk.name),
      el('time', '', last?.when ?? ''),
      el('span', '', text),
      marks,
    );
    row.addEventListener('click', () => {
      enter(talk.id);
    });
    stops.set(talk.id, row);
    return row;
  }

  function listPage(): HTMLElement {
    const next = el('div', 'gms-page');
    const list = el('div', 'gms-list');
    list.dataset['new'] = '';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Conversations');
    const { list: all } = talks;
    list.append(...all.map(rowOf));
    if (all.length === 0) {
      const none = el('div', 'gms-none');
      none.append(icon('message', 84), el('span', 'gfc-sr', 'Nobody has written yet.'));
      list.append(none);
      list.style.display = 'flex';
    }
    next.append(bandOf('messages'), list);
    return next;
  }

  // --- One conversation --------------------------------------------------------------------------

  function headOf(talk: Talk): HTMLElement {
    const head = el('div', 'gfc-top gph-band gms-head');
    head.style.background = TILES.messages.colour;
    const words = el('div');
    words.append(el('h2', '', talk.name));
    if (talk.role !== '') words.append(el('p', '', talk.role));
    const back = roundButton('arrow', 'All messages', leave);
    back.style.rotate = '-90deg';
    const bell = roundButton('bell', 'Ring for this one', () => {
      const isHushed = prefs.toggleHush(talk.hushId);
      playPhoneSound(isHushed ? 'unmark' : 'mark');
      dressBell(bell, isHushed);
      popIn(bell);
    });
    dressBell(bell, prefs.isHushed(talk.hushId));
    head.append(back, faceOf(talk.face), words, bell);
    return head;
  }

  function dressBell(bell: HTMLButtonElement, isHushed: boolean): void {
    bell.replaceChildren(icon(isHushed ? 'bellOff' : 'bell', 21));
    bell.setAttribute('aria-pressed', String(isHushed));
    const says = isHushed ? 'Silent. Let it ring again' : 'Silence';
    bell.setAttribute('aria-label', says);
    bell.title = says;
  }

  function placeCard({ id, isMine }: TalkLine, pin: MapPin): HTMLElement {
    const card = el('button', 'gms-place');
    card.type = 'button';
    if (isMine) card.dataset['mine'] = '';
    const { x, z } = player();
    const off = formatDistance(Math.hypot(pin.x - x, pin.z - z));
    card.setAttribute('aria-label', `${pin.name}, ${off}. Lead me there`);
    const map = el('span', 'gms-map');
    map.innerHTML = BLOCKS;
    const sign = el('i');
    sign.style.background = PIN_COLOURS[pin.kind];
    sign.append(icon(pinIcon(pin), 23));
    map.append(sign);
    const words = el('span');
    const go = el('em');
    go.append(icon('arrow', 21));
    words.append(el('b', '', pin.name), el('small', '', off), go);
    card.append(map, words);
    card.addEventListener('click', () => {
      if (lens.waypoint?.id !== pin.id) lens.toggleWaypoint(pin);
      playPhoneSound('mark');
      close();
    });
    stops.set(id, card);
    return card;
  }

  function bubble(line: TalkLine): HTMLElement {
    if (line.place !== null) return placeCard(line, line.place);
    const said = el('p', 'gms-line', line.text);
    said.style.margin = '0';
    if (line.isMine) {
      said.dataset['mine'] = '';
      said.append(el('span', 'gfc-sr', ' (you)'));
    }
    return said;
  }

  function linesOf(talk: Talk): readonly HTMLElement[] {
    const nodes: HTMLElement[] = [];
    let [when, by] = ['', ''];
    for (const line of talk.lines) {
      if (!shown.has(line.id)) continue;
      if (line.when !== '' && line.when !== when) {
        when = line.when;
        by = '';
        nodes.push(el('time', '', when));
      }
      const from = line.isMine ? '' : (line.by ?? '');
      if (from !== '' && from !== by) nodes.push(el('small', '', from));
      by = from;
      nodes.push(bubble(line));
    }
    if (talk.lines.some(({ id }) => !shown.has(id))) {
      const dots = el('div', 'gms-line gms-typing');
      dots.setAttribute('aria-label', 'Typing');
      dots.append(el('i'), el('i'), el('i'));
      nodes.push(dots);
    }
    return nodes;
  }

  function answersOf(talk: Talk): HTMLElement | null {
    const { replies, target } = talk;
    const awayM = target === null ? null : distanceTo(target);
    if (replies.length === 0 && awayM === null) return null;
    const box = el('div', 'gms-answers');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Answers');
    replies.forEach((action, index) => {
      const button = actionButton(action, index === 0, () => {
        playPhoneSound('send');
        director.act(action.id);
        // The rules may have a page to show for it.
        if (director.page() !== null) close();
        else renew();
      });
      const { blocked } = action;
      if (blocked !== null) {
        button.addEventListener('click', () => {
          shake(button);
          why.textContent = blocked;
        });
      }
      stops.set(`act:${action.id}`, button);
      box.append(button);
    });
    const why = el('p', 'gms-why');
    why.setAttribute('role', 'status');
    if (replies.some(({ blocked }) => blocked !== null)) box.append(why);
    if (target !== null && awayM !== null) {
      const off = formatDistance(awayM);
      const show = actionButton(
        {
          id: 'show',
          label: `Show me, ${off}`,
          blocked: null,
          look: { icon: 'pin', short: off, marks: [] },
        },
        replies.length === 0,
        () => {
          onTarget(target);
          playPhoneSound('mark');
          close();
        },
      );
      stops.set('show', show);
      box.append(show);
    }
    return box;
  }

  function writingOf(talk: Talk): readonly HTMLElement[] {
    if (!talk.canWrite) return [];
    const quick = el('div', 'gms-quick');
    quick.setAttribute('role', 'group');
    quick.setAttribute('aria-label', 'Quick messages');
    const chip = (name: IconName, text: string, says: string, press: () => void): HTMLElement => {
      const button = el('button');
      button.type = 'button';
      button.setAttribute('aria-label', says);
      button.append(icon(name, 20), text);
      button.addEventListener('click', press);
      stops.set(`quick:${text}`, button);
      return button;
    };
    quick.append(
      chip('here', 'I am here', 'Show them where I am', () => {
        const { x, z } = player();
        say(placeText({ name: whereabouts({ x, z }, pins()), x, z }));
      }),
      ...QUICK.map(([name, text]) =>
        chip(name, text, text, () => {
          say(text);
        }),
      ),
    );
    const write = el('div', 'gms-write');
    const send = roundButton('send', 'Send', () => {
      sendField();
    });
    write.append(field, send);
    stops.set('send', send);
    return [quick, write];
  }

  function say(text: string): boolean {
    const isSent = talks.say(text);
    playPhoneSound(isSent ? 'send' : 'error');
    return isSent;
  }

  function sendField(): void {
    const text = field.value.trim();
    if (text === '' || !say(text)) {
      if (text === '') playPhoneSound('error');
      shake(field);
      return;
    }
    field.value = '';
  }

  let said = el('div', 'gms-said');
  function talkPage(talk: Talk): HTMLElement {
    const next = el('div', 'gms-page');
    said = el('div', 'gms-said');
    said.setAttribute('role', 'log');
    said.tabIndex = 0;
    said.setAttribute('aria-label', `With ${talk.name}`);
    stops.set('said', said);
    said.append(...linesOf(talk));
    const answers = answersOf(talk);
    next.append(headOf(talk), said, ...(answers === null ? [] : [answers]), ...writingOf(talk));
    return next;
  }

  // --- Going from one to the other ---------------------------------------------------------------

  function place(next: HTMLElement, step: number): void {
    const going = page;
    page = next;
    root.append(next);
    if (step === 0) {
      going.remove();
      return;
    }
    going.inert = true;
    slidePast(next, going, step, () => {
      going.remove();
    });
  }

  function draw(step = 0): void {
    const held = [...stops].find(([, node]) => node === document.activeElement)?.[0];
    const isWriting = document.activeElement === field;
    const top = page.querySelector<HTMLElement>('.gms-list')?.scrollTop ?? 0;
    version = talks.version;
    unreadShown = talks.unread;
    stops = new Map();
    const talk = talkNow();
    if (talk === undefined) openId = null;
    place(talk === undefined ? listPage() : talkPage(talk), step);
    said.scrollTop = said.scrollHeight;
    if (step !== 0) return;
    const list = page.querySelector<HTMLElement>('.gms-list');
    if (list !== null) {
      delete list.dataset['new'];
      list.scrollTop = top;
    }
    if (isWriting && field.isConnected) focus(field);
    else if (held !== undefined) focus(stops.get(held) ?? first());
  }

  function first(): HTMLElement {
    const talk = talkNow();
    if (talk === undefined) return [...stops.values()][0] ?? page;
    const answer = [...stops].find(
      ([id, node]) =>
        (id.startsWith('act:') && node.getAttribute('aria-disabled') !== 'true') || id === 'show',
    );
    const card = [...said.querySelectorAll<HTMLElement>('.gms-place')].at(-1);
    return answer?.[1] ?? stops.get('quick:I am here') ?? card ?? said;
  }

  function enter(id: string): void {
    openId = id;
    const talk = talkNow();
    if (talk === undefined) {
      openId = null;
      return;
    }
    shown = new Set(talk.lines.map((line) => line.id));
    waitS = 0;
    talks.read(id);
    draw(1);
    focus(first());
  }

  function leave(): void {
    const was = openId;
    openId = null;
    playPhoneSound('back');
    draw(-1);
    focus((was === null ? undefined : stops.get(was)) ?? first());
  }

  /** Something is different: a new line comes in as somebody types it, and the rest at once. */
  function renew(): void {
    const talk = talkNow();
    if (talk !== undefined) {
      const isSlow = isTypedOut(talk);
      let hasCome = false;
      for (const { id, isMine } of talk.lines) {
        if (shown.has(id)) continue;
        if (isSlow && !isMine) {
          if (waitS <= 0) waitS = TYPING_S;
          break;
        }
        shown.add(id);
        hasCome = true;
        if (!isMine) playPhoneSound('receive');
      }
      talks.read(talk.id);
      draw();
      if (hasCome) popLast();
      return;
    }
    if (talks.unread > unreadShown) playPhoneSound('receive');
    draw();
  }

  function popLast(): void {
    const last = [...said.children]
      .reverse()
      .find((node) => !node.classList.contains('gms-typing') && node.tagName !== 'TIME');
    if (last instanceof HTMLElement) popIn(last);
  }

  /** What was being typed is there. */
  function arrive(): void {
    const next = talkNow()?.lines.find(({ id }) => !shown.has(id));
    if (next === undefined) return;
    shown.add(next.id);
    playPhoneSound('receive');
    draw();
    popLast();
    if (talkNow()?.lines.some(({ id }) => !shown.has(id)) === true) waitS = TYPING_S;
  }

  draw();

  return {
    root,
    first,
    goTo(id): void {
      if (openId !== id) enter(id);
    },
    update(deltaS): void {
      if (waitS > 0) {
        waitS -= deltaS;
        if (waitS <= 0) arrive();
      }
      if (talks.version !== version) renew();
    },
    onKey(event): boolean {
      if (!isTyping()) return false;
      if (event.code !== 'Enter' && event.code !== 'NumpadEnter') return false;
      sendField();
      return true;
    },
    onBack(): boolean {
      if (openId === null) return false;
      leave();
      return true;
    },
    hide(): void {
      // Whatever was still being typed has been, by the time anybody looks again.
      waitS = 0;
      for (const { id } of talkNow()?.lines ?? []) shown.add(id);
    },
    dispose(): void {
      root.remove();
    },
  };
}
