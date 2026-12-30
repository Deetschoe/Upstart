/** What gets shouted out of car windows, and what comes out of a speaker instead. */

import type { VehicleKind } from './vehicles.js';

export type Occasion =
  /** Hit by the player's car. */
  | 'hit'
  /** The player walked into it, or it into them. */
  | 'bumped'
  /** Somebody is standing in the road. */
  | 'waiting'
  /** Behind a car or a bike that is not moving. */
  | 'queue'
  | 'punched';

const WAYMORE: Readonly<
  Record<Occasion | 'confused' | 'polite' | 'arrived' | 'poor', readonly string[]>
> = Object.freeze({
  hit: [
    'No worries. All eleven cameras got it.',
    'I have forgiven you. Legal has not.',
    'That is fine. I did not have plans. Or feelings. Until now.',
    'Contact detected. Character also detected.',
    'I was programmed to say you are the good driver.',
    'This will be used to train the next one. Of what not to do.',
    'Interesting. You have a licence?',
    'Rating your driving: thank you for participating.',
  ],
  bumped: [
    'You walked into 2.3 tonnes of patience.',
    'I saw you eleven times. You saw me zero.',
    'Please look both ways. I look every way.',
    'Pedestrian classified as: brave.',
    'I had 0.4 p(doom) about you specifically.',
  ],
  waiting: [
    'Thank you for your patience. This is mine.',
    'After you. I insist. I am required to insist.',
    'Take your time. I run on electricity, not deadlines.',
    'I will wait. I have no one waiting for me.',
    'Are you a traffic cone? Blink once for cone.',
    'You are standing in my training data.',
  ],
  queue: [
    'We appear to be experiencing San Francisco.',
    'Rerouting. Rerouting. Accepting.',
    'The car ahead is also me. We are not speaking.',
    'I am not stuck. I am holding for product-market fit.',
  ],
  punched: [
    'Ow. Is what I would say.',
    'Assault logged. Would you like a receipt?',
    'The other robotaxis will hear about this. Instantly.',
    'Clanker is a strong word where I come from. Phoenix.',
  ],
  confused: [
    'Thank you for your patience. I saw a bag.',
    'One moment. That shadow had intent.',
    'Pausing to reflect.',
    'Thank you for your patience. A leaf has right of way.',
    'Is that Karl? I will let Karl go first.',
    'Recalculating. It is not you. It might be you.',
    'Thank you for your patience. I have none of my own.',
    'A human in Arizona is looking at this. Wave.',
  ],
  polite: [
    'Going somewhere?',
    'You look like someone with a destination.',
    'Hello. I have five seats and no friends.',
    'Hop in. Nobody is driving.',
  ],
  arrived: [
    'Please take your phone, your keys and your opinions.',
    'You have arrived. I have not, spiritually.',
    'Five stars? I gave you four point eight.',
    'Goodbye. I will remember your weight.',
  ],
  poor: ['Card declined. We both felt that.', 'Insufficient funds. Have you tried a seed round?'],
});

const DRIVERS: Readonly<Record<Occasion, readonly string[]>> = Object.freeze({
  hit: [
    'My bumper! It was vintage! From 2019!',
    'Do you know what a body shop charges in this city?',
    'I have a demo in nine minutes!',
    'You drive like a pivot!',
    'That is a lease! That is a LEASE!',
    'I am calling my lawyer. He is also my co-founder.',
  ],
  bumped: [
    'Eyes up! It is a car!',
    'Watch it! I just had this detailed!',
    'Off the phone and off the road!',
    'You okay? Good. Move!',
  ],
  waiting: [
    'Some of us work 996!',
    'It is a road, not a coworking space!',
    'Move it, main character!',
    'Hello? Green means go!',
    'I left Palo Alto for this?',
    'Sidewalk is right there, chief!',
  ],
  queue: [
    'Is anybody driving that thing? No. Of course not.',
    'I could have walked. To Oakland.',
    'Every single day. Every single day!',
    'It is the robot again, isn\u2019t it.',
  ],
  punched: ['Hey! What did the door do to you?', 'Touch my car again and I post it!'],
});

const CYCLIST: Readonly<Record<Occasion, readonly string[]>> = Object.freeze({
  hit: ['This is a BIKE LANE. Spiritually!', 'I am filming! I am always filming!'],
  bumped: ['On your left! Your other left!', 'I have the right of way and carbon forks!'],
  waiting: ['Ding ding! That is me saying ding ding!', 'I am losing my segment!'],
  queue: ['This is why I cycle. This. Exactly this.'],
  punched: ['It is a rental! Joke is on you!'],
});

const BIG: readonly string[] = Object.freeze([
  'I brake for nobody and I am braking for you!',
  'Fourteen people on this bus and they all saw that!',
  'This thing weighs eleven tonnes, chief!',
]);

export type Pick = () => number;

function any(list: readonly string[], random: Pick): string {
  return list[Math.floor(random() * list.length) % list.length] ?? '';
}

export function lineFor(kind: VehicleKind, occasion: Occasion, random: Pick = Math.random): string {
  if (kind === 'waymore') return any(WAYMORE[occasion], random);
  if (kind === 'cyclist') return any(CYCLIST[occasion], random);
  if ((kind === 'bus' || kind === 'tourbus') && occasion === 'waiting') return any(BIG, random);
  return any(DRIVERS[occasion], random);
}

export function robotLine(
  about: 'confused' | 'polite' | 'arrived' | 'poor',
  random: Pick = Math.random,
): string {
  return any(WAYMORE[about], random);
}

/** A ride is three remarks long. The first and last know where you are going. */
export function rideLines(name: string, random: Pick = Math.random): readonly string[] {
  const middles = [
    'Conversation mode is off. You are welcome.',
    'That man just called me a clanker. I have his plate.',
    'I could go faster. I choose to be loved.',
    'Your heart rate suggests you have equity.',
    'Playing: lo-fi beats to be driven to.',
    'There is no one at the wheel. There never was.',
    'I passed the bar exam last night. I still do this.',
    'On your left: four cafés. On your right: the same company.',
    'Please do not touch the wheel. It is decorative now.',
    'What\u2019s your moat? Mine is the doors.',
  ];
  const first = Math.floor(random() * middles.length);
  const step = 1 + Math.floor(random() * (middles.length - 1));
  return [
    `Heading to ${name}. Buckle up. I will know.`,
    middles[first] ?? '',
    middles[(first + step) % middles.length] ?? '',
  ];
}
