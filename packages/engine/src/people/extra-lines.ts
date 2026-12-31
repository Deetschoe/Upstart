/**
 * What the people of a park, a pier or a beach say when somebody stops for them: a line about what
 * they are doing if there is one, or about where they are doing it. One line each, in a bubble,
 * and then back to it. The rest they share with every other stranger (`chatter.ts`).
 */

import { STRANGER_VOICE } from './chatter.js';
import type { Extra, ExtraDoing, ExtraPlace } from './extras.js';
import type { ReactionVoice } from './walker.js';

type Lines = readonly string[];

const PLACE: Readonly<Record<ExtraPlace, Lines>> = Object.freeze({
  park: [
    'I came to clear my head. There was more in there than I thought.',
    'This park is bigger than the other one. We do not say which.',
    'It was all sand once. Now it is all strollers.',
    'I have been looking for the exit since Tuesday. No rush.',
  ],
  lake: [
    'The heron is on that branch. It has been thinking since nine.',
    'They changed the name of the lake. The ducks took it well.',
    'Once round is a mile. Twice round is showing off.',
    'That turtle and I have an understanding.',
  ],
  bison: [
    'One of them moved. You missed it.',
    'They have been here since 1891. Rent controlled.',
    'I waved. He blinked. Best date this year.',
    'That one looks like my manager. Same schedule, too.',
  ],
  rink: [
    'Church of eight wheels. All are welcome, few can stop.',
    'The trick is to fall like you meant it.',
    'My knees filed a complaint. I skated over it.',
    'Bring wheels. Or a helmet and a dream.',
  ],
  hill: [
    'I only came for one song. That was in April.',
    'The drums start by themselves. Nobody has ever been first.',
    'I left my shoes here in 1998. Still looking.',
    'You have a very corduroy energy.',
  ],
  garden: [
    'That flower smells like a gym bag. People queue for it.',
    'I whispered at a fern. It is doing better.',
    'You are supposed to be calm in here. I am being VERY calm.',
    'I paid for the tea. The silence was included.',
  ],
  museum: [
    'I liked the gift shop. Very moving.',
    'The tower leans on purpose. So do I.',
    'My favourite is the bench. Nobody ever paints the bench.',
    'I read every sign. Ask me about moss.',
  ],
  dolores: [
    'We got here at nine for this square of grass. It has been appraised.',
    'The view is free. The blanket was forty dollars.',
    'Someone here is on a sabbatical. Everyone, I think.',
    'Do not sit down there. That is where the sprinklers live.',
  ],
  alamo: [
    'Seven sisters, one mortgage each. Several mortgages.',
    'Everybody faces that way. The other way has a tree.',
    'I came for one picture. This is number four hundred.',
    'Yes, those houses. No, nobody is home. Yes, I asked.',
  ],
  beach: [
    'It is a beach. Nobody said anything about warm.',
    'I brought sunscreen. I also brought a second coat.',
    'There is sand in my sandwich. It is called a sandwich.',
    'The next stop that way is Japan. Pack a snack.',
  ],
  baths: [
    'Seven pools and I chose the cold one.',
    'They say it is the largest in the world. They say it on every wall.',
    'I rented this suit. So did ten thousand others.',
    'It is wool. It drinks more than I do.',
    'Five cents for the train out here. Robbery.',
    'What are you wearing? Is that a costume?',
  ],
  pier: [
    'I came for the sea lions. I stayed because I cannot find the car.',
    'The big one barks at noon. He has an agent.',
    'I have bought four sweatshirts here. It was four times cold.',
    'Everything is chowder now. My hat is chowder.',
  ],
  fort: [
    'Soldiers left from here. Now there is a very good beet salad.',
    'The wind is free. Take some.',
    'I sail. Well. I stand near boats.',
  ],
  shore: [
    'Is the bridge out? No? Give it ten minutes.',
    'It is behind that cloud. Trust me, it is orange.',
    'The dog swam. I am the one who is wet.',
    'Karl is late today. Lovely while it lasts.',
  ],
  lab: [
    'My cells need feeding at midnight. My cat gets less.',
    'It works in mice. It works SO well in mice.',
    'This badge opens nine doors. Mine is the tenth.',
    'We are two years away. We have been since 2014.',
  ],
  arena: [
    'I paid ninety-five to park. I can see the bridge I live across.',
    'We are up by twelve. I am still not breathing.',
    'I do not know the rules. I know the songs.',
    'My seat is in row Z. There is weather up there.',
  ],
  airport: [
    'I got here five hours early. My wife says that is late.',
    'They took my yogurt. We had plans.',
    'Which belt is Seattle? They all look like Seattle.',
    'I am not lost. I am pre-boarding.',
    'I paid eleven dollars for a banana and now we are a couple.',
    'My bag is in Portland. I have never been to Portland.',
  ],
  ramp: [
    'Fragile means it goes on top. Usually.',
    'If you wave these at a pilot, he comes. It is the best part.',
    'You cannot stand here. I cannot stand here either, but I am paid.',
    'That one ticks. We are told it is a toothbrush.',
  ],
  merced: [
    'Four and a half miles round. I am on mile one. Since nine.',
    'You hear popping? Police shooting range. The ducks have stopped flinching.',
    'It used to touch the sea. They drifted apart.',
    'I run here because the fog hides my form.',
  ],
  angler: [
    'Sixty years I fish here. The fish and I are on first names.',
    'Shh. They can hear rent prices.',
    'My wife thinks I am at the dentist. Forty teeth, she thinks I have.',
    'Yesterday I caught one THIS big. It was a boot, but this big.',
  ],
  funston: [
    'That is my dog. So is that one. The other nine are work.',
    'They run off the cliff on purpose. With paperwork.',
    'He fetches. He does not return. It is a business model.',
    'Hold on to your hat. That one down there was mine.',
  ],
  campus: [
    'I am in my sixth year of a four-year plan.',
    'Class was cancelled. I found out in class.',
    'My major is undecided. So am I.',
    'I joined nine clubs for the pizza. I am president of three.',
  ],
  mall: [
    'I came for socks. That was two hours and a sofa ago.',
    'I know where I parked. I do not know where that is.',
    'The fog is inside the shoe shop again.',
    'My peach has a farmer. He has a newsletter.',
  ],
  ocean: [
    'It is called Ocean Avenue. The ocean is forty minutes that way.',
    'The K is coming. It said so yesterday, too.',
    'Two trains and then none. They travel in pairs, like swans.',
    'Best dumplings in the city. Do not tell the city.',
  ],
  sundial: [
    'It was the largest in the world. For about a week.',
    'It is always right, when there is sun. So, in October.',
    'I set my watch by it. I am late everywhere, but with style.',
    'We meet at the shadow. In fog, we do not meet.',
  ],
  zoo: [
    'The train is a hundred years old. The driver is catching up.',
    'I came for the lions. They came for the shade.',
    'It goes round once. My son says that is not enough. Forty times now.',
    'He blew the whistle at a goose. The goose blew back.',
  ],
  creek: [
    'He lives on a boat. His rent goes up with the tide.',
    'I fell in once. I glowed until Thursday.',
    'They raise the bridge for one mast. Three hundred cars. One mast.',
    'All of this was a rail yard. Now it is all rowing machines.',
  ],
  excelsior: [
    'Nobody comes here by accident. Except you, maybe.',
    'My doctor said fewer doughnuts. I found another doctor.',
    'The 52 is coming. It has been coming since 1978.',
    'Three bakeries and one gym. We know who is winning.',
  ],
  mclaren: [
    'Second largest park in the city. Do not tell anybody.',
    'I told a friend I was in the park. He went to the wrong one.',
    'The tower is blue so that you can find it. Nobody has.',
    'We lose a dog a week here. They come back happier.',
  ],
  balboa: [
    'Three lines stop here. I have been on all of them by mistake.',
    'It is a station, a freeway and a college. Pick two.',
    'That tram is on its break. So am I.',
    'I am changing here. Not lines. As a person.',
  ],
  valley: [
    'We call it Viz. You may call it Visitacion Valley.',
    'Six blocks of garden, end to end. We counted them slowly.',
    'The T comes all the way out here. Then it needs a rest.',
    'My grandmother grew that chard. She is watching you.',
  ],
  candlestick: [
    'There was a stadium here. The wind won.',
    'I saw the last game. I found my car in the spring.',
    'You do not come here for the weather. The weather comes for you.',
    'Hold on to your hat. No, with both hands.',
  ],
  rodeo: [
    'It says palace, it says cow. Neither is home.',
    'One foot over there and you are in another county.',
    'The horse paid less for parking than I did.',
    'I came for the roller derby. I stayed because of the ankle.',
  ],
});

