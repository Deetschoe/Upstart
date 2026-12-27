/**
 * What the story remembers, by name. A scene keeps only the day it happened, so an answer that
 * matters later leaves one of these behind.
 */

/** Problems somebody told the player about. `founder.ts` offers these and no others. */
export const HEARD = Object.freeze({
  doors: 'heard-doors',
  promises: 'heard-promises',
  halves: 'heard-halves',
  call: 'heard-call',
});

/** Where the first shift was. */
export const FIRST_PARCEL = 'first-parcel';
export const FIRST_TICKET = 'first-ticket';
export const FIRST_HALF = 'first-half';

/** The first rent was not all there. */
export const RENT_SHORT = 'rent-short';
export const KEPT_BADGE = 'kept-badge';
export const HELPED_DESMOND = 'helped-desmond';
export const HELPED_COLIN = 'helped-colin';
export const HELPED_NOBODY = 'helped-nobody';
export const TOOK_CARD = 'took-card';
export const STAYED_PUT = 'stayed-put';

/** The Thursday of the deadline and of the airport. */
export const WENT_WITH_GUS = 'went-with-gus';
export const KEPT_THURSDAY = 'kept-thursday';
export const SAID_NOTHING = 'said-nothing';

export const QUIT = 'quit';
export const KEPT_JOB = 'kept-job';
export const COLIN_CAME = 'colin-came';

export const GAVE_SPACE = 'gave-space';
export const GAVE_PAY = 'gave-pay';
export const GAVE_EVENINGS = 'gave-evenings';
