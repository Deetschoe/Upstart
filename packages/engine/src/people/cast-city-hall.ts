/**
 * Whoever has come to City Hall today: two people getting married, the one who takes the pictures,
 * and three of a school class. The clerks and the guests are staff from the offices under other
 * names. All of them exist only while the player is in the hall.
 */

import type { CharacterLook } from '../character/look.js';
import { dressed } from './looks.js';
import { reply, topic, type Person, type Topic, type Voice } from './person.js';

/** What there is to say about the hall. Everybody has some of it, nobody has all of it. */
const HALL: readonly Topic[] = Object.freeze([
  topic('dome', ["That dome is higher than the one on the Capitol. They checked. That's why."]),
  topic('stairs', ['Everybody walks slower on these stairs. Nobody told them to.']),
  topic(
    'echo',
    ['Say something. Anything. It comes back.'],
    [
      reply('Hello?', ['See? It sounds much more important up there.']),
      reply('I would rather not.', ['It heard that too.']),
    ],
  ),
  topic('marble', ['The floor is marble. So is the wall. So was the budget.']),
  topic('gallery', ['Go up and look down. You see where everybody parts their hair.']),
  topic('quake', ['The whole building stands on rubber. In an earthquake it just sways a little.']),
  topic('gold', ['There is real gold on the roof. You need a helicopter and a bad idea.']),
  topic('night', ['They light the dome up at night. Any colour. You only have to ask, for weeks.']),
]);

/** @param from Where in that they start. Six in a row from there. */
function voice(from: number, own: Omit<Voice, 'topics'>, topics: readonly Topic[] = []): Voice {
  const shared = Array.from({ length: 6 }, (_, i) => HALL[(from + i) % HALL.length]);
  return { ...own, topics: [...topics, ...shared.filter((one) => one !== undefined)] };
}

function visitor(who: Omit<Person, 'look' | 'haunt'>, look: Partial<CharacterLook>): Person {
  return { ...who, look: dressed(look), haunt: { kind: 'staged' } };
}

/** What a child says about nearly everything. */
const CHILD = Object.freeze({
  bye: ['Bye!', 'We have to stay with the class.'],
  bumped: ['Hey!', 'You have to walk, not run!'],
  punched: ["You're not allowed to do that!", 'I am telling!'],
  missed: ['What are you doing?', 'Miss, he is being weird!'],
  hitByCar: ['Cars are not allowed in here!'],
  hitByBike: ['Bikes are not allowed in here!'],
  grudge: ["We don't talk to you."],
  drunk: ['You smell like the art room.'],
  night: ['It is way past our bedtime. This is great.'],
  fog: ['The dome is in the cloud. We are in the cloud.'],
});

