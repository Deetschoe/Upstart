/**
 * Things that have to be somewhere else by this afternoon.
 *
 * The object is the joke and the person who gets it never is: the doors belong to all sorts of
 * companies, real ones among them. Two drops marked `client` may be two different clients, so no
 * drop counts on the last one having gone to the same place.
 */

import type { CourierTemplate, CourierDropTemplate, DropPlace } from './types.js';

const drop = (to: DropPlace, item: string, todo: string): CourierDropTemplate =>
  Object.freeze({ to, item, todo });

export const courierShifts: readonly CourierTemplate[] = Object.freeze([
  {
    id: 'courier-gerald',
    level: 1,
    title: 'Gerald goes out',
    brief: 'Two plants and a pot. Gerald is the tall one.',
    timeS: 540,
    drops: [
      drop(
        'client',
        'a seven-foot fig tree called Gerald',
        'Stand him near the window, not at it. He is particular about draughts.',
      ),
      drop(
        'building',
        'a cactus in a padded box',
        'Leave it at the front desk. The padding was for you.',
      ),
      drop('home-office', 'Gerald’s old pot', 'Put it by the sink. He has outgrown it.'),
    ],
  },
  {
    id: 'courier-cake',
    level: 1,
    title: 'Keep it level',
    brief: 'One cake, one candle that should have gone with another cake.',
    timeS: 360,
    drops: [
      drop(
        'client',
        'a cake in the shape of a smaller cake',
        'Put it in the meeting room and turn the light off again.',
      ),
      drop(
        'building',
        'a single candle, the number 7',
        'Front desk. Somebody upstairs is turning 70 and has the zero.',
      ),
    ],
  },
  {
    id: 'courier-keys',
    level: 1,
    title: 'Not this one',
    brief: 'Keys, and the rest of a door.',
    timeS: 360,
    drops: [
      drop(
        'building',
        'eleven keys, one of them labelled NOT THIS ONE',
        'Hand the ring to the front desk. Point at the label.',
      ),
      drop('client', 'a door handle without a door', 'Give it to reception. They have the door.'),
    ],
  },
  {
    id: 'courier-soup',
    level: 1,
    title: 'Nine soups, eight lids',
    brief: 'Lunch for people you will not meet. Carry it the way you would want your soup carried.',
    timeS: 520,
    drops: [
      drop(
        'client',
        'nine soups and eight lids',
        'Set the open one down first. Then the other eight.',
      ),
      drop(
        'client',
        'a baguette longer than the bag',
        'Lay it across the table in one piece. That was the order.',
      ),
      drop('home-office', 'one spare lid, found in your sleeve', 'Put it back with the lids.'),
    ],
  },
  {
    id: 'courier-grey',
    level: 1,
    title: 'Forty greys',
    brief: 'Carpet samples. They have names. The names are all weather.',
    timeS: 360,
    drops: [
      drop(
        'client',
        'forty carpet samples, all of them grey',
        'Lay them out by the window, lightest on the left. Take your time.',
      ),
      drop(
        'building',
        'the forty-first sample, which is orange',
        'Front desk. It is for the lobby, and they are excited.',
      ),
    ],
  },
  {
    id: 'courier-chair',
    level: 1,
    title: 'Do not sit',
    brief: 'A box with a big word on it, and a chair with a small note.',
    timeS: 360,
    drops: [
      drop(
        'client',
        'a box marked TOP SECRET, full of mugs',
        'Unpack them in the kitchen. Handles to the right.',
      ),
      drop(
        'home-office',
        'a chair with a note that says DO NOT SIT',
        'Put it with the other chairs. Leave the note on.',
      ),
    ],
  },
  {
    id: 'courier-aquarium',
    level: 2,
    title: 'An aquarium, in parts',
    brief: 'Four trips for one fish tank. The fish travels separately, with somebody better paid.',
    timeS: 640,
    drops: [
      drop(
        'client',
        'an empty aquarium with a castle in it',
        'Stand it on the low shelf, drawbridge to the front.',
      ),
      drop(
        'client',
        'a snail in a jar with holes in the lid',
        'Hand it to a person, not to a desk. Its name is on the jar.',
      ),
      drop(
        'building',
        'twenty pounds of blue gravel',
        'Front desk. Put it down slowly. The bag has been a good bag so far.',
      ),
      drop(
        'home-office',
        'a net, in case of the snail',
        'It was not needed. Hang it back on its hook.',
      ),
    ],
  },
  {
    id: 'courier-trade-show',
    level: 2,
    title: 'After the trade show',
    brief: 'The booth has come down. These are the parts of it that nobody would sign for.',
    timeS: 640,
    drops: [
      drop(
        'building',
        'a life-size cardboard man, waving',
        'Stand him beside the front desk and turn him to the wall. The night guard asked.',
      ),
      drop(
        'client',
        'four hundred lanyards in one knot',
        'Put the knot on the big table. They know about the knot.',
      ),
      drop(
        'client',
        'a prize wheel with one prize left on it',
        'Set it up by the door and give it a turn. It is a tote bag.',
      ),
      drop(
        'home-office',
        'a suitcase of left-over pens',
        'Into the cupboard, with last year’s suitcase of pens.',
      ),
    ],
  },
  {
    id: 'courier-piano',
    level: 2,
    title: 'A piano, mostly',
    brief: 'The piano went yesterday. This is the part of it that rolled under the seat.',
    timeS: 620,
    drops: [
      drop(
        'client',
        'the left leg of a grand piano',
        'Lay it next to the piano. Do not lift the piano.',
      ),
      drop(
        'building',
        'a piano stool that only goes down',
        'Front desk. Tell them that it was higher this morning.',
      ),
      drop(
        'client',
        'a tuning fork in a crate the size of a goat',
        'Open the crate there. Leave the fork and bring the crate.',
      ),
      drop(
        'home-office',
        'the crate the size of a goat',
        'Fold it flat for the recycling. It does not fold flat.',
      ),
    ],
  },
  {
    id: 'courier-boat-yard',
    level: 2,
    title: 'Off the boat',
    brief: 'Brass, from a boat that no longer needs it. The towel is to come back.',
    timeS: 480,
    drops: [
      drop(
        'client',
        'a brass propeller in a bath towel',
        'On the table, blades up. Keep the towel.',
      ),
      drop(
        'building',
        'a ship’s bell with its clapper taped down',
        'Front desk. Leave the tape on. Say so twice.',
      ),
      drop('home-office', 'the bath towel', 'Hang it up to dry. It is somebody’s good one.'),
    ],
  },
  {
    id: 'courier-still-on',
    level: 2,
    title: 'Still switched on',
    brief: 'Three things that should have been turned off before they were handed to you.',
    timeS: 480,
    drops: [
      drop(
        'client',
        'a robot vacuum that has already started',
        'Set it down next to a socket and step back.',
      ),
      drop(
        'building',
        'a smoke alarm that wants a new battery',
        'It chirps every forty seconds. Hand it over between chirps.',
      ),
      drop(
        'client',
        'a wall clock that runs eleven minutes fast',
        'Hang it by the meeting room. Do not correct it. It was ordered like that.',
      ),
    ],
  },
] satisfies readonly CourierTemplate[]);
