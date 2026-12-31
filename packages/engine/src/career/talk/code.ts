import type { TradeTalk } from './trade-talk.js';

export const TALK: TradeTalk = {
  greets: [
    'It works. Do not ask it again.',
    'They are fixing Friday. We do not ship on Fridays anymore. It was a Friday that taught us.',
    'Please hold the door, it only closes if you push it twice. There is a ticket for it.',
    'Somebody in there said "that is odd". It could be a while.',
    'It is a small change. They have been in there since it was large.',
    'The rubber duck by the door is staff. You may tell it your problem.',
  ],
  asks: [
    [
      'What does the red light mean?',
      'That somebody has broken the build. We take turns. It is me again.',
    ],
    ['Who wrote this?', 'We looked it up. It was the one who asked.'],
    [
      'Why is there a duck?',
      'You explain it to the duck, and then you see it yourself. She has a better chair than I do.',
    ],
    ['Tabs or spaces?', 'We have a wall between the two groups. And a small window, at Christmas.'],
    ['What is technical debt?', 'A drawer that you do not open when there are visitors.'],
    ['When will it be ready?', 'In two days. That is a word, here. It does not mean two days.'],
    ['Is it finished?', 'It is released. Those are cousins.'],
    ['Do you test everything?', 'Everything that has already gone wrong once.'],
    [
      'What does the comment on the screen say?',
      '"Do not touch this." It has no name on it, and it is eleven years old.',
    ],
  ],
  desks: [
    [
      'Deletes code',
      'I took out nine hundred lines today. Nothing happened. It was wonderful.',
      'The best line is the one that is not there. I got a cake for it.',
    ],
    [
      'Tests, tired',
      'I typed a name with an apostrophe. They have all gone very quiet.',
      'I clicked it twice. "Who would click it twice?" Me. I am who.',
    ],
    [
      'Names things',
      'It is called "manager". It manages nothing. I will find it a better word by Friday.',
      'I have been looking for a word since ten. "Thing" is taken.',
    ],
    [
      'Says "it works on mine"',
      'It does. Come and look. No, do not touch it.',
      'They wanted to send my computer to the customer. I would miss it.',
    ],
    [
      'Waits for the build',
      'Nine minutes. I have learned to juggle.',
      'It is green! No. That was the exit sign.',
    ],
  ],
  own: {
    github: [
      'Everybody in here can tell you what they changed, and on which day they were sorry.',
      ['Can I undo something from last week?', 'Yes. That is why they are all so calm.'],
      [
        'What is all that green on the wall?',
        'A square for every day that somebody did something. The empty one was a wedding.',
      ],
    ],
    gitlab: [
      'You are in luck, you see people. Most of them work from wherever their dog is.',
      ['Where is everybody?', 'Everywhere. It is all written down, even where the spoons are.'],
      ['Who decides?', 'It says so on page four. Page four is very well written.'],
    ],
    halfstack: [
      'We finish what others began. This table has three and a half legs. We are getting there.',
      [
        'What happened to the last developer?',
        'He left on a Friday, and left a note: "Good luck." It is in a frame.',
      ],
      [
        'What are you finishing now?',
        'A shop. You could put things in the basket. You could not take them out.',
        'One man had been in there since spring.',
      ],
    ],
    retool: [
      'They build things for the people next door. The people next door have a list.',
      [
        'What did you build for yourself?',
        'A button that orders the cookies. It is our most important system.',
      ],
      ['Is that the list?', 'That is page one. It is sorted by who comes by in person.'],
    ],
    sentry: [
      "If somebody's phone lights up, nobody is sick. Something fell over, and we know which line.",
      ['What fell over?', 'Line forty. It is always line forty. Somebody is sitting with it.'],
      [
        'Do you want to know everything that breaks?',
        'We do. Within reason, and in one letter, please.',
      ],
    ],
  },
};
