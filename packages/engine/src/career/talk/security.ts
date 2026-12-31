import type { TradeTalk } from './trade-talk.js';

export const TALK: TradeTalk = {
  greets: [
    'Your badge says "visitor". Three of them have already checked.',
    'Please do not hold the door for anybody. Not even for me. I had to go round.',
    'I am not allowed to tell you the wifi. I may tell you that it is a good one.',
    'They are very friendly. They only never tell you what they do.',
    'Sign here, and here. The third one is a test, do not sign that.',
    'Somebody left a USB stick on the stairs. It is from us. Do not pick it up.',
  ],
  asks: [
    ['What is the password?', 'Very good. No.'],
    [
      'Who was your strangest visitor?',
      'A pigeon. It signed, in a way. It has a badge now, with a photo.',
    ],
    ['Is that camera on?', 'One of them is. We take turns not knowing which.'],
    ['What is an audit?', 'A visitor who wants to see the thing you wrote about the thing you do.'],
    [
      'How long should a password be?',
      'Longer than yours. I was not looking. They were all looking.',
    ],
    [
      'Why does everybody lock their screen?',
      'If you do not, you buy cake for the floor. It was a lovely cake.',
    ],
    [
      'What is phishing?',
      'A letter from your boss, who needs gift cards. He is sitting there. He does not need gift cards.',
    ],
    ['Who has the key?', 'Two people, half a key each. They are not allowed on the same plane.'],
  ],
  desks: [
    [
      'Tries the doors',
      'That one is open. That one as well. I have a very sad list.',
      'I walked in with a ladder. Nobody stops a man with a ladder.',
    ],
    [
      'Trusts nobody',
      'I like you. Show me something with a photo on it.',
      'My mother called. I asked her two questions only she would know.',
    ],
    [
      'Reads the logs',
      'At 3:12 somebody was at the door. At 3:13 it was the cat.',
      'It is quiet. Too quiet? No. Just quiet. I checked.',
    ],
    [
      'Writes the policy',
      'Rule one: nobody reads the policy. That is how I hide recipes in it.',
      'It is forty pages. You can also say "please do not".',
    ],
    [
      'Is locked out',
      'I changed my password on Friday. I was very clever on Friday.',
      'They want to know the name of my first pet. I had a fish. It had no name.',
    ],
  ],
  own: {
    okta: [
      'One login, and all the doors open. You still have to ask me about the bathroom.',
      [
        'How many passwords do you have?',
        'One. I had fifty once. I had them on a note, and the note had a password.',
      ],
      [
        'What if I forget it?',
        'You prove that you are you. It is harder than you think before nine.',
      ],
    ],
    vanta: [
      'We collect proof. I have written down that you were here, and that you were nice.',
      [
        'Proof of what?',
        'That what is written is done, and that what is done is written.',
        'We have a photo of a locked cabinet. It is a very popular photo.',
      ],
      ['When is the audit?', 'It is always in three weeks. That is what keeps us young.'],
    ],
  },
};
