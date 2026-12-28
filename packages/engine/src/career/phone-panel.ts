/**
 * The phone. It draws what the rules hand it and knows none of them: a page to an app, rows to a
 * page, and whatever buttons came with a row.
 *
 * A row with more to it than fits opens where it is. Nothing goes a second level down, so back
 * always means putting the phone away.
 */

import { formatDistance } from '../hud/objective.js';
import { PHONE_CODES } from '../input/keyboard.js';
import { el, openPanel, type PlacePanel } from '../places/panel.js';
import { icon, iconMarkup, type IconName } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import type { MenuPad } from '../ui/menu-pad.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { CareerDirector, CareerTarget, PhoneApp, PhonePage, PhoneRow } from './contract.js';
import { actionButton } from './page-panel.js';
import { addCareerStyle } from './screens-style.js';

const APPS: Readonly<Record<PhoneApp, { readonly label: string; readonly icon: IconName }>> =
  Object.freeze({
    messages: { label: 'Messages', icon: 'message' },
    jobs: { label: 'Jobs', icon: 'work' },
    map: { label: 'Map', icon: 'map' },
    bank: { label: 'Bank', icon: 'bank' },
    calendar: { label: 'Calendar', icon: 'calendar' },
    company: { label: 'Company', icon: 'company' },
  });
const MOST_STEPS = 6;
/** Where the line under the title is what the page is for: a balance, how a company ended. */
const SHOWS_SUMMARY: ReadonlySet<PhoneApp> = new Set(['bank', 'company']);

/** Small counts as steps to be filled in, anything bigger as a bar. The text says it in words. */
function progress({ has, of }: { readonly has: number; readonly of: number }): HTMLElement {
  const bar = el('i', 'gfc-progress');
  bar.setAttribute('aria-hidden', 'true');
  if (of <= MOST_STEPS) {
    for (let step = 0; step < of; step += 1) {
      const mark = el('i');
      mark.dataset['on'] = String(step < has);
      bar.append(mark);
    }
    return bar;
  }
  bar.dataset['whole'] = '';
  const fill = el('i');
  fill.style.transform = `scaleX(${Math.min(1, Math.max(0, has / of)).toFixed(3)})`;
  bar.append(fill);
  return bar;
}

export interface PhonePanelOptions {
  readonly host: WorldHost;
  readonly director: CareerDirector;
  /** Which app was open last. One with something unread in Messages goes there first. */
  readonly app: PhoneApp | null;
  /** How far a target is, or `null` where it cannot be shown. */
  readonly distanceTo: (target: CareerTarget) => number | null;
  /** Left out, no row offers to show anything. */
  readonly onTarget?: (target: CareerTarget) => void;
  readonly onClose: () => void;
}

export interface PhonePanel extends PlacePanel {
  readonly app: PhoneApp | null;
}