export const CITY_HALL_PEOPLE: readonly Person[] = Object.freeze([
  visitor(
    {
      id: 'bride',
      name: 'Noor Haddad',
      role: 'Getting married, right now',
      colour: '#f4d9e4',
      mood: 'happy',
      with: 'bouquet',
      voice: voice(0, {
        first: ["We have the stairs for eleven minutes. I've been ready for eleven years."],
        again: ['Do I look calm? I am so calm.', 'Is my veil on straight?'],
        bye: ['Throw something on your way out!', 'Stay for the kiss!'],
        bumped: ['The dress! Mind the dress!', 'Careful, there is a lot of me today.'],
        punched: ['On my WEDDING day?', 'Somebody stop him!'],
        missed: ['Not today. Not on these stairs.', 'Security!'],
        hitByCar: ['In HERE?'],
        hitByBike: ['A bike? In HERE?'],
        grudge: ['You are not on the list.', 'I will remember this in every photo.'],
        drunk: ['The party is after. You started without us.'],
        night: ['We took the last slot of the day. Best light, no queue.'],
        fog: ['Fog on a wedding day is free confetti.'],
      }),
    },
    {
      skin: '#c68a5e',
      build: 0.4,
      height: 0.45,
      hair: 'bun',
      hairColour: '#2a1d1a',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      mouth: 'smile',
      top: 'long-sleeve',
      topColour: '#fbf7f0',
      bottom: 'trousers',
      bottomColour: '#fbf7f0',
      shoeColour: '#f1e8dc',
      eyewear: 'none',
      extra: 'none',
    },
  ),
  visitor(
    {
      id: 'groom',
      name: 'Teddy Marsh',
      role: 'Getting married, also right now',
      colour: '#a9c0ee',
      mood: 'happy',
      with: 'buttonhole',
      voice: voice(3, {
        first: ["If I look at her I'll cry, and if I look at you the photo is ruined."],
        again: ['Do you have the rings? Nobody has said anything about the rings.', 'Still here!'],
        bye: ['Wish us luck!', 'Come to the party. It is tacos.'],
        bumped: ['Whoa! Knees! I need those today!', 'Sorry! Nervous!'],
        punched: ['Not the face! There are photos!', 'I just wanted to get married!'],
        missed: ['Is this about the seating plan?', 'Please. My mother is watching.'],
        hitByCar: ['How did you get that up the steps?'],
        hitByBike: ['There is a rack outside!'],
        grudge: ['You can go back in the queue.', 'No cake for you.'],
        drunk: ['Save me one of whatever that was.'],
        night: ["It's late, and I have never been so awake."],
        fog: ['We could not see the building. We just followed the bride.'],
      }),
    },
    {
      skin: '#eebf9c',
      build: 0.5,
      height: 0.75,
      hair: 'side-part',
      hairColour: '#a8672f',
      eyeShape: 'round',
      eyeColour: '#3f7fae',
      mouth: 'grin',
      top: 'jacket',
      topColour: '#23304f',
      bottom: 'trousers',
      bottomColour: '#23304f',
      shoeColour: '#3a2a22',
      eyewear: 'none',
      extra: 'none',
    },
  ),
  visitor(
    {
      id: 'weddingPhotographer',
      name: 'Bea Lindqvist',
      role: 'Four weddings a day',
      colour: '#f0c069',
      mood: 'neutral',
      with: 'camera',
      voice: voice(5, {
        first: ["You're in the shot. Actually, stay. You make them look tall."],
        again: ['One more. I always say one more.', 'Chin down. Not you. Well, also you.'],
        bye: ['Walk out slowly, it is good for the background.', 'Next couple in nine minutes.'],
        bumped: ['Careful! That lens has a mortgage!', 'Blurry. Thanks.'],
        punched: ['Hey! I got that on camera!', 'Ow! That is going in the album!'],
        missed: ['Good action shot. Terrible aim.', 'Hold that! No, do not hold that!'],
        hitByCar: ['That was not in the brief!'],
        hitByBike: ['I had right of way and a tripod!'],
        grudge: ['I have forty photos of what you did.', 'I am cropping you out.'],
        drunk: ['Lean on something marble. There is plenty.'],
        night: ['Lamps only, now. Everybody looks like a painting.'],
        fog: ['Fog in the windows. The softest light there is, and it is free.'],
      }),
    },
    {
      skin: '#f3cfb3',
      build: 0.45,
      height: 0.5,
      hair: 'bob',
      hairColour: '#d8b26a',
      eyeShape: 'sleepy',
      eyeColour: '#5a7d4f',
      mouth: 'neutral',
      top: 'vest',
      topColour: '#2f3a38',
      bottom: 'trousers',
      bottomColour: '#4b4f55',
      shoeColour: '#2a2c33',
      eyewear: 'none',
      extra: 'none',
    },
  ),
  visitor(
    {
      id: 'pupil1',
      name: 'Mateo',
      role: 'Third grade',
      colour: '#ffb37a',
      mood: 'happy',
      isChild: true,
      voice: voice(1, {
        ...CHILD,
        first: ['I counted the steps. There are forty. Then I counted again and there were more.'],
        again: ['I am going to be mayor. It has the best stairs.'],
      }),
    },
    {
      skin: '#a86f47',
      hair: 'curly',
      hairColour: '#2a1d1a',
      eyeShape: 'round',
      eyeColour: '#4a2f1e',
      mouth: 'grin',
      top: 'tee',
      topColour: '#ef8a3c',
      bottom: 'shorts',
      bottomColour: '#34507a',
      shoeColour: '#e8e2d6',
      eyewear: 'none',
      extra: 'backpack',
    },
  ),
  visitor(
    {
      id: 'pupil2',
      name: 'Suki',
      role: 'Third grade, line leader',
      colour: '#ffe08a',
      mood: 'happy',
      isChild: true,
      voice: voice(2, {
        ...CHILD,
        first: ['If you lie on the floor the ceiling is a flower. We are not allowed to lie.'],
        again: ['The bride said I can have a petal.'],
      }),
    },
    {
      skin: '#f3cfb3',
      hair: 'long',
      hairColour: '#1f1a1b',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      mouth: 'smile',
      top: 'hoodie',
      topColour: '#f2c53d',
      bottom: 'joggers',
      bottomColour: '#6a4c8c',
      shoeColour: '#d9573b',
      eyewear: 'round',
      extra: 'backpack',
    },
  ),
  visitor(
    {
      id: 'pupil3',
      name: 'Theodora',
      role: 'Third grade, lost a tooth',
      colour: '#9fdcc8',
      mood: 'happy',
      isChild: true,
      voice: voice(4, {
        ...CHILD,
        first: ['HELLO! Did you hear that? It says it again. HELLO!'],
        again: ['I lost a tooth on the bus. Now it is in the bus.'],
      }),
    },
    {
      skin: '#6f4630',
      hair: 'afro',
      hairColour: '#1f1a1b',
      eyeShape: 'wide',
      eyeColour: '#4a2f1e',
      mouth: 'grin',
      top: 'long-sleeve',
      topColour: '#3fae93',
      bottom: 'trousers',
      bottomColour: '#d98aa6',
      shoeColour: '#f4f1e8',
      eyewear: 'none',
      extra: 'backpack',
    },
  ),
]);
