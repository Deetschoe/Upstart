/**
 * People who came with the trade: gamers where games are made, brokers where money is moved, and
 * somebody in a hard hat who has not seen a building site since spring. Staged at the desks of the
 * companies that do such a thing, and nowhere else.
 */

import type { CharacterLook } from '../character/look.js';
import { voice, worker } from './cast-career.js';
import type { PersonId } from './cast-ids.js';
import { reply, topic, type Person, type Topic } from './person.js';

const PLAY: readonly Topic[] = Object.freeze([
  topic('bracket', [
    'The bracket is on the big screen. So is the reason nobody has shipped today.',
  ]),
  topic(
    'warmup',
    ['Are you here for the tournament or for a job?'],
    [
      reply('The tournament.', [
        'Good answer. First to three. The left pad drifts, take the right.',
      ]),
      reply('A job.', ['Then lose politely. The one in the hoodie signs things.']),
    ],
  ),
  topic('drift', ['The left stick drifts. We call it a handicap. The guest always gets it.']),
  topic('lag', ["That wasn't me, that was lag. We are sitting on the same sofa, but still."]),
]);
const MAKE: readonly Topic[] = Object.freeze([
  topic('grey', ['We spent Tuesday on a grey. It is a very good grey. Nobody will ever notice.']),
  topic(
    'bigger',
    ['Quick question: should it be bigger?'],
    [
      reply('Bigger.', ['Thank you. That is what everybody says, and then I make it smaller.']),
      reply('Smaller.', ['You can stay. Do you want a desk?']),
    ],
  ),
  topic('final', ["The file is called 'final'. The one we use is called 'final two, really'."]),
]);
const CODE: readonly Topic[] = Object.freeze([
  topic('duck', ['Tell it to the duck first. Half the time the duck is right.']),
  topic('green', ['All the tests are green. That worries me more than when they were red.']),
  topic(
    'friday',
    ['Would you ship it on a Friday?'],
    [
      reply('Of course.', ['Then you may also have my phone. It rings on Saturdays.']),
      reply('Never.', [
        'We have that on a poster. We ship on Fridays, but we have it on a poster.',
      ]),
    ],
  ),
]);
const DEAL: readonly Topic[] = Object.freeze([
  topic('arrow', ['If the arrow goes up, it was us. If it goes down, it was the market.']),
  topic('gong', ['Somebody hits the gong when a deal closes. Since March we use it for lunch.']),
  topic(
    'round',
    ['Do you round up or down?'],
    [reply('Up.', ['Sales is over there.']), reply('Down.', ['Finance is over here. Welcome.'])],
  ),
]);
const MOVE: readonly Topic[] = Object.freeze([
  topic('stand', ['I have a standing desk, a walking desk and a stool. My record is the stool.']),
  topic('pulse', ['Resting pulse of fifty-two. It goes to ninety when the calendar opens.']),
  topic('hill', ['I ran up here. I mean the stairs. I mean the last few of them.']),
]);
const BUILD: readonly Topic[] = Object.freeze([
  topic('level', ['Put a marble on that desk. See? Now you cannot stop seeing it either.']),
  topic('hat', ['The hat is for site visits. I last had one in April. It is a nice hat, though.']),
  topic('plan', ['The plan says there is a door there. The door says it has not read the plan.']),
]);
const PACK: readonly Topic[] = Object.freeze([
  topic('heavy', ['If it says fragile, it is light. If it says nothing, bend your knees.']),
  topic('tape', ['There is no problem here that has not at some point been solved with tape.']),
  topic('late', ['It is not late. It is somewhere else, on time.']),
]);
const HELP: readonly Topic[] = Object.freeze([
  topic('hold', ['The hold music is eleven seconds long. I hear it when I close my eyes.']),
  topic('off', ['Have you tried it switched off and on? I say it at home now. To the kids.']),
  topic('queue', ['Nobody in the queue. Do not say it. Do not say the word quiet.']),
]);
const EAT: readonly Topic[] = Object.freeze([
  topic('taste', ['We taste everything twice. The second time is not strictly work.']),
  topic('batch', ['Batch forty had too much salt. Batch forty-one is for whoever said so.']),
  topic('spoon', ['Clean spoon every time. That is the one rule, and the reason I was hired.']),
]);
const WEAR: readonly Topic[] = Object.freeze([
  topic('pocket', ['We asked a thousand people what they want. Pockets. All thousand of them.']),
  topic('blue', ['There are nineteen blues on that rail. I can tell seventeen of them apart.']),
  topic('fit', ['The mannequin is a medium. No person is a medium. That is the entire problem.']),
]);
const TEACH: readonly Topic[] = Object.freeze([
  topic('hands', ['You do not have to put your hand up. It is nice when people do, though.']),
  topic('streak', ['Three hundred days in a row. I can order soup in four languages.']),
  topic('apple', ['The apple is real. The one on the shelf is not. Somebody found out.']),
]);

