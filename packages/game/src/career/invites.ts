import type { CompanyTrade } from '@upstart/shared';

/**
 * What somebody of each trade has on their mind when they write to offer a job. Kept apart from the
 * rest of what a trade has to say: they write before the player has been anywhere near them.
 */
export const TRADE_ASKS: Readonly<Record<CompanyTrade, string>> = Object.freeze({
  games: 'The last boss has been stuck in a doorway since Tuesday.',
  creative: 'We have nine versions of one button and a tenth on the way.',
  code: 'There is a red cross next to our name and nobody will say who put it there.',
  cloud: 'Everything is up. That is when we worry.',
  ai: 'The model is very sure of itself today, so we need somebody who is not.',
  data: 'Two of our charts disagree, and they have started to take it personally.',
  security: 'The front door has four locks. Somebody propped it open with a printer.',
  money: 'We are one cent out. It has been a long week for that cent.',
  health: 'We remind people to stand up. None of us has stood up since ten.',
  lab: 'Somebody labelled a drawer "misc" and now everything is in it.',
  robots: 'The robot turned left. We had asked it nicely to turn right.',
  sky: 'We can see the whole planet from here and still cannot find the stapler.',
  building: 'The plan says there is a door there. The wall says otherwise.',
  delivery: 'A parcel has been out for delivery for so long that it knows the driver.',
  travel: 'Two families have the same room. Both of them like it.',
  food: 'The soup got there. It was no longer the soup it had been.',
  style: 'Our medium has become a philosophical question.',
  energy: 'Everybody is about to put the kettle on, and we would like to be ready.',
  learning: 'A pupil found a mistake in lesson one. Politely, and with a drawing.',
  desk: 'We have a meeting about having fewer meetings. It has been extended.',
  sales: 'We wrote "Hi {first_name}" to nine thousand people. Some of them wrote back.',
  support: 'The queue said something nice today. We think it was a mistake.',
  hiring: 'We help everybody hire, and there is an empty chair right next to me.',
});
