import type { TradeTalk } from './trade-talk.js';

export const TALK: TradeTalk = {
  greets: [
    'It is all up. Please do not say that out loud again, I should not have.',
    'That noise is fans. Without the noise I would worry.',
    'The cloud is in a shed. A very cold, very tidy shed.',
    'All the lights are green. One of them is painted.',
    'If a phone rings, let it. If two ring, sit down. If three ring, there is pizza.',
    'He slept here. He is on call, and he likes the carpet.',
  ],
  asks: [
    ['Where is the cloud?', 'In Oregon, mostly. It has a parking lot.'],
    ['What does "nine nines" mean?', 'That we may be asleep for one blink every thirty years.'],
    ['Is anything broken?', 'Always something. The art is that nobody notices.'],
    ['What is that button?', 'Nobody knows. We built a small box around it.'],
    ['Why is it so cold?', 'The machines like it. There is a sweater behind the door. We share.'],
    [
      'Have you tried turning it off and on?',
      'It is four thousand computers. But yes. That was it.',
    ],
    ['What happens when it goes down?', 'It gets very quiet, and then everybody types.'],
    ['Who is on call?', 'The one with two coffees and one shoe.'],
  ],
  desks: [
    [
      'On call since Sunday',
      'I sleep with my phone. My wife has asked it to move out.',
      'It rang at three. It was a test. We test at three.',
    ],
    [
      'Knows which cable',
      'The blue one. It is always the blue one. There are nine hundred.',
      'Somebody has tidied up. I need a minute.',
    ],
    [
      'Watches the graph',
      'It is flat. Flat is good. I bring it a cookie.',
      'It went up! Then I saw that I was holding it upside down.',
    ],
    [
      'Writes the apology',
      'We have a good one for storms, and a very good one for squirrels.',
      '"It was a squirrel." They wanted to make it longer. I said no.',
    ],
    [
      'Copies the copy',
      'There are three of everything. One of them is in a mountain.',
      'Yesterday we lost one of the copies. It was a very boring day. Perfect.',
    ],
  ],
  own: {
    cloudflare: [
      'They do the bit between you and the page. If it went well, you have not noticed us.',
      [
        'What is the wall of lamps for?',
        'To look at. Somebody once said that it helps. It helps me.',
      ],
      ['Who is knocking?', 'Robots, mostly. We ask them where the traffic lights are.'],
    ],
    fastly: [
      'You were quick. People like that, here.',
      ['How fast is fast?', 'You have not finished asking, and it is already there.'],
      ['Where are your servers?', 'Near you. I mean it nicely.'],
    ],
    pagerduty: [
      'Everybody here sleeps well, except for one. He has a list of who is next.',
      [
        'What is the noise when it goes off?',
        'They chose a gentle one. Now they are all afraid of harps.',
      ],
      [
        'Whose turn is it tonight?',
        'It says so on the door. He has drawn a small cloud next to his name.',
      ],
    ],
  },
};
