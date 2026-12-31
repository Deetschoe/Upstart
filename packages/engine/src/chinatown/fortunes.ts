/** What is in the biscuits. None of it has come true so far, but nobody has complained either. */

import { dice } from '../places/cafe-art.js';

export const FORTUNES: readonly string[] = Object.freeze([
  'You will find parking. Not here.',
  'A short stranger will ask you for equity.',
  'The hill you are about to climb has another one behind it.',
  'Somebody is thinking of you. It is your landlord.',
  'Your next meeting could have been this biscuit.',
  'Good news will reach you by post. You do not check the post.',
  'You will soon walk up a hill for no good reason.',
  'The fog knows your name. It is not telling.',
  'Patience is a virtue. The bus thinks so, too.',
  'A door will close. It is the bakery. They are on vacation.',
  'You have the heart of a lion and the rent of one, too.',
  'Do not trust a fortune that is out of date. Best before: yesterday.',
  'The pigeon on your left has seen everything.',
  'Your idea is good. It was also good in 2011.',
  'Somewhere a spreadsheet is about to disagree with you.',
  'You will be asked what you do. Have something ready.',
  'Great wealth is near. It is across the street. It is a bank.',
  'He who hesitates misses the light at Stockton Street.',
  'You are the reason somebody smiled today. Check your sleeve.',
  'Not all who wander are lost. You are.',
  'An old friend will return, and want the drill back.',
  'Your lucky numbers are 4, 8, 15 and the surcharge.',
  'The duck did not see it coming. Learn from the duck.',
  'You will go far. Bring a jacket.',
  'Trust the process. Nobody else is watching it.',
  'A robot will wave you across. Wave back. It is keeping a list.',
  'Your talents will be recognised, and spelled wrong.',
  'This one is blank on the inside. So is the next quarter.',
  'Say yes to the next dumpling.',
  'You will win an argument in the shower tonight.',
  'Change is coming. Mostly quarters.',
  'The cat in the window waves at everybody. Do not read into it.',
  'You are one good night’s sleep from a different opinion.',
  'Avoid making plans on a Tuesday. Or keeping them.',
  'Beware of a man who says “quick question”.',
  'Your future is bright. Wear sunscreen. Karl will be back at three.',
  'What you are looking for is in the other pocket.',
  'A journey of a thousand miles begins with a broken escalator.',
  'You will be remembered. By the parking authority.',
  'The answer is no. Ask again, nicer.',
  'Your handwriting says a lot. None of it can be read.',
  'Somebody will hold the lift for you. Be worth it.',
  'The best things in life are free. This was a dollar.',
  'You fold under pressure. So does a biscuit, and look at it.',
  'Help! I am being held in a perfectly nice bakery.',
  'Soon you will be hungry again.',
  'A great love will enter your life. It will need walking twice a day.',
  'Nobody has ever regretted the second helping.',
  'Ask about the thing you are pretending to understand.',
  'You have been here before. The crack in the wall remembers.',
  'The lion dances whether or not anybody pays. Pay.',
  'Learn Chinese: 餓 is hungry. You will need it.',
]);

/** Which one comes next: all of them, in an order of their own, before any comes twice. */
export function createFortunes(seed: number): () => string {
  const roll = dice(seed);
  let left: string[] = [];
  let last = '';
  return () => {
    if (left.length === 0) left = FORTUNES.filter((one) => one !== last);
    last = left.splice(Math.min(left.length - 1, Math.floor(roll() * left.length)), 1)[0] ?? '';
    return last;
  };
}
