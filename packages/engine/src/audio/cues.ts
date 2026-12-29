/**
 * Every recorded effect in the sound pack, by what happens rather than by what it sounds like.
 *
 * `scripts/sound-pack/recipe.json` says where each recording comes from and how it is cut; this
 * says when it is heard, how loud, and how many takes of it there are. The two are compared by
 * `cues.test.ts`, which also fails for a cue that nothing in the game plays.
 *
 * All takes are brought to one loudness when they are cut, so `gain` is the mix and nothing else.
 */

/**
 * What is fetched together. `ambience` is the exception: each of those is a long loop, fetched on
 * its own the first time it is wanted and let go again some time after.
 */
export type CueGroup =
  'ui' | 'body' | 'car' | 'street' | 'build' | 'shop' | 'story' | 'airport' | 'ambience';

export interface CueSpec {
  readonly group: CueGroup;
  /** Files, numbered from one. Never the same one twice running where there is a choice. */
  readonly takes: number;
  readonly gain: number;
  /** What sets it off. */
  readonly when: string;
  /** Plays until stopped. */
  readonly loop?: true;
  /** How far away it can still be heard, when it is played at a place. */
  readonly rangeM?: number;
  /** Asked for again sooner than this, it is not repeated. */
  readonly gapS?: number;
  /** How far the pitch wanders either way. A spoken-over chime should not; a footstep should. */
  readonly vary?: number;
}

/** Bells and jingles, which are out of tune if they move. */
const STEADY = 0;
const STEP = { group: 'body', gain: 0.3, gapS: 0.12, rangeM: 16, vary: 0.08 } as const;
const LOOP = { takes: 1, loop: true } as const;
const AMBIENT = { ...LOOP, group: 'ambience' } as const;
const UI = { group: 'ui', gapS: 0.03, vary: 0.02 } as const;

