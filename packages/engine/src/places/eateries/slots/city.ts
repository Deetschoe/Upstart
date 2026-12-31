/** The restaurants outside Chinatown, and the street corner each of them wants to be at. */

import { slot } from './slot.js';

export const CITY_SLOTS = Object.freeze([
  // Four fronts that Valencia Street has had all along: only the doors are new.
  slot('udupi-palace', 'Udupi Palace', 'South Indian', 0, 0, 5.6, { on: 'valencia' }),
  slot('aditi', 'Aditi Indian Cuisine', 'Indian', 0, 0, 5.6, { on: 'valencia' }),
  slot('ntr-biryani', 'NTR Biryani', 'Indian biryani', 0, 0, 5.6, { on: 'valencia' }),
  slot('cafe-ethiopia', 'Cafe Ethiopia', 'Ethiopian', 0, 0, 5.6, { on: 'valencia' }),
  slot('shalimar', 'Shalimar', 'Pakistani and Indian', 540, -819, 6.4, { street: 'Jones St' }),
  slot('kasa', 'Kasa Indian Eatery', 'Indian wraps', -1357, 2007, 5.8, { street: '18th St' }),
  slot('besharam', 'Besharam', 'Indian thali', 2598, 2744, 7, { street: 'Minnesota St' }),
  slot('la-taqueria', 'La Taqueria', 'Mexican tacos and burritos', 93, 3112, 7, {
    street: 'Mission St',
  }),
  slot('panchitas', "Panchita's Pupuseria", 'Salvadoran', -217, 1577, 6, { street: 'Valencia St' }),
  slot('liguria', 'Liguria Bakery', 'Focaccia', 871, -2521, 5.8, { street: 'Stockton St' }),
  slot('boudin', 'Boudin Bakery', 'Sourdough bakery', 362, -3280, 8, { street: 'Jefferson St' }),
  slot('swan-oyster', 'Swan Oyster Depot', 'Oysters and seafood', -158, -1330, 5.6, {
    street: 'Polk St',
  }),
  slot('thanh-long', 'Thanh Long', 'Vietnamese crab', -7612, 2032, 7, { street: '46th Ave' }),
  slot('kevins-noodles', "Kevin's Noodle House", 'Vietnamese pho', -5140, 1695, 6, {
    street: 'Irving St',
  }),
  slot('marufuku', 'Marufuku Ramen', 'Japanese ramen', -1130, -692, 6.4, { street: 'Post St' }),
  slot('burma-superstar', 'Burma Superstar', 'Burmese', -3817, -437, 6, { street: 'Clement St' }),
  slot('brendas', "Brenda's French Soul Food", 'Creole and soul food', 22, -447, 6.4, {
    street: 'Polk St',
  }),
  slot('pinecrest', 'Pinecrest Diner', 'American diner', 780, -903, 7, { street: 'Geary St' }),
] as const);
