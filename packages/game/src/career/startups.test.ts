/** The list on the phone against what the front desks say. */

import { describe, expect, it } from 'vitest';

import { CITY } from './fixture.js';
import { deskTalk, doorOf } from './hiring.js';
import { ROLES } from './ladder.js';
import { startupOffers } from './startups.js';
import { newCareer, type CareerState } from './state.js';
import { createWorld, DISCLAIMER } from './world.js';

const world = createWorld(CITY);
const start = newCareer(1);
const working: CareerState = { ...start, jobs: { 'parcel-theory': 'errands' } };
/** Far enough for the tower's door, and for an interview, but not for the best jobs. */
const seasoned: CareerState = {
  ...working,
  good: 5,
  companies: { 'parcel-theory': 6 },
  skills: { ...start.skills, builder: 60 },
};

function offerAt(state: CareerState, id: string) {
  const found = startupOffers(state, world).find(({ companyId }) => companyId === id);
  if (!found) throw new Error(`No ${id}`);
  return found;
}

describe('the companies on the phone', () => {
  it('has every company that is on the map once', () => {
    const ids = startupOffers(start, world).map(({ companyId }) => companyId);
    expect(ids).toEqual(world.companies.map(({ id }) => id));
  });

  it('says hiring where the door opens and the desk makes an offer, and nowhere else', () => {
    let offers = 0;
    for (const state of [start, working, seasoned]) {
      for (const company of world.companies) {
        const { state: is, payDollars } = offerAt(state, company.id);
        const talk = deskTalk(state, company, world.nameOf);
        const isInterview = talk.id.includes(':interview');
        const isOffer = talk.replies.length > 0 || isInterview;
        const isOpen = doorOf(state, company, world.nameOf).open;
        expect(is === 'hiring', company.id).toBe(isOpen && isOffer);
        if (is !== 'hiring' || isInterview) continue;
        offers += 1;
        expect(talk.says.join(' ')).toContain(`$${String(payDollars)} a shift`);
      }
    }
    expect(offers).toBeGreaterThan(6);
  });

  it('shows a job the player has as theirs, with its pay', () => {
    const rider: CareerState = { ...start, jobs: { 'second-ticket': 'support' } };
    expect(offerAt(rider, 'second-ticket')).toMatchObject({
      state: 'mine',
      role: ROLES.support.title,
      payDollars: ROLES.support.payDollars,
    });
  });

  it('says what a door still takes', () => {
    const tower = offerAt(start, 'example-tower');
    expect(tower.state).toBe('locked');
    expect(tower.text).toMatch(/shift/);
  });

  it('has no job and no pay where a company is not hiring', () => {
    expect(offerAt(start, 'example-full')).toMatchObject({
      state: 'none',
      role: null,
      payDollars: 0,
    });
  });

  it('says of every real company, and of no other, that the office is made up', () => {
    for (const company of world.companies) {
      const { text } = offerAt(start, company.id);
      expect(text.includes(DISCLAIMER)).toBe(company.kind === 'real');
    }
  });
});
