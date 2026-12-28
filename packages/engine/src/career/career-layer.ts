/**
 * Work in the city, as one layer: the buildings with companies in them, and the phone, the card
 * and the shifts that go with them.
 *
 * The two halves were made apart and meet here, along with two things that neither can do alone:
 *
 * - **One purse.** The career counts money in its own save, and shops and taxis take it from the
 *   wallet. Whichever moved since the last frame, the other follows: see `shared-money.ts`.
 * - **One goal.** What the courier carries, what "show me" on the phone asked for, or what the
 *   card says, in that order.
 */

import type { CompanyCatalogue } from '@upstart/shared';

import { beside, STAND_M } from '../places/doors.js';
import { pictured } from '../hud/prompt-text.js';
import type { LayerGoal, WorldFrame, WorldLayerFactory } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import { companyTypeOf } from './company-types.js';
import { createPhoneLife, type CompanySign } from './phone-life.js';
import { careerPhoneViews } from './phone-views.js';
import { createCompaniesLayer } from './companies-layer.js';
import type { CareerDirector, CareerTarget } from './contract.js';
import { daySkyMs } from './day-sky.js';
import { CAREER_HOME } from './home.js';
import { createCareerScreens, type TargetPlace } from './screens.js';
import { createSharedMoney } from './shared-money.js';
import { isInCustody, whenArrested } from '../wanted/bus.js';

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
    let signs: ReadonlyMap<string, CompanySign> = new Map();
    let shown: CareerTarget | null = null;
    let frameNow: WorldFrame | null = null;

    /** What the card shows for it, so that the sign on the compass is the same one. */
    const GOAL_ICONS = { home: 'bed', spot: 'talk', company: 'company' } as const;
    let goal: (LayerGoal & { readonly of: TargetPlace }) | null = null;
    const goalAt = (target: CareerTarget, isAsked: boolean): LayerGoal | null => {
      const of = locate(target);
      if (of === null) return null;
      if (goal?.of !== of || goal.isAsked !== isAsked) {
        goal = { of, name: of.name, x: of.x, z: of.z, icon: GOAL_ICONS[target.kind], isAsked };
      }
      return goal;
    };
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

    const life = createPhoneLife({
      host,
      director,
      signs: () => signs,
      isOpenCity: !isCareer,
    });
    const onTarget = (target: CareerTarget): void => {
      shown = target;
      // The one marked on the map would win over it.
      host.phone?.clearWaypoint();
      const place = locate(target);
      if (place !== null) host.note(pictured('pin', place.name));
    };
    const screens = createCareerScreens({
      host,
      director,
      locate,
      isCovered: () => companies.busy === true,
      onTarget,
      phoneLife: life,
      phoneViews: careerPhoneViews({
        host,
        director,
        signs: () => signs,
        home: isCareer ? HOME_PIN : null,
        frame: () => frameNow,
        life,
        distanceTo: (target) => {
          const place = locate(target);
          if (place === null || frameNow === null) return null;
          const { x, z } = frameNow.player;
          return Math.hypot(place.x - x, place.z - z);
        },
        onTarget,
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
      onVisit: life.visited,
      isWorking: () => screens.working,
      // Ahead of the night, or a shift from yesterday would be paid tomorrow.
      beforeSleep: () => {
        screens.stop();
      },
    })(host);

    const money = createSharedMoney(wallet, director, kind);

    // A night in a cell is a night: the same rules as going to bed early, wherever that was.
    const unwatchArrest = whenArrested(() => {
      screens.stop();
      money.share();
      if (isCareer) director.sleep(true);
      money.share();
    });

    function goalNow(): LayerGoal | null {
      if (frameNow?.world !== 'city') return null;
      // What the player asked to be shown last, then the next door of a round.
      const asked = shown === null ? null : goalAt(shown, true);
      if (asked !== null) return asked;
      return (isCareer || screens.working) && screens.target !== null
        ? goalAt(screens.target, false)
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
        life.update(frame);
        screens.update(frame);
        // Not over an elevator's buttons, in the middle of a door, or behind a menu.
        if (!frame.held && frame.player.alive && companies.busy !== true && !isInCustody()) {
          screens.showPage();
        }
        money.share();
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
      get skyMs() {
        const used = isCareer ? director.card()?.day?.slot : undefined;
        return used === undefined ? null : daySkyMs(used);
      },

      vacate(): void {
        screens.closePhone();
        companies.vacate?.();
      },
      dispose(): void {
        unwatchArrest();
        screens.dispose();
        companies.dispose();
      },
    };
  };
}
