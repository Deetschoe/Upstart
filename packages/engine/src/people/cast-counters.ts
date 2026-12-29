/**
 * People with a counter in front of them. They exist only where a shop or the airport has staged
 * them, and their button belongs to the counter unless the story gives them something to say.
 */

import { dressed } from './looks.js';
import { reply, topic, type Person } from './person.js';

export const COUNTERS: readonly Person[] = Object.freeze([
  {
    id: 'barista',
    name: 'Odette',
    role: 'Coffee, and opinions about it',
    colour: '#e3b98a',
    look: dressed({
      skin: '#633c27',
      build: 0.4,
      height: 0.5,
      hair: 'bun',
      hairColour: '#1f1a1b',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      mouth: 'smirk',
      top: 'long-sleeve',
      topColour: '#efe8da',
      bottom: 'trousers',
      bottomColour: '#39332f',
      shoeColour: '#2a2c33',
      eyewear: 'round',
      hatColour: '#2f6b4f',
      extra: 'apron',
    }),
    mood: 'neutral',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        "Hi. We've got coffee, and we've got a longer word for coffee.",
        "Odette. I'll spell your name wrong. It's a service.",
      ],
      again: [
        'The usual? I made that up. You looked like you wanted a usual.',
        'Back again. I will pretend not to count.',
      ],
      topics: [
        topic(
          'laptop',
          ['See the man in the corner? One espresso, seven hours. What do I do?'],
          [
            reply('Charge him rent.', ['He offered me equity. In the chair.'], 'rent'),
            reply(
              'Bring him some water.',
              [
                "...I did, actually. He'd been staring at the same line since noon. He cried a bit. Good tipper.",
              ],
              'water',
            ),
          ],
        ),
        topic('milk', [
          "We have nine milks. Last week someone asked for 'cow, if you do it'. I nearly rang a bell.",
        ]),
        topic('art', [
          "I do a fern on the top. If I don't like you it's still a fern. But I think of a different fern.",
        ]),
        topic('pitch', [
          "I've heard four hundred pitches from behind this machine. Two were good. Both of them forgot to pay.",
        ]),
        topic('name', [
          "A customer gave his name as 'Stealth'. So I shouted it. He was furious. He was also right there.",
        ]),
        topic('early', [
          "Five in the morning it's just nurses and bakers. Nobody pitches. Best hour we have.",
        ]),
      ],
      bye: ['Cup goes in the grey one. Not that grey.', 'Off you go. Be caffeinated.'],
      bumped: ['Hot! HOT! I am holding HOT!'],
      punched: ["You're on DECAF. For LIFE.", 'I know how to make it BITTER!'],
      missed: ['Drink-THROUGH is not a THING here!'],
      hitByCar: ['I have a SHIFT! In TEN MINUTES!'],
      hitByBike: ['I spilled NOTHING! I want that NOTED!'],
      grudge: ['Your name on the cup today is going to be a drawing of what you did.'],
      drunk: ['Black, large, and you drink it sitting down.'],
      night: ["Kitchen's closed, machine's on. It's always on. It frightens me."],
      fog: ["Fog doubles the orders. I'd like to thank Karl, our head of sales."],
    },
  },
  {
    id: 'grocer',
    name: 'Hector',
    role: 'The corner store, since for ever',
    colour: '#a8d8a0',
    look: dressed({
      skin: '#c68a5e',
      build: 0.82,
      height: 0.46,
      hair: 'short',
      hairColour: '#4a4644',
      facialHair: 'moustache',
      eyeColour: '#4a2f1e',
      browWeight: 0.85,
      mouth: 'smile',
      top: 'long-sleeve',
      topColour: '#b4c7d9',
      bottom: 'trousers',
      bottomColour: '#3f4a3a',
      shoeColour: '#5f4a3c',
      hatColour: '#b34a34',
      extra: 'apron',
    }),
    mood: 'happy',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        "Come in, come in. If I don't have it, you don't need it.",
        'Hector. The cat is Receipt. She does the books.',
      ],
      again: [
        'My friend! Take a banana. No, take it.',
        "You look hungry. It's the first thing I look for.",
      ],
      topics: [
        topic(
          'app',
          ['Some kid wants to put my shop in an app. What do I say?'],
          [
            reply(
              'Say no.',
              ['I said no. He bought a sandwich and stayed two hours. Now he comes for the no.'],
              'no',
            ),
            reply(
              'Would the cat be in it?',
              ["That's what I asked! He had no answer! He had not considered the cat!"],
              'cat',
            ),
          ],
        ),
        topic('tab', [
          'Half this street has a tab. I do not write it down. They know. That is the system.',
        ]),
        topic('kenji', [
          'The boy with the headphones buys only energy drinks. So a banana falls into his bag. Every time. Clumsy me.',
        ]),
        topic('cat', [
          'Receipt sits on the crisps because the crisps are warm. Do not ask me why the crisps are warm.',
        ]),
        topic('years', [
          'Thirty years. Three landlords, two earthquakes, one robbery. He came back and said sorry. He runs the laundry now.',
        ]),
        topic('price', [
          'The fancy place sells one tomato in a box. I also sell one tomato. The box is your hand.',
        ]),
      ],
      bye: ['Go with a banana.', 'Tell your cousin hello. Tell Gus he owes me a cheese.'],
      bumped: ['Careful! The tower of tins!'],
      punched: ['In my own SHOP? In front of RECEIPT?'],
      missed: ['This is a pavement! For FRUIT!'],
      hitByCar: ['THIRTY YEARS on this corner!'],
      hitByBike: ['You owe me SIX EGGS! And a HIP!'],
      grudge: [
        'You knocked me down. So the banana today is a green one. You have to wait for it. Think, while you wait.',
      ],
      drunk: ['No more of those for you. Here. Bread. Free. Chew.'],
      night: ["Night prices are the same as day prices. It's only the customers that change."],
      fog: ['Soup weather. Aisle one. There is only one aisle.'],
    },
  },
  {
    id: 'tailor',
    name: 'Winnie',
    role: 'Clothes that have been places',
    colour: '#f0a8c0',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.32,
      height: 0.36,
      hair: 'bob',
      hairColour: '#e36f9c',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      browAngle: 0.65,
      mouth: 'smirk',
      top: 'vest',
      topColour: '#8a5aa8',
      bottom: 'trousers',
      bottomColour: '#1f2430',
      shoeColour: '#d9573b',
      eyewear: 'round',
      hatColour: '#c9a24a',
      extra: 'apron',
    }),
    mood: 'neutral',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        'Turn round. Slowly. Mm. We can work with that.',
        "Winnie. Everything in here belonged to someone. I know who, and I'm not saying.",
      ],
      again: [
        "You came back in the same shirt. It's fine. It's a cry for help, but it's fine.",
        'Hold still, you have a thread. That was not a thread. Hold still.',
      ],
      topics: [
        topic(
          'vest',
          [
            'Every week someone brings me a grey company vest. They want it to say something else. What should it say?',
          ],
          [
            reply('Nothing. Just a vest.', ["That's what they pay me extra for."], 'plain'),
            reply(
              '"World\'s Okayest Founder".',
              ["I've sold three of those. One to a very sad man. He was laughing by the door."],
              'okay',
            ),
          ],
        ),
        topic('coat', ['This coat went to three weddings and a parole hearing. It has range.']),
        topic('fit', [
          "Nobody has a bad body. They have a bad waistband. I've fixed more marriages with elastic than you'd believe.",
        ]),
        topic('hoodie', [
          "He asked me to tailor a hoodie. To look 'less tailored'. I moved one stitch and charged him for the restraint.",
        ]),
        topic('pocket', [
          'I put pockets in everything. A woman cried. A good cry. She kept putting things in and taking them out.',
        ]),
        topic('fog', [
          "Tourists come in blue and shivering. I call the back rail 'the August collection'. It's just jumpers.",
        ]),
      ],
      bye: ['Shoulders back. There. Different person.', 'Wear it like it was your idea.'],
      bumped: ['I have PINS in my MOUTH!'],
      punched: ['I will take you IN! At the SIDES!'],
      missed: ['This is DRY CLEAN ONLY!'],
      hitByCar: ['You creased me! On the BIAS!'],
      hitByBike: ['There is OIL on my HEM!'],
      grudge: [
        "I sewed something inside your collar. You'll find it. It's a very small, very rude word.",
      ],
      drunk: ["Don't touch the silk. Don't touch the velvet. Sit on the denim."],
      night: ["I mend at night. Holes tell you more when it's quiet."],
      fog: ['Wool. I will say it once. Wool.'],
    },
  },
  {
    id: 'sushiChef',
    name: 'Umeko',
    role: 'Twenty years with one knife',
    colour: '#ffb59a',
    look: dressed({
      skin: '#eebf9c',
      build: 0.36,
      height: 0.42,
      hair: 'bun',
      hairColour: '#1f1a1b',
      eyeShape: 'almond',
      eyeColour: '#4a2f1e',
      browWeight: 0.7,
      mouth: 'smile',
      top: 'long-sleeve',
      topColour: '#f4f4f0',
      bottom: 'trousers',
      bottomColour: '#263556',
      shoeColour: '#2a2c33',
      extra: 'apron',
    }),
    mood: 'neutral',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        'Sit. Not there, he cries when a deploy fails. There.',
        'Umeko. The cat is Series B. Do not touch the cat.',
      ],
      again: [
        'You again. The salmon remembers you.',
        'Wash your hands. I saw what you were holding.',
      ],
      topics: [
        topic(
          'robot',
          [
            'A man wants to sell me a robot that cuts fish. It cut the counter. What do I tell him?',
          ],
          [
            reply(
              'Hire the robot.',
              ['It can start with the dishes. Everybody starts there.'],
              'robot',
            ),
            reply('Show him the knife.', ['...I did. He sells to somebody else now.'], 'knife'),
          ],
        ),
        topic('name', [
          'Raw Data. My nephew chose it. He said it would bring in engineers. Look around. I owe him.',
        ]),
        topic('rice', [
          'Everybody asks about the fish. Nobody asks about the rice. The rice took me nine years.',
        ]),
        topic('soy', ["Fish side down in the soy, never the rice. You're not putting out a fire."]),
        topic('cat', [
          'The cat waves people in. Conversion is up eleven percent. I pay her in batteries.',
        ]),
        topic('boat', [
          'The boat is for two people. I have only ever sold it to one. I never say anything.',
        ]),
        topic('late', ['After midnight nobody pitches. They just eat. That is when I like them.']),
      ],
      bye: ['Go. Eat it before it gets warm.', 'Good night. Or morning. Up to you.'],
      bumped: ['Knife! KNIFE! I am holding a KNIFE!'],
      punched: ['I have a very SHARP opinion about that!', 'No wasabi for you! EVER!'],
      missed: ['You move like FROZEN fish!'],
      hitByCar: ['I have RICE on! RICE does not WAIT!'],
      hitByBike: ['Look where you ROLL!'],
      grudge: ['For you there is the tray by the door. It says yesterday on it.'],
      drunk: ['Tea first. Then we talk about uni.'],
      night: ['Best hour. The fish is awake, the investors are not.'],
      fog: ['Fog is good for fish. Bad for scooters. I sell fish.'],
    },
  },
  {
    id: 'ticketAgent',
    name: 'Marguerite',
    role: 'Karl Air, tickets',
    colour: '#a8c8f0',
    look: dressed({
      skin: '#d9a27c',
      build: 0.46,
      height: 0.6,
      hair: 'bun',
      hairColour: '#b5652f',
      eyeColour: '#3f7fae',
      browWeight: 0.5,
      mouth: 'grin',
      top: 'jacket',
      topColour: '#2f5f9c',
      bottom: 'trousers',
      bottomColour: '#26324a',
      shoeColour: '#1f2128',
      hat: 'none',
      hatColour: '#e9b23c',
      extra: 'lanyard',
    }),
    mood: 'happy',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        'Welcome to Karl Air! Where would you like to be delayed to today?',
        "I'm Marguerite. I've been smiling since four this morning. It's structural now.",
      ],
      again: [
        'Welcome back to Karl Air! Still here! Us too!',
        "You've returned! Most of our flights can't say that!",
      ],
      topics: [
        topic(
          'seat',
          ['Window or aisle?'],
          [
            reply('Window.', [
              'Lovely. There will be a view of the fog. We are including it at no charge.',
            ]),
            reply('Aisle.', ["Lovely. You'll see everybody's elbows. It's very human, the aisle."]),
          ],
        ),
        topic('fog', [
          "We named the airline after him so that he would like us. It has not worked. He's very principled.",
        ]),
        topic('bags', [
          'One gentleman checked a door. Just a door. He was so happy when it arrived. I think of him when it is hard.',
        ]),
        topic('la', ["Los Angeles is an hour's flight or a personality change. We sell both."]),
        topic('hug', [
          "People hug at the kerb like it's the end of the world, and then they come in here and argue about a kilo.",
        ]),
        topic('home', [
          'Do I travel? I have been to every city we fly to, for forty minutes, without leaving the plane.',
        ]),
      ],
      bye: ['Thank you for choosing not to have a choice!', 'Have a pleasant attempt!'],
      bumped: ['Please remain behind the rope!'],
      punched: ["That's an EXCESS BAGGAGE fee!"],
      missed: ['The runway is OUTSIDE!'],
      hitByCar: ['I have been UPGRADED! To the FLOOR!'],
      hitByBike: ['Is that a CARRY-ON?'],
      grudge: [
        "I've seated you in the middle. Between two men called Gary. They're both nice. They both tell it.",
      ],
      drunk: ["You're not drunk, you're pre-boarding. Have a pretzel."],
      night: ['The night flights are quiet. Everybody is going to be somebody else by morning.'],
      fog: ['We are experiencing Karl.'],
    },
  },
  {
    id: 'securityOfficer',
    name: 'Bram',
    role: 'Security. Has seen your drawer at home',
    colour: '#c0c8d8',
    look: dressed({
      skin: '#855334',
      build: 0.9,
      height: 0.8,
      jaw: 0.9,
      headSize: 0.45,
      hair: 'buzz',
      hairColour: '#1f1a1b',
      facialHair: 'moustache',
      eyeColour: '#4a2f1e',
      browWeight: 0.9,
      browAngle: 0.7,
      mouth: 'neutral',
      top: 'long-sleeve',
      topColour: '#2b3f66',
      bottom: 'trousers',
      bottomColour: '#1c2333',
      shoeColour: '#15171c',
      hat: 'cap',
      hatColour: '#1c2742',
      extra: 'lanyard',
    }),
    mood: 'neutral',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        'Laptops out. Shoes on. Shoes were last year.',
        "I'm Bram. I'm not angry, this is my resting posture.",
      ],
      again: ['Laptops out. Still.', 'You again. Is it the same water bottle?'],
      topics: [
        topic(
          'found',
          ['Strangest thing I ever found in a bag. Guess.'],
          [
            reply('A sword?', [
              "Weekly. No. It was forty name badges, all 'Hello, my name is Kevin'. He was Kevin. He was prepared.",
            ]),
            reply('Another bag?', [
              'And in that, another bag. Seven bags. In the last one, a mint. He offered it to me.',
            ]),
          ],
        ),
        topic('water', [
          "I drink all the water people leave. I'm the most hydrated man in the county.",
        ]),
        topic('beep', [
          "It beeps at random. We don't know why. We all pretend it's a system. Don't tell Trevor, he believes in it.",
        ]),
        topic('teddy', [
          'A little girl was scared of the machine, so I put her bear through first. I got him his own tray. He was very brave.',
        ]),
        topic('line', [
          'You can stand behind a line for a whole day and nobody asks you how you are.',
          'So. How are you?',
        ]),
        topic('knit', [
          'I knit. That is why I can tell you, with authority, that those needles are fine and that jumper is not.',
        ]),
      ],
      bye: ['Move along. Nicely, though.', "Don't forget your belt. They always forget the belt."],
      bumped: ['Step BACK. Behind the. Yes. Thank you.'],
      punched: ['That is a SELECTION! You have been selected! By me!'],
      missed: ['This is a ONE-WAY LANE!'],
      hitByCar: ['UNATTENDED! You left that vehicle UNATTENDED! In ME!'],
      hitByBike: ['That does NOT go in a TRAY!'],
      grudge: ["You've been randomly selected. Every time. For ever. It's a coincidence."],
      drunk: ['Any liquids? Over a hundred millilitres? In you?'],
      night: ['Nobody lies at two in the morning. They just hand you the bag.'],
      fog: ["Nothing's flying. Everybody's calm now. It's funny, that."],
    },
  },
  {
    id: 'gateAgent',
    name: 'Cleo',
    role: 'Gate, for as long as there is one',
    colour: '#b0e0d8',
    look: dressed({
      skin: '#472a1d',
      build: 0.36,
      height: 0.74,
      hair: 'bob',
      hairColour: '#3a2430',
      eyeShape: 'almond',
      eyeColour: '#7a5230',
      browWeight: 0.55,
      mouth: 'smile',
      top: 'jacket',
      topColour: '#2f7f86',
      bottom: 'trousers',
      bottomColour: '#20333f',
      shoeColour: '#e8e2d6',
      hatColour: '#d9573b',
      eyewear: 'none',
      extra: 'lanyard',
    }),
    mood: 'neutral',
    haunt: { kind: 'staged' },
    serves: true,
    voice: {
      first: [
        "We'll be boarding shortly. 'Shortly' is a feeling.",
        "Cleo. If I pick up the microphone, don't stand up. Everyone stands up.",
      ],
      again: [
        'Still shortly.',
        'Good news. We have found the plane. Now we are looking for the sky.',
      ],
      topics: [
        topic(
          'group',
          ['What boarding group are you?'],
          [
            reply('Nine?', ["There are eight. I'm so sorry. I'm sure there'll be something."]),
            reply('One.', [
              "Everybody's one. I had two hundred ones this morning. I boarded them by star sign.",
            ]),
          ],
        ),
        topic('delay', [
          'The delay is due to a delay. I read what they send me, and I have a degree in literature.',
        ]),
        topic('sleep', ["That man's been asleep since Tuesday. We moved the gate around him."]),
        topic('hello', [
          "The arrivals door is my favourite. Grown men with balloons. Go and stand there if you're ever low.",
        ]),
        topic('pilot', [
          "The captain's looked out of the window. That's step one. It was also step last.",
        ]),
        topic('window', [
          'He comes right up to the glass, the fog. Like he wants to know where we were going.',
        ]),
      ],
      bye: ['Please remain seated until you give up.', "Go home, love. It'll all still be there."],
      bumped: ['Zone ONE only, please!'],
      punched: ['You are NOT boarding! I am DECIDING that!'],
      missed: ['The aircraft is the OTHER one!'],
      hitByCar: ['Final call! That was nearly my FINAL CALL!'],
      hitByBike: ['Overhead LOCKER! Put it in the OVERHEAD LOCKER!'],
      grudge: ["I've moved your flight. Not cancelled. Moved. Emotionally."],
      drunk: ["You're cleared for the bench. Only the bench."],
      night: ['Everything at this gate is asleep but me and the pretzel machine.'],
      fog: ["He's cancelled everything. Everyone was cross, and then they started sharing crisps."],
    },
  },
] satisfies Person[]);
