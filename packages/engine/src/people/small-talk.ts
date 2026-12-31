/**
 * What somebody in the street says back to a line the player has typed.
 *
 * They listen for a word they know and answer that. Nothing here understands a sentence, so what
 * is left over gets an answer that fits anything.
 */

import type { Tone } from './greeting.js';

export type TalkTopic =
  | 'rude'
  | 'name'
  | 'where'
  | 'work'
  | 'money'
  | 'food'
  | 'weather'
  | 'love'
  | 'how'
  | 'thanks'
  | 'bye'
  | 'hello'
  | 'question'
  | 'other';

/** In this order: "hey, where is the park?" is about the park. */
const LISTENS_FOR: readonly (readonly [TalkTopic, RegExp])[] = [
  [
    'rude',
    /\b(f+u+c+k\w*|shit\w*|bitch|asshole|idiot|stupid|dumb|ugly|loser|moron|shut up|hate you|you suck)\b/,
  ],
  ['name', /\b(your name|who are you|who r u|what.?s your name)\b/],
  ['where', /\b(where|directions?|lost|how do i get|way to)\b/],
  ['work', /\b(jobs?|work|hiring|startups?|founders?|compan(y|ies)|invest\w*|pitch)\b/],
  ['money', /\b(money|cash|dollars?|rent|broke|rich)\b/],
  ['food', /\b(food|hungry|eat|burritos?|coffee|lunch|dinner|tacos?|pizza|sushi)\b/],
  ['weather', /\b(weather|fog\w*|cold|sun|sunny|rain\w*|karl)\b/],
  ['love', /\b(love|date|cute|beautiful|marry|handsome|nice (hat|shirt|jacket|shoes|coat))\b/],
  [
    'how',
    /\b(how are you|how.?s it going|how r u|hows it|what.?s up|wh?at?s+up|wassup|sup|you good)\b/,
  ],
  ['thanks', /\b(thanks?|thank you|thx|ty|cheers)\b/],
  ['bye', /\b(bye|goodbye|see (you|ya)|later|good night|cya)\b/],
  ['hello', /\b(hey+|hi+|hello+|yo+|howdy|hola|heya|good (morning|afternoon|evening)|greetings)\b/],
];

const ANSWERS: Readonly<Record<TalkTopic, readonly string[]>> = Object.freeze({
  rude: ['Wow. Okay. Good morning to you too.', 'I have a therapist for this.', 'Say that uphill.'],
  name: ["Names are for people who aren't late."],
  where: [
    'Press on. Everything here is uphill of something.',
    'Check your map. I only know my own block.',
    'Two blocks that way. Or it was, before the rent.',
  ],
  work: [
    'Everybody is hiring. Nobody is replying.',
    'Walk into an office and ask. It worked for me.',
    'Is this a pitch? You have until the light changes.',
  ],
  money: ['I pay rent here. Ask somebody else.', 'If you find some, tell my landlord.'],
  food: ['Get a burrito. Hold it with both hands.', 'Try Valencia Street. Bring an appetite.'],
  weather: ['Wait five minutes. Or walk two blocks.', "That's just Karl. He lives here."],
  love: ['Oh! That is the nicest thing I heard all quarter.', 'Ha. You are sweet. I am late.'],
  how: [
    'Good! Busy. Good. You?',
    "Can't complain. I tried, there's an app.",
    'Living the dream. With roommates.',
  ],
  thanks: ['Any time!', 'Sure thing.', "Don't mention it. Really."],
  bye: ['See you around!', 'Take care. Mind the hill.', 'Bye now!'],
  hello: [
    'Hey there!',
    'Oh, hi! Lovely day for a hill.',
    'Hello, hello!',
    'Hey! Do I know you? Hi anyway.',
  ],
  question: [
    'Good question. Ask me after coffee.',
    'Depends who is asking.',
    'I read a thread about that. It was long.',
  ],
  other: [
    'Ha, right?',
    'You should start a podcast.',
    'Totally. Totally.',
    'I was just saying that.',
  ],
});

const NO_TIME = Object.freeze(['Not now!', 'Leave me alone!', 'Somebody call somebody!']);

export function topicOf(text: string): TalkTopic {
  const heard = text.toLowerCase().replaceAll('’', "'");
  const known = LISTENS_FOR.find(([, words]) => words.test(heard));
  if (known !== undefined) return known[0];
  return heard.trimEnd().endsWith('?') ? 'question' : 'other';
}

export interface SpokenTo {
  readonly name: string | null;
  /** Running away, in a fight, or still cross about something. */
  readonly hasNoTime: boolean;
}

export interface SmallTalk {
  readonly line: string;
  readonly tone: Tone;
}

/** @param roll 0 to 1, below 1. */
export function answerTo(text: string, who: SpokenTo, roll: number): SmallTalk {
  const topic = topicOf(text);
  const tone: Tone = topic === 'rude' ? 'cheeky' : 'friendly';
  if (topic === 'name' && who.name !== null && !who.hasNoTime) {
    return { line: `${who.name}. Nice to meet you!`, tone };
  }
  const lines = who.hasNoTime ? NO_TIME : ANSWERS[topic];
  return { line: lines[Math.floor(roll * lines.length)] ?? lines[0] ?? '', tone };
}
