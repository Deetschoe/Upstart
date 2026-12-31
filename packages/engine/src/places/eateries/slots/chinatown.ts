/** The restaurants of Chinatown. Their kitchens are in `chinatown/kitchens/`. */

import { slot } from './slot.js';

export const CHINATOWN_SLOTS = Object.freeze([
  slot('yees-roast-duck', "Yee's Roast Duck", 'Cantonese roast duck', 1086, -2042, 7, {
    street: 'Pacific Ave',
  }),
  slot('new-asia', 'New Asia', 'Dim sum from the cart', 1010, -2018, 7, { street: 'Pacific Ave' }),
  slot('sam-wo', 'Sam Wo', 'Noodles until three, upstairs', 1175, -1722, 5.8, {
    street: 'Walter U Lum Pl',
  }),
  slot('golden-gate-bakery', 'Golden Gate Bakery', 'Egg tarts', 1097, -1935, 5.8, {
    street: 'Grant Ave',
  }),
  slot('utopia', 'Utopia', 'Clay pot rice', 1090, -1700, 5.8, { street: 'Waverly Pl' }),
  slot('z-and-y', 'Z & Y', 'Sichuan', 1150, -1915, 6.4, { street: 'Jackson St' }),
  slot('long-noodle', 'Long Noodle Room', 'Hand-pulled noodles', 1060, -1622, 5.8, {
    street: 'Waverly Pl',
  }),
  slot('vital-tea-leaf', 'Vital Tea Leaf', 'Tea house', 1165, -1430, 5.8),
  // Ross Alley is too steep for a front all the way along, so it is round the corner, and says so.
  slot(
    'ross-alley-cookies',
    'Jackson Street Cookies',
    'Fortune cookies, made here',
    1034,
    -1897,
    5,
    {
      street: 'Jackson St',
    },
  ),
] as const);