const MANIFEST = {
  // ---- the body --------------------------------------------------------------
  stepTar: { ...STEP, takes: 4, when: 'a step on the road' },
  stepPavement: { ...STEP, takes: 4, when: 'a step on the pavement' },
  stepGrass: { ...STEP, takes: 4, when: 'a step in a park or on a hillside' },
  stepWood: { ...STEP, takes: 4, when: 'a step in the café or the clothes shop' },
  stepMetal: { ...STEP, takes: 3, gain: 0.24, when: 'a step on a high roof' },
  stepGravel: { ...STEP, takes: 3, when: 'a step on a low roof' },
  stepSand: { ...STEP, takes: 4, when: 'a step near the shore' },
  stepTile: { ...STEP, takes: 4, when: 'a step in the corner store or the terminal' },
  jump: { group: 'body', takes: 3, gain: 0.22, when: 'leaving the ground' },
  landSoft: { group: 'body', takes: 3, gain: 0.34, when: 'landing from a hop' },
  landHard: { group: 'body', takes: 3, gain: 0.6, when: 'landing from a height' },
  swing: { group: 'body', takes: 5, gain: 0.32, when: 'throwing a punch' },
  punch: { group: 'body', takes: 6, gain: 0.55, rangeM: 30, when: 'a punch that lands' },
  punchFinisher: {
    group: 'body',
    takes: 3,
    gain: 0.7,
    rangeM: 35,
    when: 'the last punch of a combination landing',
  },
  hurt: { group: 'body', takes: 3, gain: 0.5, gapS: 0.25, when: 'losing health' },
  knockDown: {
    group: 'body',
    takes: 3,
    gain: 0.6,
    rangeM: 40,
    when: 'somebody knocked down reaching the ground',
  },
  knockOut: { group: 'body', takes: 2, gain: 0.7, gapS: 1, when: 'losing the last of your health' },
  getUp: {
    group: 'body',
    takes: 3,
    gain: 0.3,
    rangeM: 18,
    when: 'getting back on your feet, or somebody near you doing it',
  },
  tumble: { group: 'body', takes: 2, gain: 0.45, rangeM: 35, when: 'somebody thrown by a car' },
  healthLow: { group: 'body', takes: 1, gain: 0.35, vary: 0, when: 'health under a third' },
  respawn: { group: 'body', takes: 1, gain: 0.4, vary: STEADY, when: 'coming back to life' },
  splash: { group: 'body', takes: 3, gain: 0.55, gapS: 0.8, when: 'dropping into the water' },
  wade: { group: 'body', takes: 3, gain: 0.35, gapS: 0.25, when: 'a step in the shallows' },
  flyStart: { group: 'body', takes: 2, gain: 0.4, gapS: 0.5, when: 'taking off' },
  flyBoost: { group: 'body', takes: 2, gain: 0.45, gapS: 0.6, when: 'boosting in flight' },
  flyLand: { group: 'body', takes: 1, gain: 0.45, gapS: 0.5, when: 'landing from flight' },
  flyWind: { ...AMBIENT, gain: 0.9, when: 'flying, louder with speed' },

  // ---- cars and bicycles -----------------------------------------------------
  carDoorOpen: {
    group: 'car',
    takes: 2,
    gain: 0.45,
    rangeM: 25,
    when: 'getting out of a car, or into a taxi',
  },
  carDoorClose: {
    group: 'car',
    takes: 2,
    gain: 0.5,
    rangeM: 25,
    when: 'the door shutting behind you',
  },
  carDoorPull: {
    group: 'car',
    takes: 2,
    gain: 0.45,
    rangeM: 25,
    when: 'the handle, getting into the driving seat',
  },
  seatBelt: { group: 'car', takes: 1, gain: 0.3, gapS: 1, when: 'buckling up' },
  engineStart: { group: 'car', takes: 1, gain: 0.4, rangeM: 30, when: 'sitting down to drive' },
  gearShift: { group: 'car', takes: 2, gain: 0.25, gapS: 0.7, when: 'speeding up through a gear' },
  airBrake: {
    group: 'car',
    takes: 2,
    gain: 0.35,
    rangeM: 50,
    gapS: 6,
    when: 'a truck or a bus coming to a stop',
  },
  tyreSqueal: { group: 'car', takes: 3, gain: 0.4, gapS: 0.9, when: 'the handbrake at speed' },
  burnout: { ...LOOP, group: 'car', gain: 0.55, when: 'tyres sliding or spinning' },
  tyreRoll: { ...LOOP, group: 'car', gain: 0.35, when: 'the road under a moving car' },
  scrape: { group: 'car', takes: 3, gain: 0.4, gapS: 1.1, when: 'leaning on a wall in a car' },
  crashSoft: { group: 'car', takes: 4, gain: 0.55, rangeM: 60, when: 'a bump' },
  crashMid: { group: 'car', takes: 4, gain: 0.75, rangeM: 80, when: 'a crash' },
  crashHard: { group: 'car', takes: 4, gain: 0.95, rangeM: 110, when: 'a crash at speed' },
  crashDebris: { group: 'car', takes: 3, gain: 0.45, rangeM: 50, when: 'what falls off after one' },
  kerb: { group: 'car', takes: 3, gain: 0.35, gapS: 0.6, when: 'driving up or down a kerb' },
  carAlarm: {
    ...LOOP,
    group: 'car',
    gain: 0.4,
    rangeM: 90,
    when: 'a hard crash setting off a parked car',
  },
  bikeHorn: { group: 'car', takes: 2, gain: 0.35, rangeM: 70, when: 'a cyclist who means it' },
  bikeBell: { group: 'car', takes: 2, gain: 0.35, rangeM: 70, when: 'a cyclist ringing at you' },
  bikeMount: { group: 'car', takes: 2, gain: 0.4, when: 'getting on or off the bicycle' },
  bikeFreewheel: { ...LOOP, group: 'car', gain: 0.4, when: 'coasting on the bicycle' },
  taxiHum: { ...LOOP, group: 'car', gain: 0.6, rangeM: 32, when: 'the nearest robotaxi' },
  taxiChime: {
    group: 'car',
    takes: 3,
    gain: 0.35,
    rangeM: 40,
    vary: STEADY,
    when: 'a robotaxi taking you on, turning you down or letting you out',
  },

  // ---- the police ------------------------------------------------------------
  wantedStar: { group: 'story', takes: 1, gain: 0.6, vary: STEADY, when: 'one more star' },
  sirenFar: { ...AMBIENT, gain: 0.4, when: 'the police on their way' },
  policeRadio: {
    group: 'car',
    takes: 1,
    gain: 0.4,
    rangeM: 40,
    gapS: 9,
    vary: STEADY,
    when: 'officers getting out, and having you',
  },
  focusHum: { ...AMBIENT, gain: 0.6, when: 'as long as time is slowed' },
  siren: { ...AMBIENT, gain: 0.6, rangeM: 170, when: 'a police car after you' },
  radioSquawk: { group: 'car', takes: 3, gain: 0.3, rangeM: 40, gapS: 3, when: 'their radio' },
  cuffs: { group: 'car', takes: 1, gain: 0.55, when: 'being arrested' },
  starHidden: { group: 'story', takes: 1, gain: 0.32, vary: STEADY, when: 'losing sight of you' },
  starSeen: { group: 'story', takes: 1, gain: 0.26, vary: STEADY, when: 'seeing you again' },
  gotAway: { group: 'story', takes: 1, gain: 0.45, vary: STEADY, when: 'the police giving up' },
  releaseSlip: { group: 'ui', takes: 1, gain: 0.4, when: 'the paper you are let go with' },
  spikes: { group: 'car', takes: 1, gain: 0.7, rangeM: 90, when: 'driving over a spike strip' },

  // ---- the city around you ---------------------------------------------------
  ambTraffic: { ...AMBIENT, gain: 0.32, when: 'streets, busier by day' },
  ambWind: { ...AMBIENT, gain: 0.7, when: 'high up, on hills and by the water' },
  ambBirds: { ...AMBIENT, gain: 0.3, when: 'daylight, away from the road' },
  ambCrickets: { ...AMBIENT, gain: 0.22, when: 'night, away from the road' },
  ambNight: { ...AMBIENT, gain: 0.4, when: 'night' },
  ambWater: { ...AMBIENT, gain: 0.5, when: 'close to the shore' },
  ambHarbour: { ...AMBIENT, gain: 0.45, when: 'along the waterfront' },
  ambPark: { ...AMBIENT, gain: 0.4, when: 'daylight in a park' },
  ambCafe: { ...AMBIENT, gain: 0.55, when: 'inside the café' },
  ambTerminal: { ...AMBIENT, gain: 0.55, when: 'inside the terminal' },
  ambShop: { ...AMBIENT, gain: 0.45, when: 'inside the other shops' },
  birdCall: { group: 'street', takes: 3, gain: 0.25, rangeM: 70, when: 'now and then by day' },
  windChime: { group: 'street', takes: 3, gain: 0.2, rangeM: 60, when: 'now and then on a street' },
  skateboard: { group: 'street', takes: 2, gain: 0.3, rangeM: 70, when: 'somebody skating past' },
  worksite: { group: 'street', takes: 3, gain: 0.3, rangeM: 90, when: 'building work, by day' },
  cableCarBell: {
    group: 'street',
    takes: 2,
    gain: 0.35,
    rangeM: 260,
    vary: STEADY,
    when: 'near the cable car line, and faintly elsewhere',
  },
  foghorn: {
    group: 'street',
    takes: 1,
    gain: 0.35,
    rangeM: 900,
    vary: STEADY,
    when: 'by the water, and at night',
  },
  planeRumble: { ...AMBIENT, gain: 0.8, when: 'an aircraft taking off' },

  // ---- shops -----------------------------------------------------------------
  shopBell: { group: 'shop', takes: 3, gain: 0.4, vary: 0.02, when: 'a shop door' },
  till: { group: 'shop', takes: 4, gain: 0.4, vary: STEADY, when: 'paying at a counter' },
  coinsIn: { group: 'shop', takes: 4, gain: 0.4, when: 'money arriving' },
  coinsOut: { group: 'shop', takes: 3, gain: 0.35, when: 'paying a fare' },
  bagged: { group: 'shop', takes: 2, gain: 0.35, when: 'something bought going in the bag' },
  crockery: { group: 'shop', takes: 4, gain: 0.25, rangeM: 14, when: 'cups, inside the café' },
  drink: { group: 'shop', takes: 2, gain: 0.35, when: 'drinking' },
  eat: { group: 'shop', takes: 2, gain: 0.35, when: 'eating' },
  clothes: { group: 'shop', takes: 3, gain: 0.45, when: 'putting something on or taking it off' },
  debtPaid: { group: 'shop', takes: 1, gain: 0.35, vary: STEADY, when: 'owing nothing again' },
  refused: { group: 'shop', takes: 2, gain: 0.3, vary: STEADY, when: 'not enough money or room' },

  // ---- the laptop, building, bins --------------------------------------------
  key: { group: 'build', takes: 5, gain: 0.35, gapS: 0.05, when: 'answering on the laptop' },
  laptopOpen: { group: 'build', takes: 1, gain: 0.35, when: 'opening the laptop' },
  shipped: { group: 'build', takes: 1, gain: 0.45, vary: STEADY, when: 'shipping a project' },
  laptopWrong: { group: 'build', takes: 1, gain: 0.35, vary: STEADY, when: 'a wrong answer' },
  buildPlace: { group: 'build', takes: 4, gain: 0.55, when: 'putting a building down' },
  buildTurn: { group: 'build', takes: 2, gain: 0.35, when: 'turning or resizing a building' },
  buildRemove: { group: 'build', takes: 3, gain: 0.45, when: 'taking a building down' },
  craft: { group: 'build', takes: 4, gain: 0.45, when: 'making something' },
  pickup: { group: 'build', takes: 4, gain: 0.4, when: 'picking something up' },
  putDown: { group: 'build', takes: 2, gain: 0.3, when: 'something appearing on the ground' },
  binHit: { group: 'build', takes: 4, gain: 0.5, rangeM: 40, when: 'punching a bin' },
  binBurst: { group: 'build', takes: 3, gain: 0.6, rangeM: 50, when: 'a bin bursting open' },
  binFall: { group: 'build', takes: 2, gain: 0.5, rangeM: 45, when: 'the empty bin falling over' },
  rubbishLand: { group: 'build', takes: 4, gain: 0.35, rangeM: 25, when: 'the rubbish landing' },
  lockHit: { group: 'build', takes: 3, gain: 0.5, when: 'punching a locked bicycle' },
  lockBreak: { group: 'build', takes: 2, gain: 0.6, when: 'the lock giving way' },

  // ---- the story -------------------------------------------------------------
  objectiveDone: { group: 'story', takes: 2, gain: 0.4, vary: STEADY, when: 'an objective done' },
  chapterDone: { group: 'story', takes: 2, gain: 0.5, vary: STEADY, when: 'a chapter finished' },
  chapterStart: { group: 'story', takes: 1, gain: 0.4, vary: STEADY, when: 'a chapter beginning' },
  applause: { group: 'story', takes: 1, gain: 0.35, vary: STEADY, when: 'the end of a chapter' },
  storyFail: { group: 'story', takes: 1, gain: 0.4, vary: STEADY, when: 'dying in a chapter' },
  waypoint: { group: 'story', takes: 2, gain: 0.35, vary: STEADY, when: 'somewhere new to go' },
  arrived: { group: 'story', takes: 1, gain: 0.35, vary: STEADY, when: 'reaching the marker' },
  note: { group: 'story', takes: 2, gain: 0.2, gapS: 0.6, vary: STEADY, when: 'a note on screen' },
  talkOpen: { group: 'story', takes: 2, gain: 0.3, when: 'starting a conversation' },
  laugh: { group: 'street', takes: 3, gain: 0.25, rangeM: 24, when: 'people standing about' },
  sniff: { group: 'street', takes: 1, gain: 0.2, rangeM: 12, when: 'people standing about' },
  struck: { group: 'body', takes: 2, gain: 0.55, rangeM: 40, when: 'somebody being hit' },
  travel: { group: 'story', takes: 2, gain: 0.4, vary: STEADY, when: 'setting off on a long trip' },

  // ---- the airport -----------------------------------------------------------
  announce: {
    group: 'airport',
    takes: 2,
    gain: 0.4,
    vary: STEADY,
    when: 'the chime before a call, in the terminal',
  },
  scanner: { group: 'airport', takes: 2, gain: 0.35, vary: STEADY, when: 'the security arch' },
  suitcase: { group: 'airport', takes: 2, gain: 0.35, rangeM: 25, when: 'bags, in the terminal' },
  boardingPass: { group: 'airport', takes: 1, gain: 0.4, when: 'being handed a ticket' },
  slidingDoor: { group: 'airport', takes: 1, gain: 0.35, when: 'the terminal doors' },

  // ---- menus -----------------------------------------------------------------
  uiMove: { ...UI, takes: 4, gain: 0.16, when: 'moving through a menu' },
  uiSelect: { ...UI, takes: 3, gain: 0.25, when: 'choosing in a menu' },
  uiBack: { ...UI, takes: 2, gain: 0.22, when: 'going back' },
  uiOpen: { ...UI, takes: 2, gain: 0.22, when: 'closing the bag, or a panel opening' },
  uiPause: { ...UI, takes: 1, gain: 0.28, when: 'pausing' },
  uiResume: { ...UI, takes: 1, gain: 0.28, when: 'carrying on' },
  uiDenied: {
    ...UI,
    takes: 1,
    gain: 0.25,
    gapS: 0.45,
    when: 'choosing something that cannot be chosen',
  },
  uiSample: { ...UI, takes: 1, gain: 0.35, when: 'trying a vibration strength' },
  mapOpen: { ...UI, takes: 2, gain: 0.3, when: 'unfolding the map' },
  mapClose: { ...UI, takes: 1, gain: 0.3, when: 'folding the map away' },
  slot: { ...UI, takes: 3, gain: 0.2, when: 'another slot in hand' },
  bagOpen: { ...UI, takes: 2, gain: 0.3, when: 'opening the bag' },
  stamp: { ...UI, takes: 1, gain: 0.5, when: 'a stamp coming down on paper' },
  pinDrop: { ...UI, takes: 1, gain: 0.4, when: 'putting a waypoint on the map' },
  pinPull: { ...UI, takes: 1, gain: 0.3, when: 'taking it off again' },
  mapNotch: { ...UI, takes: 3, gain: 0.14, gapS: 0.07, when: 'the map one step nearer or further' },
  filterPop: { ...UI, takes: 3, gain: 0.22, when: 'showing or hiding a kind of place' },
  cardSlide: { ...UI, takes: 2, gain: 0.2, gapS: 0.08, when: 'another card on the first screen' },
  focusIn: { ...UI, takes: 1, gain: 0.6, vary: STEADY, when: 'slowing time down' },
  focusOut: { ...UI, takes: 1, gain: 0.42, vary: STEADY, when: 'letting time go again' },
  friendPing: { ...UI, takes: 1, gain: 0.25, when: 'a friend coming into the room' },
  chatOpen: { ...UI, takes: 1, gain: 0.25, when: 'opening the chat' },
} as const satisfies Readonly<Record<string, CueSpec>>;

export type CueName = keyof typeof MANIFEST;

export const CUES: Readonly<Record<CueName, CueSpec>> = Object.freeze(MANIFEST);
export const CUE_NAMES = Object.freeze(Object.keys(MANIFEST) as CueName[]);

const BASE = '/content/sounds/';

/** `take` counts from zero; the files count from one. */
export function cueFile(name: CueName, take: number): string {
  const kebab = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  return `${kebab}-${String(take + 1)}.mp3`;
}

export function cueUrl(name: CueName, take: number): string {
  return BASE + cueFile(name, take);
}
