import type { TradeTalk } from './trade-talk.js';

export const TALK: TradeTalk = {
  greets: [
    'It is learning. We are trying not to swear in front of it.',
    'The whiteboard is a joke, or the next big thing. Do not wipe it.',
    'They are waiting for a number. If it goes down, that is good. It took me a month, too.',
    'Good that you came. I need somebody who can tell me which one is the muffin.',
    'Careful what you say, one of them writes everything down. She is a person.',
    'It has been very polite all day. They are worried.',
  ],
  asks: [
    [
      'Is it clever?',
      'It has read everything, and it cannot find the kitchen. So: like all of us.',
    ],
    ['Will it take my job?', 'It wanted mine. Then it met the visitors.'],
    ['What are they training it on?', 'On patience, today. It is ahead of us.'],
    [
      'How do you know that it is right?',
      'We ask it again, in another voice. And then we look it up.',
    ],
    ['What is a prompt?', 'Asking nicely, for a living.'],
    [
      'What did it say last?',
      '"Good question." It was not a good question. It was about the bins.',
    ],
    ['Can it make a joke?', 'It made one in March. We are still going through it.'],
    ['Why does it stop in the middle of', 'It does that. We have a chart.'],
    ['What is that graph?', 'How wrong it is. It is a lovely graph. It goes down like a slide.'],
  ],
  desks: [
    [
      'Grades its homework',
      'It got the answer right, for the wrong reason. I know people like that.',
      'Nine out of ten. The tenth one was very sure of itself.',
    ],
    [
      'Asks it silly things',
      'I asked how many legs a snake has. It said: "Which snake?"',
      'Today: whether a sandwich is a boat. It took both sides.',
    ],
    [
      'Sorts pictures',
      'Dog. Dog. Mop. Dog. That one was close.',
      'Muffin. I had to go and find the owner.',
    ],
    [
      'Reads what it wrote',
      '"Certainly!" Four thousand times. I hear it in the shower.',
      'It wrote me a poem. It rhymes "data" with "later". I kept it.',
    ],
    [
      'Guards the graphics cards',
      'They are worth more than the building. I have given two of them names.',
      'Feel that? Warm. In winter everybody is my friend.',
    ],
  ],
  own: {
    anthropic: [
      'They are talking to it in there. They say please. It says please back. It takes a while.',
      ['Is Claude in?', 'Claude is always in. He, she, it: they had a long lunch about that.'],
      ['What do they ask it?', 'Whether it is sure. You learn a lot about somebody that way.'],
    ],
    deepgram: [
      'Say something. Good. It wrote that down, with the cough.',
      ['Did it understand me?', 'Every word. It thinks that you are from Ohio.'],
      ['What is in the padded room?', 'Silence. It is the most expensive thing we have.'],
    ],
    openai: [
      'Everybody asks it something on the way in. The man before you wanted to know about his fern.',
      [
        'What do people ask the most?',
        'How to begin an email. The end of it they do by themselves.',
      ],
      ['And how is the fern?', 'Better. It was thirsty. It also got a poem.'],
    ],
    'scale-ai': [
      'We look very closely at things, one at a time. Is that a coat or a jacket? Do not answer, there is a form.',
      [
        'What are they looking at?',
        'Traffic cones. After the first thousand you start to see character.',
      ],
      [
        'What if two people disagree?',
        'A third one comes. She has never been wrong. She takes the bus with a lamp.',
      ],
    ],
    zapier: [
      'When you came through the door the coffee machine went on. Somebody was very proud of that.',
      [
        'What else happens by itself?',
        'If it rains, a man called Bob gets a letter. We do not know Bob.',
      ],
      ['Is there anything you still do by hand?', 'Waving.'],
    ],
  },
};