export function createPhonePanel(options: PhonePanelOptions): PhonePanel {
  const { host, director, distanceTo, onTarget, onClose } = options;
  addCareerStyle();
  let pages: readonly PhonePage[] = [];
  let app = options.app;
  let openRow: string | null = null;
  let revision = NaN;
  /** Everything that can hold the focus, so it can be given back after a redraw. */
  const stops = new Map<string, HTMLElement>();
  // Each key stands beside what it does, so nothing has to be written about it. The buttons they
  // stand beside say it to a screen reader.
  const [before, after, away] = [el('span'), el('span'), el('span')];
  for (const node of [before, after, away]) node.setAttribute('aria-hidden', 'true');

  function relabel({ device, labels }: MenuPad): void {
    const onPad = device === 'pad';
    before.replaceChildren(keyPicture(onPad ? labels.leftShoulder : 'Q'));
    after.replaceChildren(keyPicture(onPad ? labels.rightShoulder : 'E'));
    away.replaceChildren(keyPicture(onPad ? labels.east : 'P'));
  }

  const frame = openPanel(host, 'Phone', 'gfc gfc-side', {
    onBack: onClose,
    onDeviceChange: relabel,
    onSection: (step) => {
      const at = pages.findIndex((page) => page.app === app);
      const next = pages[(at + step + pages.length) % pages.length];
      if (next !== undefined) turnTo(next.app, '');
    },
    onKey: (event) => {
      // Q and E are the shoulder buttons of a keyboard, and the tabs are counted from the left.
      const step = event.code === 'KeyQ' ? -1 : event.code === 'KeyE' ? 1 : 0;
      const at = pages.findIndex((page) => page.app === app);
      const asked =
        step === 0
          ? pages[/^Digit[1-9]$/.test(event.code) ? Number(event.code.slice(5)) - 1 : -1]
          : pages[(at + step + pages.length) % pages.length];
      if (asked !== undefined) {
        turnTo(asked.app, '');
        return true;
      }
      // The keys that take it out in the street put it away. No phone has as many as eight tabs.
      if (!PHONE_CODES.includes(event.code)) return false;
      // Still down from opening it, a held key repeats.
      if (!event.repeat) onClose();
      return true;
    },
  });
  const top = el('div', 'gfc-top');
  const heading = el('div');
  const [title, summary] = [el('h2'), el('p')];
  heading.append(title, summary);
  const close = el('button', 'gfc-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Put the phone away');
  close.innerHTML = iconMarkup('cross', 20);
  close.addEventListener('click', () => {
    onClose();
  });
  top.append(heading, away, close);
  const rows = el('div', 'gfc-rows');
  rows.id = 'gfc-phone-rows';
  rows.setAttribute('role', 'tabpanel');
  const tabs = el('div', 'gfc-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Apps');
  const phone = el('div', 'gfc-phone');
  const dock = el('div', 'gfc-dock');
  dock.append(before, tabs, after);
  phone.append(top, rows, dock);
  frame.root.append(phone);
  relabel(frame.pad);

  /** A tab keeps the focus when it was used. The shoulder buttons go straight to the rows. */
  function turnTo(next: PhoneApp, focus = `tab:${next}`): void {
    if (next === app) return;
    app = next;
    openRow = null;
    draw(focus);
    rows.scrollTop = 0;
  }

  /** Something was done with a row. The rules may have a page to show for it. */
  function done(focus: string): void {
    if (director.page() !== null) onClose();
    else draw(focus);
  }

  function drawRow(row: PhoneRow): HTMLElement {
    const id = `row:${row.id}`;
    const away = row.target === null || onTarget === undefined ? null : distanceTo(row.target);
    const { look } = row;
    const opens = row.actions.length > 0 || away !== null || row.unread || row.text !== '';
    const isOpen = opens && openRow === row.id;
    const box = el('div', 'gfc-row');
    if (row.unread) box.dataset['unread'] = '';
    const line = el(opens ? 'button' : 'div', 'gfc-line');
    if (look !== undefined) line.append(icon(look.icon, 22));
    if (isOpen || look === undefined) line.append(el('b', '', row.title));
    else {
      // What it is about, and the picture for the rest. A screen reader is told all of it.
      const short = el('b', '', look.short ?? row.title);
      short.setAttribute('aria-hidden', 'true');
      line.append(short, el('span', 'gfc-sr', `${row.title}. `));
    }
    // A word the picture already says is only spoken. A number is always shown.
    const isShown = row.meta !== null && (look === undefined || /\d/.test(row.meta));
    if (row.meta !== null) line.append(el('em', isShown ? '' : 'gfc-sr', row.meta));
    if (look?.bar !== undefined) line.append(progress(look.bar));
    else if (!isShown && away !== null) {
      const far = el('em', 'gfc-off', formatDistance(away));
      line.append(far);
    }
    if (row.text !== '') {
      line.append(el('span', isOpen || look === undefined ? 'gfc-more' : 'gfc-sr', row.text));
    }
    if (row.unread) line.append(el('span', 'gfc-sr', 'Unread'));
    box.append(line);
    stops.set(id, line);
    if (!opens) {
      // Reachable all the same, or a list of plain rows could not be scrolled with a controller.
      line.tabIndex = 0;
      return box;
    }
    line.setAttribute('type', 'button');
    line.setAttribute('aria-expanded', String(isOpen));
    line.addEventListener('click', () => {
      openRow = isOpen ? null : row.id;
      if (row.unread) director.read(row.id);
      done(id);
    });
    if (!isOpen) return box;
    const does = el('div', 'gfc-does');
    row.actions.forEach((action, index) => {
      const button = actionButton(action, index === 0, () => {
        director.act(action.id);
        done(id);
      });
      stops.set(`act:${action.id}`, button);
      does.append(button);
    });
    const { target } = row;
    if (away !== null && target !== null) {
      const label = `Show me, ${formatDistance(away)}`;
      const show = actionButton({ id: 'show', label, blocked: null }, false, () => {
        onTarget?.(target);
        onClose();
      });
      show.insertBefore(icon('pin', 20), show.children[0] ?? null);
      does.append(show);
    }
    if (does.childElementCount > 0) box.append(does);
    return box;
  }

  function draw(focus: string): void {
    revision = director.revision;
    pages = director.phone();
    const page = pages.find((one) => one.app === app) ?? pages[0];
    stops.clear();
    app = page?.app ?? null;
    title.textContent = page?.title ?? 'Phone';
    summary.textContent = page?.summary ?? '';
    summary.className = page !== undefined && SHOWS_SUMMARY.has(page.app) ? '' : 'gfc-sr';
    rows.setAttribute('aria-label', page?.title ?? 'Phone');
    const scrolled = rows.scrollTop;
    rows.replaceChildren(
      ...(page === undefined || page.rows.length === 0 ? [nothing(page)] : page.rows.map(drawRow)),
    );
    tabs.replaceChildren(
      ...pages.map((one) => {
        const { label, icon: name } = APPS[one.app];
        const isOn = one.app === app;
        const tab = el('button', 'gfc-tab');
        tab.type = 'button';
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', String(isOn));
        tab.setAttribute('aria-controls', rows.id);
        tab.setAttribute(
          'aria-label',
          one.unread > 0 ? `${label}, ${String(one.unread)} unread` : label,
        );
        tab.tabIndex = isOn ? 0 : -1;
        tab.title = label;
        tab.innerHTML = iconMarkup(name, 26);
        if (one.unread > 0) tab.append(el('span', 'gfc-badge', String(one.unread)));
        tab.addEventListener('click', () => {
          turnTo(one.app);
        });
        stops.set(`tab:${one.app}`, tab);
        return tab;
      }),
    );
    rows.scrollTop = scrolled;
    const first = page?.rows[0];
    const fallback = first === undefined ? `tab:${String(app)}` : `row:${first.id}`;
    frame.pad.focus(stops.get(focus) ?? stops.get(fallback) ?? close);
  }

  /** An empty page is its own picture, very faint. */
  function nothing(page: PhonePage | undefined): HTMLElement {
    const empty = el('div', 'gfc-empty');
    empty.append(
      icon(page === undefined ? 'phone' : APPS[page.app].icon, 84),
      el('span', 'gfc-sr', page?.empty ?? 'Nothing here.'),
    );
    return empty;
  }

  const news = director.phone().find((page) => page.app === 'messages' && page.unread > 0);
  if (news !== undefined) app = 'messages';
  draw('');

  return {
    get app() {
      return app;
    },
    update(): void {
      if (director.revision === revision) return;
      const held = [...stops].find(([, node]) => node === document.activeElement);
      draw(held?.[0] ?? '');
    },
    dispose(): void {
      frame.dispose();
    },
  };
}