type Clothes = readonly [
  skin: string,
  hair: CharacterLook['hair'],
  hairColour: string,
  top: CharacterLook['top'],
  topColour: string,
  bottom: CharacterLook['bottom'],
  bottomColour: string,
  shoeColour: string,
];

/** One of them on a few lines. There are many, and all that differs is who they are. */
function hand(
  [id, name, role, colour]: readonly [PersonId, string, string, string],
  [from, first]: readonly [voice: number, first: string],
  talk: readonly Topic[],
  clothes: Clothes,
  look: Partial<CharacterLook>,
  /** Called across the room to whoever walks by. Without any they mind their own business. */
  shouts?: readonly string[],
): Person {
  const [skin, hair, hairColour, top, topColour, bottom, bottomColour, shoeColour] = clothes;
  const spoken = voice(from, [first], talk);
  const person = worker(
    { id, name, role, colour, voice: shouts === undefined ? spoken : { ...spoken, again: shouts } },
    {
      extra: 'none',
      ...{ skin, hair, hairColour, top, topColour, bottom, bottomColour, shoeColour },
      ...look,
    },
  );
  return shouts === undefined ? person : { ...person, serves: true };
}

export const OFFICE_HANDS: readonly Person[] = Object.freeze([
  hand(
    ['gamer1', 'Ximena Duarte', 'Undefeated since breakfast', '#7f8cff'],
    [1, "GG! Who's next?"],
    PLAY,
    ['#c68a5e', 'long', '#5b3fa8', 'hoodie', '#5865e8', 'joggers', '#2a2c3a', '#f05fc8'],
    { eyeShape: 'almond', mouth: 'grin', hat: 'headphones', hatColour: '#f05fc8' },
    ['One more. Just one more.', 'Did you see that? Tell me somebody saw that!'],
  ),
  hand(
    ['gamer2', 'Bo Halvorsen', 'Blames the controller', '#5fd8c8'],
    [4, 'Lag! That was lag!'],
    PLAY,
    ['#f6d5bd', 'curly', '#c98a3c', 'tee', '#23c4b4', 'shorts', '#3a3d4a', '#e8e2d6'],
    {
      build: 0.75,
      facialHair: 'beard',
      mouth: 'smirk',
      hat: 'headphones',
      hatColour: '#23252e',
      eyewear: 'square',
    },
    ['On your left. Your other left!', 'I had it. I had it, and then I did not.'],
  ),
  hand(
    ['gamer3', 'Yuna Seo', 'Commentates, asked or not', '#ff9ad8'],
    [7, 'And the crowd goes wild! All five of us!'],
    PLAY,
    ['#f0c8a4', 'bob', '#1c1a22', 'jacket', '#f05fb4', 'trousers', '#2b2e58', '#f1efe8'],
    { eyeShape: 'almond', mouth: 'grin', hat: 'headphones', hatColour: '#7f8cff' },
    ['What a save! From the sofa!', "Ladies and gentlemen, it's match point."],
  ),
  hand(
    ['gamer4', 'Kwabena Asare', 'Here for the snacks, wins anyway', '#ffd166'],
    [9, 'Do not look at my screen. I am losing on purpose.'],
    PLAY,
    ['#633c27', 'afro', '#1f1a1b', 'long-sleeve', '#ffb52e', 'joggers', '#33363f', '#5865e8'],
    { height: 0.8, facialHair: 'goatee', eyewear: 'round' },
    ['Easy. Easy! Easy...', 'Who took the good pad?'],
  ),
  hand(
    ['maker1', 'Fleur Dumont', 'Moves things two pixels', '#f29a7a'],
    [2, 'Stand back a little. Now squint. Better, right?'],
    MAKE,
    ['#eebf9c', 'bun', '#d8582c', 'long-sleeve', '#f1efe8', 'trousers', '#33506e', '#d8582c'],
    { eyewear: 'round', extra: 'apron' },
  ),
  hand(
    ['maker2', 'Idris Bakare', 'Owns four hundred fonts', '#9ab6f2'],
    [6, 'Tell me honestly. Is that letter leaning, or am I?'],
    MAKE,
    ['#472a1d', 'mohawk', '#1f1a1b', 'vest', '#2f5fd0', 'trousers', '#c9b48c', '#23252e'],
    { facialHair: 'stubble', hat: 'beanie', hatColour: '#e8b04a', eyewear: 'square' },
  ),
  hand(
    ['coder1', 'Viktor Lindgren', 'Has not seen the ground floor this week', '#8fd8a0'],
    [3, 'One second. No, that was the second. Okay.'],
    CODE,
    ['#eebf9c', 'long', '#8a6a4a', 'hoodie', '#2a3038', 'joggers', '#5a5f68', '#8a8f96'],
    {
      facialHair: 'beard',
      eyeShape: 'sleepy',
      mouth: 'neutral',
      hat: 'headphones',
      hatColour: '#3fae6a',
    },
  ),
  hand(
    ['coder2', 'Anjali Menon', 'Deleted more than she wrote', '#c3a8f2'],
    [8, 'Minus nine hundred lines today. My best day since May.'],
    CODE,
    ['#a86f47', 'long', '#1f1a1b', 'tee', '#6a4fb0', 'trousers', '#2b3140', '#f1efe8'],
    {
      eyeShape: 'almond',
      hat: 'headphones',
      hatColour: '#f1efe8',
      eyewear: 'square',
      extra: 'lanyard',
    },
  ),
  hand(
    ['broker1', 'Gordon Vance', 'On two phones, listening to neither', '#b8c6e0'],
    [0, 'Buy! No, wait. Lunch first. Then buy!'],
    DEAL,
    ['#eebf9c', 'side-part', '#6e6a66', 'vest', '#26334f', 'trousers', '#26334f', '#3a2a20'],
    { build: 0.7, mouth: 'smirk', hat: 'headphones', hatColour: '#1c1e24' },
    ['Numbers, people! Any numbers!', 'It is up! What is up? Everything!'],
  ),
  hand(
    ['broker2', 'Leonie Achterberg', 'Reads the small print aloud', '#d8c08a'],
    [5, 'Page nine. Nobody has ever asked me about page nine.'],
    DEAL,
    ['#f6d5bd', 'bun', '#3a2a20', 'jacket', '#5a5f6e', 'trousers', '#5a5f6e', '#23252e'],
    { mouth: 'neutral', eyewear: 'round', extra: 'lanyard' },
  ),
  hand(
    ['athlete1', 'Marisol Vega', 'Took the stairs. Twice', '#ff9a5f'],
    [1, 'Shake it out! You look like you came by car.'],
    MOVE,
    ['#c68a5e', 'bun', '#2a1c16', 'tee', '#ff6a2b', 'shorts', '#26282e', '#d4ec4a'],
    { build: 0.35, mouth: 'grin', hat: 'cap', hatColour: '#26282e' },
    ['Ten more! I mean emails.', 'Breathe. In through the nose. Out through the inbox.'],
  ),
  hand(
    ['builder1', 'Rosalind Tate', 'Knows where the pipes are', '#f2c84a'],
    [4, "That wall's not holding anything up. I checked. Mostly."],
    BUILD,
    ['#d9a27c', 'short', '#5a3a28', 'vest', '#f29a2e', 'trousers', '#4a4236', '#7a5a34'],
    { build: 0.6, hat: 'helmet', hatColour: '#f2c230' },
  ),
  hand(
    ['builder2', 'Emeka Nwosu', 'Measures twice, asks once', '#c0c8b0'],
    [11, 'Two millimetres out. I slept badly because of those two millimetres.'],
    BUILD,
    ['#633c27', 'buzz', '#1f1a1b', 'long-sleeve', '#5f7a52', 'trousers', '#3f3a34', '#8a6238'],
    { facialHair: 'moustache', eyewear: 'square', extra: 'apron' },
  ),
  hand(
    ['packer1', 'Dolores Quint', 'Can guess any weight', '#e8b48a'],
    [2, 'Mind your back! Mind mine, too!'],
    PACK,
    ['#a86f47', 'bob', '#8a8f96', 'tee', '#b8402c', 'trousers', '#3a4250', '#5a4632'],
    { build: 0.65, hat: 'cap', hatColour: '#b8402c', extra: 'apron' },
    ['Who ordered forty of these?', 'This one says open first. I am not going to.'],
  ),
  hand(
    ['agent1', 'Coralie Banks', 'Calm on all lines', '#a8e0b8'],
    [3, "I'm so sorry to hear that. Not you. Hello!"],
    HELP,
    ['#855334', 'curly', '#2a1c16', 'long-sleeve', '#3f8f78', 'trousers', '#e0d6c4', '#3a2a20'],
    { mouth: 'smile', hat: 'headphones', hatColour: '#f1efe8', extra: 'lanyard' },
  ),
  hand(
    ['agent2', 'Percy Whitlock', 'Third line of support, first to lunch', '#c8b8e8'],
    [8, "It's a known issue. I know it. It knows me."],
    HELP,
    ['#f6d5bd', 'short', '#b8a088', 'vest', '#8a5a78', 'trousers', '#4a4e5a', '#23252e'],
    { build: 0.6, mouth: 'neutral', hat: 'headphones', hatColour: '#2c2a2b', eyewear: 'round' },
  ),
  hand(
    ['cook1', 'Beatriz Louro', 'Says when it is done', '#f2b08a'],
    [0, 'Taste this. No, you say it first!'],
    EAT,
    ['#d9a27c', 'bun', '#1f1a1b', 'jacket', '#fbf8f0', 'trousers', '#4a4e57', '#23252e'],
    { build: 0.6, hat: 'bucket', hatColour: '#fbf8f0', extra: 'apron' },
    ['Hot! Behind you! Hot!', 'Who put the lid on wrong? I can smell it.'],
  ),
  hand(
    ['tailor1', 'Genevieve Osei', 'Talks through the pins', '#d8b8e0'],
    [6, 'Arms up. Oh, you are only visiting. Arms up anyway.'],
    WEAR,
    ['#472a1d', 'afro', '#5a2f1a', 'jacket', '#2f4f86', 'trousers', '#1f3560', '#c98a3c'],
    { build: 0.4, eyewear: 'round' },
  ),
  hand(
    ['teacher1', 'Harriet Bloom', 'Says it again, slower', '#a8d8f0'],
    [1, 'Good question! Nobody has asked it, but it is a good one.'],
    TEACH,
    ['#f6d5bd', 'bob', '#c9a060', 'vest', '#4a9a5a', 'trousers', '#c9a878', '#7a4a2a'],
    { build: 0.6, eyewear: 'round' },
  ),
  hand(
    ['teacher2', 'Mandla Dube', 'Marks in green, because red is rude', '#c8e08a'],
    [7, 'Seven out of ten. The other three were for effort. You can have them.'],
    TEACH,
    ['#633c27', 'short', '#6e6a66', 'long-sleeve', '#7a9a3a', 'trousers', '#4a3a2a', '#3a2a20'],
    { facialHair: 'beard', eyewear: 'square' },
  ),
]);
