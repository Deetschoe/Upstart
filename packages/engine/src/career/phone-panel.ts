/**
 * The phone: a case in a hand, a status bar, a home screen, and one app at a time.
 *
 * It always comes out on the home screen, with the last app under the thumb, so there is one place
 * to know and everything is one press from it. Back goes home, and from home into the pocket.
 *
 * It draws what the rules hand it and knows none of them. The apps with more to them than a page
 * of rows come from outside, as {@link PhoneAppView}s.
 */

import { PAST_PHONE_CODES, PHONE_CODES } from '../input/keyboard.js';
import { el, openPanel, type PlacePanel } from '../places/panel.js';
import type { HandLook, PhoneOut, WorldHost } from '../runtime/world-layer.js';
import { playPhoneSound } from '../audio/phone-sound.js';
import { icon, iconMarkup } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import type { MenuFeedback, MenuPad } from '../ui/menu-pad.js';
import type { CareerDirector, CareerTarget, PhonePage } from './contract.js';
import { dialFace } from './day-dial.js';
import {
  bandOf,
  isTyping,
  TILE_ORDER,
  TILES,
  type PhoneAppView,
  type PhoneScreen,
} from './phone-app.js';
import { fingersDrawing, palmDrawing } from './phone-drawing.js';
import { appPicture } from './phone-icons.js';
import { lightStyle, phoneLight, skyOf } from './phone-light.js';
import { growFrom, isCalm, popIn, shrinkInto, slidePast } from './phone-motion.js';
import { createNoticeSlip, type PhoneNotice } from './phone-notice.js';
import type { PhonePrefs } from './phone-prefs.js';
import { wallpaper } from './phone-wallpapers.js';
import { createPhoneRows } from './phone-rows.js';
import { addPhoneStyle, LEAVE_MS } from './phone-style.js';
import { addCareerStyle, setText } from './screens-style.js';

/** Where the line under the title is what the page is for: a balance, how a company ended. */
const SHOWS_SUMMARY: ReadonlySet<PhoneScreen> = new Set(['bank', 'company']);
const PLAIN: PhoneOut = Object.freeze({ view: 'phone', zoom: 1, pose: 0 });
/** The light on the phone goes with the sun and with whoever turns round, and not every frame. */
const LIGHT_S = 0.2;
const DEFAULT_HAND: HandLook = Object.freeze({ skin: '#d9a27c', sleeve: null });
/** These stay with the legs and the wheel, and what puts the phone away with the game. */
const PASS_CODES = Object.freeze(['KeyW', 'KeyA', 'KeyS', 'KeyD', ...PAST_PHONE_CODES]);
/** A drag beside the phone, and a stick pushed all the way, turn the head this fast. */
const DRAG_RAD_PX = 0.0042;
const STICK_RAD_S = 2.2;
/** The status bar counts minutes. */
const STATUS_S = 0.5;
const SOUNDS = Object.freeze({
  move: 'tick',
  confirm: 'tap',
  adjust: 'tap',
  back: 'back',
  denied: 'error',
} as const) satisfies Readonly<Record<MenuFeedback, string>>;
const IN_DOCK = 4;
/** Two for the sound, one for silence, and the one it is woken with. */
const SIDE_KEYS = 4;
const SIGNAL_BARS = 4;
const SIGNAL_INDOORS = 2;
/** Off the charger at seven, and nearly empty by the time it is back on it. */
const CHARGED_AT_H = 7;
const DRAIN = 0.88;
const BATTERY_LOW = 0.2;

/** What is left in the battery at a time of day, `0`–`1`. */
export function batteryAt(clock: string): number {
  const [, hour = '7', minute = '0', half = 'AM'] =
    /^(\d+):(\d+) ([AP]M)$/.exec(clock) ?? ([] as readonly string[]);
  const hours = (Number(hour) % 12) + (half === 'PM' ? 12 : 0) + Number(minute) / 60;
  return 1 - (((hours - CHARGED_AT_H + 24) % 24) / 24) * DRAIN;
}

/** What makes each of them. */
export type PhoneViews = Partial<Readonly<Record<PhoneScreen, (phone: PhoneAsk) => PhoneAppView>>>;