const DOING: Readonly<Partial<Record<ExtraDoing, Lines>>> = Object.freeze({
  walk: ['Nine thousand steps. My couch does not believe me.', 'Just a walk. A walk with goals.'],
  jog: [
    'Cannot. Stop. My watch. Is watching.',
    "I'm not fast, I'm consistent. Consistently not fast.",
    'Talk. Later. Breathing. Now.',
  ],
  skate: [
    'I know how to start. Ask me about stopping. No, do not.',
    'Low knees, high hopes!',
    'If I stop, I fall. So hi, and bye!',
  ],
  ride: [
    'On your left! Sorry. Force of habit.',
    'It has twenty-one gears. I have met two.',
    'All downhill from here. I checked. It is not.',
  ],
  sit: ['This bench is taken. By joy. Sit anyway.', 'I am resting. Between two other rests.'],
  lounge: [
    'I would get up, but then who would be lying here?',
    'This is the good half of the blanket.',
    'Cheese? It has been in the sun, like us.',
  ],
  lie: [
    'That cloud looks like a pitch deck.',
    'You are standing in my vitamin D.',
    'I am not asleep. I am reviewing the sky.',
  ],
  drum: [
    'It is in seven. Or we are lost. It is one of those.',
    'Do not clap. Every time someone claps, we speed up.',
  ],
  dance: ['Nobody taught me this!', 'There are no steps. That is the first step.'],
  play: ['We take requests. We do not play them.', 'I practise at home. The neighbours moved.'],
  juggle: [
    'Three is a hobby. Four is a cry for help.',
    'Do not look at me. Look at the pins. Do not look at the pins.',
  ],
  throw: ['Go long! No, longer. The other long.', 'It is all in the wrist. Mine is on order.'],
  'tai-chi': [
    'Slowly. More slowly. You are doing it already.',
    'I am parting the wild horse. It takes a while.',
    'Breathe in. Hold the fog. Breathe out.',
  ],
  row: [
    'We have been round four times. Nobody told us how to park it.',
    'He steers, I apologise.',
    'It has pedals! It is a bicycle that gave up.',
  ],
  serve: ['Next! Oh. You are the whole line.', 'Cash, card or a good story.'],
  kite: ['It is not stuck. It is resting up there.', 'I am not flying it. We are negotiating.'],
  fire: ['Smoke follows whoever forgot the marshmallows.', 'Pull up some sand. Mind the hot sand.'],
  swim: ['Water is fine! I can no longer feel it.', 'That was a wave. You should have seen it.'],
});

const CHILD: Lines = Object.freeze([
  'I can run faster than you. Watch. No, watch.',
  'My ice cream fell. The bird has it now. We are friends.',
  'Are you a grown-up or just tall?',
]);

const SEATED = Object.freeze({
  bumped: ['I am SITTING here!', 'Mind the blanket!', 'That was my sandwich hand.'],
  missed: ['This is a PARK!', 'Not on the GRASS!', 'I was lying DOWN!'],
});
const ROLLING = Object.freeze({
  bumped: ['I have no brakes, friend!', 'Wheels! These are WHEELS!'],
});

export function extraVoice({ place, doing, isChild, isSeated }: Extra): ReactionVoice {
  const rolling = doing === 'skate' || doing === 'ride';
  return {
    ...STRANGER_VOICE,
    ...(isSeated ? SEATED : rolling ? ROLLING : {}),
    // In 1896 nobody has a couch that counts his steps.
    again: isChild ? CHILD : [...(place === 'baths' ? [] : (DOING[doing] ?? [])), ...PLACE[place]],
  };
}
