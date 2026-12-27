/**
 * What is said in the street by nobody in particular: two people who have stopped to talk, heard
 * in passing, and the one line you get out of somebody without a name.
 */

import type { Voice } from './person.js';

/** Said in turns by two people who met on the pavement. Whoever stopped first starts. */
export const OVERHEARD: readonly (readonly string[])[] = Object.freeze([
  ["How's the runway?", 'Short. We call it a driveway now.', 'Cozy.'],
  ['Did you see the sun today?', 'For four minutes. I took it as a meeting.'],
  ['I only came out for bread.', 'And?', 'And I have a cactus.'],
  ['Is this the line?', 'For what?', "I don't know. I just got in it."],
  ['My landlord likes me.', 'What did you do?', 'I fixed his printer.', "You're set for life."],
  ['I quit social media.', 'How would anyone know?', 'I posted about it.'],
  ['We should get dinner.', 'Yes! In March?', 'I have a Tuesday in May.'],
  ['The parrots are back.', 'Louder?', 'They have learned a car alarm.'],
  ['I found parking.', 'Where?', "I'm not telling you. I'm not telling anyone."],
  ["What's the burrito situation?", 'Critical. In a good way.'],
  ['My plant died.', 'The plastic one?', 'I know. I feel terrible.'],
  ['Are you hiking Saturday?', 'I live on a hill. I hike to the bins.'],
  ['He put a meeting on my lunch.', 'Did you go?', 'I ate at him.'],
  ['Nice jacket.', "It's June.", 'Exactly. Nice jacket.'],
  ['The robotaxi waved at me.', 'It was the wipers.', 'It felt like a wave.'],
  ['Who left a sofa here?', 'It was here before us.', 'Respect.'],
]);

type StrangerVoice = Pick<
  Voice,
  'again' | 'bumped' | 'punched' | 'missed' | 'hitByCar' | 'hitByBike' | 'drunk' | 'night'
>;

/** Somebody passing through. One line each, in a bubble, and they keep walking. */
export const STRANGER_VOICE: StrangerVoice = Object.freeze({
  again: [
    "Sorry, I'm on a call. I'm not, but I'm sorry.",
    'Hi! Do I know you? Hi anyway.',
    'The bus is two minutes away. It has been since noon.',
    "If you're lost, uphill is that way. It's always that way.",
    'Lovely fog. Very thick. Good value.',
    "I'm just walking until my phone says I can stop.",
    'Do I look like I know where the bathroom is? I do, actually. Second left.',
    'I have eleven tabs open and one of them is you now.',
    'Careful, that pigeon owns this corner.',
    'Nice to see a face without a slide deck under it.',
    'I moved here for the weather. Do not laugh.',
    'You walk like someone with a couch to get back to.',
    "I'd stop, but I've got momentum.",
    'Have you had water today? This is a public service.',
  ],
  bumped: ['Hey, elbows!', 'I was standing here!', 'Excuse YOU.', 'Walk much?', 'Personal bubble!'],
  punched: ['What was THAT for?', 'Ow! I have a dentist!', 'Use your words!', 'I was being nice!'],
  missed: [
    'Whoa, whoa, WHOA!',
    'Brakes! They have brakes!',
    'I saw my whole calendar!',
    'Slow DOWN!',
  ],
  hitByCar: [
    'I had the right of WAY!',
    'That was my good spine!',
    'You are paying for these pants!',
    'I am going to review you. ONE star.',
  ],
  hitByBike: ['Get off the pavement!', 'You have a BELL!', 'Bike lane! THAT way!'],
  drunk: [
    'Big night? It is still going, huh.',
    'Drink some water, friend.',
    'The pole is on your left. Left. Your other left.',
  ],
  night: [
    'Get home safe, okay?',
    'Quiet tonight. I like it.',
    "It's late. Even the seagulls went home.",
  ],
});
