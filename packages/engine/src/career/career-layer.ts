/**
 * Work in the city, as one layer: the buildings with companies in them, the phone, the card and
 * the shifts that go with them, and the home one sleeps in when they are done.
 *
 * They were made apart and meet here, along with two things that none of them can do alone:
 *
 * - **One purse.** The career counts money in its own save, and shops and taxis take it from the
 *   wallet. Whichever moved since the last frame, the other follows: see `shared-money.ts`.
 * - **One goal.** What the courier carries, what "show me" on the phone asked for, or what the
 *   card says, in that order.
 */

import { isWorkHour, type CompanyCatalogue } from '@upstart/shared';

import { beside, STAND_M } from '../places/doors.js';
import { utcMsToClockMinutes } from '../gameplay/city-clock.js';
import { defaultStoryStorage } from '../gameplay/story-save.js';
import { createHomeLayer } from '../home/home-layer.js';
import { HOME_CODE } from '../home/keypad.js';
import { HOME_PIN } from '../home/pin.js';
import { pictured } from '../hud/prompt-text.js';
import type { LayerGoal, WorldFrame, WorldLayerFactory } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import { companyTypeOf } from './company-types.js';
import { createPhoneLife, type CompanySign } from './phone-life.js';
import { careerPhoneViews } from './phone-views.js';
import { createCompaniesLayer } from './companies-layer.js';
import type { CareerDirector, CareerTarget } from './contract.js';
import { daySkyMs, WAKING_SKY_MS } from './day-sky.js';
import { createCareerScreens, type TargetPlace } from './screens.js';
import { createSharedMoney } from './shared-money.js';
import { createWelcome } from './welcome.js';
import { told } from '../vehicle/market-bus.js';
import { isInCustody, whenArrested } from '../wanted/bus.js';

/** Whoever was shown the way to a door can see it from here. */
const ARRIVED_M = 9;
/** How often the clock is asked whether the offices are open. */
const CLOCK_S = 1;

export interface CareerLayerOptions {
  readonly catalogue: () => Promise<CompanyCatalogue>;
  readonly director: CareerDirector;
  /**
   * `career`: days that end in bed, the goal lit in the street, and the career's own money.
   * `free`: work and nothing else. The player's own wallet, and a light only for a parcel or for
   * what they asked the phone to show.
   */
  readonly kind: 'career' | 'free';
  /** In Free Roam the night is the one in the sky, and the rules cannot see that. */
  readonly onNight?: (isNight: boolean) => void;
  /** The introduction, for somebody who has not had it. Asked once, when the player is in. */
  readonly welcome?: {
    readonly isDue: () => boolean;
    /** Has had the keys told in the other mode, or before there was an introduction. */
    readonly knowsKeys: () => boolean;
    readonly onDone: () => void;
  };
}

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
    let pins: readonly MapPin[] = [HOME_PIN];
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
          // No way to show to whoever is there already.
          return home.room == null ? HOME_PIN : null;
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
      indoors: (target) => companies.stepTo(target.kind === 'company' ? target.companyId : null),
      isCovered: () => companies.busy === true || home.busy === true,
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
        pins = Object.freeze([HOME_PIN, ...doorPins]);
        return catalogue;
      },
      onWork: (job) => {
        screens.play(job);
      },
      onVisit: life.visited,
      isWorking: () => screens.working,
    })(host);
    const home = createHomeLayer({
      director: isCareer ? director : null,
      storage: defaultStoryStorage(),
      // Ahead of the night, or a shift from yesterday would be paid tomorrow. The real night of
      // Online Mode ends nothing.
      beforeSleep: () => {
        if (isCareer) screens.stop();
      },
    })(host);

    let clockS = CLOCK_S;
    function watchClock(deltaS: number): void {
      if (isCareer || options.onNight === undefined) return;
      clockS += deltaS;
      if (clockS < CLOCK_S) return;
      clockS = 0;
      options.onNight(!isWorkHour(utcMsToClockMinutes(host.skyMs?.() ?? Date.now())));
    }

    /** `undefined` until it is known whether there is one. It waits for the first page to be read. */
    let welcome: ReturnType<typeof createWelcome> | null | undefined;
    function introduce(frame: WorldFrame, isInADoor: boolean): void {
      if (welcome === null) return;
      const isInTheWay =
        frame.held ||
        !frame.player.alive ||
        isInADoor ||
        isInCustody() ||
        (screens.busy && screens.phoneOut === null);
      if (welcome === undefined) {
        if (isInTheWay) return;
        const asked = options.welcome;
        welcome =
          asked?.isDue() === true
            ? createWelcome({
                host,
                card: () => director.card(),
                code: HOME_CODE,
                kind,
                knowsKeys: asked.knowsKeys(),
                onDone: asked.onDone,
              })
            : null;
      }
      welcome?.update({ frame, isPhoneUp: screens.phoneOut !== null, isInADoor }, isInTheWay);
      if (welcome?.isOver === true) welcome = null;
    }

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
        watchClock(frame.deltaS);
        companies.update(frame);
        home.update(frame);
        if (shown?.kind === 'home' && home.room != null) shown = null;
        told.storyDate = isCareer ? (director.card()?.when ?? null) : null;
        const asked = shown === null ? null : locate(shown);
        const { x, z } = frame.player;
        if (asked !== null && Math.hypot(asked.x - x, asked.z - z) < ARRIVED_M) shown = null;
        life.update(frame);
        screens.update(frame);
        // Not over an elevator's buttons, in the middle of a door, or behind a menu.
        const isInADoor = companies.busy === true || home.busy === true;
        if (!frame.held && frame.player.alive && !isInADoor && !isInCustody()) {
          screens.showPage();
        }
        introduce(frame, isInADoor);
        money.share();
      },
      prompt: () => screens.prompt() ?? home.prompt?.() ?? companies.prompt?.() ?? null,
      interact: () =>
        screens.interact() || home.interact?.() === true || companies.interact?.() === true,
      openPhone: () => companies.busy !== true && home.busy !== true && screens.openPhone(),
      closePhone: () => {
        screens.closePhone();
      },
      get phoneHasNews() {
        return screens.phoneHasNews;
      },
      get phoneOut() {
        return screens.phoneOut;
      },

      get room() {
        return home.room ?? companies.room ?? null;
      },
      get busy() {
        return screens.busy || companies.busy === true || home.busy === true;
      },
      get inSeat() {
        return home.inSeat === true;
      },
      get goal() {
        return goalNow();
      },
      get pins() {
        return pins;
      },
      get skyMs() {
        if (!isCareer) return home.skyMs ?? null;
        const used = director.card()?.day?.slot;
        if (used === undefined) return null;
        return used === 0 && home.isJustUp ? WAKING_SKY_MS : daySkyMs(used);
      },

      vacate(): void {
        screens.closePhone();
        companies.vacate?.();
        home.vacate?.();
      },
      dispose(): void {
        unwatchArrest();
        welcome?.dispose();
        screens.dispose();
        companies.dispose();
        home.dispose();
      },
    };
  };
}
