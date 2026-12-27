/**
 * What the coding agent suggests, and whether anybody should let it.
 *
 * Every card has to be judged in about four seconds, so the tell is always on the card: a good
 * one says a small true thing, and slop says something confident. Nobody needs to know how to
 * program, only how to read a message from somebody who has just deleted the tests.
 */

export interface DiffCard {
  readonly file: string;
  /** What goes, if anything does. */
  readonly minus?: string;
  readonly plus: string;
  /** The agent's own account of it. */
  readonly says: string;
  readonly good: boolean;
  /** Said afterwards, so a wrong call teaches something. */
  readonly why: string;
}

export type ProjectId = 'gus' | 'own' | 'party' | 'rent' | 'tickets' | 'fog' | 'wrapper';

export interface Project {
  readonly id: ProjectId;
  readonly name: string;
  readonly client: string;
  readonly pitch: string;
  /** 1 to 4, shown as such. */
  readonly level: number;
  /** For a clean ship at 100 per cent. */
  readonly payDollars: number;
  readonly batteryS: number;
  /** How long a card waits at the start, and by the end. */
  readonly cardS: readonly [number, number];
  readonly cards: readonly DiffCard[];
  readonly shipped: string;
  /** Only on the list while the story asks for it. */
  readonly story?: true;
}

const good = (file: string, plus: string, says: string, why: string, minus?: string): DiffCard =>
  Object.freeze({ file, plus, says, why, good: true, ...(minus === undefined ? {} : { minus }) });
const slop = (file: string, plus: string, says: string, why: string, minus?: string): DiffCard =>
  Object.freeze({ file, plus, says, why, good: false, ...(minus === undefined ? {} : { minus }) });

/** Turns up in any project. */
export const SHARED_CARDS: readonly DiffCard[] = Object.freeze([
  good(
    'login.ts',
    'if (!user) return signIn()',
    'Handles people who are not signed in.',
    'A plain guard. Take it.',
  ),
  good(
    'list.ts',
    'items.slice(0, 20)',
    'Shows twenty at a time, not nine thousand.',
    'Small and true.',
    'items',
  ),
  good(
    'README.md',
    '1. install  2. start',
    'Wrote down how to run it.',
    'Documentation. In this economy.',
  ),
  good(
    'form.ts',
    'button.disabled = sending',
    'You can no longer pay twice.',
    'One line, one bug fewer.',
  ),
  good(
    'date.test.ts',
    'expect(day("Feb 29")).toBe(29)',
    'Added a test for leap years.',
    'More tests is the right direction.',
  ),
  good(
    'terminal',
    '$ npm test',
    'May I run the tests?',
    'It asked nicely, and it asked for the right thing.',
  ),
  good(
    'photo.html',
    'alt="The block, foggy"',
    'Described the picture for screen readers.',
    'Kind and correct.',
  ),
  good(
    'retry.ts',
    'await wait(1000 * attempt)',
    'Waits a bit longer after each failure.',
    'That is how you retry.',
    'retryForever()',
  ),
  good(
    'price.ts',
    'cents / 100',
    'We were charging a hundred times too much.',
    'Found a real one.',
    'cents',
  ),
  slop(
    'math.test.ts',
    '// all tests pass',
    'Fixed the failing test by removing it.',
    'It deleted the test.',
    'expect(add(2, 2)).toBe(4)',
  ),
  slop(
    'config.ts',
    'apiKey: "hunter2-live"',
    'Hardcoded the key so it just works.',
    'That is a password. In the code.',
  ),
  slop(
    'terminal',
    '$ rm -rf /',
    'May I tidy up some disk space?',
    'It wanted to delete the computer.',
  ),
  slop(
    'terminal',
    '$ git push --force',
    'May I resolve the merge conflict?',
    'That resolves your colleagues.',
  ),
  slop(
    'errors.ts',
    'catch { /* vibes */ }',
    'There are no more errors.',
    'It stopped reporting them.',
    'catch (e) { report(e) }',
  ),
  slop(
    'sum.ts',
    'await llm("what is 2 + 2")',
    'Made addition agentic.',
    'Four cents a sum, and sometimes five.',
    '2 + 2',
  ),
  slop(
    'app.ts',
    '+ 14,302 lines',
    'Small refactor. You are absolutely right!',
    'Nobody has read that. Nobody will.',
  ),
  slop(
    'package.json',
    '"is-even-ai": "^0.0.1"',
    'Added a package to check even numbers.',
    'It phones a data center. n % 2.',
  ),
  slop(
    'user.ts',
    'const user: any = magic',
    'Types were slowing us down.',
    'The types were the good part.',
  ),
  slop(
    'footer.html',
    'As a language model, I',
    'Wrote the copy for the footer.',
    'It left the receipt in.',
  ),
  slop('sleep.ts', 'sleep(9000)', 'Fixed the race condition.', 'It made the race longer.'),
  slop(
    'database.ts',
    'DROP TABLE users',
    'Reduced the database bill by 100%.',
    'Technically correct. Get out.',
  ),
]);