/** What an app may ask of the phone it runs on. */
export interface PhoneAsk {
  open(app: PhoneScreen, at?: string): void;
  /** Its {@link PhoneAppView.isWide} is another. */
  turn(): void;
  focus(node: HTMLElement): void;
  /** Into the pocket: what was asked for is out in the street. */
  close(): void;
  /** The wallpaper or something else that is drawn on the phone itself has changed. */
  refresh(): void;
}

export interface PhonePanelOptions {
  readonly host: WorldHost;
  readonly director: CareerDirector;
  /** Which app was open last. It has the focus, unless there is something new to read. */
  readonly app: PhoneScreen | null;
  /** How far a target is, or `null` where it cannot be shown. */
  readonly distanceTo: (target: CareerTarget) => number | null;
  /** Left out, no row offers to show anything. */
  readonly onTarget?: (target: CareerTarget) => void;
  /** The apps that are more than rows, made the first time they are opened. */
  readonly views?: PhoneViews;
  readonly prefs?: Pick<PhonePrefs, 'wallpaper'>;
  /** What is new in an app that counts for itself. `null` leaves it to the page of the rules. */
  readonly unreadIn?: (app: PhoneScreen) => number | null;
  /** Whether there is any use for an app now. Left out, there is for all of them. */
  readonly isThere?: (app: PhoneScreen) => boolean;
  /** Something that has come since it was last asked, once. */
  readonly takeNotice?: () => PhoneNotice | null;
  readonly onClose: () => void;
}

export interface PhonePanel extends PlacePanel {
  readonly app: PhoneScreen | null;
  /** What it asks of the picture behind it. */
  readonly out: PhoneOut;
}

