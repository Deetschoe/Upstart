/** The restaurants outside Chinatown, and the street corner each of them wants to be at. */

import { slot } from './slot.js';

export const CITY_SLOTS = Object.freeze([
  // Four fronts that Valencia Street has had all along: only the doors are new.
  slot('udupi-palace', 'Udupi Palace', 'South Indian', 0, 0, 5.6, 'valencia'),
  slot('aditi', 'Aditi Indian Cuisine', 'Indian', 0, 0, 5.6, 'valencia'),
  slot('ntr-biryani', 'NTR Biryani', 'Indian biryani', 0, 0, 5.6, 'valencia'),
  slot('cafe-ethiopia', 'Cafe Ethiopia', 'Ethiopian', 0, 0, 5.6, 'valencia'),
  slot('shalimar', 'Shalimar', 'Pakistani and Indian', 540, -819, 6.4),
  slot('kasa', 'Kasa Indian Eatery', 'Indian wraps', -1357, 2007, 5.8),
  slot('besharam', 'Besharam', 'Indian thali', 2598, 2744, 7),
  slot('la-taqueria', 'La Taqueria', 'Mexican tacos and burritos', 93, 3112, 7),
  slot('panchitas', "Panchita's Pupuseria", 'Salvadoran', -217, 1577, 6),
  slot('liguria', 'Liguria Bakery', 'Focaccia', 871, -2521, 5.8),
  slot('boudin', 'Boudin Bakery', 'Sourdough bakery', 362, -3280, 8),
  slot('swan-oyster', 'Swan Oyster Depot', 'Oysters and seafood', -158, -1330, 5.6),
  slot('thanh-long', 'Thanh Long', 'Vietnamese crab', -7612, 2032, 7),
  slot('kevins-noodles', "Kevin's Noodle House", 'Vietnamese pho', -5140, 1695, 6),
  slot('marufuku', 'Marufuku Ramen', 'Japanese ramen', -1130, -692, 6.4),
  slot('burma-superstar', 'Burma Superstar', 'Burmese', -3817, -437, 6),
  slot('brendas', "Brenda's French Soul Food", 'Creole and soul food', 22, -447, 6.4),
  slot('pinecrest', 'Pinecrest Diner', 'American diner', 780, -903, 7),
] as const);
