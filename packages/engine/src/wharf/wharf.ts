/** Pier 39 and Fisherman's Wharf, as one of the famous places: `layers/sights-layer.ts` runs it. */

import type { Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { Building, Sight, SightHost, Spot, Yard } from '../sights/scene.js';
import { layOut, meshesOf, type Origin } from '../sights/shapes.js';
import { isNear } from '../sights/street-doors.js';
import type { Blocker } from '../world/blockers.js';
import { turnedBy } from './decking.js';
import { addPiles } from './lion-floats.js';
import { createLions } from './lions.js';
import { buildMarina, dockAt, GANGWAYS } from './marina.js';
import { isBare, layShore, wayOut } from './shore.js';
import { pierFloor } from './village-plan.js';
import { deckRails, pierSolids, raiseVillage } from './village.js';
import { paintWharf } from './wharf-art.js';
import { DECK_Y, isWithin, PIER, PIER_41, PIER_43, PIER_45, SHORE_Y, WATER_Y } from './wharf-plan.js';

/** Everything along the street is built round here. */
const STREET: Origin = Object.freeze({ x: 480, y: WATER_Y, z: -3400 });
const PLANKS: Origin = Object.freeze({ x: PIER.x, y: DECK_Y, z: PIER.z });
/** Feet this low are wet. */
const WET_Y = WATER_Y - 0.35;

function* yard(sight: SightHost, night: boolean): Building<Yard> {
  const { host } = sight;
  const isAlone = isBare(host);
  const lions = yield* createLions(sight);
  const pier = layOut(PLANKS, PIER.yawRad);
  const rails = deckRails(GANGWAYS.map(([x, z]) => pier.into(x, z)));

  const village = new PlaceBuilder();
  yield* turnedBy(village, [0, 0, 0], PIER.yawRad, raiseVillage(village, night, rails));
  const villageBuilt = village.finish();
  yield;

  const marina = yield* buildMarina(host, 'wharf-boats', STREET);
  addPiles(marina.docks, STREET);
  const shore = isAlone ? yield* layShore(host, marina.docks, STREET) : null;
  const groundBuilt = marina.docks.finish();
  yield;

  const meshes: Mesh[] = [
    ...lions.meshes,
    ...meshesOf(host, 'wharf-village', villageBuilt, PLANKS),
    ...meshesOf(host, 'wharf-ground', groundBuilt, STREET),
    marina.boats,
  ];
  const solids = pierSolids(pier, rails);
  let feetY = DECK_Y;
  let boosted = 1;
  let climb: { readonly to: { x: number; z: number; headingRad: number }; readonly y: number } | null =
    null;
  let climbS = 0;
  const out: Spot = {
    prompt: 'to climb out',
    run: () => {
      if (climb === null) return;
      host.movePlayer(climb.to, climb.y);
      host.mixer.cue('splash', { strength: 0.6, rate: 1.3 });
      climb = null;
    },
  };

  const landAt = (x: number, z: number): number | null => {
    const [px, pz] = pier.into(x, z);
    const up = pierFloor(px, pz, feetY - DECK_Y);
    if (up !== null) return DECK_Y + up;
    const low = lions.landAt(x, z) ?? dockAt(x, z);
    if (low !== null) return low;
    if (isWithin(PIER_41, x, z) || isWithin(PIER_43, x, z) || isWithin(PIER_45, x, z)) return SHORE_Y;
    return shore?.landAt(x, z) ?? null;
  };

  return {
    meshes,
    landAt,
    surfaceAt: (x, z) => {
      if (shore?.isRoad(x, z) === true) return 'road';
      return landAt(x, z) === null ? null : 'pavement';
    },
    collectBlockers(x, z, radiusM, into): void {
      const add = (list: readonly Blocker[]): void => {
        for (const one of list) if (isNear(one, x, z, radiusM)) into.push(one);
      };
      add(solids.always);
      add(feetY > DECK_Y + 2.4 ? solids.above : solids.below);
    },
    offer: () => (climb === null ? null : out),
    step(now): void {
      feetY = now.y;
      climbS -= now.deltaS;
      if (climbS <= 0) {
        climbS = 0.2;
        climb = now.y < WET_Y ? wayOut(landAt, now.x, now.z) : null;
      }
      lions.step(now);
      marina.step(now);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        villageBuilt.light(boosted);
      }
    },
  };
}

export function wharf(sight: SightHost): Sight {
  return {
    doors: [],
    paint: () => paintWharf(sight.picture),
    yard: (night) => yard(sight, night),
    halls: {},
  };
}
