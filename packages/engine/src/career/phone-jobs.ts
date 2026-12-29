/**
 * The Jobs app: a card for every job there is, with the plate of the company, what the work is,
 * what it pays, how far it is, and how the two of them stand as a stamp across the corner.
 *
 * Which jobs those are, what each needs and what happens at the door is all the rules'. A card
 * only opens to show it as a row of pictures, with the one that is next lit.
 */

import { formatDistance } from '../hud/objective.js';
import { el } from '../places/panel.js';
import { icon, type IconName } from '../ui/icons.js';
import { WAYPOINT_COLOUR } from '../ui/map-look.js';
import { BRIDGE, INK, INK_SOFT, PAPER, PARK, addStyle } from '../ui/paper.js';
import type { CareerDirector, CareerTarget, JobStamp, PhoneJob, PhoneRow } from './contract.js';
import { actionButton } from './page-panel.js';
import { bandOf, type PhoneAppView } from './phone-app.js';
import { companyPlate, iconFace } from './phone-faces.js';
import { popIn } from './phone-motion.js';
import type { Startup } from './startup-list.js';

const STYLE_ID = 'upstart-phone-jobs-style';
const DISTANCE_S = 1;

const STYLE = `
.gpj{position:absolute;inset:0;padding:32px 0 42px;display:flex;flex-direction:column}
.gpj-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:11px;padding:13px 13px 18px;scrollbar-width:none}
.gpj-card{position:relative;flex:none;border-radius:18px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK},0 3px 0 1px rgba(23,35,58,.28)}
.gfp .gpj-top{display:grid;grid-template-columns:52px minmax(0,1fr) auto;align-items:center;gap:2px 12px;width:100%;min-height:76px;padding:11px 13px 11px 11px;border-radius:18px;background:none;text-align:left;scroll-margin:14px}
.gfp .gpj-top:hover{background:#fbf6ea}
.gpj-top .gpf{grid-row:1/3;width:52px;height:52px}
.gpj-top b{align-self:end;font-size:17px;line-height:1.2;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gpj-role{grid-column:2;align-self:start;display:flex;align-items:center;gap:5px;font-size:14.5px;line-height:1.3;font-weight:600;color:${INK_SOFT};white-space:nowrap;overflow:hidden}
.gpj-role .up-icon,.gpj-stamp .up-icon,.gpj-step .up-icon{display:block;line-height:0}
.gpj-top em{align-self:end;justify-self:end;font-style:normal;font-size:19px;font-weight:850;color:${PARK};font-variant-numeric:tabular-nums}
.gpj-top small{grid-column:3;align-self:start;justify-self:end;font-size:14px;font-weight:650;color:${INK_SOFT};font-variant-numeric:tabular-nums}
.gpj-night{position:absolute;z-index:1;left:47px;top:7px;display:grid;place-items:center;width:23px;height:23px;border-radius:50%;background:#1d2a4d;color:#ffe9a8;box-shadow:0 0 0 2px ${PAPER};pointer-events:none}
.gpj-night .up-icon{display:block;line-height:0}
.gpj-card:has(.gpj-stamp) .gpj-night{top:15px}
.gpj-card[data-stamp=locked] :is(b,em){color:${INK_SOFT}}
.gpj-card[data-stamp=locked] .gpf{opacity:.6}
.gpj-stamp{position:absolute;z-index:1;right:9px;top:-8px;display:flex;align-items:center;gap:4px;padding:2px 9px 2px 6px;border-radius:7px;background:${PAPER};box-shadow:inset 0 0 0 2px currentColor;font-size:13px;font-weight:850;letter-spacing:.01em;rotate:-4deg;pointer-events:none}
.gpj-card:has(.gpj-stamp) .gpj-top{padding-top:19px}
.gpj-stamp[data-is=hired]{color:${PARK}}
.gpj-stamp[data-is=applied]{color:#2b5c8a}
.gpj-stamp[data-is=interview]{color:#7a3b6d}
.gpj-stamp[data-is=refused]{color:${BRIDGE}}
.gpj-stamp[data-is=locked]{color:${INK_SOFT}}
.gpj-more{display:flex;flex-direction:column;gap:11px;padding:3px 13px 13px}
.gpj-steps{display:flex;align-items:center;margin:7px 0 0;padding:0;list-style:none}
.gpj-step{position:relative;flex:1;display:grid;place-items:center}
.gpj-step+.gpj-step::before{content:'';position:absolute;right:calc(50% + 21px);left:calc(-50% + 21px);top:50%;height:2px;margin-top:-1px;background:rgba(23,35,58,.3)}
.gpj-step i{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(23,35,58,.38);color:${INK_SOFT}}
.gpj-step[data-state=done] i{background:${PARK};color:${PAPER};box-shadow:none}
.gpj-step[data-state=now] i{width:44px;height:44px;background:#ffd23f;color:${INK};box-shadow:0 0 0 2px ${INK}}
.gpj-more p{margin:0;font-size:15.5px;line-height:1.35;font-weight:700}
.gpj-more p+p{margin-top:-5px;font-size:14px;font-weight:550;color:${INK_SOFT}}
.gfp .gpj-go{display:flex;align-items:center;justify-content:center;gap:9px;min-height:46px;border-radius:23px;background:${INK};color:${PAPER};font-size:17px;font-weight:800;scroll-margin:16px}
.gfp .gpj-go:hover{background:#26375a}
.gpj-go .up-icon{line-height:0;color:${WAYPOINT_COLOUR}}
.gpj-more .gfc-does{padding:0}
.gpj-none{margin:auto;color:${INK_SOFT};opacity:.45}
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

export interface PhoneJobsOptions {
  readonly director: Pick<CareerDirector, 'revision' | 'phone' | 'act' | 'page' | 'read'>;
  readonly signOf: (companyId: string) => Pick<Startup, 'name' | 'colour' | 'pin'> | undefined;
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
    if (isOpen) card.append(moreOf(row, nodes));
    if (target !== null) away.push({ target, nodes });
    return card;
  }

  function moreOf(row: PhoneRow, nodes: HTMLElement[]): HTMLElement {
    const { job, target, actions, text } = row;
    const more = el('div', 'gpj-more');
    if (job !== undefined) more.append(...stepsOf(job));
    const isSaid = job?.steps.some(({ says }) => says === text) === true;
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

  function draw(): void {
    const held = [...stops].find(([, node]) => node === document.activeElement)?.[0];
    const isNew = Number.isNaN(revision);
    revision = director.revision;
    stops = new Map();
    away = [];
    const rows = director.phone().find(({ app }) => app === 'jobs')?.rows ?? [];
    const { scrollTop } = list;
    list.replaceChildren(...rows.map(cardOf));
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
