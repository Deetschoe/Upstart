/**
 * The Jobs app: the player's own work first, under its own heading and with the way there, and then
 * the few jobs that are something for them now.
 *
 * Each is a card with the plate of the company, what the work is, what it pays, how far it is, and
 * how the two of them stand as a stamp across the corner. Every company there is, hiring or not, is
 * in the Companies app.
 *
 * Which jobs those are, what each needs and what happens at the door is all the rules'. A card
 * only opens to show it as a row of pictures, with the one that is next lit.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import { icon, type IconName } from '../ui/icons.js';
import { addStyle } from '../ui/paper.js';
import type { CareerDirector, CareerTarget, JobStamp, PhoneJob, PhoneRow } from './contract.js';
import { actionButton } from './page-panel.js';
import { bandOf, type PhoneAppView } from './phone-app.js';
import { companyPlate, iconFace } from './phone-faces.js';
import { popIn } from './phone-motion.js';
import { mapIcon } from '../ui/map-look.js';
import { COMPANY_TYPE_IDS, COMPANY_TYPES, type CompanyType } from './company-types.js';
import type { Startup } from './startup-list.js';
import { ALERT, FIELD, GO, HAIR, SCREEN, TEXT_SOFT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-jobs-style';
const DISTANCE_S = 1;

const STYLE = `
.gpj{position:absolute;inset:0;padding:var(--gph-top) 0 var(--gph-foot);background:${FIELD};display:flex;flex-direction:column}
.gpj-list{flex:1;min-height:0;background:${FIELD};overflow-y:auto;display:flex;flex-direction:column;gap:11px;padding:13px 13px 18px;scrollbar-width:none}
.gpj-card{position:relative;flex:none;border-radius:20px;background:${SCREEN};box-shadow:0 0 0 .5px ${HAIR},0 1px 5px rgba(20,30,60,.1)}
.gfp .gpj-top{display:grid;grid-template-columns:52px minmax(0,1fr) auto;align-items:center;gap:2px 12px;width:100%;min-height:76px;padding:11px 13px 11px 11px;border-radius:20px;background:none;text-align:left;scroll-margin:14px}
.gfp .gpj-top:hover{background:#fafbfd}
.gpj-top .gpf{grid-row:1/3;width:52px;height:52px}
.gpj-top b{align-self:end;font-size:17px;line-height:1.2;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpj-role{grid-column:2;align-self:start;display:flex;align-items:center;gap:5px;font-size:14.5px;line-height:1.3;font-weight:500;color:${TEXT_SOFT};white-space:nowrap;overflow:hidden}
.gpj-role .up-icon,.gpj-stamp .up-icon,.gpj-step .up-icon{display:block;line-height:0}
.gpj-top em{align-self:end;justify-self:end;font-style:normal;font-size:19px;font-weight:700;color:${GO};font-variant-numeric:tabular-nums}
.gpj-top small{grid-column:3;align-self:start;justify-self:end;font-size:14px;font-weight:550;color:${TEXT_SOFT};font-variant-numeric:tabular-nums}
.gpj-night{position:absolute;z-index:1;left:47px;top:7px;display:grid;place-items:center;width:23px;height:23px;border-radius:50%;background:#1d2a4d;color:#ffe9a8;box-shadow:0 0 0 2px ${SCREEN};pointer-events:none}
.gpj-night .up-icon{display:block;line-height:0}
.gpj-card:has(.gpj-stamp) .gpj-night{top:15px}
.gpj-card[data-stamp=locked] :is(b,em){color:${TEXT_SOFT}}
.gpj-card[data-stamp=locked] .gpf{opacity:.6}
.gpj-stamp{position:absolute;z-index:1;right:9px;top:-8px;display:flex;align-items:center;gap:4px;padding:2px 9px 2px 6px;border-radius:11px;background:${SCREEN};box-shadow:0 0 0 1.5px currentColor;font-size:13px;font-weight:650;pointer-events:none}
.gpj-card:has(.gpj-stamp) .gpj-top{padding-top:19px}
.gpj-stamp[data-is=hired]{color:${GO}}
.gpj-stamp[data-is=applied]{color:#2b5c8a}
.gpj-stamp[data-is=interview]{color:#7a3b6d}
.gpj-stamp[data-is=refused]{color:${ALERT}}
.gpj-stamp[data-is=locked]{color:${TEXT_SOFT}}
.gpj-more{display:flex;flex-direction:column;gap:11px;padding:3px 13px 13px}
.gpj-steps{display:flex;align-items:center;margin:7px 0 0;padding:0;list-style:none}
.gpj-step{position:relative;flex:1;display:grid;place-items:center}
.gpj-step+.gpj-step::before{content:'';position:absolute;right:calc(50% + 21px);left:calc(-50% + 21px);top:50%;height:2px;margin-top:-1px;background:${HAIR}}
.gpj-step i{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;box-shadow:inset 0 0 0 1.5px ${HAIR};color:${TEXT_SOFT}}
.gpj-step[data-state=done] i{background:${GO};color:${SCREEN};box-shadow:none}
.gpj-step[data-state=now] i{width:44px;height:44px;background:${TINT};color:#fff;box-shadow:0 0 0 4px rgba(27,98,196,.2)}
.gpj-more p{margin:0;font-size:15.5px;line-height:1.35;font-weight:600}
.gpj-more p+p{margin-top:-5px;font-size:14px;font-weight:450;color:${TEXT_SOFT}}
.gfp .gpj-go{display:flex;align-items:center;justify-content:center;gap:9px;min-height:46px;border-radius:23px;background:${TINT};color:#fff;font-size:17px;font-weight:700;scroll-margin:16px}
.gfp .gpj-go:hover{background:#1755ab}
.gpj-go .up-icon{line-height:0}
.gpj-more .gfc-does{padding:0}
.gpj-head{flex:none;display:flex;align-items:center;gap:7px;margin:3px 4px -1px;font-size:14.5px;font-weight:700;color:${TEXT_SOFT}}
.gpj-card~.gpj-head,.gpj-idle~.gpj-head{margin-top:11px}
.gpj-head .up-icon{line-height:0}
.gpj-head[data-mine]{color:${GO}}
.gpj-card[data-stamp=hired]{box-shadow:0 0 0 2px ${GO},0 3px 12px rgba(25,122,72,.2)}
.gpj-idle{flex:none;display:grid;grid-template-columns:52px 1fr;align-items:center;gap:12px;min-height:76px;padding:11px;border-radius:20px;border:2px dashed rgba(86,93,109,.38);color:${TEXT_SOFT};font-size:16.5px;font-weight:650}
.gpj-idle .up-icon{display:grid;place-items:center;width:52px;height:52px;border-radius:14px;background:rgba(86,93,109,.13);line-height:0}
.gpj-sorts{flex:none;display:flex;gap:8px;margin:0 2px 6px;overflow-x:auto;padding:2px;scrollbar-width:none}
.gfp .gpj-sorts button{flex:none;display:grid;place-items:center;width:40px;height:36px;border-radius:18px;background:${SCREEN};box-shadow:0 0 0 .5px ${HAIR};color:${TEXT_SOFT};scroll-margin:14px}
.gfp .gpj-sorts button:hover{color:${TINT}}
.gfp .gpj-sorts button[aria-pressed=true]{background:${TINT};color:#fff}
.gpj-sorts svg{display:block}
.gpj-none{margin:auto;color:${TEXT_SOFT};opacity:.45}
[data-touch] .gfp .gpj-sorts button{width:44px;height:44px;border-radius:22px}
@media (max-height:640px){.gfp .gpj-top{min-height:64px;padding-top:7px;padding-bottom:7px}.gpj-list{gap:10px;padding-top:12px}}
@media (prefers-reduced-motion:no-preference){.gpj-list[data-new] .gpj-card{animation:gph-row .26s cubic-bezier(.2,.85,.25,1) backwards}
.gpj-step[data-state=now] i{animation:gpj-lit 1.8s ease-in-out infinite}}
@keyframes gpj-lit{50%{transform:scale(1.07)}}
`;

const STAMPS: Readonly<
  Record<JobStamp, { readonly icon: IconName; readonly says: string } | null>
> = Object.freeze({
  hired: { icon: 'check', says: 'Hired' },
  applied: { icon: 'clock', says: 'Applied' },
  interview: { icon: 'talk', says: 'Interview' },
  refused: { icon: 'cross', says: 'Turned down' },
  locked: { icon: 'lock', says: 'Not yet' },
  open: null,
});

/** Somebody has written, or is about to: what is under way comes before what could be. */
const UNDER_WAY: ReadonlySet<JobStamp | undefined> = new Set(['interview', 'applied'] as const);