export function createPhonePanel(options: PhonePanelOptions): PhonePanel {
  const { host, director, distanceTo, onTarget, onClose, views = {} } = options;
  const { phone: lens } = host;
  addCareerStyle();
  addPhoneStyle();
  let pages: readonly PhonePage[] = [];
  let apps: readonly PhoneScreen[] = [];
  /** `null` is the home screen. */
  let open: PhoneScreen | null = null;
  let last = options.app;
  let revision = NaN;
  let statusS = Infinity;
  let lightS = 0;
  const made = new Map<PhoneScreen, PhoneAppView>();
  const stops = new Map<string, HTMLElement>();
  const viewOf = (app: PhoneScreen | null): PhoneAppView | undefined =>
    app === null ? undefined : made.get(app);

  // Each key stands beside what it does, so nothing has to be written about it. The buttons they
  // stand beside say it to a screen reader.
  const [before, after, away] = [el('span'), el('span'), el('span')];
  for (const node of [before, after, away]) node.setAttribute('aria-hidden', 'true');

  function relabel({ device, labels }: MenuPad): void {
    const onPad = device === 'pad';
    before.replaceChildren(keyPicture(onPad ? labels.leftShoulder : 'Q'));
    after.replaceChildren(keyPicture(onPad ? labels.rightShoulder : 'E'));
    away.replaceChildren(keyPicture(onPad ? labels.east : 'P'));
    for (const view of made.values()) view.relabel?.();
  }

  function back(): void {
    if (viewOf(open)?.onBack?.() === true) return;
    if (open === null) onClose();
    else goHome();
  }

  function turn(step: number): void {
    const at = open === null ? -1 : apps.indexOf(open);
    const next = at < 0 ? (step > 0 ? 0 : apps.length - 1) : at + step + apps.length;
    const app = apps[next % Math.max(1, apps.length)];
    if (app !== undefined) show(app);
  }

  const frame = openPanel(host, 'Phone', 'gfc gph', {
    onBack: back,
    // Arrows and the bar at the bottom are the way back on the glass. The cross puts it away.
    onOut: onClose,
    onDeviceChange: relabel,
    sound: (kind) => {
      playPhoneSound(SOUNDS[kind]);
    },
    onSection: turn,
    passKeys: PASS_CODES,
    onKey: (event) => {
      if (isTyping()) return viewOf(open)?.onKey?.(event) ?? false;
      if (viewOf(open)?.onKey?.(event) === true) return true;
      // Q and E are the shoulder buttons of a keyboard, and the apps are counted from the left.
      const step = event.code === 'KeyQ' ? -1 : event.code === 'KeyE' ? 1 : 0;
      if (step !== 0) {
        turn(step);
        return true;
      }
      const nth = apps[/^Digit[1-9]$/.test(event.code) ? Number(event.code.slice(5)) - 1 : -1];
      // The key that took it out in the street puts it away, also where it is a number.
      if (nth !== undefined && !PHONE_CODES.includes(event.code)) {
        show(nth);
        return true;
      }
      if (!PHONE_CODES.includes(event.code)) return false;
      // Still down from opening it, a held key repeats.
      if (!event.repeat) onClose();
      return true;
    },
    ...(lens === undefined
      ? {}
      : {
          onSticks: (sticks) => {
            const isUsed = viewOf(open)?.onSticks?.(sticks) === true;
            const { left, right, leftTrigger, deltaS } = sticks;
            lens.push(left.x, -left.y, isUsed ? 0 : leftTrigger);
            if (!isUsed) {
              lens.look(-right.x * STICK_RAD_S * deltaS, -right.y * STICK_RAD_S * deltaS);
            }
            return true;
          },
        }),
  });

  // --- The thing itself --------------------------------------------------------------------------

  const hold = el('div', 'gph-hold');
  const palm = el('div', 'gph-hand gph-palm');
  const fingers = el('div', 'gph-hand');
  const phone = el('div', 'gph-case');
  const status = el('div', 'gph-status');
  const [clock, signal, battery] = [el('span'), el('span', 'gph-bars'), el('span', 'gph-cell')];
  const charge = el('i');
  battery.append(charge);
  const bars = Array.from({ length: SIGNAL_BARS }, () => el('i'));
  signal.append(...bars);
  for (const node of [signal, battery, palm, fingers]) node.setAttribute('aria-hidden', 'true');
  status.append(clock, signal, battery);
  const screen = el('div', 'gph-screen');
  const foot = el('div', 'gph-foot');
  const home = el('button', 'gph-home');
  home.type = 'button';
  home.setAttribute('aria-label', 'Home screen');
  home.append(el('i'));
  home.addEventListener('click', () => {
    if (open !== null) goHome();
  });
  foot.append(before, home, after);
  phone.append(status, screen, foot);
  const slip = createNoticeSlip({
    onto: phone,
    onPress: ({ app, at }) => {
      show(app, at);
    },
  });
  const close = el('button', 'gfc-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Put the phone away');
  close.innerHTML = iconMarkup('cross', 20);
  close.addEventListener('click', () => {
    onClose();
  });
  const aside = el('div', 'gph-away');
  aside.append(close, away);
  const edge = el('div', 'gph-frame');
  const keys = el('div', 'gph-keys');
  keys.append(...Array.from({ length: SIDE_KEYS }, () => el('i')));
  const shine = el('div', 'gph-shine');
  for (const node of [edge, keys, shine]) node.setAttribute('aria-hidden', 'true');
  hold.append(palm, keys, phone, shine, edge, fingers, aside);
  frame.root.append(hold);

  /** What was drawn last, and each colour as it was written last. */
  let drawnHand = '';
  const written = new Map<string, string>();

  function drawHand(): void {
    const { sleeve } = lens?.hand ?? DEFAULT_HAND;
    const isWide = hold.dataset['wide'] !== undefined;
    const is = `${String(isWide)} ${String(sleeve !== null)}`;
    if (is === drawnHand) return;
    drawnHand = is;
    palm.innerHTML = palmDrawing(sleeve !== null, isWide);
    fingers.innerHTML = fingersDrawing(isWide);
  }

  /** Every fifth of a second, and only what is another colour than it was. */
  function drawLight(): void {
    const isIn = (host.room?.() ?? null) !== null;
    const light = phoneLight(host.skyMs?.() ?? Date.now(), lens?.headingRad ?? 0, isIn);
    for (const [name, value] of lightStyle(light, lens?.hand ?? DEFAULT_HAND)) {
      if (written.get(name) === value) continue;
      written.set(name, value);
      hold.style.setProperty(name, value);
    }
    drawHand();
  }
  drawLight();

  if (lens !== undefined) {
    let held: number | null = null;
    frame.root.addEventListener('pointerdown', (event) => {
      if (event.target !== frame.root) return;
      held = event.pointerId;
      frame.root.setPointerCapture(held);
    });
    frame.root.addEventListener('pointermove', (event) => {
      if (event.pointerId !== held) return;
      // The street goes with the hand, as on every map.
      lens.look(event.movementX * DRAG_RAD_PX, event.movementY * DRAG_RAD_PX);
    });
    for (const end of ['pointerup', 'pointercancel']) {
      frame.root.addEventListener(end, () => {
        held = null;
      });
    }
  }

  const now = el('div', 'gph-now');
  const [bigClock, day] = [el('b'), el('span')];
  now.append(bigClock, day);
  const wall = el('div', 'gph-wall');
  const homes = el('div', 'gph-homes');
  const tiles = el('div', 'gph-tiles');
  tiles.setAttribute('role', 'group');
  tiles.setAttribute('aria-label', 'Apps');
  const dock = el('div', 'gph-dock');
  dock.setAttribute('role', 'group');
  dock.setAttribute('aria-label', 'Used most');
  homes.append(wall, now, tiles, dock);
  screen.append(homes);
  // It has just come out of the pocket: the time comes up, and the apps after it.
  homes.dataset['new'] = '';

  /** The app on the screen, and the one before it for as long as it is still leaving. */
  let box: { readonly root: HTMLElement; readonly cover: HTMLElement } | null = null;
  let rows = el('div', 'gfc-rows');
  const drawing = createPhoneRows({
    director,
    distanceTo,
    ...(onTarget === undefined ? {} : { onTarget }),
    onClose,
    stops,
    onDone: (focus) => {
      // The rules may have a page to show for it.
      if (director.page() !== null) onClose();
      else draw(focus);
    },
  });

  // --- Moving about ------------------------------------------------------------------------------

  function leave(): void {
    viewOf(open)?.hide?.();
  }

  function show(app: PhoneScreen, at?: string): void {
    slip.opened(app);
    if (app !== open) {
      leave();
      const before = open;
      open = app;
      last = app;
      drawing.shut();
      const make = views[app];
      if (make !== undefined && !made.has(app)) {
        made.set(
          app,
          make({
            open: show,
            turn: stage,
            focus: frame.pad.focus,
            close: onClose,
            refresh: () => {
              phone.dataset['sky'] = '';
              drawStatus();
            },
          }),
        );
      }
      if (at !== undefined) viewOf(app)?.goTo?.(at);
      playPhoneSound(before === null ? 'open' : 'slide');
      draw('', before);
    } else if (at !== undefined) viewOf(app)?.goTo?.(at);
  }

  function goHome(): void {
    leave();
    open = null;
    playPhoneSound('back');
    draw(`tile:${String(last)}`);
  }

  /** The phone upright or on its side, with the hands that go with that. */
  function stage(): void {
    const isWide = viewOf(open)?.isWide === true;
    phone.dataset['at'] = open ?? 'home';
    // There is nowhere to go from here, and a controller would stop on it for nothing.
    home.disabled = open === null;
    if (isWide === (hold.dataset['wide'] !== undefined)) return;
    hold.dataset['turned'] = isWide ? 'over' : 'back';
    for (const node of [hold, frame.root]) {
      if (isWide) node.dataset['wide'] = '';
      else delete node.dataset['wide'];
    }
    drawHand();
  }

  // --- Drawing -----------------------------------------------------------------------------------

  const unreadIn = (app: PhoneScreen): number =>
    options.unreadIn?.(app) ?? pages.find((page) => page.app === app)?.unread ?? 0;
  /** How many each badge says, so that only a new one jumps. */
  const counted = new Map<PhoneScreen, number>();

  function tileOf(app: PhoneScreen): HTMLElement {
    const { label, colour } = TILES[app];
    const unread = unreadIn(app);
    const tile = el('button', 'gph-tile');
    tile.type = 'button';
    tile.setAttribute('aria-label', unread > 0 ? `${label}, ${String(unread)} unread` : label);
    const plate = el('i');
    plate.style.background = colour;
    const picture = el('span', 'gph-picture');
    const today = /\d+/.exec(director.card()?.when ?? '')?.[0];
    picture.innerHTML = appPicture(app, today === undefined ? null : Number(today));
    plate.append(picture);
    if (unread > 0) {
      const badge = el('em', 'gph-badge', String(unread));
      plate.append(badge);
      if (unread > (counted.get(app) ?? unread)) popIn(badge);
    }
    counted.set(app, unread);
    tile.append(plate, el('span', '', label));
    tile.addEventListener('click', () => {
      show(app);
    });
    stops.set(`tile:${app}`, tile);
    tileNodes.set(app, plate);
    return tile;
  }
  const tileNodes = new Map<PhoneScreen, HTMLElement>();

  function drawHome(): void {
    tileNodes.clear();
    // The first ones are at the foot, where the thumb is.
    dock.replaceChildren(...apps.slice(0, IN_DOCK).map(tileOf));
    tiles.replaceChildren(...apps.slice(IN_DOCK).map(tileOf));
  }

  /** The app's name, and the line that says how things stand. */
  function topOf(app: PhoneScreen, page: PhonePage | undefined): HTMLElement {
    const top = bandOf(app, page?.title);
    const isShown = SHOWS_SUMMARY.has(app);
    top.children[0]?.append(el('p', isShown ? '' : 'gfc-sr', page?.summary ?? ''));
    return top;
  }

  /** Puts what is open on the screen, over the home screen, and takes away what was there. */
  function changeApp(before: PhoneScreen | null | undefined): void {
    const going = box;
    const isWide = hold.dataset['wide'] !== undefined;
    stage();
    const isTurning = isWide !== (hold.dataset['wide'] !== undefined);
    homes.inert = open !== null;
    if (going !== null) going.root.inert = true;
    const gone = (): void => {
      going?.root.remove();
      // Under an app that covers it, there is nothing to draw.
      if (box !== null) homes.dataset['under'] = '';
    };
    if (open === null) {
      delete homes.dataset['under'];
      box = null;
      const tile = isTurning ? null : (tileNodes.get(before ?? 'messages') ?? null);
      if (going !== null) shrinkInto(going.root, going.cover, tile, gone);
      return;
    }
    delete homes.dataset['new'];
    const app = open;
    const view = viewOf(app);
    const root = el('div', 'gph-app');
    const cover = el('i', 'gph-cover');
    cover.style.background = TILES[app].colour;
    if (view !== undefined) root.append(view.root);
    else {
      const page = pages.find((one) => one.app === app);
      rows = el('div', 'gfc-rows');
      rows.setAttribute('aria-label', page?.title ?? TILES[app].label);
      root.append(topOf(app, page), rows);
    }
    root.append(cover);
    screen.append(root);
    box = { root, cover };
    if (isTurning) gone();
    else if (before === null || before === undefined) {
      growFrom(root, cover, tileNodes.get(app) ?? null, gone);
    } else slidePast(root, going?.root ?? null, apps.indexOf(app) - apps.indexOf(before), gone);
  }

  /** An empty page is its own picture, very faint. */
  function nothing(app: PhoneScreen, page: PhonePage | undefined): HTMLElement {
    const empty = el('div', 'gfc-empty');
    empty.append(icon(TILES[app].icon, 84), el('span', 'gfc-sr', page?.empty ?? 'Nothing here.'));
    return empty;
  }

  let drawn: PhoneScreen | null | undefined;
  function draw(focus: string, before: PhoneScreen | null | undefined = drawn): void {
    revision = director.revision;
    pages = director.phone();
    apps = TILE_ORDER.filter(
      (app) =>
        options.isThere?.(app) !== false &&
        (views[app] !== undefined || pages.some((page) => page.app === app)),
    );
    // A page can be taken away while it is being read: a company that has ended.
    if (open !== null && !apps.includes(open)) open = null;
    const isNew = drawn !== open;
    drawn = open;
    stops.clear();
    drawHome();
    if (isNew) changeApp(before);
    if (open === null) {
      frame.pad.focus(stops.get(focus) ?? stops.get(`tile:${String(apps[0])}`) ?? close);
      return;
    }
    const view = viewOf(open);
    if (view !== undefined) {
      if (isNew) frame.pad.focus(view.first() ?? home);
      return;
    }
    const app = open;
    const page = pages.find((one) => one.app === app);
    const scrolled = rows.scrollTop;
    rows.replaceChildren(
      ...(page === undefined || page.rows.length === 0
        ? [nothing(app, page)]
        : page.rows.map((row) => drawing.draw(row))),
    );
    rows.scrollTop = isNew ? 0 : scrolled;
    if (isNew) rows.dataset['new'] = '';
    else delete rows.dataset['new'];
    const first = page?.rows[0];
    frame.pad.focus(
      stops.get(focus) ?? (first === undefined ? home : (stops.get(`row:${first.id}`) ?? home)),
    );
  }

  function drawStatus(): void {
    const skyMs = host.skyMs?.() ?? Date.now();
    const face = dialFace(skyMs);
    const time = face.clock.replace(/ [AP]M$/, '');
    setText(clock, time);
    setText(bigClock, time);
    setText(day, director.card()?.when ?? 'San Francisco');
    const isIn = (host.room?.() ?? null) !== null;
    bars.forEach((bar, at) => {
      bar.dataset['on'] = String(at < (isIn ? SIGNAL_INDOORS : SIGNAL_BARS));
    });
    const left = batteryAt(face.clock);
    charge.style.transform = `scaleX(${left.toFixed(2)})`;
    battery.dataset['low'] = String(left < BATTERY_LOW);
    const sky = skyOf(skyMs);
    if (phone.dataset['sky'] === sky) return;
    phone.dataset['sky'] = sky;
    wall.innerHTML = wallpaper(options.prefs?.wallpaper ?? 'bridge', sky);
  }

  function redraw(): void {
    const at = document.activeElement;
    const held = [...stops].find(([, node]) => node === at);
    draw(held?.[0] ?? '');
    // What stands round the screen is not drawn again, and whoever is on it stays there.
    const isRound = at instanceof HTMLElement && at.isConnected && !at.hasAttribute('disabled');
    if (held === undefined && isRound && frame.root.contains(at)) frame.pad.focus(at);
  }

  drawStatus();
  pages = director.phone();
  draw(unreadIn('messages') > 0 ? 'tile:messages' : `tile:${String(last)}`);
  relabel(frame.pad);
  playPhoneSound('slide');

  return {
    get app() {
      return last;
    },
    get out() {
      return viewOf(open)?.out ?? PLAIN;
    },
    update(deltaS): void {
      statusS += deltaS;
      if (statusS >= STATUS_S) {
        statusS = 0;
        drawStatus();
      }
      lightS += deltaS;
      if (lightS >= LIGHT_S) {
        lightS = 0;
        drawLight();
      }
      viewOf(open)?.update?.(deltaS);
      slip.update(deltaS);
      const notice = options.takeNotice?.() ?? null;
      if (notice !== null) {
        // Whoever is reading the app it came to can see it arrive.
        if (open !== notice.app) slip.show(notice);
        if (open === null) redraw();
      }
      if (director.revision !== revision) redraw();
    },
    dispose(): void {
      for (const view of made.values()) view.dispose();
      frame.dispose();
      playPhoneSound('back');
      if (lens !== undefined) pocket(host.container, hold);
    },
  };
}

/** On its way down it is only a picture: the game has the controls back already. */
function pocket(container: HTMLElement, hold: HTMLElement): void {
  if (isCalm()) return;
  const gone = el('div', 'gfp gfc gph gph-gone');
  gone.setAttribute('aria-hidden', 'true');
  gone.inert = true;
  if (hold.dataset['wide'] !== undefined) gone.dataset['wide'] = '';
  gone.append(hold);
  container.append(gone);
  window.setTimeout(() => {
    gone.remove();
  }, LEAVE_MS);
}
