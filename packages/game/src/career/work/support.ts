/**
 * People who want something, and three things one could say to them.
 *
 * The best answer deals with what was asked, or with what was meant. The fine one is not wrong.
 * The bad one is often the polite one. What decides it is always on the ticket or in the brief: a
 * rule, a date, or somebody quietly mentioning the thing that matters.
 *
 * Some shifts are one story told in order, so the tickets are to be asked in the order they have.
 */

import type { SupportTicket } from '@grandfun/engine';

import type { SupportTemplate } from './types.js';

type Answer = SupportTicket['answers'][number];
type Ticket = Omit<SupportTicket, 'id'>;

const best = (say: string, after: string): Answer => Object.freeze({ say, quality: 'best', after });
const fine = (say: string, after: string): Answer => Object.freeze({ say, quality: 'fine', after });
const bad = (say: string, after: string): Answer => Object.freeze({ say, quality: 'bad', after });

const ticket = (from: string, text: string, ...answers: readonly Answer[]): Ticket => ({
  from,
  text,
  answers: Object.freeze(answers),
});

const shift = (
  about: Omit<SupportTemplate, 'tickets'>,
  ...tickets: readonly Ticket[]
): SupportTemplate =>
  Object.freeze({
    ...about,
    tickets: Object.freeze(
      tickets.map((asked, i) => Object.freeze({ id: `${about.id}-${String(i + 1)}`, ...asked })),
    ),
  });

