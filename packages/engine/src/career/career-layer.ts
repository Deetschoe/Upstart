/**
 * Work in the city, as one layer: the buildings with companies in them, and the phone, the card
 * and the shifts that go with them.
 *
 * The two halves were made apart and meet here, along with two things that neither can do alone:
 *
 * - **One purse.** The career counts money in its own save, and shops and taxis take it from the
 *   wallet. Whichever moved since the last frame, the other follows.
 * - **One goal.** What the courier carries, what "show me" on the phone asked for, or what the
 *   card says, in that order.
 */

import type { CompanyCatalogue } from '@upstart/shared';

import { beside, STAND_M } from '../places/doors.js';
import { pictured } from '../hud/prompt-text.js';
import type { LayerGoal, WorldFrame, WorldLayerFactory } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import { companyTypeOf } from './company-types.js';
import { careerPhoneViews } from './phone-views.js';
import type { Startup } from './startup-list.js';
import { createCompaniesLayer } from './companies-layer.js';
import type { CareerDirector, CareerTarget } from './contract.js';
import { CAREER_HOME } from './home.js';
import { createCareerScreens, type TargetPlace } from './screens.js';

/** Whoever was shown the way to a door can see it from here. */
const ARRIVED_M = 9;

export interface CareerLayerOptions {
  readonly catalogue: () => Promise<CompanyCatalogue>;
  readonly director: CareerDirector;
  /**
   * `career`: a room to sleep in, the goal lit in the street, and the career's own money.
   * `free`: work and nothing else. The player's own wallet, and a light only for a parcel or for
   * what they asked the phone to show.
   */
  readonly kind: 'career' | 'free';
}

const HOME_PIN: MapPin = Object.freeze({
  id: 'career-home',
  name: 'Your room',
  kind: 'home',
  headingRad: CAREER_HOME.headingRad,
  ...beside(CAREER_HOME, 0, STAND_M),
});

/** One pin a door, named after who is behind it. */
export function companyPins(catalogue: CompanyCatalogue): readonly MapPin[] {
  return catalogue.buildings.flatMap(({ id, name, door }) => {
    const there = catalogue.companies.filter((one) => one.buildingId === id && !one.withdrawn);
    const [first] = there;
    if (!first) return [];
    const isMinor = there.every(({ tier, kind }) => tier === 'standard' && kind === 'real');
    return [
      Object.freeze({
        id: `building ${id}`,
        name: there.length === 1 ? first.name : name,
        kind: 'company' as const,
        isMinor,
        headingRad: door.headingRad,
        within: Object.freeze(
          there.map(({ name, industry }) => ({ name, type: companyTypeOf(industry) })),
        ),
        ...beside(door, 0, STAND_M),
      }),
    ];
  });
}

