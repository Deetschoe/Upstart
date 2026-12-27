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
] as const);

export type PersonId = (typeof PERSON_IDS)[number];
