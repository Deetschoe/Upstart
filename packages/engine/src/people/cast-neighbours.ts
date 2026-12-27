/** Lupe, Gus, and the people who were in the neighbourhood before it had a tech scene. */

import { GUS_LOOK, LUPE_LOOK, dressed } from './looks.js';
import { reply, topic, type Person } from './person.js';

export const NEIGHBOURS: readonly Person[] = Object.freeze([
  {
    id: 'lupe',
    name: 'Lupe',
    role: 'Your cousin',
    colour: '#ff8fa3',
    look: LUPE_LOOK,
    mood: 'happy',
    haunt: { kind: 'stroll', x: -112, z: 1668, radiusM: 90, paceMps: 1.35, idle: 'phone' },
    voice: {
      first: [
        'There you are. You look like you slept in a hedge.',
        "I say that with love. I'm your cousin, it's the only way I'm allowed to say things.",
      ],
      again: [
        'Oh good, you. I was about to talk to someone I am not related to.',
        'Look who left the house. Voluntarily!',
        "Hey. You've got something on your face. No, it's just your face.",
        'I told everyone you were busy. Do not make a liar of me, look busy.',
      ],
      topics: [
        topic('gus', [
          'Gus put another letter through my door. An actual letter. He lives upstairs.',
          'It said my recycling was "ambitious". I have framed it.',
        ]),
        topic(
          'job',
          ['So. Real question. How is the job thing going?'],
          [
            reply(
              "I'm between things.",
              [
                "Between things! That's what the couch is for. Stay as long as you like.",
                "You're doing the bins, though.",
              ],
              'between',
            ),
            reply(
              "I'm in stealth.",
              [
                'Baby, you are in my living room.',
                'I can see you. That is the opposite of stealth.',
              ],
              'stealth',
            ),
            reply('Please change the subject.', [
              'Okay. How is your love life?',
              "That's what I thought. Jobs it is, then.",
            ]),
          ],
        ),
        topic(
          'job-again',
          [
            "I told Grandma you're in stealth. She thinks you joined the navy.",
            'She has told the whole building. You have a parade in June.',
          ],
          undefined,
          'stealth',
        ),
        topic(
          'couch',
          [
            "You know I don't mind you on the couch, right? I mean it.",
            'It was too quiet before. Now it is too loud. Too loud is better.',
          ],
          undefined,
          'between',
        ),
        topic('tamales', [
          'Grandma is making tamales on Sunday. She counts how many you eat and calls it data.',
          'Last month you had four. She asked me if you were unwell.',
        ]),
        topic(
          'party',
          ['If I threw a party, a small one, in the lot. Who would even come?'],
          [
            reply('Everybody. You know everybody.', [
              'I know everybody because I ask them how they are and then wait for the answer.',
              "Try it. It's basically a superpower in this town.",
            ]),
            reply('Me. For the food.', [
              "That's one. Gus will come to complain. That's two. It's a party.",
            ]),
          ],
        ),
        topic('rent', [
          'My landlord raised the rent and called it "unlocking the unit".',
          'I unlocked it myself. With a key. In 2014.',
        ]),
        topic('app', [
          'My phone told me I walked nine thousand steps. Congratulations, it said.',
          'I was looking for my phone.',
        ]),
        topic('pigeon', [
          'There is one pigeon on 16th that only walks. Never flies. Uses the crosswalk.',
          'I respect him more than most of the men I have dated.',
        ]),
      ],
      bye: ['Text me when you get there. Wherever there is.', 'Love you. Drink some water.'],
      bumped: ['Hey! Family discount, no bruises.', 'I am walking here, cousin.'],
      punched: [
        "I'm telling Grandma.",
        'Did you just HIT your COUSIN?',
        'Ow! That was my tamale arm!',
      ],
      missed: ['I SAW THAT. I know where you sleep!', "That's my couch you're driving like!"],
      hitByCar: [
        'You ran me OVER? I let you use my GOOD TOWELS!',
        "I'm calling Grandma. On speaker.",
      ],
      hitByBike: ['With a BIKE? You could at least be run over by someone impressive!'],
      grudge: [
        "Oh, now you want to talk. You ran at me like I was a parking spot. I'm deducting it from Christmas.",
        "I'm not mad. I told Grandma, and Grandma's mad. That's how it works.",
      ],
      grudgePunch: [
        "You punched me. ME. I taught you how to punch. That's the only reason it was any good.",
      ],
      drunk: [
        "You're leaning. The street isn't. Eat something.",
        'Oh, you are toasted. Drink water, then we talk about your feelings.',
      ],
      night: ["It's late. Walk on the bright side, and text me. Not a thumbs up. Words."],
      fog: ["Karl's in. Zip your jacket up. I'm not your mother, I'm worse."],
    },
  },
  {
    id: 'gus',
    name: 'Gus',
    role: 'Upstairs, bicycles, retired',
    colour: '#9fc0ff',
    look: GUS_LOOK,
    mood: 'neutral',
    haunt: { kind: 'post', x: -104.9, z: 1650, headingRad: -1.57, idle: 'hands-on-hips' },
    voice: {
      first: [
        'Good day, neighbor. Augustus. Gus. I live above you. You walk on your heels.',
        'I do not say this as a complaint. I have already said it as a complaint, in writing.',
      ],
      again: [
        'Neighbor. Your left shoe is untied, or will be.',
        'Ah. I was composing a letter to you. This saves me a stamp.',
        'You again. Good. I had a silence and nobody to put it in.',
      ],
      topics: [
        topic(
          'letters',
          ['People ask why I sign my messages. "Regards, Gus." As if they would not know.'],
          [
            reply(
              'I like that you sign them.',
              [
                'A message without a name is just weather.',
                'I will continue. Thank you. That is noted, and I am not moved, it is the wind.',
              ],
              'likes-letters',
            ),
            reply('It does say your name at the top.', [
              'It says "Gus (Upstairs) DO NOT ANSWER". I have seen your telephone.',
              'It is all right. I also would not answer.',
            ]),
          ],
        ),
        topic(
          'letters-again',
          [
            'I have written you another. It is not about noise. It is only a letter.',
            'I found I had some left over.',
          ],
          undefined,
          'likes-letters',
        ),
        topic('chain', [
          'Forty-one years I fixed bicycles. It is always the chain, and it is never the chain.',
          'The chain is where the problem goes to be noticed. People are the same.',
        ]),
        topic('lock', [
          'You see a lock on a bicycle, you think: nobody can take it. I think: nobody has tried politely.',
          'I should not have told you that. Forget the word "politely".',
        ]),
        topic(
          'advice',
          ['You have the look of a person who wants advice and will not take it.'],
          [
            reply('Go on, then.', [
              'Oil the thing before it squeaks.',
              'That is all of it. Marriage, bicycles, knees. The rest is details.',
            ]),
            reply('I will not take it.', [
              'Good. Honest. Most people nod.',
              'Then I will write it down, and you will find it in a drawer when you are fifty.',
            ]),
          ],
        ),
        topic('young', [
          'A young man asked me for my "tech stack". I showed him the drawer with the spanners.',
          'He took a photograph. I believe I am content now.',
        ]),
        topic('flying', [
          'I have not been on an aeroplane since they stopped giving you the little knife.',
          'I am told the fog cancels most of them anyway. Good. The fog and I agree.',
        ]),
        topic('lupe', [
          'Your cousin waters my plants when I pretend to be away.',
          'I am never away. I simply like to hear her talk to them.',
        ]),
      ],
      bye: ['Regards.', 'Good day. Pick up your heels.'],
      bumped: ['Mind the knees. They are the original parts.', 'Contact! Without a bell!'],
      punched: [
        'Forty-one years, and nobody struck the mechanic!',
        'I shall be writing to you about this.',
      ],
      missed: ['TOO FAST! Regards!', 'Brakes! It is the other lever!'],
      hitByCar: ['I am seventy-four! I have a WARRANTY!', 'You will receive a LETTER!'],
      hitByBike: ['By a BICYCLE. After everything I did for them.'],
      grudge: [
        'Dear neighbor. You have knocked me down in the road. I have written four pages. Page three is mostly underlining.',
        'I have forgiven you. It is on page four. You must read the first three.',
      ],
      grudgePunch: [
        'Dear neighbor. You have struck me, with the hand. I have written four pages. Page three is mostly underlining.',
      ],
      drunk: ['You are out of true, neighbor. Like a wheel. Sit until you stop wobbling.'],
      night: ['A fine hour. The street finally lowers its voice.'],
      fog: ['The fog is in. Rust weather. Wipe your chain.'],
    },
  },
  {
    id: 'busDriver',
    name: 'Delphine',
    role: 'Drives the 14, has seen everything',
    colour: '#f2b872',
    look: dressed({
      skin: '#633c27',
      build: 0.78,
      height: 0.55,
      jaw: 0.6,
      hair: 'bob',
      hairColour: '#1f1a1b',
      eyeShape: 'sleepy',
      eyeColour: '#4a2f1e',
      browWeight: 0.7,
      mouth: 'smirk',
      top: 'vest',
      topColour: '#8c3b2e',
      bottom: 'trousers',
      bottomColour: '#2f3a52',
      shoeColour: '#2a2c33',
      hat: 'cap',
      hatColour: '#2f3a52',
      eyewear: 'shades',
      extra: 'lanyard',
    }),
    mood: 'neutral',
    haunt: { kind: 'post', x: -37.3, z: 1646, headingRad: 1.57, idle: 'arms-crossed' },
    voice: {
      first: [
        "I'm on my break. If you're asking when the bus comes: when I'm done with my break.",
        'Delphine. Nineteen years on the 14. Ask me anything except directions.',
      ],
      again: ['Still on my break. Different break.', "Back door's not working. That's a greeting."],
      topics: [
        topic('seen', [
          'I had a man propose on my bus. She said she had to think. He rode to the end of the line.',
          "I didn't charge him. You don't charge a man for a ride like that.",
        ]),
        topic(
          'robot',
          ['Those cars with nobody in them. They wave me through every time. Every time!'],
          [
            reply("That's polite, isn't it?", [
              'It is. I hate it. Nineteen years I earned that gap by being frightening.',
            ]),
            reply('Do you wave back?', [
              'Once.',
              "It flashed its lights. I've thought about it more than I'd like to.",
            ]),
          ],
        ),
        topic('hill', [
          'You learn a person by how they stand on a bus going downhill.',
          'Founders hold on to nothing. It is always the founders I find at the front.',
        ]),
        topic(
          'thanks',
          ['You know how many say thank you getting off? In this city? Guess.'],
          [
            reply('Nobody.', [
              "Wrong. Nearly all of them. That's the secret of this town. Don't spread it.",
            ]),
            reply('Everybody.', ['Nearly! One man said "ship it". I am counting him.']),
          ],
        ),
        topic('karaoke', [
          "Last run of the night, when it's empty, I do the announcements in a voice.",
          'If there is one of you asleep at the back, you get a whole show.',
        ]),
        topic('late', [
          "I'm never late. The city is early. Different problem, different department.",
        ]),
      ],
      bye: ['Hold on, please.', 'Next stop, somewhere else.'],
      bumped: ['Move down inside, baby.', 'Behind the yellow line!'],
      punched: ["That's a FARE violation.", 'I have been hit by scooters harder than that!'],
      missed: ['I drive SIXTY FEET of bus and I can see YOU!', 'Mirrors! They come WITH it!'],
      hitByCar: ["Nineteen years! Not ONE accident! And it's ME that gets hit!"],
      hitByBike: ['A bicycle. On MY break!'],
      grudge: [
        'I remember faces. It is the whole job. Yours was behind a windscreen, coming at me.',
        'You can ride my bus. You will be standing.',
      ],
      grudgePunch: [
        'Nineteen years of drunks and nobody ever got a swing in. You can ride my bus. You will be standing.',
      ],
      drunk: ['Uh huh. Sit near the front, next to the bin.'],
      night: ['Night run is the honest one. Nobody on it is pretending to be going anywhere.'],
      fog: ["Can't see the stop, can't see the hill. I drive this one from memory."],
    },
  },
  {
    id: 'fogWatcher',
    name: 'Agnes',
    role: 'Keeps a diary of the fog',
    colour: '#c9d4e6',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.35,
      height: 0.25,
      headSize: 0.6,
      nose: 0.65,
      hair: 'bun',
      hairColour: '#e4e2de',
      eyeShape: 'wide',
      eyeSize: 0.7,
      eyeColour: '#6d7f8c',
      mouth: 'smile',
      top: 'jacket',
      topColour: '#8fa3b8',
      bottom: 'trousers',
      bottomColour: '#5a6472',
      shoeColour: '#b3413a',
      eyewear: 'round',
      hatColour: '#6b8f9c',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'post', x: -60, z: 1612, headingRad: 0, idle: 'look-up' },
    voice: {
      first: [
        "Shh. He's thinking about it.",
        "Karl. The fog. He's behind Twin Peaks, deciding. I've written down every visit since 1981.",
      ],
      again: ["Oh, it's you! You're cumulus. I've decided.", 'Quick, look west. No. Missed it.'],
      topics: [
        topic('diary', [
          'July 4th, 1994: "Came at three. Stayed for the fireworks. Nobody else could see them, but he could."',
          "That's my favourite page.",
        ]),
        topic(
          'karl',
          ['Do you know why he comes in every evening?'],
          [
            reply('Something about warm air inland?', [
              'Yes, very good, and people kiss because of a nerve in the lip.',
              "He comes because it's dinner time and the lights are on.",
            ]),
            reply(
              'He misses us.',
              ['You.', 'You I like. Write that down, I would, but my hands are cold.'],
              'karl',
            ),
          ],
        ),
        topic(
          'karl-again',
          [
            'I put you in the diary. Tuesday. "Met somebody who understands him."',
            'You are between a fog bank and a very good pear.',
          ],
          undefined,
          'karl',
        ),
        topic('tourists', [
          'They come in July in little shorts. They look at the sky as if it has broken a promise.',
          'I carry spare jumpers. I have given away forty-four.',
        ]),
        topic('app', [
          'There is a machine that predicts him now. It said "clear until nine".',
          'At eight he came in and sat down on it.',
        ]),
        topic('husband', [
          'My husband used to say I loved the weather more than him.',
          'I said: the weather changes its shirt.',
        ]),
        topic('sounds', [
          'Listen for the horns at night. There are two, and they are not in tune.',
          "They're not meant to be. One is asking and one is answering.",
        ]),
      ],
      bye: ['Mind how you go. Take a layer.', 'If you see him before I do, wave.'],
      bumped: ['Oof! A warm front!', 'Goodness. Sudden pressure.'],
      punched: ['And what would KARL say?', "That's going in the diary!"],
      missed: ['Gale! Gale from the SOUTH!'],
      hitByCar: ['1981! Never ONCE did the FOG knock me over!'],
      hitByBike: ['A squall! With PEDALS!'],
      grudge: [
        'Today\'s entry. "Struck. Afternoon. By that one." I have drawn a small picture, and it is not flattering.',
      ],
      drunk: ["You've low visibility, dear. Stand still and let it lift."],
      night: ["He's lovely at night. Orange underneath, like a cat by a stove."],
      fog: ["He's HERE. Oh, he's come right down the street. Hello, you."],
    },
  },
  {
    id: 'nimby',
    name: 'Barbara',
    role: 'Has concerns',
    colour: '#d8c3f0',
    look: dressed({
      skin: '#eebf9c',
      build: 0.55,
      height: 0.6,
      jaw: 0.4,
      hair: 'bob',
      hairColour: '#d9b26a',
      eyeShape: 'round',
      eyeColour: '#3f7fae',
      browWeight: 0.6,
      browAngle: 0.85,
      mouth: 'frown',
      top: 'vest',
      topColour: '#7a4f86',
      bottom: 'trousers',
      bottomColour: '#d9cbb0',
      shoeColour: '#f2eee4',
      eyewear: 'square',
      hatColour: '#5b8f55',
      extra: 'tote',
    }),
    mood: 'angry',
    haunt: { kind: 'post', x: -178, z: 1603, headingRad: 3.14, idle: 'plain' },
    with: 'clipboard',
    voice: {
      first: [
        "Do you live here? Good. Sign this. It's against the thing.",
        "I'm not against things. I am for things, being elsewhere.",
      ],
      again: ['You never signed.', 'Oh good, a resident. They want to put a bench in.'],
      topics: [
        topic(
          'bench',
          ['A bench! Do you know what happens when you put in a bench?'],
          [
            reply(
              'People sit on it?',
              ['EXACTLY.', "And then they're comfortable, and where does it end."],
              'bench',
            ),
            reply(
              "I'd quite like a bench.",
              [
                'Of course you would. You have knees.',
                'So do I, as it happens. We will not be telling the committee about my knees.',
              ],
              'bench',
            ),
          ],
        ),
        topic(
          'bench-again',
          [
            'They put the bench in.',
            "I've sat on it. For evidence. Twice a day. It gets the morning sun. It's a disgrace.",
          ],
          undefined,
          'bench',
        ),
        topic('shadow', [
          'The new building would cast a shadow on my tomatoes from 4:10 until 4:25.',
          "I don't have tomatoes yet. That's hardly the point.",
        ]),
        topic('character', [
          'I moved here for the character of the neighborhood.',
          'Then more characters came. I did not mean that kind.',
        ]),
        topic('meeting', [
          'The meeting ran for six hours. We preserved a laundromat, a wall and a smell.',
          'It is a historic smell. There is going to be a plaque.',
        ]),
        topic('soup', [
          'When the family at number nine lost their kitchen, I brought soup for a month.',
          "I'm not a monster. I only think the monster should have gone through planning.",
        ]),
        topic('scooters', [
          'I have moved eleven scooters today. Nobody pays me. I would not take it.',
        ]),
      ],
      bye: ["I'll put you down as undecided.", 'Tell your building. All the units.'],
      bumped: ['I object!', 'This pavement is ZONED!'],
      punched: ['That was NOT in the environmental review!', "I'm adding you to the petition!"],
      missed: ['I moved here for the QUIET!', 'Twenty-five! The limit is TWENTY-FIVE!'],
      hitByCar: ['I will see you at the HEARING! It is SIX HOURS!'],
      hitByBike: ['And THIS is why I voted against the LANE!'],
      grudge: [
        "Ah. The incident. There's a file. It has tabs.",
        "You're on a new petition. Just you. Forty signatures.",
      ],
      drunk: [
        'Public intoxication. In a residential zone. On a weekday, I assume, if you still know.',
      ],
      night: ["Quiet hours, please. I'm not asking."],
      fog: ['The fog, at least, went through no committee. I admire that and I resent it.'],
    },
  },
  {
    id: 'muralist',
    name: 'Xochi',
    role: 'Paints walls, asks first, mostly',
    colour: '#ff9ed0',
    look: dressed({
      skin: '#a86f47',
      build: 0.4,
      height: 0.35,
      hair: 'mohawk',
      hairColour: '#3f8f8a',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      browWeight: 0.65,
      mouth: 'grin',
      top: 'tee',
      topColour: '#f0c04a',
      bottom: 'joggers',
      bottomColour: '#7d7466',
      shoeColour: '#d95b8a',
      hatColour: '#d95b8a',
      extra: 'apron',
    }),
    mood: 'happy',
    haunt: {
      kind: 'post',
      x: -74.76,
      z: 1603.6,
      headingRad: -1.5418,
      idle: 'paint',
      wares: 'paint',
    },
    voice: {
      first: [
        "Stand back a bit. More. Okay, now it's art.",
        "Xochi. If you see paint on something and it's good, that was me. If it's bad, that was the sun.",
      ],
      again: [
        'You came back! It got bigger!',
        'Careful, half of this is wet and the other half is me.',
      ],
      topics: [
        topic(
          'subject',
          [
            "I can't decide what goes in the middle. Two metres, right in the middle. Say something.",
          ],
          [
            reply(
              'A pigeon.',
              ['A saint. With a pigeon face.', 'You just did a year of art school. Go lie down.'],
              'pigeon',
            ),
            reply('My face.', ["Bold. I'd have to charge the wall extra."], 'face'),
            reply('Leave it empty.', [
              'Oh, that is so expensive.',
              'A gallery would cry. My aunt would ask when I am finishing it.',
            ]),
          ],
        ),
        topic(
          'pigeon-again',
          ['Saint Pigeon is going up. A lady already left him a candle and half a croissant.'],
          undefined,
          'pigeon',
        ),
        topic(
          'face-again',
          ["I put your face in. Fourth cloud from the left. It's flattering. It's a cloud."],
          undefined,
          'face',
        ),
        topic('machine', [
          'A guy showed me his machine that does murals. In four seconds! I said great, where is the wall?',
          'He said there was no wall. I said there you go.',
        ]),
        topic('rain', [
          'People get sad when a mural fades. I like it. It means the wall was listening.',
        ]),
        topic('blue', [
          'You know how hard it is to paint fog? You just use less of everything.',
          "It's how I do my taxes.",
        ]),
        topic('kid', [
          'This kid came by every day for a week. Never said a word. Last day he hands me a crayon.',
          "It's in there. Bottom right. Best line on the wall.",
        ]),
      ],
      bye: ['Go look at something for a long time.', "Don't lean on ANYTHING."],
      bumped: ["Aaand you're part of it now.", 'Wet! I am WET!'],
      punched: ['My PAINTING hand!', "Everyone's a critic!"],
      missed: ['The ART! Think of the ART!'],
      hitByCar: ["I'm putting your PLATE on a WALL!"],
      hitByBike: ['You have ruined a very good yellow!'],
      grudge: [
        "I painted you. After what you did. You're the one with the tail.",
        "I'm over it. The wall isn't.",
      ],
      drunk: ['Your outline has gone soft. Honestly, good technique.'],
      night: ['I can only do shapes in this light. Shapes are enough. Ask the moon.'],
      fog: ['Free gradient! Look at that! Nobody even charged us!'],
    },
  },
  {
    id: 'dogWalker',
    name: 'Wes',
    role: 'Walks Runway',
    colour: '#a9d68a',
    look: dressed({
      skin: '#855334',
      build: 0.6,
      height: 0.85,
      jaw: 0.65,
      hair: 'afro',
      hairColour: '#1f1a1b',
      facialHair: 'goatee',
      eyeColour: '#7a5230',
      mouth: 'grin',
      top: 'hoodie',
      topColour: '#6f9a5a',
      bottom: 'shorts',
      bottomColour: '#4c4f57',
      shoeColour: '#e9b23c',
      hatColour: '#3d4a5c',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -90, z: 1640, radiusM: 110, paceMps: 1.15, idle: 'phone' },
    with: 'dog',
    voice: {
      first: [
        "This is Runway. He belongs to a founder on Guerrero. Yes, he's short. Everybody's done that one.",
        "I'm Wes. I'm the one on the left end of the string.",
      ],
      again: [
        'Runway remembers you! Runway remembers everyone. Runway has no filter.',
        'He pulled this way. I think he saw you.',
      ],
      topics: [
        topic(
          'pet',
          ["You can say hi. He's very easy to raise a round from."],
          [
            reply(
              'Good boy, Runway.',
              [
                "He heard you. That's his whole year, right there.",
                'He is now telling everyone you led the round.',
              ],
              'petted',
            ),
            reply("I'm more of a cat person.", [
              "He's not offended. He's looked at the numbers and he disagrees.",
            ]),
          ],
        ),
        topic(
          'pet-again',
          ['Look at the tail. That is for you. He did not do that for the investor.'],
          undefined,
          'petted',
        ),
        topic('founder', [
          'His owner checks in by video. I hold the phone up. They look at each other.',
          "Neither of them says much. It's the best meeting she has all day.",
        ]),
        topic('degree', [
          'I have a degree in philosophy. Runway has a degree in ham.',
          'Only one of us has ever got a job with it.',
        ]),
        topic('hydrant', ['We are going to that hydrant. Then the other hydrant. Then we review.']),
        topic('six', [
          'I used to walk six at once. People said I looked like a flying chariot that had given up.',
        ]),
        topic('rates', [
          'My old boss makes four times what I make, and he asked me last week what a park is like.',
        ]),
      ],
      bye: ['Say bye, Runway. He says bye with the other end.', 'Go on, he could do this all day.'],
      bumped: ['Whoa, mind the sausage!', "Careful! He's lower than you think!"],
      punched: ['In front of the DOG?', "He's never going to understand this!"],
      missed: ['THERE IS A DOG! THERE IS A TINY DOG!'],
      hitByCar: ["The dog's fine! The dog is FINE! I am NOT!"],
      hitByBike: ['You nearly shortened RUNWAY!'],
      grudge: ["He forgave you in about a second. I'm on human time, so give me till Thursday."],
      drunk: ["He thinks you're walking like that to be friendly. Don't tell him."],
      night: ['Last walk. He sniffs slower at night. I let him read the whole paper.'],
      fog: ["Can't see the dog. Can feel the dog. That's trust."],
    },
  },
  {
    id: 'skater',
    name: 'Roo',
    role: 'Nearly landed it',
    colour: '#8fe0c8',
    look: dressed({
      skin: '#c68a5e',
      build: 0.28,
      height: 0.45,
      hair: 'long',
      hairColour: '#e36f9c',
      eyeShape: 'sleepy',
      eyeColour: '#7a5230',
      freckles: true,
      mouth: 'smirk',
      top: 'tee',
      topColour: '#2a2c33',
      bottom: 'shorts',
      bottomColour: '#a08a5e',
      shoeColour: '#3c5fa8',
      hat: 'beanie',
      hatColour: '#5b8f55',
      extra: 'none',
    }),
    mood: 'neutral',
    haunt: { kind: 'post', x: -75, z: 1609, headingRad: 0, idle: 'phone', seated: true },
    with: 'skateboard',
    voice: {
      first: [
        'Did you see that? No? Good. I mean, you missed it. It was insane.',
        "Roo. I'm resting. It's part of it.",
      ],
      again: ['Yo. Still nearly landing it.', 'You just missed the best one. Again.'],
      topics: [
        topic(
          'trick',
          [
            'There is this gap on 17th. Eleven steps. Nobody has done it. I have looked at it, like, a lot.',
          ],
          [
            reply(
              'Do it.',
              [
                'See, you say that, and my knee says other stuff.',
                "But I like that you said it. I'm gonna go look at it again.",
              ],
              'gap',
            ),
            reply(
              'Looking is also a skill.',
              ["Dude. Yes. I'm the best in the city at looking."],
              'gap',
            ),
          ],
        ),
        topic(
          'gap-again',
          ['I did six of the eleven steps. On foot. But like, with intent.'],
          undefined,
          'gap',
        ),
        topic('spot', [
          'They put little metal bumps on all the ledges so we would stop.',
          "So now it's a harder trick. Thank you, city, for the content.",
        ]),
        topic('board', [
          'This board is on its ninth deck and fourth set of wheels. Same board, though.',
          "Gus says that's a philosophy thing. I say it's a wheels thing.",
        ]),
        topic('job', [
          'My cousin says I should turn it into a brand. Everything is a brand.',
          'What if I am just a guy going down a hill?',
        ]),
        topic('fall', [
          'You know what falling teaches you? Where the ground is.',
          "It's always there. That's kind of beautiful. Also ow.",
        ]),
        topic('hill', [
          'Somebody bombed Dolores on an office chair. In a suit. I think about him often.',
        ]),
      ],
      bye: ['Later. Watch this. No, wait. Okay, later.', 'Stay loose.'],
      bumped: ['Slam!', 'All good. I bounce.'],
      punched: ['Bro! My skateboarding face!', 'Not cool. Kind of clean, though.'],
      missed: ['SICK! I mean, HEY!'],
      hitByCar: ['That was... NOT the trick I was GOING for!', 'Did anybody FILM that?'],
      hitByBike: ['Wheels on WHEELS violence!'],
      grudge: ["You hit me, man. I got up, though. I always get up. It's still rude."],
      drunk: ['Your stance is all wrong, but the flow is there.'],
      night: ['Night session. No cars, no cops, no idea where the kerb is.'],
      fog: ['Fog makes the ground greasy. Send it slower.'],
    },
  },
  {
    id: 'tourist',
    name: 'Lars',
    role: 'On holiday, cold',
    colour: '#ffb48a',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.88,
      height: 0.7,
      nose: 0.7,
      hair: 'short',
      hairColour: '#a9a6a3',
      facialHair: 'moustache',
      eyeColour: '#3f7fae',
      mouth: 'grin',
      top: 'jacket',
      topColour: '#d9573b',
      bottom: 'shorts',
      bottomColour: '#c9b48a',
      shoeColour: '#e8e2d6',
      hat: 'bucket',
      hatColour: '#e9b23c',
      eyewear: 'shades',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -160, z: 1600, radiusM: 140, paceMps: 1.0, idle: 'look-up' },
    voice: {
      first: [
        'Hello! We love San Fran! It is August and I am wearing three towels!',
        'I am Lars. I packed for California. This is not what the brochure had on.',
      ],
      again: [
        'Hello again! I have bought another jumper!',
        'My friend! Which way is the warm part?',
      ],
      topics: [
        topic(
          'frisco',
          ['I said "Frisco" to a man and he sat down on the kerb. What did I do?'],
          [
            reply(
              'We just call it "the city".',
              ['Which city?', 'Oh! THE city. I see. That is very confident of you.'],
              'thecity',
            ),
            reply('He was probably tired.', ['He asked me to leave. The state.']),
          ],
        ),
        topic(
          'thecity-again',
          [
            'I called it "the city" in the bakery and they gave me the good bread!',
            'I am one of you now. I have opinions about a parking space.',
          ],
          undefined,
          'thecity',
        ),
        topic('hills', [
          'We walked up a street and it had STAIRS. A street! With stairs! For who? For what?',
        ]),
        topic('bridge', [
          'We went to see the bridge. There was a cloud where the bridge should be.',
          'We took forty photographs of the cloud. My wife says it is our best album.',
        ]),
        topic('car', [
          'A car stopped for me with nobody in it. I said thank you. It said nothing. I said thank you louder.',
        ]),
        topic('burrito', [
          'They asked me if I wanted a regular or a super. It weighs more than our cat.',
          'I have named it. I cannot finish it, but I cannot leave it.',
        ]),
        topic('work', [
          'Everybody here asks "what are you building?" I say a shed.',
          'Two people have offered me money for the shed.',
        ]),
      ],
      bye: ['Goodbye! I am going to look at a seal!', 'Enjoy your weather! If that is the word!'],
      bumped: ['Oh! Is this a local custom?', 'Excuse me! Excuse you! Excuse us!'],
      punched: ['This was NOT in the guidebook!', 'One star! ONE STAR!'],
      missed: ['In my country the cars are SHY!'],
      hitByCar: ['I am on HOLIDAY! This is my LEISURE!'],
      hitByBike: ['I came to see SEALS!'],
      grudge: [
        'You knocked me over! I wrote it on the postcard. "Lovely city. Was hit." My mother is worried.',
      ],
      drunk: ['Ah! You have found the warm part!'],
      night: ['It is night and somebody is still selling me a hot dog. What a country.'],
      fog: ['Is it on fire? No? It is always like this? And you PAY to live here?'],
    },
  },
  {
    id: 'vinylSeller',
    name: 'Cornelius',
    role: 'Records, mostly good ones',
    colour: '#e8a0a0',
    look: dressed({
      skin: '#472a1d',
      build: 0.62,
      height: 0.62,
      hair: 'none',
      facialHair: 'beard',
      hairColour: '#a9a6a3',
      eyeColour: '#4a2f1e',
      browWeight: 0.8,
      mouth: 'smile',
      top: 'long-sleeve',
      topColour: '#6e2f4a',
      bottom: 'trousers',
      bottomColour: '#3a3f35',
      shoeColour: '#c98a3f',
      hat: 'headphones',
      hatColour: '#d9b26a',
      extra: 'none',
    }),
    mood: 'neutral',
    haunt: {
      kind: 'post',
      x: -190,
      z: 1603,
      headingRad: 3.14,
      idle: 'plain',
      seated: true,
      wares: 'records',
    },
    voice: {
      first: [
        "Don't bend the sleeves. Hi.",
        'Cornelius. Everything here is two dollars except the one you want.',
      ],
      again: ['Clean hands? Then we can talk.', 'You again. You have a B-side face. Compliment.'],
      topics: [
        topic(
          'first',
          ["What was the first record you ever loved? Careful. I'll know."],
          [
            reply(
              "My parents' one, with the scratch.",
              [
                'And you still hear the skip, even when it plays clean.',
                "Right. You're all right. Flick through anything you like.",
              ],
              'scratch',
            ),
            reply(
              'I only stream.',
              [
                "That's like saying you only smell dinner.",
                'Sit. Listen to a side. One side. It is nineteen minutes, you will live.',
              ],
              'stream',
            ),
          ],
        ),
        topic(
          'scratch-again',
          [
            'I found one with a skip just like yours. I kept it back. I have not told you which one.',
          ],
          undefined,
          'scratch',
        ),
        topic(
          'stream-again',
          [
            'Did you listen to a whole side of anything? I can see that you did not. It is in the shoulders.',
          ],
          undefined,
          'stream',
        ),
        topic('crate', [
          'A fellow offered to buy the whole crate as "training data".',
          'I said fine, but you have to dance to each one first. He is on his fourth. He is getting good.',
        ]),
        topic('weather', [
          "Fog's good for records. Nobody else will tell you that, because it isn't true, but it feels true.",
        ]),
        topic('wife', [
          'My wife and I split the collection when we split up. We got back together because of a missing side two.',
        ]),
        topic('price', [
          "This one's rare. That one's rarer. This one just looks sad, so I put it at the front.",
        ]),
      ],
      bye: ['Mind the sleeves.', 'Needle up. Off you go.'],
      bumped: ['The SLEEVES!', 'You made me skip.'],
      punched: ['That is NOT the kind of hit I sell!', 'Side ONE of my FACE!'],
      missed: ["Slow DOWN! You're at forty-five! This is a THIRTY-THREE street!"],
      hitByCar: ['You SCRATCHED me!', 'I was in MINT condition!'],
      hitByBike: ['Now I have a SKIP in my HIP!'],
      grudge: ["I've been playing one song about you all day. It's instrumental, and it's angry."],
      drunk: ['You are playing at the wrong speed, friend.'],
      night: ["Night's when the slow ones make sense."],
      fog: ["Hear that? The whole street's gone mono."],
    },
  },
  {
    id: 'robotaxiHater',
    name: 'Frank',
    role: 'At war with a car',
    colour: '#ffa07a',
    look: dressed({
      skin: '#d9a27c',
      build: 0.95,
      height: 0.42,
      jaw: 0.85,
      headSize: 0.4,
      hair: 'none',
      hairColour: '#7a4a2a',
      facialHair: 'moustache',
      eyeColour: '#6d7f8c',
      browWeight: 0.95,
      browAngle: 0.9,
      mouth: 'frown',
      top: 'vest',
      topColour: '#c26a2d',
      bottom: 'trousers',
      bottomColour: '#4a5568',
      shoeColour: '#5f4a3c',
      hatColour: '#6e6a5e',
      extra: 'backpack',
    }),
    mood: 'angry',
    haunt: { kind: 'stroll', x: -30, z: 1660, radiusM: 100, paceMps: 1.3, idle: 'arms-crossed' },
    voice: {
      first: [
        'You see that white car? With the hat? It has been round this block nine times. It KNOWS.',
        "Frank. Twenty-six years driving a cab. I'm not bitter. I'm FOLLOWED.",
      ],
      again: [
        'Ten times now. Tenth time it SLOWED DOWN.',
        "Shh. One's coming. Act like you're worth stopping for.",
      ],
      topics: [
        topic(
          'cone',
          [
            'You know what stops them? A cone. One cone. On the bonnet. They just sit there, thinking.',
          ],
          [
            reply(
              "Isn't that a bit mean?",
              [
                '...I took the last one off after a minute.',
                "It put its lights on at me. Little ones. I'm not proud of it.",
              ],
              'cone',
            ),
            reply(
              'Where do you get the cones?',
              ["I'm not at liberty. There's a guy. He's all cones."],
              'cones',
            ),
          ],
        ),
        topic(
          'cone-again',
          [
            'So the one I took the cone off. It stops for me now. Special. Even when I am not crossing.',
            "I've started saying good morning. If you tell anyone, I'll deny it.",
          ],
          undefined,
          'cone',
        ),
        topic('chat', [
          'In a cab, you talked. Weddings, babies, a man once cried from the airport to Balboa Street.',
          "Who's he going to cry to now? The cup holder?",
        ]),
        topic('clanker', [
          'My granddaughter says I should not call it a clanker. She says it has feelings on a roadmap.',
        ]),
        topic('tip', [
          "I never got a bad review. You know why? There weren't any. You just had to look at me.",
        ]),
        topic('route', [
          "It takes Valencia at five o'clock. VALENCIA. At FIVE. I shouted. It indicated.",
        ]),
        topic('home', [
          "Truth is, my night eyes went. I'd have had to stop anyway. Easier to be mad at a car.",
        ]),
      ],
      bye: ['Watch the white ones.', 'If it offers you water, say no.'],
      bumped: ['What are you, self-driving?', 'Eyes FRONT!'],
      punched: ['Oh, NOW the humans are doing it!', 'Finally! Some CONTACT!'],
      missed: ["Even the ROBOTS don't do THAT!"],
      hitByCar: ["The ROBOT would have STOPPED! You hear me? I'm saying it OUT LOUD!"],
      hitByBike: ['A BICYCLE! They got to the BICYCLES!'],
      grudge: [
        'Twenty-six years defending human drivers. Then you. You set the cause back a decade.',
      ],
      grudgePunch: ["Say what you like about the robots. Not one of them's ever punched me."],
      drunk: [
        "You need a cab. A real one. There's only me, and I'm on foot. Come on, hold the wall.",
      ],
      night: ['At night they glow. You ever see something glow and be PATIENT? Gives me chills.'],
      fog: ["They can't see in this. Neither can I. First thing we've had in common."],
    },
  },
  {
    id: 'plantDealer',
    name: 'Fern',
    role: 'Plants, and yes, that is her name',
    colour: '#9ee08a',
    look: dressed({
      skin: '#eebf9c',
      build: 0.5,
      height: 0.3,
      hair: 'curly',
      hairColour: '#b5652f',
      eyeShape: 'wide',
      eyeColour: '#5a7d4e',
      freckles: true,
      mouth: 'smile',
      top: 'long-sleeve',
      topColour: '#d9c7a0',
      bottom: 'trousers',
      bottomColour: '#4f6b46',
      shoeColour: '#6b4a34',
      hat: 'bucket',
      hatColour: '#7fa36b',
      extra: 'apron',
    }),
    mood: 'happy',
    haunt: { kind: 'post', x: -142, z: 1599.3, headingRad: 3.14, idle: 'plain', wares: 'plants' },
    voice: {
      first: [
        "Fern. Yes, really. My brother's called Kevin, so it's not a theme.",
        "Don't look at that one, it's shy. Look past it. Perfect.",
      ],
      again: [
        'The little one grew towards where you were standing. Just saying.',
        'How is it? The plant? You did GET a plant, right?',
      ],
      topics: [
        topic(
          'kill',
          ['Be honest with me. Do you kill plants?'],
          [
            reply(
              'All of them.',
              [
                'Thank you for telling me.',
                'You overwater. People who confess always overwater. Love it less. Like a cat.',
              ],
              'killer',
            ),
            reply(
              'Never. They just leave.',
              ['Ha! They do. Mine left me for a dentist.'],
              'leaver',
            ),
          ],
        ),
        topic(
          'killer-again',
          [
            'I saved you a pothos. You cannot kill a pothos. It has been through a divorce and an earthquake.',
          ],
          undefined,
          'killer',
        ),
        topic('office', [
          'I do offices. They want one that "communicates growth".',
          'I sold them a cactus. It communicates "back off". Nobody noticed. Morale is up.',
        ]),
        topic('talk', [
          'People say talking to plants helps them grow. It does, a bit. Mostly it helps the people.',
          "Don't tell the people.",
        ]),
        topic('name', [
          'That one is called Series A. It needs an awful lot of support and it has not produced anything.',
        ]),
        topic('peptides', [
          "A man asked me if compost was a peptide. I said yes. He's never looked better.",
        ]),
        topic('light', [
          'Everybody asks how much water. Nobody asks how much light. Same with people, honestly.',
        ]),
      ],
      bye: ['Bright, indirect. The both of you.', "Bye! Don't repot anything while you're upset!"],
      bumped: ['Mind the seedlings!', "Easy! We're all delicate here!"],
      punched: ['I GROW things! That is ALL I do!', 'You are getting NO cuttings!'],
      missed: ['There are LIVING THINGS on this street!'],
      hitByCar: ['You have REPOTTED me!', 'I was ROOTED here!'],
      hitByBike: ['Run over! By the ZERO EMISSIONS option!'],
      grudge: [
        "The plants know what you did. I didn't tell them. They felt it through the pavement.",
      ],
      drunk: ['Oh, honey. You have been overwatered.'],
      night: ["They breathe out at night, you know. The whole street's asleep and breathing out."],
      fog: ["Free misting! Everybody's leaves look so good!"],
    },
  },
  {
    id: 'newcomer',
    name: 'Hana',
    role: 'Moved here on Tuesday',
    colour: '#b6c7ff',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.3,
      height: 0.38,
      headSize: 0.55,
      hair: 'bob',
      hairColour: '#1f1a1b',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      mouth: 'smile',
      top: 'hoodie',
      topColour: '#7f93d9',
      bottom: 'joggers',
      bottomColour: '#e8e2d6',
      shoeColour: '#f08a5d',
      hatColour: '#f08a5d',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -130, z: 1625, radiusM: 120, paceMps: 1.25, idle: 'phone' },
    with: 'suitcase',
    voice: {
      first: [
        "Hi! Sorry! Are you from here? I'm Hana. I got here on Tuesday. I've had nine coffees.",
        'Everyone keeps asking what I am building. I have built one chair. It leans.',
      ],
      again: ["Hi! It's me! From Tuesday!", 'Oh thank goodness, a face I know. I know four faces!'],
      topics: [
        topic(
          'room',
          [
            'I found a room! It is technically a closet, but it has a window. Into another closet. Is that normal?',
          ],
          [
            reply(
              'For here, that is a palace.',
              ["That's what the landlord said! He was also in a closet."],
              'room',
            ),
            reply(
              'Please run.',
              ["I can't. I paid the deposit. It was a kidney, but like, a reasonable kidney."],
              'room',
            ),
          ],
        ),
        topic(
          'room-again',
          [
            'Update on the closet! My neighbour in the other closet has a cat. We share the window. The cat has the window.',
          ],
          undefined,
          'room',
        ),
        topic(
          'help',
          ['What is one thing I should know? One real thing. Not an app.'],
          [
            reply('Always carry a jacket.', [
              'I have written that on my hand. Everyone says that one. It must be the law.',
            ]),
            reply('Say yes to the first three weird invitations.', [
              "One was a sound bath. One was a funeral for a startup. I don't know what the third was. There was soup.",
              'I had the best time.',
            ]),
          ],
        ),
        topic('mum', [
          'My mum calls every night to ask if I have made friends. I said yes. I am counting you. Is that okay?',
        ]),
        topic('cracked', [
          'A man told me I seem "cracked". I went to the bathroom and checked. I think it is good?',
        ]),
        topic('hills', [
          'Nobody mentioned the hills. I looked at the map and thought, oh, twelve minutes. It was twelve minutes UP.',
        ]),
        topic('light', [
          "At about six o'clock everything goes gold for a minute and nobody stops walking. I stop walking.",
        ]),
      ],
      bye: ['Bye! I live here!', "Okay! I'm going to go and be from here!"],
      bumped: ['Sorry! That was you! Sorry!', 'Is that how people meet here?'],
      punched: ['I have been here since TUESDAY!', 'Is this NETWORKING?'],
      missed: ['I have not even UNPACKED!'],
      hitByCar: ['WHAT is WRONG with this CITY! I LOVE it! But WHAT!'],
      hitByBike: ['Nobody SAID the BIKES were like this!'],
      grudge: [
        "I told my mum you ran me over. She said that means we're close. I don't think it does.",
      ],
      grudgePunch: [
        "I told my mum you punched me. She asked if you were eating properly. She's like that with everyone.",
      ],
      drunk: [
        'Are you okay? I have water. And a banana. And a map. I have everything, I packed for this.',
      ],
      night: ['Is it safe? It feels safe. A man just wished me good luck, though.'],
      fog: ['IS THAT HIM? Is that Karl? Oh my god. Hi!'],
    },
  },
] satisfies Person[]);
