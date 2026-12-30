/**
 * What every company on the map has for this player, for the list on the phone.
 *
 * It answers with the rules the front desk goes by, so a row that says a company is hiring is
 * a desk that says yes: the same needs, the same doors and the same pay.
 */

import type { StartupOffer } from '@upstart/engine';
import type { CompanyRecord } from '@upstart/shared';

import { frontOf } from './cast.js';
import { doorOf, wantsInterview } from './hiring.js';
import { ROLES, rolesAt, wordsFor, type RoleId } from './ladder.js';
import { isMet, missing } from './needs.js';
import { iconFor, withDisclaimer } from './phone.js';
import type { CareerState } from './state.js';
import { sentence, type World } from './world.js';

export function startupOffers(state: CareerState, world: World): readonly StartupOffer[] {
  return world.companies.map((company) => offerOf(state, world, company));
}

function offerOf(state: CareerState, world: World, company: CompanyRecord): StartupOffer {
  const line = sentence(company.line);
  const current = state.jobs[company.id];
  const level = current === undefined ? 0 : ROLES[current].level;
  const above = rolesAt(company).filter((role) => ROLES[role].level > level);
  const door = doorOf(state, company, world.nameOf);

  const offer = (is: StartupOffer['state'], role: RoleId | null, text: string): StartupOffer => ({
    companyId: company.id,
    state: is,
    role: role === null ? null : wordsFor(company, role).title,
    icon: role === null ? null : iconFor(company, role),
    payDollars: role === null ? 0 : ROLES[role].payDollars,
    text: withDisclaimer(text, company),
  });

  const best = door.open
    ? [...above]
        .reverse()
        .find(
          (role) => isMet(state, ROLES[role].needs) || wantsInterview(state, role, world.nameOf),
        )
    : undefined;
  if (best !== undefined) {
    const asks = isMet(state, ROLES[best].needs) ? '' : ' There is an interview first.';
    return offer('hiring', best, `${line}${asks} Ask ${frontOf(company).name} at the front desk.`);
  }
  if (current !== undefined) return offer('mine', current, line);
  const [next] = above;
  if (next === undefined) return offer('none', null, `${line} Nobody is wanted at the moment.`);
  const lacks = door.open ? missing(state, ROLES[next].needs, world.nameOf) : door.missing;
  return offer('locked', next, lacks.join(' '));
}