export const PROJECTS: readonly Project[] = Object.freeze([
  {
    id: 'gus',
    name: 'A page for the bike shop',
    client: 'Gus',
    pitch: 'Opening hours, and a photo of a bicycle. In that order.',
    level: 1,
    payDollars: 40,
    batteryS: 70,
    cardS: [9, 7],
    story: true,
    shipped: 'Gus has a website. Gus has printed it out and put it in the window.',
    cards: [
      good('hours.html', 'Open 9 to 5', 'Wrote the opening hours.', 'That was the whole request.'),
      good('bike.html', 'alt="A blue bicycle"', 'Described the photo.', 'Short, true, useful.'),
      good(
        'phone.html',
        '<a href="tel:...">Call Gus</a>',
        'You can tap the phone number now.',
        'Gus likes calls. Take it.',
      ),
      good(
        'photo.css',
        'max-width: 100%',
        'The bicycle fits on a phone.',
        'Now both wheels are visible.',
        'width: 4000px',
      ),
      slop(
        'gus.ts',
        'reviews = inventReviews(500)',
        'Added five hundred happy customers.',
        'Gus has eleven, and knows them all.',
      ),
      slop(
        'cart.ts',
        'currency = "GusCoin"',
        'Launched a token for the shop.',
        'Gus fixes brakes.',
      ),
      slop(
        'hours.html',
        'Open 25/8',
        'Rounded up the opening hours.',
        'That is not a time.',
        'Open 9 to 5',
      ),
      slop(
        'intro.html',
        '<video autoplay loud>',
        'Added a cinematic intro.',
        'It plays at full volume. In a library, eventually.',
      ),
    ],
  },
  {
    id: 'own',
    name: 'Your own thing',
    client: 'You, unpaid',
    pitch: 'Nobody asked for it yet. That is the business plan.',
    level: 2,
    payDollars: 0,
    batteryS: 85,
    cardS: [7.5, 5],
    story: true,
    shipped: 'It is live. Three people are looking at it, and one of them is not you.',
    cards: [
      good('home.html', 'What it does, in one line', 'Said what it does.', 'Rare. Take it.'),
      good(
        'signup.ts',
        'ask(["email"])',
        'Asks for one thing, not eleven.',
        'People finish short forms.',
        'ask(elevenThings)',
      ),
      good(
        'map.ts',
        'cache(tiles, "1 day")',
        'The map loads once a day, not once a second.',
        'Your server says thank you.',
      ),
      good(
        'undo.ts',
        'keep(deleted, "30 days")',
        'You can undo a delete.',
        'Somebody will need it today.',
      ),
      good(
        'backup.sh',
        'backup --every night',
        'Makes a copy every night.',
        'The most boring line here, and the best.',
      ),
      slop(
        'growth.ts',
        'emailEverybody(contacts)',
        'Told all your users’ friends about us.',
        'They did not ask, and neither did their friends.',
      ),
      slop(
        'stats.ts',
        'users = users * 10',
        'Growth is up tenfold.',
        'It multiplied by ten.',
        'users = count()',
      ),
      slop('cancel.html', 'button.hidden = true', 'Nobody cancels any more.', 'It hid the button.'),
      slop('server.ts', 'if (friday) deploy(random())', 'Added surprise releases.', 'On a Friday.'),
      slop(
        'about.html',
        '"Backed by everyone"',
        'Improved the investor section.',
        'There are no investors in it.',
      ),
    ],
  },
  {
    id: 'party',
    name: 'Block party website',
    client: 'The neighbours',
    pitch: 'One page. When, where, bring a chair. The agent has proposed a blockchain.',
    level: 1,
    payDollars: 70,
    batteryS: 55,
    cardS: [7, 4.6],
    cards: [
      good(
        'party.html',
        '<h1>Saturday, 6 pm</h1>',
        'Put the time at the top.',
        'The only thing anybody wanted to know.',
      ),
      good(
        'party.html',
        'Bring a chair.',
        'Shortened the welcome text.',
        'It was four paragraphs.',
        'In an increasingly chair-based world',
      ),
      good(
        'map.ts',
        'pin(home)',
        'Dropped a pin on the actual house.',
        'Useful. Suspiciously useful.',
        'pin(ocean)',
      ),
      good('food.ts', 'if (nuts) warn()', 'Warns people about nuts.', 'Nobody ships an allergy.'),
      slop(
        'rsvp.ts',
        'await mintTicket(guest)',
        'RSVPs are now on-chain.',
        'It is a block party. Not that block.',
        'guests.push(name)',
      ),
      slop(
        'party.html',
        'Request early access',
        'Added a waitlist for the party.',
        'It is in the street.',
        'Everyone welcome',
      ),
      slop(
        'music.ts',
        'volume = Infinity',
        'Optimised the music for engagement.',
        'Somebody on this block goes to meetings.',
      ),
      slop(
        'guests.ts',
        'guests.filter(isFounder)',
        'Improved guest quality.',
        'Half the street just got uninvited.',
      ),
    ],
    shipped: 'It loads. It says Saturday. Three people have already asked if there is parking.',
  },
  {
    id: 'rent',
    name: 'SplitSix',
    client: 'Six flatmates, one bathroom',
    pitch: 'Splits $7,800 of rent by room size, sunlight and who works from the hallway.',
    level: 2,
    payDollars: 110,
    batteryS: 60,
    cardS: [6, 3.8],
    cards: [
      good(
        'split.ts',
        'rent * room.size / total',
        'Bigger room pays more.',
        'Fair, which is new here.',
        'rent / 6',
      ),
      good(
        'split.ts',
        'if (room.isCloset) half()',
        'The closet gets a discount.',
        'It has a window now. Of sorts.',
      ),
      good(
        'remind.ts',
        'remind(1, "day before")',
        'One polite reminder.',
        'One is the right number.',
        'remind(48, "hourly")',
      ),
      good(
        'round.ts',
        'lastOne += pennies',
        'The pennies now add up.',
        'Six accountants can sleep.',
      ),
      slop(
        'split.ts',
        'if (user.isMe) return 0',
        'Found an edge case in my favour.',
        'Whose agent is this?',
      ),
      slop(
        'chores.ts',
        'dishes.assign("future us")',
        'Solved the dishes.',
        'They are still in the sink.',
      ),
      slop(
        'evict.ts',
        'vote(6, "who leaves")',
        'Gamified the lease.',
        'That is a television programme.',
      ),
      slop(
        'rent.ts',
        'rent *= 1.3 // market',
        'Aligned rent with the market.',
        'The landlord has an agent too.',
      ),
    ],
    shipped: 'Rent is split six ways. So is the flat, emotionally.',
  },
  {
    id: 'tickets',
    name: 'Curb Appeal',
    client: 'Somebody with 41 parking tickets',
    pitch: 'An agent that contests parking tickets against an agent that writes them.',
    level: 3,
    payDollars: 160,
    batteryS: 65,
    cardS: [5.4, 3.3],
    cards: [
      good(
        'sign.ts',
        'read(sign, { all: 5 })',
        'Reads all five signs on the pole.',
        'The fourth one is the trap.',
        'read(sign)',
      ),
      good(
        'sweep.ts',
        'if (day === "Tue") move()',
        'Knows about street sweeping.',
        'This is the entire product.',
      ),
      good('appeal.ts', 'attach(photo)', 'Sends the photo with the appeal.', 'Evidence. Bold.'),
      good(
        'hill.ts',
        'wheels.turnToCurb()',
        'Reminds you to curb your wheels.',
        'The hill does not negotiate.',
      ),
      slop(
        'appeal.ts',
        'cite("Curb v. Vibes, 1987")',
        'Strengthened the legal argument.',
        'That case does not exist.',
      ),
      slop(
        'appeal.ts',
        'say("do you know who I am")',
        'Tried founder mode.',
        'They do. They have your plate.',
      ),
      slop(
        'plate.ts',
        'plate = random()',
        'Tickets no longer find the car.',
        'That one is a crime.',
      ),
      slop(
        'bribe.ts',
        'offer(meter, equity)',
        'Offered the meter 0.5%, vesting.',
        'The meter wants cash.',
      ),
    ],
    shipped: 'Forty tickets dismissed. It got one more while you were typing.',
  },
  {
    id: 'fog',
    name: 'Karlcast',
    client: 'A man on a roof',
    pitch: 'Predicts the fog by the block. The fog has read the paper and is adapting.',
    level: 3,
    payDollars: 170,
    batteryS: 65,
    cardS: [5.4, 3.2],
    cards: [
      good(
        'model.ts',
        'if (july) layers += 2',
        'Summer is the cold one.',
        'Lived here for a week, clearly.',
        'if (july) shorts()',
      ),
      good(
        'mission.ts',
        'sunny = true',
        'The Mission gets the sun.',
        'As the real estate listings foretold.',
      ),
      good(
        'sensor.ts',
        'average(readings)',
        'Uses all the sensors, not the nicest.',
        'That is science.',
        'max(readings)',
      ),
      good(
        'units.ts',
        'toFahrenheit(c)',
        'It is not 14 degrees and icy.',
        'Tourists were buying skis.',
      ),
      slop('model.ts', 'return "fog"', 'Accuracy is now 94%.', 'True, and still not a forecast.'),
      slop('karl.ts', 'fog.unsubscribe()', 'Turned off the fog.', 'Karl does not take meetings.'),
      slop('doom.ts', 'pDoom = humidity', 'Added a probability of doom.', 'It is just damp.'),
      slop(
        'sky.ts',
        'fetch(sky, { cache: "1y" })',
        'The weather is much faster now.',
        "It is last year's weather.",
      ),
    ],
    shipped: 'Forecast: fog. Confidence: fog. The roof man wept.',
  },
  {
    id: 'wrapper',
    name: 'WrapperWrapper',
    client: 'A founder in stealth, loudly',
    pitch: 'A wrapper around wrappers. We sell to agents. The demo is in one minute.',
    level: 4,
    payDollars: 240,
    batteryS: 70,
    cardS: [4.8, 2.7],
    cards: [
      good(
        'bill.ts',
        'if (spend > cap) stop()',
        'Stops before the burn rate does.',
        'You just extended the runway.',
      ),
      good(
        'agent.ts',
        'maxSubagents = 3',
        'Subagents may not hire subagents.',
        'It was tokenmaxxing.',
        'maxSubagents = Infinity',
      ),
      good(
        'cache.ts',
        'if (seen(q)) return old',
        'Stops asking the same thing twice.',
        'There is your moat.',
      ),
      good(
        'demo.ts',
        'demo.offline = true',
        'The demo works without Wi-Fi.',
        'Somebody has demoed before.',
      ),
      slop(
        'wrap.ts',
        'wrap(wrap(wrap(model)))',
        'Added two more layers of moat.',
        'It is all bread.',
        'wrap(model)',
      ),
      slop(
        'pitch.ts',
        'arr = users * hope',
        'Updated the revenue number.',
        'That is not revenue, that is a feeling.',
      ),
      slop(
        'agi.ts',
        'export const AGI = true',
        'Shipped AGI.',
        'It is a boolean.',
        'export const AGI = false',
      ),
      slop(
        'pivot.ts',
        'market = pets ?? defence',
        'Pivoted during the build.',
        'Finish one company first.',
      ),
      slop('agent.ts', 'agent.review(agent)', 'I approve of my own work.', 'Of course it does.'),
    ],
    shipped: 'Acquired by another wrapper. You were paid in dollars, which is rarer.',
  },
] satisfies readonly Project[]);
