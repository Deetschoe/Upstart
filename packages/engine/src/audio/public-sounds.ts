/**
 * Which recordings a public copy of the game leaves out, and what is heard instead.
 *
 * `scripts/sound-pack/recipe.json` marks where every recording comes from. Those from the effects
 * library may be published; those marked `kit` or `loose` wait for somebody to say so. Until then
 * `pnpm build:static` does not copy them and tells the game not to ask for them. The development
 * server has them all. `public-sounds.test.ts` holds this list against the recipe.
 */

import { CUES, type CueName } from './cues.js';

/** Takes that stay at home, counted from one like the files, or all of them. */
export const WITHHELD: Readonly<Partial<Record<CueName, readonly number[] | 'all'>>> =
  Object.freeze({
    stepPavement: 'all',
    stepTile: 'all',
    swing: 'all',
    punchFinisher: [1],
    healthLow: 'all',
    wade: [3],
    flyStart: 'all',
    flyBoost: 'all',
    flyLand: 'all',
    flyWind: 'all',
    carDoorOpen: 'all',
    carDoorClose: [1],
    engineStart: 'all',
    airBrake: 'all',
    crashDebris: [1, 3],
    taxiHum: 'all',
    wantedStar: 'all',
    sirenFar: 'all',
    policeRadio: 'all',
    ambTraffic: 'all',
    ambWind: 'all',
    ambBirds: 'all',
    ambCrickets: 'all',
    ambNight: 'all',
    ambWater: 'all',
    ambHarbour: 'all',
    ambPark: 'all',
    ambCafe: 'all',
    ambTerminal: 'all',
    ambShop: 'all',
    birdCall: 'all',
    windChime: 'all',
    skateboard: 'all',
    cableCarBell: [2],
    planeRumble: 'all',
    shopBell: [1, 3],
    till: 'all',
    coinsIn: [2, 3, 4],
    bagged: [2],
    drink: [2],
    key: [1, 2],
    shipped: 'all',
    buildTurn: [1],
    craft: 'all',
    pickup: [1, 3],
    putDown: [1],
    binHit: [4],
    applause: 'all',
    mapOpen: 'all',
    mapClose: 'all',
    slot: [1, 2],
    bagOpen: 'all',
    boardingPass: 'all',
  });

/**
 * For the cues left with nothing. Any not named here is background, and is simply not there:
 * a loop has no stand-in that would not sound like something else, but for the one siren.
 */
export const STAND_INS: Readonly<Partial<Record<CueName, CueName>>> = Object.freeze({
  stepPavement: 'stepTar',
  stepTile: 'stepWood',
  swing: 'jump',
  healthLow: 'landSoft',
  flyStart: 'jump',
  flyBoost: 'jump',
  flyLand: 'landHard',
  carDoorOpen: 'carDoorPull',
  engineStart: 'gearShift',
  wantedStar: 'stamp',
  sirenFar: 'siren',
  policeRadio: 'radioSquawk',
  till: 'coinsOut',
  shipped: 'objectiveDone',
  craft: 'buildPlace',
  mapOpen: 'uiOpen',
  mapClose: 'uiBack',
  bagOpen: 'uiOpen',
  boardingPass: 'bagged',
});

export interface Recording {
  readonly name: CueName;
  /** From zero. */
  readonly take: number;
}

function published(name: CueName): readonly number[] {
  const kept = WITHHELD[name] ?? [];
  if (kept === 'all') return [];
  return Array.from({ length: CUES[name].takes }, (_, take) => take).filter(
    (take) => !kept.includes(take + 1),
  );
}

/** The recording to play for a take where only the published ones are there, or null for none. */
export function publicRecording(name: CueName, take: number): Recording | null {
  let from = name;
  let takes = published(name);
  const standIn = STAND_INS[name];
  if (takes.length === 0 && standIn !== undefined) {
    from = standIn;
    takes = published(standIn);
  }
  const chosen = takes[take % Math.max(1, takes.length)];
  return chosen === undefined ? null : { name: from, take: chosen };
}
