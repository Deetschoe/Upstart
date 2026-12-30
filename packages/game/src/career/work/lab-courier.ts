/**
 * What a lab needs carried: mostly ice, and what the ice is for.
 *
 * Nothing in the boxes is alive enough to be a problem. As with the other errands, the thing is
 * the joke and never whoever gets it.
 */

import type { CourierDropTemplate, CourierTemplate, DropPlace } from './types.js';

const drop = (to: DropPlace, item: string, todo: string): CourierDropTemplate =>
  Object.freeze({ to, item, todo });

export const labCourierShifts: readonly CourierTemplate[] = Object.freeze([
  {
    id: 'lab-courier-dry-ice',
    level: 1,
    title: 'Before it is gone',
    brief: 'Two boxes of dry ice. They weigh less the longer you think about it.',
    timeS: 360,
    drops: [
      drop(
        'client',
        'a foam box that smokes a little',
        'Leave the lid loose. It likes to breathe.',
      ),
      drop(
        'building',
        'a second box, already lighter than the first',
        'Front desk. Tell them it was full when you left.',
      ),
    ],
  },
  {
    id: 'lab-courier-yeast',
    level: 1,
    title: 'It is still growing',
    brief: 'Bread yeast, in a jar that was the right size this morning.',
    timeS: 360,
    drops: [
      drop('client', 'a jar of yeast with a balloon on top', 'Set it in the sink. Trust me.'),
      drop('home-office', 'the balloon, now rather large', 'Somebody wants to measure it.'),
    ],
  },
  {
    id: 'lab-courier-coats',
    level: 1,
    title: 'Eleven clean coats',
    brief: 'The laundry is back. One of the coats belongs to nobody, and it always has.',
    timeS: 520,
    drops: [
      drop(
        'building',
        'ten white coats, ironed',
        'Front desk. They are for upstairs, sorted by how much people care.',
      ),
      drop(
        'client',
        'a bag of what was in the pockets',
        'Nine pens, a tea bag, a tiny screwdriver. They will know.',
      ),
      drop('home-office', 'the eleventh coat', 'On the last hook, where it lives.'),
    ],
  },
  {
    id: 'lab-courier-model',
    level: 1,
    title: 'A very large molecule',
    brief: 'Balls and sticks, built by hand. It is caffeine, and it does not fit through a door.',
    timeS: 360,
    drops: [
      drop(
        'client',
        'a molecule the size of an armchair',
        'Turn it until it goes in. The blue ones come off first.',
      ),
      drop(
        'building',
        'two blue balls that came off',
        'Front desk, in an envelope marked NITROGEN.',
      ),
    ],
  },
  {
    id: 'lab-courier-microscope',
    level: 2,
    title: 'Hold it by the arm',
    brief: 'One old microscope, in pieces, and a slide of something everybody has to guess.',
    timeS: 640,
    drops: [
      drop(
        'client',
        'a brass microscope, wrapped in a scarf',
        'Both hands. By the arm, never by the tube.',
      ),
      drop(
        'client',
        'a slide with a question mark on it',
        'It is an onion. Do not say so until they have all looked.',
      ),
      drop(
        'building',
        'a lens in eleven layers of paper',
        'Front desk. Count the layers out loud.',
      ),
      drop('home-office', 'the scarf', 'Back on the hook next to the coats. It was a loan.'),
    ],
  },
  {
    id: 'lab-courier-pipettes',
    level: 2,
    title: 'Back from the check-up',
    brief: 'Pipettes that have been measured. Each belongs to somebody, and each of them minds.',
    timeS: 480,
    drops: [
      drop(
        'client',
        'a pipette with a ribbon on it',
        'Into the hand of a person. Not a drawer. There was a drawer once.',
      ),
      drop('building', 'a rack of tips, all ninety-six', 'Front desk. Do not turn it over to see.'),
      drop(
        'home-office',
        'a pipette that failed, with a certificate',
        'On the shelf with the other one that failed.',
      ),
    ],
  },
  {
    id: 'lab-courier-freezer-move',
    level: 2,
    title: 'The small freezer moves',
    brief:
      'It may be without power for twenty minutes. Everybody has a different way of saying so.',
    timeS: 620,
    drops: [
      drop(
        'building',
        'an extension cord, forty feet',
        'Front desk. It goes ahead of the freezer, like a flower girl.',
      ),
      drop('client', 'a freezer on wheels, humming', 'Plug it in first and say hello after that.'),
      drop(
        'home-office',
        'a thermometer that has seen it all',
        'Read it to whoever asks. They will all ask.',
      ),
    ],
  },
]);
