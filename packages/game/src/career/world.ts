/** The companies as the rules look at them: who is there, who hires, and what is close by. */

import type { CompanyBuilding, CompanyCatalogue, CompanyRecord } from '@grandfun/shared';

import { CAST, frontOf, isPersonaKey } from './cast.js';
import { FIRST_EMPLOYER, rolesAt, type RoleId } from './ladder.js';

/** Said on every row that offers work at a real company. The words are fixed in docs/CAREER.md. */
export const DISCLAIMER = 'The company is real. This office, its people and its work are invented.';

/** What a company does is written without a full stop, for signs. In running text it needs one. */
export const sentence = (line: string): string => (/[.!?]$/.test(line) ? line : `${line}.`);

export interface World {
  /** Everybody on the map, invented companies first. Nobody withdrawn is in here. */
  readonly companies: readonly CompanyRecord[];
  company(id: string): CompanyRecord | null;
  doorOf(company: CompanyRecord): CompanyBuilding['door'] | null;
  /** Companies by distance from this one's door, nearest first, itself left out. */
  near(company: CompanyRecord): readonly { readonly it: CompanyRecord; readonly m: number }[];
  buildingsNear(
    company: CompanyRecord,
  ): readonly { readonly it: CompanyBuilding; readonly m: number }[];
  /** Where a beginner is sent on the first morning. */
  readonly firstEmployer: CompanyRecord | null;
  /** An invented company to take over from one that left the map. */
  standIn(role?: RoleId): CompanyRecord | null;
  /** What a person's key or a company's id is called. Never empty. */
  nameOf(id: string): string;
}

export function createWorld(catalogue: CompanyCatalogue): World {
  const live = catalogue.companies.filter((company) => !company.withdrawn);
  const companies = [
    ...live.filter(({ kind }) => kind === 'invented'),
    ...live.filter(({ kind }) => kind === 'real'),
  ];
  const byId = new Map(companies.map((company) => [company.id, company]));
  const names = new Map(catalogue.companies.map(({ id, name }) => [id, name]));
  const buildings = new Map(catalogue.buildings.map((building) => [building.id, building]));
  const fronts = new Map(companies.map((company) => [`front-${company.id}`, company]));

  const doorOf = ({ buildingId }: CompanyRecord): CompanyBuilding['door'] | null =>
    buildings.get(buildingId)?.door ?? null;

  function byDistance<T>(
    from: CompanyRecord,
    list: readonly T[],
    door: (item: T) => CompanyBuilding['door'] | null,
  ): readonly { readonly it: T; readonly m: number }[] {
    const start = doorOf(from);
    if (!start) return [];
    return list
      .flatMap((it) => {
        const end = door(it);
        return end ? [{ it, m: Math.hypot(end.x - start.x, end.z - start.z) }] : [];
      })
      .sort((a, b) => a.m - b.m);
  }

  const standIn = (role?: RoleId): CompanyRecord | null =>
    companies.find(
      (company) =>
        company.kind === 'invented' && (role === undefined || rolesAt(company).includes(role)),
    ) ?? null;

  return {
    companies,
    company: (id) => byId.get(id) ?? null,
    doorOf,
    near: once((company) =>
      byDistance(
        company,
        companies.filter(({ id }) => id !== company.id),
        doorOf,
      ),
    ),
    buildingsNear: once((company) =>
      byDistance(
        company,
        catalogue.buildings.filter(({ id }) => id !== company.buildingId),
        ({ door }) => door,
      ),
    ),
    firstEmployer:
      byId.get(FIRST_EMPLOYER) ??
      standIn('errands') ??
      companies.find((company) => rolesAt(company).includes('errands')) ??
      null,
    standIn,
    nameOf(id) {
      if (isPersonaKey(id)) return CAST[id].name;
      const front = fronts.get(id);
      if (front) return `${frontOf(front).name} at ${front.name}`;
      return names.get(id) ?? 'Somebody';
    },
  };
}

/** Doors do not move, so what is near one is only worked out the first time somebody asks. */
function once<T>(make: (company: CompanyRecord) => T): (company: CompanyRecord) => T {
  const known = new Map<string, { readonly value: T }>();
  return (company) => {
    const kept = known.get(company.id) ?? { value: make(company) };
    known.set(company.id, kept);
    return kept.value;
  };
}