export interface JobShelves {
  readonly mine: readonly PhoneRow[];
  readonly others: readonly PhoneRow[];
}

/** The player's own work apart from the rest, which stays in the order the rules gave it. */
export function shelve(rows: readonly PhoneRow[]): JobShelves {
  const others = rows.filter(({ job }) => job?.stamp !== 'hired');
  return {
    mine: rows.filter(({ job }) => job?.stamp === 'hired'),
    others: [
      ...others.filter(({ job }) => UNDER_WAY.has(job?.stamp)),
      ...others.filter(({ job }) => !UNDER_WAY.has(job?.stamp)),
    ],
  };
}

type TypeOf = (companyId: string) => CompanyType | undefined;
const typeIn = ({ job }: PhoneRow, typeOf: TypeOf): CompanyType | undefined =>
  job === undefined ? undefined : typeOf(job.companyId);

/** The sorts of company there is a job at, for the buttons. One sort alone is no choice. */
export function sortsIn(rows: readonly PhoneRow[], typeOf: TypeOf): readonly CompanyType[] {
  const there = new Set(rows.map((row) => typeIn(row, typeOf)));
  const sorts = COMPANY_TYPE_IDS.filter((type) => there.has(type));
  return sorts.length > 1 ? sorts : [];
}

/** Everything, or the jobs at one sort of company. */
export function onlyOf(
  rows: readonly PhoneRow[],
  sort: CompanyType | null,
  typeOf: TypeOf,
): readonly PhoneRow[] {
  return sort === null ? rows : rows.filter((row) => typeIn(row, typeOf) === sort);
}