export function createCareerLayer(options: CareerLayerOptions): WorldLayerFactory {
  const { director, kind } = options;
  const isCareer = kind === 'career';

  return (host) => {
    const { wallet } = host;
    const doors = new Map<string, TargetPlace>();
    let pins: readonly MapPin[] = isCareer ? [HOME_PIN] : [];
    /** Everything about a company but what it offers, which the rules say. */
    let signs: ReadonlyMap<string, Pick<Startup, 'name' | 'type' | 'colour' | 'pin'>> = new Map();
    let shown: CareerTarget | null = null;
    /** What the bank and the wallet both held when they last agreed. */
    let agreed = 0;
    let refunded = wallet.refunded;
    let frameNow: WorldFrame | null = null;

    const locate = (target: CareerTarget): TargetPlace | null => {
      switch (target.kind) {
        case 'home':
          return HOME_PIN;
        case 'spot':
          return target;
        case 'company':
          return doors.get(target.companyId) ?? null;
      }
    };

    const screens = createCareerScreens({
      host,
      director,
      locate,
      isCovered: () => companies.busy === true,
      onTarget: (target) => {
        shown = target;
        // The one marked on the map would win over it.
        host.phone?.clearWaypoint();
        const place = locate(target);
        if (place !== null) host.note(pictured('pin', place.name));
      },
      phoneViews: careerPhoneViews({
        host,
        director,
        signs: () => signs,
        home: isCareer ? HOME_PIN : null,
        frame: () => frameNow,
      }),
    });
    const companies = createCompaniesLayer({
      director,
      home: isCareer,
      catalogue: async () => {
        const catalogue = await options.catalogue();
        for (const { id, name, buildingId, withdrawn } of catalogue.companies) {
          const building = catalogue.buildings.find((one) => one.id === buildingId);
          if (withdrawn || !building) continue;
          doors.set(id, { name, ...beside(building.door, 0, STAND_M) });
        }
        const doorPins = companyPins(catalogue);
        const pinOf = new Map(doorPins.map((pin) => [pin.id, pin]));
        signs = new Map(
          catalogue.companies.flatMap(({ id, name, industry, colour, buildingId }) => {
            const pin = pinOf.get(`building ${buildingId}`);
            return pin === undefined
              ? []
              : [[id, { name, type: companyTypeOf(industry), colour, pin }]];
          }),
        );
        pins = Object.freeze([...(isCareer ? [HOME_PIN] : []), ...doorPins]);
        return catalogue;
      },
      onWork: (job) => {
        screens.play(job);
      },
      isWorking: () => screens.working,
      // Ahead of the night, or a shift from yesterday would be paid tomorrow.
      beforeSleep: () => {
        screens.stop();
      },
    })(host);

    if (isCareer) wallet.use('career');
    settle(isCareer ? 'bank' : 'wallet');

    /** At the start one of the two is right. */
    function settle(right: 'bank' | 'wallet'): void {
      if (right === 'wallet') director.moved(wallet.dollars - director.dollars, 'Your own money');
      wallet.topUp(director.dollars, true);
      agreed = director.dollars;
    }

    function shareMoney(): void {
      const back = wallet.refunded - refunded;
      if (back !== 0) director.moved(back, 'Given back', true);
      refunded = wallet.refunded;
      const moved = wallet.dollars - agreed - back;
      if (moved !== 0) director.moved(moved, moved < 0 ? 'Spent in the city' : 'Made in the city');
      if (director.dollars === agreed && moved === 0 && back === 0) return;
      agreed = director.dollars;
      wallet.topUp(agreed, true);
    }

    function goalNow(): LayerGoal | null {
      if (frameNow?.world !== 'city') return null;
      // What the player asked to be shown last, then the next door of a round.
      const asked = shown === null ? null : locate(shown);
      if (asked !== null) return asked;
      return (isCareer || screens.working) && screens.target !== null
        ? locate(screens.target)
        : null;
    }

    return {
      ...companies,
      id: 'career',

      update(frame): void {
        frameNow = frame;
        companies.update(frame);
        const asked = shown === null ? null : locate(shown);
        const { x, z } = frame.player;
        if (asked !== null && Math.hypot(asked.x - x, asked.z - z) < ARRIVED_M) shown = null;
        screens.update(frame);
        // Not over an elevator's buttons, in the middle of a door, or behind a menu.
        if (!frame.held && frame.player.alive && companies.busy !== true) screens.showPage();
        shareMoney();
      },
      prompt: () => screens.prompt() ?? companies.prompt?.() ?? null,
      interact: () => screens.interact() || companies.interact?.() === true,
      openPhone: () => companies.busy !== true && screens.openPhone(),
      get phoneHasNews() {
        return screens.phoneHasNews;
      },
      get phoneOut() {
        return screens.phoneOut;
      },

      get room() {
        return companies.room ?? null;
      },
      get busy() {
        return screens.busy || companies.busy === true;
      },
      get goal() {
        return goalNow();
      },
      get pins() {
        return pins;
      },

      vacate(): void {
        screens.closePhone();
        companies.vacate?.();
      },
      dispose(): void {
        screens.dispose();
        companies.dispose();
      },
    };
  };
}
