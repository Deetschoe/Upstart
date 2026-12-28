/**
 * The phone. It draws what the rules hand it and knows none of them: a page to an app, rows to a
 * page, and whatever buttons came with a row.
 *
 * A row with more to it than fits opens where it is. Nothing goes a second level down, so back
 * always means putting the phone away.
 */

import { formatDistance } from '../hud/objective.js';
import { PHONE_CODES } from '../input/keyboard.js';
import { el, keyHint, openPanel, type PlacePanel } from '../places/panel.js';
import type { MenuPad } from '../ui/menu-pad.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { CareerDirector, CareerTarget, PhoneApp, PhonePage, PhoneRow } from './contract.js';
import { actionButton } from './page-panel.js';
import { addCareerStyle } from './screens-style.js';

/** A line longer than this is cut short until its row is opened. */
const ONE_LINE = 46;

const APPS: Readonly<Record<PhoneApp, { readonly label: string; readonly icon: string }>> =
  Object.freeze({
    messages: {
      label: 'Messages',
      icon: '<path d="M4 5h16v11H11l-5 4v-4H4Z"/>',
    },
    jobs: { label: 'Jobs', icon: '<path d="M4 8h16v11H4ZM9 8V5h6v3M4 13h16"/>' },
    map: {
      label: 'Map',
      icon: '<path d="M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11Z"/><circle cx="12" cy="10" r="2"/>',
    },
    bank: { label: 'Bank', icon: '<path d="M4 9l8-5 8 5ZM6 12v5M12 12v5M18 12v5M4 20h16"/>' },
    calendar: { label: 'Calendar', icon: '<path d="M4 6h16v14H4ZM4 10h16M8 4v4M16 4v4"/>' },
    company: {
      label: 'Company',
      icon: '<path d="M5 20V4h9v16M14 9h5v11M3 20h18M8 8h3M8 12h3M8 16h3"/>',
    },
  });

const svg = (size: number, paths: string): string =>
  `<svg width="${String(size)}" height="${String(size)}" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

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
  const keys = el('div', 'gfp-keys gfc-keys');

  function relabel({ device, labels }: MenuPad): void {
    const onPad = device === 'pad';
    keys.replaceChildren(
      keyHint(onPad ? `${labels.leftShoulder} ${labels.rightShoulder}` : 'Q E', 'Next app'),
      keyHint(onPad ? labels.east : 'P', 'Put away'),
    );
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
  close.innerHTML = svg(20, '<path d="M6 6l12 12M18 6L6 18"/>');
  close.addEventListener('click', () => {
    onClose();
  });
  top.append(heading, close);
  const rows = el('div', 'gfc-rows');
  rows.id = 'gfc-phone-rows';
  rows.setAttribute('role', 'tabpanel');
  const tabs = el('div', 'gfc-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Apps');
  const phone = el('div', 'gfc-phone');
  phone.append(top, rows, tabs, keys);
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
    const opens =
      row.actions.length > 0 || away !== null || row.unread || row.text.length > ONE_LINE;
    const isOpen = opens && openRow === row.id;
    const box = el('div', 'gfc-row');
    if (row.unread) box.dataset['unread'] = '';
    const line = el(opens ? 'button' : 'div', 'gfc-line');
    line.append(el('b', '', row.title));
    if (row.meta !== null) line.append(el('em', '', row.meta));
    if (row.text !== '') line.append(el('span', '', row.text));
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
      does.append(
        actionButton({ id: 'show', label, blocked: null }, false, () => {
          onTarget?.(target);
          onClose();
        }),
      );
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
    rows.setAttribute('aria-label', page?.title ?? 'Phone');
    const scrolled = rows.scrollTop;
    rows.replaceChildren(
      ...(page === undefined || page.rows.length === 0
        ? [el('p', '', page?.empty ?? 'Nothing here.')]
        : page.rows.map(drawRow)),
    );
    tabs.replaceChildren(
      ...pages.map((one) => {
        const { label, icon } = APPS[one.app];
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
        tab.innerHTML = svg(22, icon);
        tab.append(el('span', '', label));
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
