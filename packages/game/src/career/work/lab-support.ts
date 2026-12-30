/**
 * The mail a lab gets: other labs, neighbours, people who sell freezers, and a school.
 *
 * It is read by whoever runs the desk and not by a scientist, so nothing in here needs any
 * chemistry. What decides it is on the ticket or in the brief. Nobody asks for a doctor, and
 * whoever does is told that this is not the place.
 */

import { bad, best, fine, shift, ticket } from './ticket.js';
import type { SupportTemplate } from './types.js';

export const labSupportShifts: readonly SupportTemplate[] = Object.freeze([
  shift(
    {
      id: 'lab-support-shared-bench',
      level: 2,
      title: 'Whose bench is it',
      brief:
        'Eleven small companies share one lab, and you are the calendar. Bench 6 is under repair until Friday. The cold room is for boxes with a name on.',
      timeS: 250,
      patienceS: 42,
    },
    ticket(
      'Bench 4',
      'Somebody has booked bench 6 for me on Thursday. It says so in the calendar, in green.',
      bad(
        'Green means that it is confirmed, so it is all yours. See you on Thursday, and good luck!',
        'He sets up on bench 6. It is a hole.',
      ),
      fine(
        'Bench 6 is not quite ready yet, as far as I know.',
        'He asks again on Wednesday, and on Thursday from inside the hole.',
      ),
      best(
        'Bench 6 is out until Friday. I have moved you to bench 2, same hours.',
        'He is on bench 2 at nine. He likes the light.',
      ),
    ),
    ticket(
      'Cold room, shelf 3',
      'There is a box in here with no name on it, and it is ticking.',
      best(
        'Leave it, step out, and I will come and look right now.',
        'It is an egg timer. The egg is done.',
      ),
      bad(
        'Could you put it on the shelf for boxes without names?',
        'He carries it there at arm’s length.',
      ),
      fine(
        'Do you know who was in there last? Maybe it is best to ask them about it first.',
        'He does. It takes four calls to find her egg timer.',
      ),
    ),
    ticket(
      'Ines, bench 9',
      'My centrifuge is walking again. It is at the edge of the bench and it looks determined.',
      fine(
        'I will put in a request to have it serviced.',
        'It arrives on the floor before the request does.',
      ),
      best(
        'Stop it, and check that the tubes are opposite each other.',
        'One was missing. It stays home now.',
      ),
      bad(
        'They do that. It is a sign that they are working, and it means no harm by it.',
        'It is now working next door.',
      ),
    ),
    ticket(
      'The one with the plants',
      'Can I keep forty tomato plants in the hall? It is only for the experiment. And some salad.',
      best(
        'Not in the hall, it is the way out. The roof has sun and a tap.',
        'The roof smells of July. The hall is a hall.',
      ),
      fine(
        'I am afraid that the hall has to stay clear.',
        'He takes them home. It is a small home.',
      ),
      bad(
        'What a nice idea! Just leave a gap.',
        'The gap is eight inches. The fire marshal is not.',
      ),
    ),
    ticket(
      'Bench 2',
      'Who finished my ethanol? It had my name on, and a face with angry eyebrows.',
      bad(
        'I am sure that nobody meant to. Would it help to draw the face a little less angry?',
        'Somebody draws a second face. It is yours.',
      ),
      fine(
        'I can ask around in the kitchen at lunch.',
        'Everybody looks at the ceiling. It is a good ceiling.',
      ),
      best(
        'I will get you a new bottle today, and a shared one with no face for everybody else.',
        'The shared one is empty by Friday. Hers is full.',
      ),
    ),
    ticket(
      'Night shift',
      'I have cells until 2 am and the lights go off at ten. I am asking for the cells.',
      fine(
        'There is a switch at the far end that turns them on again.',
        'Every fifteen minutes. He is fit now.',
      ),
      best(
        'I have set your bay to stay on until three.',
        'One bay is lit all night, like a small theatre.',
      ),
      bad(
        'Cells do not mind the dark, so there is really nothing to worry about.',
        'The cells do not. He has walked into a cart.',
      ),
    ),
    ticket(
      'Somebody, bench 7',
      'Is it all right to eat at the bench if it is only a banana?',
      bad('A banana comes in its own packaging, so yes.', 'By Tuesday it is noodles.'),
      best(
        'No. Kitchen, two doors down, and it has chairs.',
        'She discovers the kitchen. And the others.',
      ),
      fine(
        'I think there is a sign about it somewhere.',
        'There is. She reads it, and finishes the banana.',
      ),
    ),
    ticket(
      'A new company',
      'We are two people and one idea. Do we get a whole bench, or how does it work?',
      fine(
        'It is all in the handbook, page 31 onwards.',
        'They read it. On page 40 they have a second idea.',
      ),
      bad(
        'That rather depends. How big is the idea, and could you maybe have it standing up?',
        'They look at each other. It was a small question with large feet.',
      ),
      best(
        'Half a bench each month, and more when you need it. I will show you round at two.',
        'They bring their own stool. They will do fine.',
      ),
    ),
  ),
  shift(
    {
      id: 'lab-support-freezer-alarm',
      level: 3,
      title: 'Freezer five is warm',
      brief:
        'It is Saturday, and freezer five is at minus sixty-one and rising. Freezer eight has room. Below minus sixty nothing is lost, so there is about an hour.',
      timeS: 240,
      patienceS: 38,
    },
    ticket(
      'Freezer five',
      'ALARM. Minus sixty-one. This message is sent every minute until somebody does something.',
      fine(
        'Mute it, and write to everybody who has a box in there.',
        'They all write back. It is minus sixty.',
      ),
      bad('Mute it. It is Saturday.', 'It is very quiet. It is a quiet, warm Saturday.'),
      best('Call Kenji and tell him that eight has room.', 'He is on his way, in slippers.'),
    ),
    ticket(
      'Kenji, in slippers',
      'I am at the door and my badge does not work at weekends. Nobody told my badge about this.',
      best(
        'Opened it from here. Freezer five is on your left.',
        'Forty seconds. The slippers squeak.',
      ),
      fine(
        'The guard has a key. He is on his round.',
        'The guard comes in nine minutes, and they were long.',
      ),
      bad(
        'Badges are Facilities, and they are back on Monday.',
        'He is looking at you through the glass.',
      ),
    ),
    ticket(
      'Sunniva, first week',
      'I came to help. Which boxes first? There are sixty and they all say IMPORTANT.',
      bad(
        'Start with the most important ones and then do the others after that.',
        'She reads all sixty lids with the door open.',
      ),
      best(
        'Top shelf down, all of them, door shut in between.',
        'Sixty boxes in eleven trips. None is wet.',
      ),
      fine('Ask Kenji, he knows them by name.', 'He does. He tells her some of the names.'),
    ),
    ticket(
      'Box 12',
      'Hi, I am in Lisbon. Is my box all right? It is my whole thesis. No pressure.',
      bad(
        'Every single box is completely fine, I promise!',
        'You have not looked. She can tell, from Lisbon.',
      ),
      fine('We are working on it. More later.', 'She sits by the sea and looks at her phone.'),
      best(
        'It is in freezer eight since 11:20. Here is a photo.',
        'She cries a bit, in a good way, in Lisbon.',
      ),
    ),
    ticket(
      'The repair line',
      'All our technicians are busy. Is this an emergency? Please answer YES or MONDAY.',
      best('YES. It is at minus sixty and going up.', 'A van turns round on the bridge.'),
      bad('MONDAY, if that suits you better.', 'It suits them very well.'),
      fine(
        'It is a freezer, and it is not freezing.',
        'That is neither YES nor MONDAY. They ask again.',
      ),
    ),
    ticket(
      'Kenji',
      'One box in five has nobody’s name on it. It is taking up a shelf in eight. Can it go?',
      fine(
        'I would leave it out on the bench for now.',
        'It thaws. In it is a cake. It was a good cake.',
      ),
      best(
        'No. Label it "found in five, today" and give it the bottom shelf.',
        'On Monday its owner nearly hugs you.',
      ),
      bad('If nobody has missed it, nobody will.', 'On Monday somebody does, at some length.'),
    ),
    ticket(
      'The repair van',
      'It was the plug. Somebody had plugged in a phone charger instead. It happens a lot.',
      bad(
        'Whose phone was it? I would like to have a word with whoever it was.',
        'Everybody looks at their phone. Nobody learns anything.',
      ),
      fine(
        'Thank you for coming out on a Saturday.',
        'He nods. The plug is still an ordinary plug.',
      ),
      best(
        'Could you fit a cover over that plug while you are here?',
        'Four screws. It never happens again.',
      ),
    ),
    ticket(
      'Everyone, 14:10',
      'What happened? I have 63 messages from a freezer.',
      best(
        'Freezer five lost power. Every box is in eight, and nothing went over minus sixty.',
        'Sixty people put their phones down again.',
      ),
      bad('Long story!', 'They would like the long story now. All sixty.'),
      fine(
        'It has been dealt with, and nobody needs to come in. Do have a good weekend, all of you.',
        'Eleven of them drive in to see for themselves.',
      ),
    ),
  ),
  shift(
    {
      id: 'lab-support-school-visit',
      level: 2,
      title: 'Twenty-four ten-year-olds',
      brief:
        'A school class comes to see the lab on Thursday at ten. They may touch the microscopes and the onion. They may not touch the robot, and the robot may not touch them.',
      timeS: 250,
      patienceS: 42,
    },
    ticket(
      'Mr. Abiola, class 5b',
      'Will there be explosions? I have been asked to ask. By all of them.',
      bad(
        'No. This is a serious place of research, and explosions are not a part of that.',
        'He reads it out. You can hear it from here.',
      ),
      best(
        'No, but there will be dry ice in a bucket, and it is very foggy.',
        'He writes back in capitals. They dictated it.',
      ),
      fine('Not planned ones.', 'Four parents have written to the school.'),
    ),
    ticket(
      'Noor, 10',
      'Can I hold a brain?',
      best(
        'We have an onion. You can take it apart.',
        'She has brought her own knife. Taken away.',
      ),
      fine('Not this time, sorry!', 'She will be back. She has written down the address.'),
      bad(
        'Please have your teacher contact us with any requests of that kind.',
        'He says that he would like to hold one too.',
      ),
    ),
    ticket(
      'A parent',
      'My son is allergic to nuts. Is there anything in the lab he should not go near?',
      fine('Food is not allowed in there at all.', 'True. The snack was going to be in the hall.'),
      bad(
        'Quite a lot of things in here, to be honest, but not because of the nuts.',
        'He now has a cough. She has decided so.',
      ),
      best(
        'No nuts in the lab, and I will tell the kitchen about the snack.',
        'It is apples now. He takes two.',
      ),
    ),
    ticket(
      'Pilar, proteins',
      'Do I have to give a talk? I have 80 slides. I can do it in four hours.',
      bad('That sounds perfect!', 'By slide 9 two of them are under the table.'),
      best(
        'Ten minutes, no slides, and bring the sticky one.',
        'It is on the ceiling now. They ask for her name.',
      ),
      fine('Could you maybe make it a bit shorter?', 'She gets it down to seventy slides.'),
    ),
    ticket(
      'The robot’s person',
      'If twenty-four of them wave at it, it will stop. It stops when it sees a hand.',
      best(
        'Then they wave, and it stops. That is the best part.',
        'It stops eleven times. They cheer each time.',
      ),
      bad(
        'Can you turn that off for the morning? It would look so much better if it kept going.',
        'He does not answer. He is right not to.',
      ),
      fine('We could keep them behind the glass.', 'They wave from there. It sees them anyway.'),
    ),
    ticket(
      'Coat supplies',
      'We have 24 lab coats in stock, in adult sizes only. Shall we send them?',
      fine('Yes please, better than none.', 'Twenty-four small ghosts walk in.'),
      bad(
        'Can you wash them hot, so that they shrink?',
        'They can, and they do. They are now doll coats.',
      ),
      best(
        'Yes, and twenty-four clothes pegs for the sleeves.',
        'All of them have hands. One wants to keep it.',
      ),
    ),
    ticket(
      'Mr. Abiola',
      'We are 26 now. Two came along by themselves, and I would rather not know from where.',
      bad(
        'The list says twenty-four, and I am afraid that the list is what we go by here.',
        'Two of them stand in the hall and look at a plant.',
      ),
      fine('I will have to ask somebody about that.', 'By the time somebody answers they are 27.'),
      best(
        'Two more goggles are at the front. Count them again on the way out.',
        '26 in, 26 out. Not the same 26.',
      ),
    ),
    ticket(
      'Noor, 10, afterwards',
      'It was good. How do I get to work there? I can start on Saturday.',
      fine(
        'Study hard at school, above all in mathematics, and then apply in about twelve years!',
        'She has heard that before, from people without a robot.',
      ),
      best(
        'Look at things and write down what you saw. Send us the first page.',
        'Four pages on a snail. They are up on the freezer.',
      ),
      bad('We are not hiring at the moment.', 'She has asked for that in writing.'),
    ),
  ),
  shift(
    {
      id: 'lab-support-lost-order',
      level: 3,
      title: 'Signed for by D. Uck',
      brief:
        'You order what the lab needs. Cold things may stand in the lobby for one hour. Nothing over 500 dollars without a yes from Ruth.',
      timeS: 240,
      patienceS: 38,
    },
    ticket(
      'Lobby',
      'A box marked KEEP FROZEN has been here since 9:20. It is ten. It is making a puddle of fog.',
      best(
        'Twenty minutes left. I am coming down now.',
        'It goes into the cold at 10:09, still smoking.',
      ),
      fine(
        'Is there somebody down there who could bring it up to us when they get a moment?',
        'There is, at 10:19. He took the stairs.',
      ),
      bad(
        'Could you put a towel under it? We do not want the floor to get wet.',
        'The towel is dry. The box is warm. Well done, towel.',
      ),
    ),
    ticket(
      'Anton, robot',
      'I need tips. The robot uses 960 a night and there are 200. I may have waited a little.',
      fine(
        'I will order some more this afternoon.',
        'They come tomorrow. Tonight the robot does two rows.',
      ),
      best(
        'Bench 9 has ten boxes to spare. More come tomorrow.',
        'It runs all night, on borrowed tips.',
      ),
      bad(
        'Can it wash them? Two hundred is a lot of tips, if you look at it from the right side.',
        'He looks at you the way the robot would.',
      ),
    ),
    ticket(
      'A freezer salesman',
      'Our best offer: 9,800 dollars, but only if you say yes today. I am outside, by the way.',
      bad(
        'Yes! That does sound like a good price, and it would be a pity to send you away.',
        'It does not fit through the door. Neither does he.',
      ),
      fine('We are not interested, thank you.', 'He leaves you a pen. The pen is frozen.'),
      best(
        'Send it in writing. Ruth decides, and never on the same day.',
        'It is 7,900 by the evening.',
      ),
    ),
    ticket(
      'The carrier',
      'Your parcel was delivered and signed for by D. UCK. Is there a problem?',
      fine('We have nobody here of that name.', 'They note that. They note it as "resolved".'),
      bad(
        'No, no problem at all, that is one of ours. He signs for everything here.',
        'It is, in a way. The parcel is still gone.',
      ),
      best(
        'Which door did he leave it at? Please send the photo.',
        'The bakery. They had begun to wonder.',
      ),
    ),
    ticket(
      'Pilar',
      'They have sent 500 litres. I ordered 500 millilitres. It is in the car park, on wheels.',
      best(
        'Refuse it, and I will have the small one sent today.',
        'The truck leaves. It takes several turns.',
      ),
      bad('Is that not simply cheaper by the litre?', 'It is. You have it until 2061.'),
      fine(
        'I will write and ask them for a refund.',
        'They agree to it once it is back. It is on wheels.',
      ),
    ),
    ticket(
      'Accounts',
      'What is "1 x BSA, fridge"? It is 340 dollars. We thought it was a motorcycle.',
      bad(
        'You had better ask one of the scientists. They will be glad to explain it to you.',
        'They ask all of them. Each explains it for an hour.',
      ),
      best(
        'A protein, for the assays. It is under the limit and I ordered it.',
        'They are a little disappointed.',
      ),
      fine(
        'It is something that they need in the lab.',
        'It is paid, with a small question mark next to it.',
      ),
    ),
    ticket(
      'Kenji',
      'Can we get liquid nitrogen on Mondays instead? On Wednesdays I have a dentist.',
      fine(
        'Somebody else can take it on Wednesdays.',
        'Somebody else forgets, once, and it is a memorable once.',
      ),
      bad('Can the dentist not move?', 'The dentist cannot. Kenji cannot speak either.'),
      best(
        'Changed. From next week it is Mondays at ten.',
        'It comes at ten. He smiles with both sides.',
      ),
    ),
    ticket(
      'Bakery next door',
      'We still have a box of yours. It is humming, and the dough next to it looks wonderful.',
      bad(
        'Oh, keep it, if it is doing you good!',
        'It was a 2,000 dollar shaker. The rolls are superb.',
      ),
      fine(
        'Thank you, we will pick it up some time this week.',
        'By Thursday it has a name and a shelf.',
      ),
      best(
        'I will fetch it at noon. Could I also have six of those rolls?',
        'Seven. One did not make it back.',
      ),
    ),
  ),
  shift(
    {
      id: 'lab-support-press-day',
      level: 4,
      title: 'It works in a dish',
      brief:
        'The lab has published something small and true: a protein folds, in a dish. It is not a medicine. That is the sentence for today.',
      timeS: 230,
      patienceS: 34,
    },
    ticket(
      'A morning programme',
      'We would love to have you on! Title of the segment: THE END OF ALL ILLNESS. Is that okay?',
      fine('We cannot do television today, sorry.', 'They do it without you. The title stays.'),
      best(
        'Not with that title. It folds, in a dish. We can explain that.',
        'Three minutes, one dish, no miracle.',
      ),
      bad('Could you add a question mark?', 'They could. It is now THE END OF ALL ILLNESS?'),
    ),
    ticket(
      'A man in Ohio',
      'My sister is ill. Can she have some of it? We could drive.',
      best(
        'I am sorry, but no. It is not a medicine. Her doctor is the one to ask.',
        'He writes back: thank you for saying it straight.',
      ),
      bad(
        'Not yet, but stay hopeful! These things can go quicker than anybody thinks.',
        'He has packed the car.',
      ),
      fine('This is only basic research.', 'He asks what that means. He asks it twice.'),
    ),
    ticket(
      'Another lab',
      'We tried it and it does not fold. We used tap water. Should that matter?',
      bad('It works for us!', 'They publish that it does not. You are in the footnotes.'),
      fine('Everything is described in the paper.', 'It is, on page 11, in grey.'),
      best(
        'It does. Use pure water, and tell us how it goes.',
        'It folds on Friday. That makes two of you.',
      ),
    ),
    ticket(
      'An investor',
      'Is it a platform? Tell me that it is a platform. I have a lunch at one.',
      best(
        'It is one protein. Ask again when it is two.',
        'He puts it in the calendar. He really does.',
      ),
      fine('I will pass that on to the founders.', 'They read it at two. The lunch was at one.'),
      bad('It is absolutely a platform.', 'By dinner you are the leading platform in dishes.'),
    ),
    ticket(
      'A reporter',
      'I have a deadline in ten minutes. In one sentence, for my mother: what did you do?',
      bad(
        'We observed cooperative refolding under near-physiological conditions.',
        'His mother calls. She would like a word.',
      ),
      best(
        'We found out how a tiny thing folds itself, like a shirt.',
        'It is the headline. His mother likes it.',
      ),
      fine('There is a summary on our page.', 'He has nine minutes. It has nine paragraphs.'),
    ),
    ticket(
      'Pilar, whose protein it is',
      'They have spelled my name wrong in the paper. In OUR paper. It says Pillar.',
      fine('Oh no. At least the protein is right.', 'She does not find that this is the moment.'),
      bad('It is only one letter.', 'So is the difference between a pan and a pen. She has a pen.'),
      best(
        'I have asked the journal to correct it today, and sent the proof.',
        'Fixed by four. She frames it.',
      ),
    ),
    ticket(
      'Somebody very excited',
      'Will it make me live for ever? Yes or no is fine.',
      bad('There is no evidence against it.', 'You are quoted. By name. On a very colourful page.'),
      fine(
        'That is not what the study was about.',
        'He asks if that is a no. He would like it in bold.',
      ),
      best('No.', 'He says thanks. He had plans for Sunday anyway.'),
    ),
    ticket(
      'Ruth, 17:50',
      'What do I tell the team about today? In two lines. They are at the good cake.',
      best(
        'It was read, it was understood, and one other lab has said they will try it.',
        'She reads it out. Somebody claps with a fork.',
      ),
      fine(
        'That we had 212 messages, and that I answered them all.',
        'They clap politely. For you, at least.',
      ),
      bad(
        'That we are famous, and that this time next year nobody here will take the bus!',
        'They look round for whoever is.',
      ),
    ),
  ),
]);