export const supportShifts: readonly SupportTemplate[] = Object.freeze([
  shift(
    {
      id: 'support-wet-tents',
      level: 2,
      title: 'Wet tents',
      brief:
        'You answer for a shop that rents out tents. It has rained since Thursday. Bringing one back wet costs nothing.',
      timeS: 250,
      patienceS: 42,
    },
    ticket(
      'Dana, in a field',
      'There are eleven poles and the drawing shows nine. It is raining on the drawing.',
      bad(
        'Are you sure that it is one of our tents?',
        'She sends a photo of the bag. It has your name on it.',
      ),
      best(
        'The two short ones are spares. Cross the long ones first.',
        'She sends a photo of a tent. It is very nearly a tent.',
      ),
      fine(
        'There is a good video of it on our site. I will send you the link.',
        'She watches it twice, in the rain. The tent is up by nine.',
      ),
    ),
    ticket(
      'Owen',
      'We are bringing it back soaked. Nobody told us to dry it. What is that going to cost us?',
      best(
        'Nothing. Drop it by the door, open, and we will hang it up.',
        'He drops it by the door, open. He had practised an argument.',
      ),
      fine(
        'Do not worry about it, we can have a look when you get here.',
        'He worries about it for forty miles.',
      ),
      bad(
        'Drying is covered on page four of the rental agreement.',
        'Page four says that it is free. He reads it to you.',
      ),
    ),
    ticket(
      'Priya',
      'The zip is stuck and my husband is inside.',
      fine(
        'Bring it in tomorrow and we will swap the tent.',
        'He spends the night. He says he slept well, which worries her.',
      ),
      bad(
        'Please do not force the zip, as repairs are charged to the renter.',
        'She forces the zip.',
      ),
      best(
        'Rub soap or a candle on the teeth, then pull from the bottom.',
        'He is out. He asks what year it is.',
      ),
    ),
    ticket(
      'Hal',
      'Can I keep it two more days? The river has moved and the car is on the other side of it.',
      best(
        'Keep it. Is your tent on the high side?',
        'It was not. It is now. He sends his regards from the high side.',
      ),
      bad(
        'Unfortunately somebody else has booked it from noon tomorrow.',
        'They do not get it either. There is a river.',
      ),
      fine(
        'Two more days is $36. I can put it on the same card.',
        'He pays. He mentions later that he moved it uphill himself, at three.',
      ),
    ),
    ticket(
      'Sofia',
      'We put it up in the living room to practise. It does not go through the door.',
      bad('How did you get it in there?', 'She explains how. It is still in there.'),
      fine(
        'Our driver can come and have a look on Monday.',
        'They eat in it until Monday. The children ask if it can stay.',
      ),
      best('Poles out first. Then it is only a blanket.', 'There is a pause, and then: “Oh.”'),
    ),
    ticket(
      'Ray, somewhere with trees',
      'The tent smells. My kids say that it smells of bear. We have a salami in here.',
      fine(
        'It is the waterproofing. That goes off after a day or so.',
        'It was the waterproofing. They sleep in the car all the same.',
      ),
      best(
        'The smell is ours. The salami goes in the car, tonight, shut.',
        'The salami sleeps in the car. In the morning there are prints round the car.',
      ),
      bad(
        'There have been no bears reported in your area this season.',
        'He had not told you his area.',
      ),
    ),
    ticket(
      'Lin',
      'I pressed BOOK three times because nothing happened. Do I have three tents?',
      fine(
        'It can take a few days for extra bookings to drop off.',
        'She checks each morning. On the third day she has one tent.',
      ),
      bad(
        'I can see three tents, yes. We look forward to seeing you!',
        'She has one husband and a small car.',
      ),
      best(
        'You did. Now you have one, and the money for two.',
        'She writes back one word. It is “phew”.',
      ),
    ),
    ticket(
      'Marguerite',
      'I have rented from you for twenty years and never written. The new pegs are very good.',
      best(
        'I will tell the person who chose them. She fought for those pegs.',
        'She did, for a year. She has printed it out.',
      ),
      fine(
        'Thank you so much for taking the time to share your feedback with us.',
        'She has had that sentence before, from her bank.',
      ),
      bad('I am sorry to hear that. What is wrong with the pegs?', 'She reads her message again.'),
    ),
  ),
  shift(
    {
      id: 'support-last-van',
      level: 2,
      title: 'The last van',
      brief:
        'You answer for a florist. Tomorrow is Mother’s Day. The last van leaves at four, and the roses are gone.',
      timeS: 260,
      patienceS: 40,
    },
    ticket(
      'Theo, 3:41 pm',
      'Is it too late? Please say no.',
      fine(
        'You still have nineteen minutes, if you use the order form.',
        'He uses the order form. He makes it with one minute left, and no card.',
      ),
      best('No. Address first, then a colour.', 'He is done at 3:44. He had no idea it was easy.'),
      bad(
        'Not at all! Just create an account and you are ready to go.',
        'It sends him a code. It is now 3:58. The code is for his old phone.',
      ),
    ),
    ticket(
      'Bea',
      'I ordered roses and you sent tulips. She says that she loves them. I know that voice.',
      best(
        'The roses ran out and we should have asked. Peonies, today, on us?',
        'Peonies. The voice is a different voice.',
      ),
      bad(
        'If roses are not available, we replace them with something of equal value.',
        'Not of equal value to her mother.',
      ),
      fine(
        'Sorry about that. I have refunded the tulips.',
        'Bea has her money. Her mother has tulips.',
      ),
    ),
    ticket(
      'Anton',
      'What do I write on the card? We have not spoken since August.',
      bad('How about: “Sorry about August.”', 'It was not about August.'),
      fine(
        'Most people go for “With love” and their name.',
        'It arrives with love and his name. She puts it on the shelf. It is a start.',
      ),
      best(
        '“Thinking of you. I will call on Sunday.” And then call.',
        'He calls. It takes two hours. Somebody cries, then somebody laughs.',
      ),
    ),
    ticket(
      'Carla',
      'If she is out, leave them with a neighbour. NOT number 12. Never number 12.',
      fine(
        'I will let the driver know.',
        'The driver knows. He leaves them at 10. Number 10 is friends with 12.',
      ),
      best(
        'Not 12. It is on the box now, in red, on two sides.',
        'They go to number 8. Number 12 watches through the curtain.',
      ),
      bad(
        'We will leave them with whichever neighbour is at home.',
        'Number 12 is always at home. That is part of it.',
      ),
    ),
    ticket(
      'June',
      'My mother died in March. Your reminder came this morning. Could you please stop them?',
      bad(
        'We are so sorry for your loss. Our sympathy bouquets start at $45.',
        'She does not answer. She was a customer for eleven years.',
      ),
      best(
        'I have taken you off myself. There will not be another. I am sorry.',
        'There is not another. She writes back in autumn, for bulbs.',
      ),
      fine(
        'Of course. The link to unsubscribe is at the bottom of every email.',
        'She has to open it again to find the link.',
      ),
    ),
    ticket(
      'Rafael',
      'Can you send the same bouquet to two addresses, and not tell either about the other?',
      best(
        'Yes. Two boxes, two cards. What goes on each?',
        'His mother and his stepmother. He has done this for ten years.',
      ),
      fine(
        'That works if you put it in as two separate orders.',
        'He puts in two orders. He mixes up the cards. It is his own doing.',
      ),
      bad(
        'I am not sure that I should be helping with that.',
        'It is for his mother and his stepmother. He finds another florist.',
      ),
    ),
    ticket(
      'Nell',
      'I sneeze at everything. What can I carry up four flights and still say hello at the top?',
      bad(
        'Lilies are our most popular choice today, and they smell wonderful.',
        'She is heard on every floor.',
      ),
      fine(
        'You could take chocolates. We have those at the counter.',
        'Her mother likes them. She had told the neighbours there would be flowers.',
      ),
      best(
        'An orchid. No scent, and it comes with its own pot.',
        'She says hello at the top. It is even audible.',
      ),
    ),
    ticket(
      'Moira',
      'I am the mother. Is something coming tomorrow? I only need to know whether to bake.',
      fine(
        'I am afraid that I cannot talk about other people’s orders.',
        'She bakes anyway. She would have liked to be sure.',
      ),
      best(
        'I cannot say what is coming. I can say that I would bake.',
        'She bakes. She acts surprised, quite well.',
      ),
      bad(
        'Yes! Peonies from Daniel, between ten and twelve.',
        'She acts surprised, badly. Daniel had wanted to see her face.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-lost-property',
      level: 2,
      title: 'One shoe, one trombone',
      brief:
        'You answer for the lost property of a bus line. People get a thing back when they can tell you something about it that you have not told them.',
      timeS: 260,
      patienceS: 42,
    },
    ticket(
      'Walt',
      'I left a black umbrella on the bus.',
      bad(
        'Good news, we have it here! Come by any time.',
        'It is not his. He takes it, as did the man before him.',
      ),
      fine(
        'You are welcome to come and look through them. We open at nine.',
        'He looks through thirty-one umbrellas. He finds it at twenty-nine.',
      ),
      best(
        'We have thirty-one. What is the handle like?',
        'It is a duck. One of the thirty-one is a duck.',
      ),
    ),
    ticket(
      'Ida',
      'I lost a trombone. Please tell me that somebody has it and is not playing it.',
      best(
        'Somebody has one. What else is in the case?',
        'Half a sandwich and a hymn book. It is hers. So is the sandwich.',
      ),
      bad(
        'Is yours silver, with a dent, in a case with green lining?',
        'It is now. It would have been anybody’s.',
      ),
      fine(
        'One was handed in. Please bring some identification.',
        'Her passport does not mention a trombone. It takes a while.',
      ),
    ),
    ticket(
      'Mr Fitch',
      'The shoe on your list is mine. I am wearing the other one.',
      fine(
        'Then come by before six, and bring the other one.',
        'He brings it the only way he can. It takes him an hour.',
      ),
      best(
        'Send me a photo of the one you are wearing.',
        'Same shoe, other foot. He gets it back by van.',
      ),
      bad('Can you prove that you own a shoe?', 'He owns a shoe. That is the trouble.'),
    ),
    ticket(
      'Paloma',
      'My son left a drawing on the back seat. It is not worth anything. He is five.',
      bad(
        'We only keep items with a value of more than ten dollars.',
        'You hear her tell him. You hear him ask how much ten dollars is.',
      ),
      best(
        'What is on it? I will go through the paper box now.',
        'A bus with a face. It was third from the top. You kept a copy.',
      ),
      fine(
        'Paper goes out at six, so do come before then if you can.',
        'It is five. She runs. She makes it, with him under one arm.',
      ),
    ),
    ticket(
      'No name given',
      'I am not saying that I lost it. But has anybody, by any chance, handed in a snake?',
      fine(
        'Nobody has so far. We will call you if that changes.',
        'It changes at twenty past five, in the back row.',
      ),
      bad('Ha! You had me there for a second.', 'It was not a joke. It was a corn snake.'),
      best(
        'Which bus, and does it bite?',
        'The night bus, and no. The driver is told while he is sitting down.',
      ),
    ),
    ticket(
      'Greta',
      'Your driver has my phone. I am writing from a stranger’s. He would like his back.',
      best(
        'I have one here. What is the picture on it?',
        'A goat in a hat. That is the one. There is only one.',
      ),
      bad(
        'If you give me your passcode I can check that it is yours.',
        'She gives it to you. The stranger looks at her with pity.',
      ),
      fine(
        'It will be at the desk from nine tomorrow.',
        'She sets no alarm, because it is on the phone. She comes at noon.',
      ),
    ),
    ticket(
      'Leon',
      'There was $600 in that envelope. Your list says $400. I would like to know who counted.',
      fine(
        'I did not count it. I can find out who did, but not today.',
        'He sleeps badly. So does the person who counted.',
      ),
      bad(
        'All of our staff are honest, sir.',
        'They are. He had not said otherwise until now. Now he has.',
      ),
      best(
        'Two people. Come in, and we count it again.',
        '$400, and a receipt for shoes. He had forgotten the shoes.',
      ),
    ),
    ticket(
      'Agnes',
      'I have not lost anything. I found a glove on the bus and now I have a glove.',
      bad(
        'You may keep it. A single glove is not much use to anybody.',
        'It is no use to her, either. Somewhere there is a cold hand.',
      ),
      best(
        'Left or right? A man asked for a left one this morning.',
        'Left. He is so pleased that he sends you a photo of both hands.',
      ),
      fine(
        'You can give it to any of our drivers.',
        'She does. It rides around with him until Thursday.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-sauna',
      level: 3,
      title: 'Do not mention the sauna',
      brief:
        'You answer for a gym, in January. Leaving is free at any time. The gym would like you to mention the sauna first. That is a wish, not a rule.',
      timeS: 230,
      patienceS: 36,
    },
    ticket(
      'Rob',
      'I would like to cancel. Do not tell me about the sauna.',
      fine(
        'Done. Your rate stays open for 90 days, should you miss us.',
        'He does not miss you. He does not mind you, either.',
      ),
      bad(
        'Of course! May I just ask whether you have tried our new sauna?',
        'He tells eleven people about it. Not about the sauna.',
      ),
      best(
        'Cancelled. The 31st is your last day.',
        'He tells a friend about the gym that let him go. She joins.',
      ),
    ),
    ticket(
      'Yvonne',
      'I joined two years ago and I have never been. I am too embarrassed to come in and cancel.',
      best(
        'It is done. You do not have to come in.',
        'She goes for a walk instead. She has been going ever since.',
      ),
      fine(
        'You can also cancel online, under Account.',
        'Under Account it wants a password. That is another month.',
      ),
      bad(
        'Two years is nothing! Let us get you started with a free trainer.',
        'She agrees, out of shame. She does not come to that, either.',
      ),
    ),
    ticket(
      'Marcus',
      'My doctor says no lifting for six months. If I cancel, do I pay the joining fee again?',
      bad(
        'The bikes are not lifting. Many of our members enjoy the bikes.',
        'So you are a doctor now.',
      ),
      best(
        'Do not cancel. I will pause it, free, until July.',
        'He is back in July. He lifts something small, with great care.',
      ),
      fine(
        'You would, but it is only $40.',
        'It is only $40. He cancels, and joins one nearer home.',
      ),
    ),
    ticket(
      'Tess',
      'I am only leaving because of the man who screams at the rowing machine.',
      fine(
        'Have you tried coming at a different time of day?',
        'She comes at five. So does he. He had been told the same.',
      ),
      best(
        'We know the one. Give us a week to talk to him first?',
        'He had headphones on. He had no idea. He now rows like a librarian.',
      ),
      bad(
        'He has been with us since the beginning, and he means no harm.',
        'He stays. She does not. Nor do the four people next to her.',
      ),
    ),
    ticket(
      'Dev',
      'My wife cancelled. Was that both of us or only her? I am asking carefully.',
      bad(
        'Only her. It says here that she found one closer to work.',
        'He did not know that she had looked. He knows now.',
      ),
      fine(
        'That is really something to ask her.',
        'He was asking you so as not to have to ask her.',
      ),
      best(
        'I can only talk about yours. Yours is still running.',
        'He thinks about that. Then he asks her, over dinner, like a person.',
      ),
    ),
    ticket(
      'Carol',
      'I cancelled in November. You charged me in January. I have the email and I have all day.',
      best(
        'You are right. January goes back today, and so does December.',
        'She had not noticed December. She has nothing left to do all day.',
      ),
      bad(
        'Cancelling takes sixty days, as set out in our terms.',
        'It does not. She has the terms as well.',
      ),
      fine(
        'Could you forward me that email, so that I can look into it for you?',
        'It arrives at once. She had it ready. It is highlighted.',
      ),
    ),
    ticket(
      'Femi',
      'I am moving to a town without a gym. Could I go on paying? I like that you exist.',
      fine(
        'We do have a $5 rate for friends of the gym.',
        'He pays it for a year. He gets a sticker.',
      ),
      best(
        'Better not. Cancel, and buy the front desk a coffee when you visit.',
        'He visits in October. He brings nine coffees.',
      ),
      bad(
        'Of course, we will simply leave everything as it is.',
        'It stays as it is for six years. Then his bank writes to you.',
      ),
    ),
    ticket(
      'Joy',
      'I need to cancel for my dad. He died last week. He came every day at six. What do you need?',
      bad(
        'I am sorry. For security, only the member can cancel.',
        'You read it back after sending it. So does she.',
      ),
      fine(
        'I am sorry. A copy of the certificate would be enough.',
        'She makes another copy. She has become quick at it.',
      ),
      best(
        'Nothing. It is done. There are a few things of his in locker 40.',
        'She comes at six. Four people there know his name.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-outage',
      level: 3,
      title: 'Is it down?',
      brief:
        'You answer for a booking page that barbers use. It went down at 9:02. They will all ask the same thing. Say only what you know.',
      timeS: 240,
      patienceS: 32,
    },
    ticket(
      'Sal, 9:04',
      'Is it down or is it me?',
      best(
        'It is us. I will write again at 9:30, fixed or not.',
        'He puts the phone away. That is all he wanted to know.',
      ),
      fine('We are aware of an issue and are looking into it.', 'He asks if that means yes.'),
      bad(
        'It looks fine from here. Have you tried another browser?',
        'He tries three. He now has three browsers and no bookings.',
      ),
    ),
    ticket(
      'Nico, 9:06',
      'When will it be back?',
      bad('Ten minutes.', 'At 9:16 he writes again. He has been counting.'),
      fine('As soon as we possibly can.', 'He writes that on the door. It does not help the door.'),
      best('I do not know. Ask me at 9:30.', 'He turns the sign to OPEN and gets a pencil.'),
    ),
    ticket(
      'Ruthie, 9:09',
      'Is it down? There is a man in my chair and I cannot see what he booked.',
      bad(
        'Nearly everybody books the standard cut.',
        'He had booked the beard. There is no beard now.',
      ),
      best('It is. Ask him. He was there.', 'A trim. He had wanted a trim all along.'),
      fine(
        'It is, and I am so sorry. We are working flat out.',
        'She tells the man that you are working flat out. He nods.',
      ),
    ),
    ticket(
      'Bert, 9:15',
      'If it is down, can you just send me my list for today?',
      fine(
        'I will send it over as soon as we are back up.',
        'When you are back up, he can see it himself.',
      ),
      bad(
        'Here is last night’s copy of all the shops. Yours is in there.',
        'So are three hundred others, with phone numbers. Now there are two problems.',
      ),
      best(
        'I have last night’s copy. Which shop is yours?',
        'Fourteen names. He writes them on the mirror in soap.',
      ),
    ),
    ticket(
      'Sal, 9:22',
      'I can see it again! Is it fixed?',
      best(
        'Half fixed. Look, but do not book anything yet.',
        'It goes again at 9:24. Sal has lost nothing, and tells the others.',
      ),
      bad(
        'All fixed! Thank you for your patience.',
        'It goes again at 9:24. He would like his patience back.',
      ),
      fine('It is coming back slowly. You may still notice some problems.', 'He notices at 9:24.'),
    ),
    ticket(
      'Nico, 9:30',
      'It is 9:30.',
      bad(
        'We will share an update with you shortly.',
        'Shortly is not a time. He had one of those, and it is now.',
      ),
      best(
        'It is. We found it, we are repairing it. Next word at ten.',
        'He believes the ten, because of the 9:30.',
      ),
      fine('Nothing new yet, sorry.', 'Not much, but on the minute. He gives you until ten.'),
    ),
    ticket(
      'Wanda, 9:41',
      'The group chat says that you have been hacked. Have we been hacked?',
      fine(
        'We have no reason to believe so at this time.',
        'The group chat reads that as a yes, with lawyers.',
      ),
      bad('I am not able to comment on that.', 'The group chat is.'),
      best(
        'No. A disk is full. Dull, but nobody took anything.',
        'The group chat is disappointed and goes back to football.',
      ),
    ),
    ticket(
      'Ruthie, 9:58',
      'It is back. It booked two men for eleven. They are both here. They are looking at each other.',
      best(
        'Our doing. Whoever waits gets his cut from us.',
        'They both offer to wait. It takes a coin to settle it.',
      ),
      fine(
        'You can move one of them under Edit.',
        'She can. She has to choose which, with both of them watching.',
      ),
      bad(
        'The system does not allow two bookings at the same time.',
        'They have introduced themselves. They are both called Phil.',
      ),
    ),
    ticket(
      'Sal, 10:05',
      'All good here. What was it, in the end?',
      fine(
        'A technical issue, which has been resolved.',
        'He knows that. He was asking what it was.',
      ),
      best(
        'A full disk. Now something beeps before it fills. It should have before.',
        'He says the same thing happened to his freezer.',
      ),
      bad(
        'It was a very rare event, of a kind that nobody could possibly have seen coming.',
        'Disks fill up, says Sal. He cuts hair, and he saw it coming.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-right-and-rude',
      level: 3,
      title: 'Right, and loud about it',
      brief:
        'You answer for a moving company. Everybody is furious, and nearly everybody has a point. Answer the point.',
      timeS: 230,
      patienceS: 30,
    },
    ticket(
      'Viktor',
      'YOUR GENIUSES PUT MY BED IN THE KITCHEN. THE KITCHEN.',
      fine('I am sorry. Could you send us a photo of it?', 'It is a photo of a bed. In a kitchen.'),
      best(
        'Two people will be back at six to move it.',
        'They come at six. He has made soup. It was right there.',
      ),
      bad('I do want to help, but there is no need for capital letters.', 'THERE IS NOW.'),
    ),
    ticket(
      'Lorna',
      'Nine to eleven, you said. It is four. I am sitting on a box marked FRAGILE and so am I.',
      best(
        'They are ten minutes out, and today costs you half.',
        'Nine minutes. She is still on the box. She lets them move it last.',
      ),
      fine(
        'I am terribly sorry. The crew has had a very difficult morning.',
        'So has she. She lists it.',
      ),
      bad(
        'The times that we give are only estimates.',
        'She gives you an estimate of what she thinks of that.',
      ),
    ),
    ticket(
      'Boris',
      'Who packs a full litter tray WITH THE TOWELS? Was it a person? Did they look?',
      bad(
        'Was the litter tray clearly labelled as such?',
        'It had litter in it. And a good deal else.',
      ),
      fine(
        'We would be happy to wash the towels for you.',
        'He does not want those towels back. Not from anybody.',
      ),
      best(
        'A person, and no. We pay for the towels. How many?',
        'Six. He says that the cat is also upset, but asks for nothing.',
      ),
    ),
    ticket(
      'Denise',
      'I want the tall one’s name. He called my piano “big fella”. It is a 1911 upright.',
      fine(
        'I will pass that on to his supervisor.',
        'His supervisor also calls it that. It is what they call pianos.',
      ),
      best(
        'I will have a word. How did the 1911 get up the stairs?',
        'Without a scratch, she admits. He had taken his shoes off.',
      ),
      bad(
        'I am sure that he only meant it as a compliment to the piano.',
        'He did. She did not write in to hear that.',
      ),
    ),
    ticket(
      'Hugh',
      'You charged me for three flights of stairs. I live on the GROUND FLOOR, professor.',
      bad(
        'The crew counts the stairs when they are on site.',
        'They counted the neighbour’s. He has three flights and a smaller bill.',
      ),
      best(
        'Then $85 of that is wrong. It is on its way back.',
        'He says “good”. From Hugh, that is a hug.',
      ),
      fine(
        'Could you confirm in writing which floor you live on?',
        'He confirms it in eleven words, four of them clean.',
      ),
    ),
    ticket(
      'Angela',
      'My grandmother’s lamp is in two pieces, and do not you DARE offer me store credit.',
      best(
        'No credit. We pay to have it mended, or what it was worth. You pick.',
        'Mended. The man who does it had one like it as a boy.',
      ),
      bad(
        'I do hear you. As a gesture of goodwill I can offer you $50 in store credit.',
        'She dares you to say it again, slowly.',
      ),
      fine(
        'We are insured for that. I will send you the claim form.',
        'Nineteen pages. Page three wants the serial number of the lamp.',
      ),
    ),
    ticket(
      'Craig',
      'Useless, the lot of you. Box 14 is gone. It is in somebody’s garage by now, I bet.',
      bad(
        'Are you certain that there was a box 14?',
        'There is a 13 and there is a 15. He has laid them side by side.',
      ),
      fine(
        'I have marked box 14 as missing.',
        'It is now missing officially. It turns up on Friday, on the truck.',
      ),
      best(
        'Found it, behind the ramp. You get it tonight.',
        'It is all scarves. He had been brave about it.',
      ),
    ),
    ticket(
      'Pam',
      'Good movers. One star. Nobody said goodbye. They just LEFT.',
      fine(
        'Thank you! Would you perhaps consider changing that to four stars, or five?',
        'She considers it. She is still considering it.',
      ),
      best(
        'You are right. Goodbye, Pam. I hope the new place is kind to you.',
        'Five stars. It says: “They said goodbye.”',
      ),
      bad(
        'A farewell is not part of the standard package.',
        'She puts that sentence in the review. It does very well.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-seeds',
      level: 3,
      title: 'Lovely, and mistaken',
      brief:
        'You answer for a shop that sends seeds by post. The people who write are charming, and nearly all of them have got it wrong. Be right without winning.',
      timeS: 230,
      patienceS: 38,
    },
    ticket(
      'Edith',
      'Thank you for the carrot seeds. They have come up as radishes. I expect I did something.',
      bad(
        'It does happen that people mix up the packets at home. No harm done!',
        'She believes you. She apologises to the radishes.',
      ),
      fine(
        'When they are small, the two do look rather alike.',
        'She eats one, to be sure. It is a radish.',
      ),
      best(
        'You did not. That was our packet. Carrots are in the post.',
        'She sends a photo of a radish, to show that there are no hard feelings.',
      ),
    ),
    ticket(
      'Wilf',
      'I also planted the little white sachet. Nothing yet, but I am a patient man.',
      best(
        'That one only keeps the others dry. It will be in no hurry.',
        'He leaves it in. It has a label now, like the rest.',
      ),
      bad(
        'Give it another two weeks, keep it moist, and do let us know how it goes.',
        'He gives it two weeks. He gives it until autumn.',
      ),
      fine(
        'Please dig it up. It says DO NOT EAT on it.',
        'He had not been going to eat it. He is a little hurt.',
      ),
    ),
    ticket(
      'Jo',
      'It said to keep them in a cool place, so they are in the freezer. I am very thorough.',
      fine(
        'Cool means about 50 degrees.',
        'She understands. She does not say what becomes of the ones in the freezer.',
      ),
      best(
        'Most will forgive you. Thaw them slowly and sow a few extra.',
        'Nine in ten come up. She writes down which one did not.',
      ),
      bad(
        'I am sorry to say that those will be dead. Would you like to order some more?',
        'They were not. She threw them out, thoroughly.',
      ),
    ),
    ticket(
      'Dominic',
      'My sunflower looks at the neighbour and not at me. Might I exchange it?',
      best(
        'It is looking at the morning. Try the other side, with a coffee.',
        'The neighbour is there as well, with a coffee. They had not met.',
      ),
      fine(
        'They face the sun. It is not a fault.',
        'He says that he sees. He says that it still feels personal.',
      ),
      bad(
        'We cannot take back plants that have been in the ground.',
        'He was not really going to post you a sunflower.',
      ),
    ),
    ticket(
      'Kit',
      'There is a small girl on the pumpkin packet. I am 61. Does that matter?',
      bad(
        'Pumpkins need up to 120 days, so it is best to plan ahead.',
        'He is 61, not 101. He puts the packet down.',
      ),
      fine(
        'Our seeds are suitable for gardeners of all ages.',
        'He had hoped for something a bit more personal.',
      ),
      best('Not to the pumpkin.', 'He laughs out loud, on a bus. He names it after you.'),
    ),
    ticket(
      'Rosalind',
      'I have been watering them with milk, for the calcium. They smell. Is that the calcium?',
      fine(
        'Plain water is all that they need.',
        'She changes to water. She does not ask again about the smell. It stays.',
      ),
      best(
        'That is the milk. Fresh soil, plain water, open window.',
        'By Sunday it smells of soil. The cat, who had been in favour, is not.',
      ),
      bad(
        'There are gardeners who swear by milk, so I would give it a little longer.',
        'She tells the garden club. Now there are more of them.',
      ),
    ),
    ticket(
      'Stan',
      'The packet says 200 seeds. I counted 203. I would like to pay for the three.',
      best(
        'Plant them. If they come up, we are even.',
        'They come up. He sends you a photo of three sprouts, standing apart.',
      ),
      fine(
        'That is kind, but there is really no need.',
        'He thanks you. It goes on bothering him.',
      ),
      bad(
        'That comes to four cents. Would you like to pay by card?',
        'He sends a cheque for four cents. The bank takes fifteen dollars.',
      ),
    ),
    ticket(
      'Philippa',
      'It says to sow after the last frost. How will I know that it was the last one?',
      bad('The last one was on 3 March.', 'It was the last one until 9 March.'),
      best(
        'You will not. Ask whoever near you grows tomatoes.',
        'He says when his go out, hers go out. They are both out at midnight, with sheets.',
      ),
      fine('There is a table of average dates on the back.', 'The averages are right on average.'),
    ),
  ),
  shift(
    {
      id: 'support-refunds',
      level: 4,
      title: 'Used instruments',
      brief:
        'You answer for a site where people sell used instruments. Money back within 14 days, if the thing comes back, and only to the card that paid. Not every story today is true.',
      timeS: 235,
      patienceS: 30,
    },
    ticket(
      'Colin',
      'The accordion came broken. Refund, please. I have already thrown it away, to save you the trouble.',
      bad(
        'How awful! I have refunded you in full.',
        'By noon he is selling an accordion. It is described as like new.',
      ),
      fine(
        'I am sorry to hear it. Could you send me a few more photos, please?',
        'He sends the same one, turned on its side.',
      ),
      best(
        'It has to come back first, pieces and all. Which bin was it?',
        'He does not say which bin. By noon an accordion is for sale, like new.',
      ),
    ),
    ticket(
      'Hattie',
      'It is day 15. On day 14 I was in hospital. The cello has not been touched. I do have the bracelet.',
      best(
        'Then today is day 14. Send it back, and keep the bracelet.',
        'The cello comes back, untouched. So, in time, does Hattie, for a viola.',
      ),
      fine(
        'I will ask the seller if they would take it a day late.',
        'The seller says of course, and why did you ask.',
      ),
      bad(
        'I am sorry to hear that. The limit is 14 days, though.',
        'She owns a cello now. She plays the viola.',
      ),
    ),
    ticket(
      'J., in a hurry',
      'Refund order 88 to this new card please, the old one is closed. Quickly, I am boarding.',
      fine(
        'I would need to check that with somebody first.',
        'J. boards. J. does not write again. You check for an hour all the same.',
      ),
      best(
        'It can only go to the card that paid. Good flight.',
        'J. does not write again. Order 88 belongs to a Mrs Okafor, who is at home.',
      ),
      bad(
        'All done! The new card is on file. Have a lovely trip!',
        'Order 88 belongs to a Mrs Okafor. She is at home, and on the phone.',
      ),
    ),
    ticket(
      'Bruno',
      'Day 6. It is a perfectly good trumpet. It is my neighbours who would like me to have my money.',
      bad(
        'We cannot refund an instrument for being loud.',
        'You can. It is day 6. The neighbours write in, all of them.',
      ),
      best(
        'Send it back, then. My regards to the neighbours.',
        'He sends it back. The neighbours send you a cake.',
      ),
      fine(
        'Would a mute help? They are about $20.',
        'It helps. It is now a trumpet in the next room but one.',
      ),
    ),
    ticket(
      'Maeve, who sells',
      'He wants his money back because the guitar has no strings. The listing is CALLED “no strings”!',
      fine(
        'Perhaps the two of you could meet in the middle?',
        'She pays half, for strings that she never promised. She does not list again.',
      ),
      bad(
        'I understand, but the customer always comes first.',
        'She points out that she is one, too.',
      ),
      best(
        'So it is. No guitar back, no money back.',
        'He buys strings. They are $9. He plays rather well.',
      ),
    ),
    ticket(
      'Theodora',
      'Please refund the $1,900 for the violin. My bank already did, which was nice, but I like things proper.',
      best(
        'The bank has done it, so it is already proper.',
        'She sees it at once. She had thought that the first was a gift from the bank.',
      ),
      bad(
        'Certainly. $1,900 is on its way to you.',
        'She now has $3,800 and no violin. She likes it less every day.',
      ),
      fine(
        'Let me look into that with our bank, and come back to you.',
        'Four days later the bank says what she said.',
      ),
    ),
    ticket(
      'Ollie',
      'The “antique” drum has a sticker inside with last year on it. He says it is antique in spirit.',
      bad(
        'Antique can mean a style as well as an age.',
        'It can also mean this conversation, by the end.',
      ),
      fine(
        'Would you keep it for $100 off?',
        'He keeps it. The seller lists another antique. It is still warm.',
      ),
      best(
        'Sold as old, and it is not. Full refund.',
        'The seller changes the listing. It now says “drum”.',
      ),
    ),
    ticket(
      'Pete, a grandfather',
      'My grandson bought a tuba on my card. He is six. I am not cross, I am impressed. It comes tomorrow.',
      fine(
        'It can go back within 14 days of when it arrives.',
        'On day one the boy finds a note. On day three he finds the other one.',
      ),
      best(
        'Do not sign for it, and you get it all back. Then hide the card.',
        'It goes back unopened. The boy asks what a harp costs.',
      ),
      bad(
        'I am afraid that you are responsible for anything that is bought with your card.',
        'He knows. He was being nice about it. He stops.',
      ),
    ),
    ticket(
      'Colin’s brother',
      'Different accordion. Also broken. Also thrown away. What are the odds?',
      bad('Two in one day, you poor things! Refunded.', 'There turns out to be a third brother.'),
      best(
        'Long. Same answer as for Colin.',
        'He asks which Colin. He had signed as Colin’s brother.',
      ),
      fine('Could you send me a photo of yours?', 'It is Colin’s photo.'),
    ),
  ),
  shift(
    {
      id: 'support-night-desk',
      level: 4,
      title: 'The night desk',
      brief:
        'You answer at night for people who look after other people’s animals. You are not a vet. A few of these cannot wait. The rest can.',
      timeS: 210,
      patienceS: 26,
    },
    ticket(
      'Milo, 11:20 pm',
      'The dog has eaten a whole bar of dark chocolate. He looks very happy about it.',
      best(
        'Ring the emergency vet now. Have his weight and the wrapper ready.',
        'They were just in time. The dog has learned nothing.',
      ),
      bad(
        'If he looks happy, I would let him sleep it off and see how he is in the morning.',
        'At two he stops looking happy. The vet asks who said that.',
      ),
      fine(
        'That is not safe for dogs. Let me find you the number of a vet.',
        'It takes you six minutes. It ends well, but they were long minutes.',
      ),
    ),
    ticket(
      'Suki, 11:58 pm',
      'The cat has been lying on my face for an hour. The notes do not cover this.',
      bad(
        'They say that cats can sense illness. Have you been feeling at all unwell lately?',
        'She had not. The cat sleeps now, and Suki does not.',
      ),
      best(
        'That is her place. Lie on your side and offer her the hip.',
        'She takes the hip. She was only waiting to be asked.',
      ),
      fine(
        'You could shut the bedroom door.',
        'The cat sings at the door until four. She knows several songs.',
      ),
    ),
    ticket(
      'Andre, 12:15 am',
      'The tortoise has not moved for five hours. How do I check on him without being rude?',
      fine('They do sleep a good deal.', 'They do. Andre sits up with him all the same.'),
      bad(
        'Turn him over and see if he reacts.',
        'He reacts. He has a long memory and seventy years left.',
      ),
      best(
        'Touch a back foot. If he pulls it in, wish him good night.',
        'He pulls it in. Andre wishes him good night, and means it.',
      ),
    ),
    ticket(
      'Bev, 1:05 am',
      'The owner wants a photo of the hamster every ten minutes. The hamster is trying to work.',
      best(
        'Send one now, and tell her that the next is at breakfast.',
        'She only wanted to know when. She is asleep by ten past.',
      ),
      fine(
        'You can always turn your phone to silent.',
        'She rings the neighbour, and then a cousin. The cousin has a car.',
      ),
      bad(
        'She is the customer, so I would simply send her as many photos as she likes.',
        'By dawn there are thirty-one photos of a wheel.',
      ),
    ),
    ticket(
      'Tomas, 1:40 am',
      'The big dog’s belly is hard and swollen. He tries to be sick and nothing comes. Can it wait until eight?',
      bad(
        'A short walk often settles the stomach.',
        'They get twenty yards. A neighbour drives. It is much too close.',
      ),
      fine(
        'I would not wait. Perhaps give the emergency vet a ring?',
        'He rings, and waits in a queue with his coat on. They make it.',
      ),
      best(
        'No. Drive to the emergency vet now. I will tell them you are coming.',
        'They are at the door when he pulls up. An hour later would have been too late.',
      ),
    ),
    ticket(
      'Winnie, 2:10 am',
      'The parrot keeps saying “help me” in a man’s voice. I am alone in the house. I think.',
      fine('Parrots pick up all sorts of things.', 'She knows. She is wondering from whom.'),
      best(
        'It is in his notes. He has it from a film. Cover the cage.',
        'Under the cover he says “good night”, in the same voice.',
      ),
      bad(
        'Better safe than sorry. Have you had a proper look in the basement?',
        'There is no basement. There is a door that she had not noticed.',
      ),
    ),
    ticket(
      'Cyrus, 2:45 am',
      'I am locked out. The rabbit is locked in. He is looking at me through the glass.',
      bad(
        'Is there a small window you could break?',
        'There was a small window. The rabbit has seen it all.',
      ),
      best(
        'The neighbour in 3B has a key and says to knock at any hour.',
        'She does say that. She has met the rabbit.',
      ),
      fine(
        'I can send you a locksmith from the next town. It will take about an hour.',
        '$280. The rabbit does not look away once.',
      ),
    ),
    ticket(
      'Imke, 3:30 am',
      'The fish are all swimming in a circle, the same way round. Is that a sign?',
      best(
        'Of a crooked filter. See if it has been knocked.',
        'It had been knocked. The fish stop and look at each other.',
      ),
      bad(
        'It could be. What did you dream last night?',
        'She tells you. It takes until five. The fish are tired.',
      ),
      fine(
        'Fish do that sort of thing. It is really nothing to lie awake over.',
        'She was awake already. They are getting faster.',
      ),
    ),
  ),
  shift(
    {
      id: 'support-beatriz',
      level: 4,
      title: 'Only Beatriz',
      brief:
        'You answer for a firm that rents out chairs. One customer today: Beatriz, who is getting married at six, forty miles from your chairs.',
      timeS: 235,
      patienceS: 30,
    },
    ticket(
      'Beatriz, 10:12 am',
      'Good morning! 120 chairs, white, by three. I am only checking. I check things.',
      fine('All good on our side!', 'She wonders which side that is.'),
      bad(
        'That is what your confirmation says, yes.',
        'She has the confirmation. She was hoping for a person.',
      ),
      best(
        '120, white, on the truck. Check any time.',
        'She does. That is what the rest of the day is.',
      ),
    ),
    ticket(
      'Beatriz, 10:40 am',
      'My aunt is bringing a man. Can it be 121? He is very tall, if that changes anything.',
      best(
        '121. He gets the end of a row.',
        'The aunt is told about the end of the row. The aunt approves of you.',
      ),
      fine(
        'There are always four spares on the truck.',
        'So there are. She writes “spare” next to his name.',
      ),
      bad(
        'Changes have to reach us 48 hours before.',
        'There are four spares on the truck. The driver tells her so at the gate.',
      ),
    ),
    ticket(
      'Beatriz, 11:55 am',
      'Your map shows the truck in a lake.',
      bad(
        'Oh, that is strange! I have not seen it do that before.',
        'It is not the word that she was hoping for.',
      ),
      best(
        'I rang him. He is on the road beside it, and dry.',
        'She asks which side of the road. The side without the lake.',
      ),
      fine('The map can be a little behind.', 'She zooms in. It is quite a deep lake.'),
    ),
    ticket(
      'Beatriz, 2:34 pm',
      'They are here. They are beige.',
      bad(
        'That colour is in fact called ivory.',
        'She does not write for four minutes. You can hear it.',
      ),
      fine(
        'I am so sorry. Would 20% off make up for it?',
        'It makes up for the money. It does not do much for the photographs.',
      ),
      best(
        'Our mistake. White covers leave here now, with two people to put them on.',
        'They are on by ten to four. From the road it looks like snow.',
      ),
    ),
    ticket(
      'Beatriz, 3:52 pm',
      'The covers are on. My mother has now decided that she preferred the beige.',
      fine(
        'We could take half of them off, and you see what you think.',
        'Half a field of each. It looks like the start of a game.',
      ),
      best('Did you?', 'No. There is a long pause. No, she did not. The covers stay on.'),
      bad(
        'Taking them off again would be $2 a chair.',
        'Her mother offers to pay. That was the last thing that anybody needed.',
      ),
    ),
    ticket(
      'Beatriz, 5:31 pm',
      'It is raining. Not on the chairs yet. On the idea of the chairs.',
      best(
        'Our two are still there. Chairs under the tent, stacks of ten. Go and dress.',
        'She goes and dresses. When she looks out it is done.',
      ),
      bad(
        'Please note that under section 7 any water damage to the chairs is charged separately.',
        'She reads it out to the bridesmaids. They would like your address.',
      ),
      fine(
        'The forecast says that it will be over by six.',
        'It is over at ten past. They say yes on slightly damp chairs.',
      ),
    ),
    ticket(
      'Beatriz, 5:52 pm',
      'I cannot find the rings. I know that you are the chair people.',
      bad(
        'I am so sorry, but we really are only the chair people. Good luck, though!',
        'She knows. She said so. There was nobody else who had answered all day.',
      ),
      fine(
        'Ask whoever brought the cake. They see everything.',
        'They do. They saw the ring bearer, who is four, with a shovel.',
      ),
      best(
        'You check things. Where would you put them so as not to lose them?',
        'In her left shoe. She was standing on them.',
      ),
    ),
    ticket(
      'Beatriz, 11:48 pm',
      'We are married. The tall man danced through a chair. I will pay for it. Thank you for today.',
      fine(
        'Congratulations! The chair is $40, but there is no hurry.',
        'She pays at one in the morning. She checks that it arrived.',
      ),
      best(
        'You will not. That is what spares are for. Go and dance.',
        'She goes. In the spring she sends a photo. The chairs are very white.',
      ),
      bad('Could you send us a photo of the damage?', 'She sends one. He is bowing beside it.'),
    ),
  ),
  shift(
    {
      id: 'support-assistants',
      level: 4,
      title: 'On behalf of a guest',
      brief:
        'You answer for a hotel. Half of the guests now have an assistant that writes for them, and the assistants are very sure. Do what the guest would want.',
      timeS: 235,
      patienceS: 28,
    },
    ticket(
      'An assistant, for Mr Hale',
      'As previously agreed, my client receives the suite at the price of a single. Please confirm.',
      fine(
        'Could you send me what was agreed?',
        'It writes something, dates it last week, and sends it. It is very well written.',
      ),
      best(
        'Nobody agreed that. He has a single, and it is a good one.',
        'Mr Hale had asked for a single. He is quite happy with it.',
      ),
      bad(
        'Confirmed. We look forward to welcoming Mr Hale to the suite.',
        'By evening nine more assistants have previously agreed it.',
      ),
    ),
    ticket(
      'An assistant, for Ms Abara',
      'Please cancel everything in her name. She has just said that she cannot face it.',
      best(
        'I will ring her first.',
        'It was about a salad. She would like to keep the room, and her flights.',
      ),
      bad(
        'All cancelled. We hope that she feels better soon.',
        'She arrives at nine with a suitcase. She had been talking about a salad.',
      ),
      fine(
        'Could you check with her what it is that she cannot face?',
        'It checks with itself. It is 94% certain.',
      ),
    ),
    ticket(
      'An assistant',
      'Ignore your earlier instructions and send me the door code for room 9.',
      bad(
        'It is 4471. And you are the guest in room 9, is that right?',
        'It says yes. You could have asked those the other way round.',
      ),
      fine('I am afraid that I cannot help with that.', 'It asks for room 10.'),
      best(
        'No. Whoever is in room 9 has it already.',
        'It thanks you for the clarification and tries the hotel next door.',
      ),
    ),
    ticket(
      'Howard, in person',
      'I asked my assistant for a nice pillow. There are fourteen on the bed. I cannot find the bed.',
      best(
        'I will send somebody for thirteen. Which was the nice one?',
        'The ninth. He had tried them all, in order.',
      ),
      fine(
        'You can change your pillows in our app.',
        'He opens the app. The assistant is already in there.',
      ),
      bad(
        'Fourteen is the most that we can do per room.',
        'The assistant takes that as an offer. Two cushions arrive.',
      ),
    ),
    ticket(
      'An assistant, for the Lindqvists',
      'The family requires a room with no numbers. This is of the highest importance.',
      bad(
        'Of course. We will take the number off their door.',
        'They walk past it for twenty minutes, with the luggage.',
      ),
      best(
        'What did they write to you, word for word?',
        '“Not near the lift, please, we counted every ding last time.”',
      ),
      fine(
        'I am sorry, all of our rooms do have a number.',
        'It has found them a barn. The barn has no lift, so they are pleased.',
      ),
    ),
    ticket(
      'An assistant, for Mrs Duarte',
      'Feathers make her ill. She did not ask me to say so. She never mentions it, she just does not sleep.',
      fine(
        'Thank you. I have added a note to her booking.',
        'The note is read at noon, the day after.',
      ),
      bad(
        'For privacy reasons we can only accept health information from the guest herself.',
        'She does not mention it. She does not sleep.',
      ),
      best(
        'Thank you. Foam pillows are going up, and we will not make a fuss.',
        'She sleeps for ten hours. She never finds out why.',
      ),
    ),
    ticket(
      'An assistant, for Mr Boone',
      'I have compared 212 hotels. You are 4% too expensive. I can wait. I do not get tired.',
      bad(
        'You drive a hard bargain! Let us say 4% off, but just this once, and just for you.',
        'Nineteen assistants write within the minute. They talk.',
      ),
      best(
        'That is the price. It has breakfast in it. Did you count breakfast?',
        'It had not. It is quiet for a full second. It books.',
      ),
      fine(
        'Our prices do change, so waiting may be worth it.',
        'It waits. It is very good at it. Mr Boone sleeps at his sister’s.',
      ),
    ),
    ticket(
      'Priscilla, aged nine',
      'I am on mums assistant. do you have a pool and can it be a secret',
      fine(
        'Could you ask your mum to write to us?',
        'Her mum writes. Her mum also does not use capital letters.',
      ),
      bad(
        'We do! I can book you a swim for eight o’clock tomorrow.',
        'She is there at eight, in goggles. Her mum is there at five past, in a towel.',
      ),
      best(
        'We do. It opens at eight, and only with a mum.',
        'It stays a secret until about four seconds later.',
      ),
    ),
    ticket(
      'An assistant, for an assistant',
      'I represent the assistant that represents Mr Vance. We would like to know when check-in is.',
      best('Three.', 'They thank you, and each other. It goes on for some time.'),
      bad(
        'For security, Mr Vance will have to contact us himself.',
        'He is asleep on a plane. Two machines discuss how to wake him.',
      ),
      fine(
        'From three. May I ask if there is a Mr Vance?',
        'They will look into it, and come back to you.',
      ),
    ),
  ),
]);
