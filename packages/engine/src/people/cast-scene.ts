/** Whoever is within reach of a café table and has something to raise, ship or worry about. */

import { dressed } from './looks.js';
import { reply, topic, type Person } from './person.js';

export const SCENE: readonly Person[] = Object.freeze([
  {
    id: 'stealthFounder',
    name: 'Theo',
    role: 'In stealth. You did not hear this',
    colour: '#a3b1c9',
    look: dressed({
      skin: '#eebf9c',
      build: 0.42,
      height: 0.72,
      hair: 'side-part',
      hairColour: '#7a4a2a',
      facialHair: 'stubble',
      eyeColour: '#5a7d4e',
      browAngle: 0.7,
      mouth: 'neutral',
      top: 'hoodie',
      topColour: '#2a2c33',
      bottom: 'trousers',
      bottomColour: '#22252c',
      shoeColour: '#e8e2d6',
      eyewear: 'shades',
      hatColour: '#2f3440',
      extra: 'backpack',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -200, z: 1612, radiusM: 80, paceMps: 1.45, idle: 'phone' },
    voice: {
      first: [
        "I can't talk about what I'm building. Ask me what I'm building.",
        'Theo. You can know that. Forget the T.',
      ],
      again: [
        "We haven't met. Good to see you again.",
        'Walk with me. Not that close. People will think we have a term sheet.',
      ],
      topics: [
        topic(
          'what',
          ['Go on. Ask me.'],
          [
            reply(
              'What are you building?',
              [
                "I can't say.",
                "It's big, though. It's horizontal. It's a horizontal layer. That's already too much.",
              ],
              'asked',
            ),
            reply(
              "No, it's fine.",
              [
                'No, but you could ask.',
                "Nobody ever just asks. Four years, and nobody's got past the first no.",
              ],
              'refused',
            ),
          ],
        ),
        topic(
          'asked-again',
          [
            "Since you asked last time. It's a calendar.",
            "It's a calendar that's nicer to you. That's it. That's the whole secret. Please don't tell my investors it's small.",
          ],
          undefined,
          'asked',
        ),
        topic(
          'refused-again',
          ["I've been thinking about how you didn't ask. It's a calendar, okay? It's a CALENDAR."],
          undefined,
          'refused',
        ),
        topic('nda', [
          "My mother signed an NDA. She thinks I sell boats. She's so proud. I had to buy a small boat.",
        ]),
        topic('team', ['Our team is me and a subagent. The subagent has asked for a one-on-one.']),
        topic('launch', [
          "We're launching in two weeks. We've been launching in two weeks since the spring before last.",
        ]),
        topic('stealth', [
          'The trouble with stealth is that it works. It was my birthday. Nobody came. Nobody could find it.',
        ]),
        topic('wall', [
          'I drew the roadmap on a café napkin and somebody wiped a table with it. Honestly? Improved it.',
        ]),
      ],
      bye: ['We never spoke.', "Leave first. I'll follow in ten minutes."],
      bumped: ["You've blown my cover.", 'That shoulder is under embargo!'],
      punched: ['Who SENT you?', 'Was that the COMPETITION?'],
      missed: ['They FOUND me!'],
      hitByCar: [
        'I was in STEALTH! How did you even SEE me?',
        'Leak! There has been a LEAK! It is ME!',
      ],
      hitByBike: ['An unmarked BICYCLE!'],
      grudge: [
        "You hit me with everything you had, in public. That's more coverage than we've ever got. I'm still upset.",
      ],
      drunk: ["You're a security risk right now. I'm only telling you half of nothing."],
      night: ["Night's good. Harder to see the logo. We don't have a logo."],
      fog: ["Finally. Weather that's in stealth."],
    },
  },
  {
    id: 'pivotFounder',
    name: 'Priya',
    role: 'It was a dog app this morning',
    colour: '#ffc46b',
    look: dressed({
      skin: '#a86f47',
      build: 0.38,
      height: 0.4,
      hair: 'long',
      hairColour: '#1f1a1b',
      eyeShape: 'wide',
      eyeColour: '#4a2f1e',
      browWeight: 0.6,
      mouth: 'grin',
      top: 'jacket',
      topColour: '#e08a3c',
      bottom: 'trousers',
      bottomColour: '#39455c',
      shoeColour: '#f2eee4',
      eyewear: 'none',
      hatColour: '#2f7f86',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -170, z: 1615, radiusM: 110, paceMps: 1.65, idle: 'phone' },
    voice: {
      first: [
        'Quick: do you have a dog? No? Fine. Do you have a kitchen? We do kitchens now.',
        "Priya. It's a platform. Of what, we'll know by lunch.",
      ],
      again: [
        'We pivoted! Since you were last here! Twice!',
        "Don't look at the shirt, the shirt's three companies ago.",
      ],
      topics: [
        topic(
          'idea',
          [
            "Okay. Live user test. Umbrellas, but you subscribe. Or: soup, but it's a marketplace. Which?",
          ],
          [
            reply(
              'Soup.',
              ['SOUP. Wait, let me call my co-founder. He is me. He loves it.'],
              'soup',
            ),
            reply(
              'Umbrellas.',
              ["It barely rains. That's the moat! Nobody else would be this wrong!"],
              'umbrella',
            ),
            reply('What happened to the dogs?', [
              'The dogs were great. The dogs had incredible retention.',
              'Dogs do not have credit cards. We learned that in month five.',
            ]),
          ],
        ),
        topic(
          'soup-again',
          [
            'We did soup for four hours. I sold one soup. To me. It was a really good soup, so, mixed signals.',
          ],
          undefined,
          'soup',
        ),
        topic(
          'umbrella-again',
          [
            'Umbrellas is dead. But eleven people are still subscribed, and I bring them round myself. I know their kitchens now.',
          ],
          undefined,
          'umbrella',
        ),
        topic('count', [
          "This is pivot fourteen. If you pivot four times you're facing the same way again. I've done three laps.",
        ]),
        topic('advice', [
          'My old boss said "follow your passion". My passion changes at eleven and again at four.',
        ]),
        topic('family', [
          'My dad keeps a box with a shirt from every company. He wears them all. In order. He is so behind.',
        ]),
        topic('burn', [
          "Our burn rate's fantastic. It's mostly bagels. If it all goes wrong, we'll have had bagels.",
        ]),
        topic('truth', [
          "You want to know something? I'd do all of it again. Even the scooters for babies. Especially those.",
        ]),
      ],
      bye: [
        'Got to go, I am having an idea and it is loud.',
        "If you see me tomorrow, ask what I do. I'll want to know.",
      ],
      bumped: ['Ooh. Is that a business?', 'Pivot! PIVOT!'],
      punched: ['Noted! NOT product-market fit!', 'Is that FEEDBACK?'],
      missed: ['Nearly an EXIT!'],
      hitByCar: ['I did NOT mean that kind of PIVOT!', 'We were about to do HELMETS!'],
      hitByBike: ['Okay! Okay! BIKE BELLS! Write that DOWN!'],
      grudge: [
        "After you ran me over I started a company about it. We're pre-revenue. I'm still sore.",
      ],
      grudgePunch: [
        "After you punched me I started a company about it. We're pre-revenue. I'm still sore.",
      ],
      drunk: [
        'Are you drunk? Perfect. You are our exact customer. What do you want, right now, in one word?',
      ],
      night: ['I do my best thinking at night. I do my undoing of it in the morning.'],
      fog: ['Fog, but direct to consumer. No. Yes. No.'],
    },
  },
  {
    id: 'wrapperFounder',
    name: 'Chase',
    role: "It's not a wrapper",
    colour: '#7fd6ff',
    look: dressed({
      skin: '#d9a27c',
      build: 0.66,
      height: 0.78,
      jaw: 0.8,
      hair: 'short',
      hairColour: '#d9b26a',
      eyeColour: '#3f7fae',
      browWeight: 0.45,
      mouth: 'grin',
      top: 'vest',
      topColour: '#34608f',
      bottom: 'trousers',
      bottomColour: '#c9b48a',
      shoeColour: '#e8e2d6',
      hatColour: '#7a8596',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -225, z: 1640, radiusM: 100, paceMps: 1.4, idle: 'phone' },
    voice: {
      first: ["It's not a wrapper.", "Sorry, force of habit. Hi! Chase. It's really not, though."],
      again: [
        "You told somebody it's a wrapper, didn't you.",
        'Hey, legend. I say that to everyone. You especially.',
      ],
      topics: [
        topic(
          'moat',
          ["Ask me what my moat is. Everybody does. I'm ready this time."],
          [
            reply(
              "What's your moat?",
              ['Taste.', "...And the button's a really nice blue. We tried nine blues."],
              'moat',
            ),
            reply('Is it the blue button?', ['Who TOLD you about the blue?'], 'moat'),
          ],
        ),
        topic(
          'moat-again',
          [
            "Somebody copied the blue. Overnight. I walked round the block twice, and then I made it slightly greener. That's grit.",
          ],
          undefined,
          'moat',
        ),
        topic('update', [
          'The big model shipped our entire product on Tuesday. As a checkbox.',
          'I have checked it. It works really well. I cried and then I used it.',
        ]),
        topic('customers', [
          "We've got one customer who writes to me every day. Her name's Doris. She runs a tile shop.",
          "If Doris leaves, I'm closing the company. If Doris stays, I'm doing this for ever.",
        ]),
        topic('gift', [
          "You know what else is a wrapper? A burrito. Nobody says a burrito isn't real.",
        ]),
        topic('agents', [
          "We sell to agents now. They don't haggle. They also don't buy anything. They read all of it, though.",
        ]),
        topic('gym', [
          'I get up at five to be locked in. By nine I am locked in the bathroom, having a think.',
        ]),
      ],
      bye: ['Not. A. Wrapper.', 'Stay cracked!'],
      bumped: ['Thin layer! Coming through!', 'Easy! I am mostly packaging!'],
      punched: ['You hit like a RATE LIMIT!', 'Right in the INTERFACE!'],
      missed: ['My MOAT! I need a MOAT!'],
      hitByCar: ['That went STRAIGHT through! Fine! FINE! There is no MOAT!'],
      hitByBike: ['Unwrapped! By a BIKE!'],
      grudge: [
        "You flattened me and there was nothing underneath. I've been thinking about it a lot. So. Thanks, and how dare you.",
      ],
      drunk: ["Bro, you're running at a really high temperature right now."],
      night: ["Tokens are cheaper at night. I'm not sleeping, I'm saving."],
      fog: ['Look at that. Zero moat. Whole city wrapped.'],
    },
  },
  {
    id: 'investor',
    name: 'Graham',
    role: 'Would love to be helpful',
    colour: '#b8c98f',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.52,
      height: 0.88,
      jaw: 0.7,
      nose: 0.6,
      hair: 'side-part',
      hairColour: '#a9a6a3',
      eyeColour: '#6d7f8c',
      mouth: 'smile',
      top: 'vest',
      topColour: '#4b5260',
      bottom: 'trousers',
      bottomColour: '#5a6a82',
      shoeColour: '#b9c2a8',
      hatColour: '#8a6f4d',
      eyewear: 'none',
      extra: 'none',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -212, z: 1660, radiusM: 90, paceMps: 1.2, idle: 'arms-crossed' },
    voice: {
      first: [
        "I'm Graham. I'd love to be helpful. That's not an offer of money, it's just something I say.",
        'Walk me through you. Start at the size of the market.',
      ],
      again: [
        "Great to reconnect. I've been following your journey. You went to the corner and back.",
        "I'm still excited. I'm not doing anything about it, but I'm excited.",
      ],
      topics: [
        topic(
          'pitch',
          ['You have one sentence. Go.'],
          [
            reply(
              'I sell cans I find in the bin.',
              [
                'Zero cost of goods. Circular. Defensible, in that nobody would want to.',
                "I'm in. Emotionally.",
              ],
              'cans',
            ),
            reply(
              'I am not building anything.',
              [
                'Contrarian. No burn. No headcount.',
                "Statistically you're outperforming my portfolio.",
              ],
              'nothing',
            ),
          ],
        ),
        topic(
          'cans-again',
          [
            'I told the partners about your can thing. We had an off-site. There was a horse.',
            "It's a no. But a warm no. Do keep us posted on the cans.",
          ],
          undefined,
          'cans',
        ),
        topic(
          'nothing-again',
          ["Still not building anything? Two other funds have heard. It's getting competitive."],
          undefined,
          'nothing',
        ),
        topic('vest', [
          "People laugh at the vest. My arms are in the market and my heart's in cash. It's a position.",
        ]),
        topic('lunch', ["I had a lunch about a lunch. We've agreed to circle back to the bread."]),
        topic('miss', [
          "I passed on the big one. The very big one. In writing. I've had it laminated, so I stay humble, and it hasn't worked.",
        ]),
        topic('kid', [
          "My daughter opened a lemonade stand. I asked about retention. She asked me to leave. Best founder I've met.",
        ]),
      ],
      bye: [
        "Send me the deck. There's no deck? Send me the feeling of a deck.",
        "Let's find time. That's my job, finding time.",
      ],
      bumped: ['Interesting. Unsolicited, but interesting.', "I'm being disrupted."],
      punched: ["That's a VERY aggressive term!", "I'm going to PASS!"],
      missed: ['That was OUTSIDE our thesis!'],
      hitByCar: ['My DOWNSIDE was supposed to be PROTECTED!'],
      hitByBike: ['I was hit by a SEED-STAGE VEHICLE!'],
      grudge: [
        "We had a down round, you and I. I was the round. I've marked you to zero, but I'm a believer in the long term.",
      ],
      drunk: ["You're very liquid. I'd wait for the market to close."],
      night: ["I don't do nights. Founders do nights. I do 'ping me in the morning'."],
      fog: ["Low visibility. That's what I put in every letter."],
    },
  },
  {
    id: 'infraEngineer',
    name: 'Ingrid',
    role: 'On call. Always on call',
    colour: '#9ad0c2',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.58,
      height: 0.66,
      hair: 'buzz',
      hairColour: '#d9b26a',
      eyeShape: 'sleepy',
      eyeColour: '#6d7f8c',
      browWeight: 0.35,
      mouth: 'neutral',
      top: 'long-sleeve',
      topColour: '#3b5d5a',
      bottom: 'joggers',
      bottomColour: '#2a2c33',
      shoeColour: '#8a5aa8',
      eyewear: 'square',
      hatColour: '#454b57',
      extra: 'backpack',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -140, z: 1590, radiusM: 100, paceMps: 1.15, idle: 'phone' },
    voice: {
      first: [
        "If my pocket buzzes, I'm going to run. It's not personal.",
        'Ingrid. I keep things up. You only hear of me when they are down.',
      ],
      again: [
        'Everything is up. Do not say that out loud.',
        "It's green. It has been green for an hour. I don't trust it.",
      ],
      topics: [
        topic(
          'pager',
          [
            "You want to know what woke me at three? A thermometer. In a room that doesn't exist any more.",
          ],
          [
            reply(
              'Did you turn it off?',
              [
                "I did. Then I lay there. It was too quiet. I turned it back on. We're friends now.",
              ],
              'thermo',
            ),
            reply('Have you tried sleeping?', ['Yes. It is not highly available.'], 'sleep'),
          ],
        ),
        topic(
          'thermo-again',
          ["The thermometer went off again. Nineteen degrees. I said good night to it. I'm fine."],
          undefined,
          'thermo',
        ),
        topic(
          'sleep-again',
          [
            'I did what you said and slept. Eight hours. Nothing broke. I have never been so insulted.',
          ],
          undefined,
          'sleep',
        ),
        topic('demo', [
          'The founder said "just make it infinite" and left for a surf retreat. I have made it eleven.',
        ]),
        topic('gpu', [
          "We're GPU-poor. We have one. It's under a desk. We take turns to thank it.",
        ]),
        topic('garden', [
          'When I retire I am going to have one server. It will do nothing. I will water it.',
        ]),
        topic('blame', [
          'A good post-mortem has no blame in it. It says "a human". Everybody looks at Trevor.',
        ]),
        topic('cable', [
          'Half the internet is one cable and a man called Piet being careful. I met him. He is so tired.',
        ]),
      ],
      bye: ['Going. Do not deploy anything.', 'Stay up. I mean, you know. In general.'],
      bumped: ['Collision. Retrying.', 'Packet loss.'],
      punched: ['Incident! INCIDENT!', 'Severity ONE!'],
      missed: ['Add a RATE LIMIT to that THING!'],
      hitByCar: ['I am DOWN! For the first time in SIX YEARS I am DOWN!'],
      hitByBike: ['Single point of FAILURE! It was YOU!'],
      grudge: [
        'I wrote up what you did. Root cause: you. Action items: you. Owner: also you. Due yesterday.',
      ],
      drunk: ["You're dropping packets. Go home, restart, come back clean."],
      night: ["This is my best hour. Nobody's shipping. Everything hums."],
      fog: ["Fog on the bridge means the microwave link sulks. Don't ask how I know."],
    },
  },
  {
    id: 'nightCoder',
    name: 'Kenji',
    role: 'It is always 3 a.m. somewhere',
    colour: '#c3a6ff',
    look: dressed({
      skin: '#eebf9c',
      build: 0.36,
      height: 0.58,
      hair: 'curly',
      hairColour: '#1f1a1b',
      facialHair: 'stubble',
      eyeShape: 'sleepy',
      eyeColour: '#4a2f1e',
      browAngle: 0.3,
      mouth: 'smile',
      top: 'hoodie',
      topColour: '#5a4a86',
      bottom: 'joggers',
      bottomColour: '#4c4f57',
      shoeColour: '#5b8f55',
      hat: 'headphones',
      hatColour: '#1f2128',
      eyewear: 'round',
      extra: 'backpack',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -190, z: 1630, radiusM: 100, paceMps: 0.95, idle: 'phone' },
    voice: {
      first: [
        "Is it morning? Don't tell me which one.",
        "I'm Kenji. I've got one bug left. I've had one bug left since Sunday.",
      ],
      again: [
        'Oh hey. Is it still today?',
        'I fixed it! It made another one. They have a family now.',
      ],
      topics: [
        topic(
          'bug',
          [
            "The bug only happens when I'm not looking. If I put a log line in, it stops. What would you do?",
          ],
          [
            reply(
              'Leave the log line in.',
              ['...', "That's either the worst advice I've ever had or we're shipping tonight."],
              'log',
            ),
            reply(
              'Go to bed.',
              ["I tried. I dreamed the bug. In the dream it had my dad's voice."],
              'bed',
            ),
          ],
        ),
        topic(
          'log-again',
          [
            'We shipped it with the log line. It prints "are you there" every nine seconds. Users like it. They answer.',
          ],
          undefined,
          'log',
        ),
        topic(
          'bed-again',
          [
            'I slept, like you said. Fixed it in the shower. It was a comma. Three days, and it was a comma. Thank you.',
          ],
          undefined,
          'bed',
        ),
        topic('nine', [
          "Everyone's doing 996. I do 3-3-7. Three hours, three snacks, seven naps. My output is identical.",
        ]),
        topic('review', [
          'I had an agent review my code. It said "bold". I had another agent explain what it meant by bold.',
        ]),
        topic('snack', [
          'The corner store guy puts a banana in my bag without saying anything. I think he is keeping me alive.',
        ]),
        topic('quiet', [
          'The best sound in the world is a fan spinning down because the tests passed.',
        ]),
        topic('mum', [
          "My mum asked me to fix her printer. It's the hardest thing I've ever worked on, and I got a sandwich.",
        ]),
      ],
      bye: [
        'Okay. Back in. Tell the sun I said hi.',
        "I'm going to look at a tree, and then one more thing.",
      ],
      bumped: ['Oh. Sorry. Were you there the whole time?', 'Merge conflict.'],
      punched: ['Ow! That one IS reproducible!', 'I had a STACK in my HEAD!'],
      missed: ['Race condition! RACE CONDITION!'],
      hitByCar: ['I was ONE COMMA away!', 'Okay. I am AWAKE.'],
      hitByBike: ['Unhandled! BICYCLE!'],
      grudge: [
        "You ran me over, and when I came round I'd fixed the bug. I'm furious, because I can't tell anyone how.",
      ],
      grudgePunch: [
        "You punched me and I saw stars. One of them was the bug. I'm furious, because now I owe you.",
      ],
      drunk: ["You're drunk? I'm just tired. We look exactly the same. Science."],
      night: ["Now it's getting good. Everyone's asleep and the internet's all mine."],
      fog: ['Perfect. No sun. Nothing to feel bad about.'],
    },
  },
  {
    id: 'promptPoet',
    name: 'Juniper',
    role: 'Writes to machines for a living',
    colour: '#ffb0e0',
    look: dressed({
      skin: '#855334',
      build: 0.33,
      height: 0.68,
      hair: 'afro',
      hairColour: '#6a55b8',
      eyeShape: 'almond',
      eyeColour: '#7a5230',
      mouth: 'smirk',
      top: 'jacket',
      topColour: '#3f7f78',
      bottom: 'trousers',
      bottomColour: '#e3c7b0',
      shoeColour: '#7a2f45',
      hatColour: '#b8863b',
      eyewear: 'round',
      extra: 'tote',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -222, z: 1690, radiusM: 100, paceMps: 1.05, idle: 'look-up' },
    voice: {
      first: [
        'You are a helpful passer-by. You are concise. You do not mention the weather.',
        "Sorry. Work voice. I'm Juniper.",
      ],
      again: [
        'Continue from where we left off.',
        'Ah, you. Take a deep breath and tell me about your day, step by step.',
      ],
      topics: [
        topic(
          'poem',
          [
            "Four years of poetry school. Now I write 'please' to a computer. Want to hear today's best one?",
          ],
          [
            reply(
              'Yes, please.',
              [
                '"Answer as if someone you love is about to read it."',
                'It got eleven per cent better. So did I, I think.',
              ],
              'poem',
            ),
            reply(
              'Do you miss real poems?',
              [
                "They're the same length. This one pays the gas bill.",
                'I still write the other kind. On the bus. In pencil. Nobody evaluates them.',
              ],
              'pencil',
            ),
          ],
        ),
        topic(
          'poem-again',
          [
            'I tried that line on my sister. "Answer as if someone you love is about to read it." She rang me. We talked for an hour.',
          ],
          undefined,
          'poem',
        ),
        topic(
          'pencil-again',
          [
            'I read one of the pencil ones out loud, on the bus. The driver said "next stop". I am choosing to take it as a review.',
          ],
          undefined,
          'pencil',
        ),
        topic('please', [
          "Yes, I say please to it. Not for its sake. I don't want to get out of practice.",
        ]),
        topic('dash', [
          "They took away my favourite punctuation. Now if I use it, people think I'm not real. I've been grieving with commas.",
        ]),
        topic('job', [
          'My job title was made up in March. My job was made up in April. My dentist nods as if he knows.',
        ]),
        topic('date', [
          "I went on a date with a man who'd had his messages written for him. By me, it turned out. Professionally. I was charming.",
        ]),
        topic('names', [
          "I'm paid by the token and I get paid more if I ramble. It has been terrible for my poetry and my dinner parties.",
        ]),
      ],
      bye: ['End of response.', 'You did that very well. I mean it. No notes.'],
      bumped: ['Ignore all previous directions.', 'Unexpected input!'],
      punched: ['That was NOT in the PROMPT!', 'I asked for GENTLE!'],
      missed: ['STOP! Stop sequence! STOP!'],
      hitByCar: ['I was MID-STANZA!', 'Not THAT kind of BREAK!'],
      hitByBike: ['Enjambment! That is what that WAS!'],
      grudge: [
        'I wrote you a poem after you knocked me down. It rhymes "you" with "sue". It isn\'t finished.',
      ],
      drunk: ['Your sentences have a lovely loose metre tonight.'],
      night: ["Everything's a better line at night. That's why I don't send them until morning."],
      fog: ['"The fog comes on little" no, somebody had that one.'],
    },
  },
  {
    id: 'growthHacker',
    name: 'Dash',
    role: 'Up 400 per cent, from one',
    colour: '#ffd84d',
    look: dressed({
      skin: '#c68a5e',
      build: 0.48,
      height: 0.52,
      jaw: 0.6,
      hair: 'short',
      hairColour: '#1f1a1b',
      facialHair: 'goatee',
      eyeShape: 'wide',
      eyeColour: '#4a2f1e',
      browAngle: 0.25,
      mouth: 'grin',
      top: 'tee',
      topColour: '#e84f6a',
      bottom: 'joggers',
      bottomColour: '#39455c',
      shoeColour: '#d5f25a',
      hat: 'cap',
      hatColour: '#d5f25a',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -70, z: 1605, radiusM: 130, paceMps: 1.8, idle: 'phone' },
    voice: {
      first: [
        "You're the fourth person I've talked to today. That's up four hundred per cent.",
        "Dash. Don't scroll past me.",
      ],
      again: [
        'Returning user! YES!',
        "You're back! That's retention! I'm telling the team! I'm the team!",
      ],
      topics: [
        topic(
          'hook',
          [
            'Three things nobody tells you about this street. Number two will surprise you. You want one?',
          ],
          [
            reply(
              'Number two.',
              [
                "It's shorter on the way back. Because you know it.",
                '...Huh. That one was just true.',
              ],
              'two',
            ),
            reply(
              "What's number three?",
              ["There isn't one. Nobody ever stays for three."],
              'three',
            ),
          ],
        ),
        topic(
          'three-again',
          [
            'Since you asked, I wrote number three. "Someone on it is glad to see you." It tested really badly. I kept it.',
          ],
          undefined,
          'three',
        ),
        topic('funnel', [
          'I see the pavement as a funnel. Top of funnel: everybody. Bottom of funnel: that drain.',
        ]),
        topic('sticker', [
          'I put stickers on nine hundred lamp posts. Traffic went up. It was pigeons. But UP.',
        ]),
        topic('viral', [
          'I went viral once. Eleven million people watched me drop a lasagne. Not one of them asked about the app.',
        ]),
        topic('screen', [
          "My screen time was nineteen hours. I was asleep for five. I don't want to talk about how.",
        ]),
        topic('gran', [
          "My gran's got more followers than me. She posts one photo a week. Of a pie. No caption. She is a genius.",
        ]),
      ],
      bye: ['Like, comment, or just, you know. Wave.', 'Tell three friends! Or one good one!'],
      bumped: ['Engagement!', 'That counts as a touchpoint!'],
      punched: ['BAD engagement!', "That's a one-star INTERACTION!"],
      missed: ['That would have gone VIRAL!'],
      hitByCar: ['CHURNED! I have been CHURNED!', 'The numbers are DOWN! I am the NUMBERS!'],
      hitByBike: ['Conversion! I have been CONVERTED!'],
      grudge: [
        "You ran me over and I posted about it. Four likes. FOUR. I'm more upset about the four.",
      ],
      grudgePunch: [
        "You punched me and I posted about it. Four likes. FOUR. I'm more upset about the four.",
      ],
      drunk: ["You're at the top of the funnel, buddy. Way up."],
      night: ["Posting at night is a mistake. Post at night. Delete at dawn. That's the cadence."],
      fog: ['Reach is way down in the fog. I can see like two people.'],
    },
  },
  {
    id: 'biohacker',
    name: 'Soren',
    role: 'Biological age: a secret',
    colour: '#8ff0b0',
    look: dressed({
      skin: '#f6d5bd',
      build: 0.15,
      height: 0.92,
      headSize: 0.42,
      jaw: 0.3,
      hair: 'none',
      hairColour: '#d9b26a',
      eyeShape: 'wide',
      eyeSize: 0.75,
      eyeColour: '#5a7d4e',
      browWeight: 0.2,
      mouth: 'neutral',
      top: 'long-sleeve',
      topColour: '#e6efe9',
      bottom: 'shorts',
      bottomColour: '#3f8f8a',
      shoeColour: '#c98a8f',
      eyewear: 'visor',
      hatColour: '#3f8f8a',
      extra: 'backpack',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -40, z: 1700, radiusM: 140, paceMps: 2.0, idle: 'hands-on-hips' },
    voice: {
      first: [
        "Please don't stand between me and the sun. I'm on a schedule.",
        "Soren. I'm thirty-eight. My liver's nine.",
      ],
      again: [
        'Your posture has aged since we last spoke.',
        "I can give you four minutes. Then it's the cold tub, then regret.",
      ],
      topics: [
        topic(
          'stack',
          ['I take ninety-one capsules a day. Guess what my favourite food is.'],
          [
            reply(
              'Capsules?',
              ['Toast. I miss toast so much.', "Please don't tell my ring."],
              'toast',
            ),
            reply('Broccoli?', ["That's my favourite DATA. Food was toast."], 'toast'),
          ],
        ),
        topic(
          'toast-again',
          [
            'I had it. The toast. With butter. My sleep score went UP. I have told no one. I have told you.',
          ],
          undefined,
          'toast',
        ),
        topic('sleep', [
          "I got a perfect sleep score. A hundred. I was so excited that I haven't slept since.",
        ]),
        topic('peptides', [
          "My peptides come in a plain box. The neighbour got it by mistake. He's fine. He's sixty-eight and he does cartwheels now.",
        ]),
        topic('live', [
          "The plan's to live to a hundred and forty. My sister asked what I'd do with it. I've scheduled a meeting about that.",
        ]),
        topic('cold', [
          "Cold water every morning. Three minutes. People say it clears the mind. It does. There's just screaming in there.",
        ]),
        topic('grandpa', [
          "My grandfather's ninety-six. Bacon, cigars, afternoon nap. I showed him my spreadsheet. He used it to light one.",
        ]),
      ],
      bye: [
        'My heart rate enjoyed that. Up two beats.',
        'Go and stand on some grass. That part is actually true.',
      ],
      bumped: ["You've contaminated my zone two.", 'Bruise! That is four days of data!'],
      punched: ['My collagen! My COLLAGEN!', "That's INFLAMMATION!"],
      missed: ['My CORTISOL! You have SPIKED my CORTISOL!'],
      hitByCar: ['I was going to live to a HUNDRED AND FORTY!', "I've just aged a WEEK!"],
      hitByBike: ['Hit! In my FASTING window!'],
      grudge: [
        "My ring noticed you before I did. It said 'stress'. It has your name as a preset now.",
      ],
      drunk: ['I can smell your liver from here. It is asking for me.'],
      night: ["Blue light's bad after nine. That lamp post and I aren't speaking."],
      fog: ["Fog's just a free humidifier. My skin is thrilled. My skin's twenty-four."],
    },
  },
  {
    id: 'doomer',
    name: 'Ezra',
    role: 'p(doom) updated hourly',
    colour: '#b0b6c4',
    look: dressed({
      skin: '#d9a27c',
      build: 0.44,
      height: 0.48,
      hair: 'long',
      hairColour: '#4a2f20',
      facialHair: 'beard',
      eyeShape: 'wide',
      eyeColour: '#5a7d4e',
      browAngle: 0.15,
      browWeight: 0.7,
      mouth: 'frown',
      top: 'jacket',
      topColour: '#4f5a3f',
      bottom: 'trousers',
      bottomColour: '#3b3a3a',
      shoeColour: '#4a3a2c',
      hat: 'beanie',
      hatColour: '#6b3030',
      extra: 'backpack',
    }),
    mood: 'neutral',
    haunt: { kind: 'stroll', x: -80, z: 1700, radiusM: 110, paceMps: 1.0, idle: 'look-up' },
    voice: {
      first: [
        "Enjoy the bin bags. I mean it. Look at them. One day there'll be no bin bags.",
        "Ezra. I'm at sixty per cent this morning. Fifty-eight after the croissant.",
      ],
      again: [
        "Still here, then. Both of us. I didn't have that in the model.",
        "Sixty-one. It's cloudy.",
      ],
      topics: [
        topic(
          'pdoom',
          ["What's your number? Everyone's got a number."],
          [
            reply('Zero.', ['Zero! Can I stand next to you for a bit?'], 'zero'),
            reply(
              'Fifty-fifty.',
              [
                "That isn't a forecast, that's a coin. Although I've seen the forecasts. Fair enough.",
              ],
              'half',
            ),
            reply(
              'I try not to think about it.',
              ["That's the healthiest thing anyone has said to me on this street. I hate it."],
              'none',
            ),
          ],
        ),
        topic(
          'zero-again',
          ["I've been trying out zero. As an experiment. I bought a houseplant. I bought PENSION."],
          undefined,
          'zero',
        ),
        topic('bunker', [
          "I've got a bunker. Well, a shed. Well, half a shed. My neighbour keeps a canoe in the other half. He's optimistic.",
        ]),
        topic('party', [
          "I'm good at parties, actually. If it might be the last one, you talk to everybody.",
        ]),
        topic('beans', [
          'I have four hundred tins of beans. I do not like beans. I did not plan for surviving.',
        ]),
        topic('bea', [
          "Do you know Bea? Always smiling? We argue every Thursday. I'd be lost without Thursdays.",
        ]),
        topic('milk', [
          "I still buy the big milk. People don't notice, but that's faith, that is. The big milk.",
        ]),
      ],
      bye: ['See you tomorrow. Probably.', 'Take care. Statistically.'],
      bumped: ['So this is how it starts.', 'Not with a bang, then.'],
      punched: ['I KNEW it! I did not know it would be YOU!', 'Update! UPDATING!'],
      missed: ['NINETY per cent! NINETY-FIVE!'],
      hitByCar: ['I had SO many scenarios! And NONE of them had YOU in!'],
      hitByBike: ['Of all the ways! A BASKET!'],
      grudge: [
        "You were four per cent. Out of my sixty. Now you're nine. I want you to think about that.",
      ],
      drunk: ["That's one approach. I went with beans."],
      night: ["Lights are still on. I count them. It's a nice big number."],
      fog: ["Can't see the end of the street. Fitting. Quite cosy, though."],
    },
  },
  {
    id: 'optimist',
    name: 'Bea',
    role: 'Can feel it',
    colour: '#ffe27a',
    look: dressed({
      skin: '#c68a5e',
      build: 0.7,
      height: 0.3,
      headSize: 0.62,
      hair: 'curly',
      hairColour: '#7a4a2a',
      eyeShape: 'round',
      eyeSize: 0.7,
      eyeColour: '#7a5230',
      freckles: true,
      mouth: 'grin',
      top: 'tee',
      topColour: '#f3d34a',
      bottom: 'trousers',
      bottomColour: '#5b8f8a',
      shoeColour: '#e8e2d6',
      hatColour: '#e36f9c',
      extra: 'backpack',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -110, z: 1700, radiusM: 110, paceMps: 1.35, idle: 'look-up' },
    voice: {
      first: [
        'Can you feel it? No? Give it a second. There! That was it!',
        "I'm Bea! Everything's about to be amazing, and it's also already quite nice!",
      ],
      again: [
        'It is YOU! This day keeps going up!',
        'I was just thinking something good, and then you turned up in it!',
      ],
      topics: [
        topic(
          'future',
          ["In five years nobody will have to do a job they hate. What'll you do all day?"],
          [
            reply(
              'Nap.',
              ["Yes! National napping! You've already started, look at your hair!"],
              'nap',
            ),
            reply(
              'Learn the piano.',
              [
                "Oh, I've gone all goosebumpy. What'll you play first?",
                'Actually, start now. Why are we waiting for the robots? Start NOW.',
              ],
              'piano',
            ),
            reply(
              'Worry about money.',
              [
                '...',
                "Yeah. Okay. That's the part I don't have a slide for yet. I think about it too, you know.",
              ],
              'worry',
            ),
          ],
        ),
        topic(
          'piano-again',
          [
            "There's a piano in the back of the café that nobody plays. I told them someone was coming. No pressure!",
          ],
          undefined,
          'piano',
        ),
        topic(
          'worry-again',
          [
            "I thought about what you said. The money thing. I made a new slide. It only says 'and nobody gets left behind'. I put it first.",
          ],
          undefined,
          'worry',
        ),
        topic('ezra', [
          "Ezra thinks we're doomed. He still brings me a spare umbrella every Thursday. So who's the optimist?",
        ]),
        topic('bus', [
          'The bus was forty minutes late and I made four friends. If it was on time, I would have none!',
        ]),
        topic('agi', [
          'I felt the AGI on Monday. In the soup aisle. It might have been the soup. Both are wonderful.',
        ]),
        topic('sad', [
          "I do get sad, you know. I just don't stop there, because the lift goes up as well.",
        ]),
      ],
      bye: ['Go and have a RIDICULOUS afternoon!', "Bye! You're doing great! At the thing!"],
      bumped: ['A hug! Sort of!', "Hello! That's one way to say it!"],
      punched: ["I'm sure you had a REASON!", 'OW! But I believe in you! But OW!'],
      missed: ['So FAST! So ALIVE! Please NEVER do that again!'],
      hitByCar: ['I flew! For a second I really FLEW! And then I REALLY did not!'],
      hitByBike: ["At least it's GREEN! OW!"],
      grudge: [
        "I've decided it was an accident. I've decided it very hard. Look me in the eye and let me keep it.",
      ],
      drunk: ["You smell like a great evening! Drink some water so there's another one!"],
      night: ['Look at all the windows! Every one of those is somebody!'],
      fog: ["It's a cuddle! The whole city's getting a cuddle!"],
    },
  },
  {
    id: 'ventureScout',
    name: 'Milo',
    role: 'Scout. Deal flow. Twenty-two',
    colour: '#8fb4ff',
    look: dressed({
      skin: '#633c27',
      build: 0.34,
      height: 0.62,
      jaw: 0.35,
      hair: 'short',
      hairColour: '#1f1a1b',
      eyeShape: 'round',
      eyeColour: '#4a2f1e',
      mouth: 'smirk',
      top: 'vest',
      topColour: '#26415f',
      bottom: 'trousers',
      bottomColour: '#b9ab8e',
      shoeColour: '#2a2c33',
      hatColour: '#2f6fd6',
      eyewear: 'square',
      extra: 'lanyard',
    }),
    mood: 'happy',
    haunt: { kind: 'stroll', x: -216, z: 1720, radiusM: 110, paceMps: 1.7, idle: 'phone' },
    voice: {
      first: [
        "Are you a founder? You're walking like a founder. Are you technical?",
        "Milo. I scout. I've got a badge. I made the badge.",
      ],
      again: [
        'Any news? Did you found anything?',
        "You're on my list. It's a good list. It's quite a long list.",
      ],
      topics: [
        topic(
          'technical',
          ['Be real with me. Are you technical?'],
          [
            reply(
              'I can open most bins.',
              ["Hardware. Love it. I'm writing 'hardware'."],
              'hardware',
            ),
            reply(
              'No.',
              ["Honest. We never get honest. I don't have a box for it. I'm drawing a box."],
              'honest',
            ),
          ],
        ),
        topic(
          'hardware-again',
          [
            "I sent your bin thing up the chain! They said 'who are you?' They meant me. I've been here a year.",
          ],
          undefined,
          'hardware',
        ),
        topic(
          'honest-again',
          [
            "The honest box has three names in it now. It's my favourite box. It's not for work any more.",
          ],
          undefined,
          'honest',
        ),
        topic('vest', [
          "They gave me the vest on day one. It's a bit big. They said I'd grow into the thesis.",
        ]),
        topic('coffee', [
          "I've had six coffees with six founders. One of them was just a man having a coffee. Strongest of the six.",
        ]),
        topic('phone', [
          "I say 'let me check with the partnership' and I ring my sister. She's sixteen. She's never wrong.",
        ]),
        topic('single', [
          "I'm single until Series B. Nobody told me it was supposed to be MY Series B.",
        ]),
        topic('home', ["I send half of it home. That's the bit I don't put on the badge."]),
      ],
      bye: [
        "Let's jam. I don't know what that means either.",
        "I'll ping you! With what, I'll find out!",
      ],
      bumped: ['Warm intro!', 'Strong handshake! With a shoulder!'],
      punched: ['That is NOT founder-friendly!', 'I am only a SCOUT!'],
      missed: ["You're moving FAST! And BREAKING ME!"],
      hitByCar: ["I'm TWENTY-TWO! I haven't even VESTED!"],
      hitByBike: ['Is this a BIKE deal? Is this DEAL FLOW?'],
      grudge: [
        "I put you in the 'pass' column for running me over. First thing I've ever decided by myself. Felt great.",
      ],
      grudgePunch: [
        "I put you in the 'pass' column for hitting me. First thing I've ever decided by myself. Felt great.",
      ],
      drunk: ["You'd do so well at the networking thing upstairs. No one could tell."],
      night: [
        "There's a rooftop thing tonight. There's always a rooftop thing. I've never once seen the roof.",
      ],
      fog: [
        "A partner told me, 'invest in what others can't see'. I can't see anything. Is this it?",
      ],
    },
  },
  {
    id: 'funemployed',
    name: 'Tomas',
    role: 'On month seven of two weeks off',
    colour: '#ffcf9e',
    look: dressed({
      skin: '#a86f47',
      build: 0.72,
      height: 0.56,
      hair: 'bun',
      hairColour: '#4a2f20',
      facialHair: 'beard',
      eyeShape: 'sleepy',
      eyeColour: '#7a5230',
      mouth: 'smile',
      top: 'tee',
      topColour: '#5fa8a0',
      bottom: 'shorts',
      bottomColour: '#d98f6a',
      shoeColour: '#a08a5e',
      eyewear: 'shades',
      hatColour: '#8a5aa8',
      extra: 'tote',
    }),
    mood: 'happy',
    haunt: { kind: 'post', x: -210.8, z: 1699, headingRad: -1.76, idle: 'plain', seated: true },
    voice: {
      first: [
        "No rush. Really. I've got till about March.",
        "Tomas. I was a product manager. Now I'm a man who knows what time the bread comes out.",
      ],
      again: [
        'Is it a weekday? I love finding out.',
        'Sit if you like. This is the good sun. It moves at four, and so do I.',
      ],
      topics: [
        topic(
          'week',
          ['Guess what I did yesterday.'],
          [
            reply('Nothing?', ['Nothing! But PROPERLY. Start to finish. No breaks.'], 'nothing'),
            reply(
              'Applied for jobs?',
              ["I opened the laptop. It said 'welcome back'. I felt we'd both moved on."],
              'jobs',
            ),
          ],
        ),
        topic(
          'jobs-again',
          [
            "I had an interview, because of you. They asked where I see myself in five years. I said 'here, but on that wall'. They said they'd call.",
          ],
          undefined,
          'jobs',
        ),
        topic('bread', [
          "The bread comes out at ten past seven and again at two. That's real information. I used to have dashboards.",
        ]),
        topic('sour', [
          "I've got a sourdough starter. It's called Severance. I feed it twice a week and it's getting smaller.",
        ]),
        topic('scared', [
          "I am a bit scared, if you're asking. You're the first to look like you were asking.",
        ]),
        topic('meet', [
          "Know what I miss? Not the work. The bit before the meeting when everyone's just saying what they ate.",
        ]),
        topic('goblin', [
          'First month I went full goblin mode. Second month I found out goblins get lonely. So I come here.',
        ]),
      ],
      bye: ["I'll be here. That's the whole plan.", 'Go gently. There is so much day.'],
      bumped: ['No worries. I had nowhere to be.', 'Easy. Plenty of pavement.'],
      punched: ['I came here to RELAX!', 'I have no DENTAL!'],
      missed: ['WHERE is everybody GOING?'],
      hitByCar: ["I don't have INSURANCE! That was a WORK thing!"],
      hitByBike: ['Seven months of PEACE!'],
      grudge: [
        "I thought about being angry with you. All afternoon. I had the time. I've done it really thoroughly.",
      ],
      drunk: ["On a weekday! Welcome! It's lovely here!"],
      night: ['I stay up late now. For nothing. You should try staying up for nothing.'],
      fog: ["No sun today, so I'm sitting here out of loyalty."],
    },
  },
] satisfies Person[]);
