/**
 * Everybody in the city who has a name, by id.
 *
 * Ids live apart from the cast itself so that a story step, a shop or an airport desk can ask
 * for a person without importing what they look like or how they talk.
 */
export const PERSON_IDS = Object.freeze([
  // The story's own.
  'lupe',
  'gus',
  // Behind a counter.
  'barista',
  'grocer',
  'tailor',
  'sushiChef',
  'busDriver',
  'ticketAgent',
  'securityOfficer',
  'gateAgent',
  // Around the café and the tech scene.
  'stealthFounder',
  'pivotFounder',
  'wrapperFounder',
  'investor',
  'infraEngineer',
  'nightCoder',
  'promptPoet',
  'growthHacker',
  'biohacker',
  'doomer',
  'optimist',
  'ventureScout',
  'funemployed',
  // Around the neighbourhood.
  'fogWatcher',
  'nimby',
  'muralist',
  'dogWalker',
  'skater',
  'tourist',
  'newcomer',
  'vinylSeller',
  'robotaxiHater',
  'plantDealer',
  // In the offices. A director says who they are today.
  'mara',
  'desmond',
  'priyaK',
  'theo',
  'ines',
  'walt',
  'kiko',
  'june',
  'office1',
  'office2',
  'office3',
  'office4',
  'office5',
  'office6',
  'office7',
  'office8',
  'office9',
  'office10',
  'office11',
  'office12',
  // And in the ones with benches.
  'lab1',
  'lab2',
  'lab3',
  'lab4',
  'lab5',
  // In City Hall.
  'bride',
  'groom',
  'weddingPhotographer',
  'teacher',
  'pupil1',
  'pupil2',
  'pupil3',
] as const);

export type PersonId = (typeof PERSON_IDS)[number];