export interface PhoneJobsOptions {
  readonly director: Pick<CareerDirector, 'revision' | 'phone' | 'act' | 'page' | 'read'>;
  readonly signOf: (
    companyId: string,
  ) => Pick<Startup, 'name' | 'colour' | 'pin' | 'type'> | undefined;
  readonly distanceTo: (target: CareerTarget) => number | null;
  readonly onTarget: (target: CareerTarget) => void;
  readonly close: () => void;
  readonly focus: (node: HTMLElement) => void;
}

export function addJobsStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneJobs(options: PhoneJobsOptions): PhoneAppView {
  const { director, signOf, distanceTo, onTarget, close, focus } = options;
  addJobsStyle();
  const root = el('div', 'gpj');
  const list = el('div', 'gpj-list');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Jobs');
  root.append(bandOf('jobs'), list);
  let revision = NaN;
  let openId: string | null = null;
  let sort: CompanyType | null = null;
  const typeOf: TypeOf = (companyId) => signOf(companyId)?.type;
  let stops = new Map<string, HTMLElement>();
  let away: { readonly target: CareerTarget; readonly nodes: readonly HTMLElement[] }[] = [];
  let distanceS = 0;
  const stamps = new Map<string, JobStamp>();

  function stampOf(row: PhoneRow, { stamp }: PhoneJob): HTMLElement | null {
    const look = STAMPS[stamp];
    const was = stamps.get(row.id);
    stamps.set(row.id, stamp);
    if (look === null) return null;
    const node = el('span', 'gpj-stamp');
    node.dataset['is'] = stamp;
    node.append(icon(look.icon, 16), look.says);
    if (was !== undefined && was !== stamp) popIn(node);
    return node;
  }

  function stepsOf({ steps }: PhoneJob): readonly HTMLElement[] {
    const row = el('ol', 'gpj-steps');
    for (const { icon: name, says, state } of steps) {
      const step = el('li', 'gpj-step');
      step.dataset['state'] = state;
      if (state === 'now') step.setAttribute('aria-current', 'step');
      const mark = el('i');
      mark.append(icon(state === 'done' ? 'check' : name, 22));
      mark.title = says;
      step.append(mark, el('span', 'gfc-sr', says));
      row.append(step);
    }
    const now = steps.find(({ state }) => state === 'now');
    const line = el('p', '', now?.says ?? '');
    line.setAttribute('aria-hidden', 'true');
    return [row, line];
  }

  function cardOf(row: PhoneRow): HTMLElement {
    const { job, look, target } = row;
    const isOpen = openId === row.id;
    const card = el('div', 'gpj-card');
    const top = el('button', 'gpj-top');
    top.type = 'button';
    top.setAttribute('aria-expanded', String(isOpen));
    const sign = job === undefined ? undefined : signOf(job.companyId);
    const off = el('small');
    if (job === undefined) {
      top.append(iconFace(look?.icon ?? 'work', '#5b4a9c'), el('b', '', look?.short ?? row.title));
      top.setAttribute('aria-label', row.title);
    } else {
      card.dataset['stamp'] = job.stamp;
      const role = el('span', 'gpj-role');
      role.append(icon(job.icon, 17), job.role);
      top.append(
        sign === undefined
          ? iconFace('company', '#2b5c8a')
          : companyPlate(sign.pin.id, sign.colour),
        el('b', '', sign?.name ?? look?.short ?? row.title),
        el('em', '', row.meta ?? ''),
        role,
        off,
      );
    }
    top.addEventListener('click', () => {
      openId = isOpen ? null : row.id;
      if (row.unread) director.read(row.id);
      draw();
      const now = stops.get(row.id);
      if (now === undefined) return;
      focus(now);
      now.parentElement?.scrollIntoView({ block: 'nearest' });
    });
    stops.set(row.id, top);
    const stamp = job === undefined ? null : stampOf(row, job);
    card.append(top, ...(stamp === null ? [] : [stamp]));
    if (job?.isNight === true) {
      const night = el('span', 'gpj-night');
      night.append(icon('moon', 15), el('span', 'gfc-sr', 'Closed for the night'));
      card.append(night);
    }
    const nodes = [off];
    // The way to work is there without opening anything.
    if (isOpen || job?.stamp === 'hired') card.append(moreOf(row, nodes, isOpen));
    if (target !== null) away.push({ target, nodes });
    return card;
  }

  function moreOf(row: PhoneRow, nodes: HTMLElement[], isOpen: boolean): HTMLElement {
    const { job, target, actions, text } = row;
    const more = el('div', 'gpj-more');
    if (job !== undefined && isOpen) more.append(...stepsOf(job));
    const isSaid = isOpen && job?.steps.some(({ says }) => says === text) === true;
    if (text !== '' && !isSaid) more.append(el('p', '', text));
    if (actions.length > 0) {
      const does = el('div', 'gfc-does');
      actions.forEach((action, index) => {
        const button = actionButton(action, index === 0, () => {
          director.act(action.id);
          if (director.page() !== null) close();
          else draw();
        });
        stops.set(`act:${action.id}`, button);
        does.append(button);
      });
      more.append(does);
    }
    if (target !== null && distanceTo(target) !== null) {
      const go = el('button', 'gpj-go');
      go.type = 'button';
      go.setAttribute('aria-label', 'Lead me there');
      const off = el('span');
      nodes.push(off);
      go.append(icon('arrow', 22), off);
      go.addEventListener('click', () => {
        onTarget(target);
        close();
      });
      stops.set(`go:${row.id}`, go);
      more.append(go);
    }
    return more;
  }

  function measure(): void {
    for (const { target, nodes } of away) {
      const awayM = distanceTo(target);
      const text = awayM === null ? '' : formatDistance(awayM);
      for (const node of nodes) if (node.textContent !== text) node.textContent = text;
    }
  }

  function headOf(name: IconName, says: string, isMine: boolean): HTMLElement {
    const head = el('h3', 'gpj-head');
    if (isMine) head.dataset['mine'] = '';
    head.append(icon(name, 17), says);
    return head;
  }

  /** The same pictures as on the map, and one press shows only the jobs behind that picture. */
  function sortButtons(sorts: readonly CompanyType[]): HTMLElement {
    const bar = el('div', 'gpj-sorts');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Show only');
    for (const type of sorts) {
      const button = el('button');
      button.type = 'button';
      button.title = COMPANY_TYPES[type];
      button.setAttribute('aria-label', COMPANY_TYPES[type]);
      button.setAttribute('aria-pressed', String(sort === type));
      button.innerHTML = mapIcon(type, 21);
      button.addEventListener('click', () => {
        sort = sort === type ? null : type;
        openId = null;
        draw();
        const now = stops.get(`sort:${type}`);
        if (now !== undefined) focus(now);
      });
      stops.set(`sort:${type}`, button);
      bar.append(button);
    }
    return bar;
  }

  /** The place where the player's work will be. */
  function idle(): HTMLElement {
    const slot = el('div', 'gpj-idle');
    slot.append(icon('work', 28), 'No job yet');
    return slot;
  }

  function draw(): void {
    const held = [...stops].find(([, node]) => node === document.activeElement)?.[0];
    const isNew = Number.isNaN(revision);
    revision = director.revision;
    stops = new Map();
    away = [];
    const rows = director.phone().find(({ app }) => app === 'jobs')?.rows ?? [];
    const { scrollTop } = list;
    const { mine, others } = shelve(rows);
    // Whoever has founded a company has their work there, and is not without any.
    const sorts = sortsIn(others, typeOf);
    if (sort !== null && !sorts.includes(sort)) sort = null;
    const isIdle = mine.length === 0 && !director.phone().some(({ app }) => app === 'company');
    list.replaceChildren(
      ...(mine.length > 0 || isIdle ? [headOf('check', 'Your work now', true)] : []),
      ...mine.map(cardOf),
      ...(isIdle ? [idle()] : []),
      ...(others.length > 0 ? [headOf('search', 'Jobs for you', false)] : []),
      ...(sorts.length > 0 ? [sortButtons(sorts)] : []),
      ...onlyOf(others, sort, typeOf).map(cardOf),
    );
    if (rows.length === 0) {
      const none = el('div', 'gpj-none');
      none.append(icon('work', 84), el('span', 'gfc-sr', 'Nothing today.'));
      list.append(none);
    }
    if (isNew) list.dataset['new'] = '';
    else delete list.dataset['new'];
    list.scrollTop = scrollTop;
    measure();
    if (held !== undefined) focus(stops.get(held) ?? first() ?? root);
  }
  const first = (): HTMLElement | null => [...stops.values()][0] ?? null;

  draw();

  return {
    root,
    first,
    update(deltaS): void {
      if (director.revision !== revision) draw();
      distanceS += deltaS;
      if (distanceS < DISTANCE_S) return;
      distanceS = 0;
      measure();
    },
    onBack(): boolean {
      if (openId === null) return false;
      const was = openId;
      openId = null;
      draw();
      const now = stops.get(was);
      if (now !== undefined) focus(now);
      return true;
    },
    dispose(): void {
      root.remove();
    },
  };
}
