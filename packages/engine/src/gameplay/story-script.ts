/**
 * The story itself: where to go, who stands there, and what counts as having done it.
 *
 * Data only. `story.ts` runs it and knows nothing about lattes. The coordinates are local ENU
 * metres (+x east, +z south) and every one of them was checked against the mission16th bake;
 * `story-route.bake.test.ts` checks them again, so a re-bake that puts a wall across a
 * checkpoint fails a test instead of stranding a player.
 *
 * From no money at all to a company worth a hundred million, and then what? Two rules of telling:
 *
 *   - What a player **has to know** is in the objective, short and plain.
 *   - What anybody **says** is said by them, on the street, to the player's face.
 *
 * Everybody is invented. The ones who matter:
 *
 *   - **Ingrid**, the co-founder. How she feels about the player is `trustOf` in `company.ts`.
 *   - **Lupe**, the player's cousin, who knew about the company before there was one.
 *   - **Gus**, downstairs, a retired bicycle mechanic. First client, first user.
 *   - **Chase**, who copies it. **Graham**, who would like to own some of it.
 */

import type { PersonId } from '../people/cast-ids.js';
import type { Reply } from '../people/person.js';
import { PLACE_SITES, type SiteId } from './place-sites.js';
import type { Chapter, Job, Pose, Spot, Step, StoryPerson, When } from './story-types.js';

export type {
  Chapter,
  Goal,
  Job,
  PartyStage,
  Pose,
  Spot,
  Step,
  StoryEventKind,
  StoryPerson,
  TravelBy,
  When,
} from './story-types.js';

const NORTH = Math.PI;
const SOUTH = 0;
const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;

/** Valencia at 16th, between the two city bins. */
const CORNER: Spot = Object.freeze({ x: -224, z: 1602 });
/** The parklet on Valencia with the three locked bikes beside it. */
const PARKLET: Spot = Object.freeze({ x: -218, z: 1704, name: 'chairs, parklet on Valencia' });
/** The empty lot across the lane from the spawn: grass, open, and nobody's front door. */
export const PARTY_LOT: Spot = Object.freeze({ x: -90, z: 1676 });
/** Up the lane from the party lot. Far enough from Gus that nobody is driven off mid-sentence. */
const KERB: Spot = Object.freeze({ x: -107, z: 1652 });
/** The player's own end of the lane, where the story starts and the party ends. */
const HOME: Spot = Object.freeze({ x: -111, z: 1625 });

const CORNER_BAGS: readonly Spot[] = Object.freeze([
  { x: -230, z: 1604 },
  { x: -226, z: 1590 },
  { x: -215, z: 1602 },
  { x: -212, z: 1592 },
  { x: -219, z: 1610 },
]);

const LOT_BAGS: readonly Spot[] = Object.freeze([
  { x: -90, z: 1672 },
  { x: -94, z: 1688 },
  { x: -84, z: 1672 },
]);

const doorOf = (site: SiteId): Spot =>
  Object.freeze({ x: PLACE_SITES[site].x, z: PLACE_SITES[site].z });
/** The café the light points at. Any other does as well. */
const CAFE = doorOf('cafe');
/** Where the deposit on a can is paid out, and where one gets the can to begin with. */
export const STORE = doorOf('corner-store');

/** Outside the lane's front doors, one after the other. */
const DOORSTEP: Pose = Object.freeze({ x: -104.9, z: 1642, headingRad: NORTH });
const GUS_POST: Pose = Object.freeze({ x: -104.9, z: 1650, headingRad: NORTH });
/** On 16th, going west, all on the south pavement. */
const BY_RECORDS: Pose = Object.freeze({ x: -150, z: 1599.2, headingRad: NORTH });
const MID_BLOCK: Pose = Object.freeze({ x: -165, z: 1600.4, headingRad: NORTH });
const BY_CAFE: Pose = Object.freeze({ x: -186.4, z: 1601.2, headingRad: NORTH });
/** On Valencia, halfway to the parklet. */
const VALENCIA: Pose = Object.freeze({ x: -212, z: 1690, headingRad: SOUTH });

interface Extra {
  readonly replies?: readonly Reply[];
  readonly when?: When;
  readonly stay?: boolean;
}

const person = (id: PersonId, at: Pose, says?: readonly string[], extra: Extra = {}): StoryPerson =>
  Object.freeze({
    id,
    at: Object.freeze({ x: at.x, z: at.z, headingRad: at.headingRad }),
    ...(says === undefined ? {} : { says: Object.freeze([...says]) }),
    ...extra,
  });

const reply = (say: string, ...answer: readonly string[]): Reply => Object.freeze({ say, answer });
const when = (key: When['key'], ...is: readonly string[]): When => Object.freeze({ key, is });

/** Stands people in the line outside the party, first in the line first. */
const inLine = (z: number): Pose => ({ x: -102.5, z, headingRad: EAST });

// ---- odd jobs ------------------------------------------------------------------

const ASK_GUS = person('gus', GUS_POST, [
  'Dear neighbor. I have a parcel for 17th Street, and a bicycle that knows the way.',
  'Eight dollars, on delivery. The brakes are mostly a suggestion. Regards, Gus.',
]);
const ASK_BARBARA = person('nimby', DOORSTEP, [
  'Somebody has left three bags on that empty lot. I have written to the city about it. Twice.',
  'Six dollars if they are gone by lunch. How they go is between you and the bags.',
]);
/** Who has work, whenever the player is broke. The third way is cans, and needs nobody. */
export const EMPLOYERS: readonly StoryPerson[] = Object.freeze([ASK_GUS, ASK_BARBARA]);

export const JOBS: readonly Job[] = Object.freeze<Job[]>([
  {
    giver: 'gus',
    pays: 8,
    step: {
      id: 'parcel',
      objective: "Ride Gus's parcel down the lane to 17th",
      goal: {
        kind: 'visit',
        spots: [{ x: -120, z: 1765 }],
        inOrder: true,
        radiusM: 8,
        by: 'bike',
      },
      vehicleAt: { x: -111.6, z: 1655, headingRad: SOUTH },
      hint: 'Straight down the lane, on the right. The light is on 17th.',
    },
  },
  {
    giver: 'nimby',
    pays: 6,
    step: {
      id: 'bags',
      objective: 'Burst three trash bags on the empty lot with {punch}',
      goal: { kind: 'count', event: 'binBroke', times: 3, withinM: 40 },
      marker: PARTY_LOT,
      bags: { start: 3, spots: LOT_BAGS },
      hint: 'Stand close to a bag and keep pressing {punch} until it bursts.',
    },
  },
]);

const EARN_HINT =
  'Gus and Barbara are in the lane by your door. Cans fall out of trash bags: the corner store pays $2 each.';

/** What a laptop step turns into while there is not enough money for a latte. */
export const BROKE: Step = Object.freeze<Step>({
  id: 'broke',
  objective: 'Earn $6 for a latte: ask Gus or Barbara, or sell cans at the corner store',
  goal: { kind: 'earn', dollars: 6 },
  people: EMPLOYERS,
  bags: { start: 2, spots: CORNER_BAGS },
  hint: EARN_HINT,
});

// ---- the story -----------------------------------------------------------------

const INGRID = 'infraEngineer';
const FREE = { x: -224, z: 1602, headingRad: EAST } as const;

export const CHAPTERS: readonly Chapter[] = Object.freeze<Chapter[]>([
  {
    id: 'six-dollars',
    title: 'Six dollars',
    start: { ...HOME, headingRad: SOUTH },
    medalS: 170,
    worth: 0,
    purse: 0,
    unlocks: 'You can afford one latte',
    steps: [
      {
        id: 'lupe',
        objective: 'Talk to your cousin Lupe in the lane with {interact}',
        goal: { kind: 'meet', who: [{ id: 'lupe', name: 'Lupe' }] },
        people: [
          person('lupe', { x: -106.9, z: 1634, headingRad: NORTH }, [
            'You are up! It is only 2 p.m. So you quit your job, and you have a laptop and no money.',
            'You cannot open that thing in the street. You need a table, and a table costs one latte.',
            'Six dollars. Gus has work, Barbara has bags, and the corner store pays two for a can.',
          ]),
        ],
        letGo: { afterS: 90 },
        hint: '{move} walks. Stand in front of Lupe and press {interact}.',
      },
      {
        id: 'earn',
        objective: 'Earn $6: ask Gus or Barbara for a job, or sell cans at the corner store',
        goal: { kind: 'earn', dollars: 6 },
        people: EMPLOYERS,
        bags: { start: 3, spots: CORNER_BAGS },
        hint: EARN_HINT,
      },
    ],
  },
  {
    id: 'first-site',
    title: 'Table for one',
    start: FREE,
    medalS: 210,
    worth: 40,
    purse: 6,
    unlocks: 'Somebody on 16th has seen the site',
    steps: [
      {
        id: 'site',
        objective: "Build Gus's website",
        goal: { kind: 'laptop', project: 'gus' },
        marker: CAFE,
      },
      {
        id: 'show',
        objective: 'Show Gus his website, outside by the café',
        goal: { kind: 'meet', who: [{ id: 'gus', name: 'Gus' }] },
        people: [
          person('gus', BY_CAFE, [
            'Dear neighbor. It has my name on it. And a picture of a bicycle that is not mine.',
            'It is the finest thing I have seen on a telephone. I showed it to a person called Ingrid.',
            'She says you made nine mistakes. She was smiling. I think you should find her. Regards, Gus.',
          ]),
        ],
        letGo: { afterS: 120 },
        hint: 'Gus is on 16th, just east of the café.',
      },
    ],
  },
  {
    id: 'co-founder',
    title: "Works on Ingrid's machine",
    start: { x: -190, z: 1599, headingRad: EAST },
    medalS: 200,
    worth: 100,
    purse: 6,
    unlocks: 'You have a company and a co-founder',
    steps: [
      {
        id: 'find',
        objective: 'Find Ingrid on 16th: very short fair hair, square glasses, dark green top',
        goal: { kind: 'meet', who: [{ id: INGRID, name: 'Ingrid' }], hideS: 75 },
        people: [
          person(INGRID, MID_BLOCK, [
            'So you built the bicycle site. It falls over if two people look at it. I looked twice.',
            'I fixed it while you were walking here. I am good at that part. I need an idea.',
          ]),
          person('vinylSeller', BY_RECORDS, [
            'Ingrid? No. I am Cornelius. I sell silence, on vinyl.',
          ]),
          person('promptPoet', { x: -178, z: 1600.5, headingRad: NORTH }, [
            'I am not Ingrid, but I could be prompted.',
          ]),
        ],
        letGo: { afterS: 200 },
        hint: 'East of the café, on the same side of the street. Ask people with {interact}.',
      },
      {
        id: 'idea',
        objective: 'Pitch Ingrid an idea for the company',
        goal: {
          kind: 'choose',
          who: INGRID,
          name: 'Ingrid',
          key: 'product',
          values: ['openish', 'whichfog', 'regards'],
        },
        people: [
          person(INGRID, MID_BLOCK, ['Go on then. One sentence. What does it do?'], {
            replies: [
              reply(
                'It tells you which shops are actually open.',
                'So the opposite of every map there is. We call it Openish.',
              ),
              reply(
                'It tells you which block has the sun.',
                'In this city, that is a public service. We call it Whichfog.',
              ),
              reply(
                'It writes polite letters like Gus.',
                'Regards. The whole product is one word. I love it.',
              ),
            ],
          }),
        ],
        letGo: { afterS: 240 },
      },
      {
        id: 'chairs',
        objective: 'Get to the parklet on Valencia before the free chairs are gone',
        goal: { kind: 'visit', spots: [CORNER, PARKLET], inOrder: true, radiusM: 7, by: 'any' },
        limitS: 75,
        hint: 'Sprint with {sprint}. West to the corner, then south.',
      },
      {
        id: 'split',
        objective: 'Agree with Ingrid who owns what',
        goal: {
          kind: 'choose',
          who: INGRID,
          name: 'Ingrid',
          key: 'split',
          values: ['equal', 'mine'],
        },
        people: [
          person(
            INGRID,
            VALENCIA,
            [
              'Two chairs. We have an office. Now the awkward part, before it gets more awkward.',
              'Who owns {company}?',
            ],
            {
              replies: [
                reply(
                  'Half and half. We are in this together.',
                  'That was fast. I had a whole speech. I will save it for investors.',
                ),
                reply(
                  'Eighty for me, twenty for you. My idea.',
                  'Right. Twenty. I will remember that number.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 240 },
      },
    ],
  },
  {
    id: 'customers',
    title: 'Please clap',
    start: { x: -205, z: 1599.5, headingRad: EAST },
    medalS: 170,
    worth: 1_200,
    purse: 6,
    pays: 45,
    unlocks: 'Three customers, $15 each, one of them voluntary',
    steps: [
      {
        id: 'sell',
        objective: 'Sell {company} to three neighbors: say what matters to each of them',
        goal: {
          kind: 'meet',
          who: [
            { id: 'plantDealer', name: 'Fern, who sells plants on 16th', right: [1] },
            { id: 'vinylSeller', name: 'Cornelius, who sells records on 16th', right: [0] },
            { id: 'nimby', name: 'Barbara, who objects, in the lane', right: [2] },
          ],
        },
        people: [
          person(
            'plantDealer',
            { x: -142, z: 1597.2, headingRad: NORTH },
            ['I do not trust apps. My last one asked my ferns to accept cookies. Be quick.'],
            {
              replies: [
                reply('It has artificial intelligence.', 'So does my mildew. Next.'),
                reply('It never asks for anything, not even a login.', 'Sold. The ferns agree.'),
                reply('Everybody is using it.', 'Everybody is using plastic plants.'),
              ],
            },
          ),
          person(
            'vinylSeller',
            BY_RECORDS,
            ['Is it digital? I only like things that can be scratched.'],
            {
              replies: [
                reply('It breaks a little, and sounds better.', 'Warmth. Finally. Where do I pay?'),
                reply('It is perfectly clean and fast.', 'Then it has no soul. Sorry.'),
                reply('It is free.', 'So is rain. I do not collect it.'),
              ],
            },
          ),
          person(
            'nimby',
            DOORSTEP,
            ['Whatever you are selling, I object. You have one sentence.'],
            {
              replies: [
                reply('It will change this street forever.', 'That is what I am afraid of.'),
                reply('It is disruptive.', 'I have reported people for less.'),
                reply(
                  'It lets you complain in one tap.',
                  'One tap? Per complaint? Put me down for two.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
        hint: 'Wrong answer? Just ask again and try another one.',
      },
    ],
  },
  {
    id: 'server',
    title: 'The cloud is in the trunk',
    start: { x: -243, z: 1600.5, headingRad: WEST },
    medalS: 230,
    worth: 25_000,
    purse: 20,
    pays: 40,
    unlocks: '{company} no longer runs on a phone charger',
    steps: [
      {
        id: 'car',
        objective: "Get in Lupe's car with {vehicle}. Ingrid's server is in the trunk",
        goal: { kind: 'board', vehicle: 'car' },
        vehicleAt: { x: -250, z: 1595.6, headingRad: WEST },
      },
      {
        id: 'deliver',
        objective: 'Drive the server round to the lane before its battery dies',
        goal: {
          kind: 'visit',
          spots: [
            { x: -330, z: 1604 },
            { x: -416, z: 1612 },
            { x: -406, z: 1785 },
            { x: -396, z: 1958 },
            { x: -205, z: 1951 },
            { x: -10, z: 1938 },
            { x: 184, z: 1922 },
            { x: 171, z: 1745 },
            { x: 160, z: 1564 },
            { x: -30, z: 1584 },
            { x: -18, z: 1762 },
            { x: -102, z: 1766 },
            { x: -107, z: 1676 },
          ],
          inOrder: true,
          radiusM: 12,
          by: 'car',
        },
        vehicleAt: { x: -250, z: 1595.6, headingRad: WEST },
        limitS: 330,
        hint: '{accelerate} goes, {brake} stops, {boost} is for the brave.',
      },
      {
        id: 'handover',
        objective: 'Tell Ingrid in the lane that the server is still running',
        goal: { kind: 'meet', who: [{ id: INGRID, name: 'Ingrid' }] },
        people: [
          person(INGRID, DOORSTEP, [
            'It is still on! It counted every pothole. I will keep the log, it is beautiful.',
            'It goes under the stairs. Gus thinks it is a heater. Please let Gus think that.',
            'One odd thing: somebody opened our site two hundred times today. The same somebody.',
          ]),
        ],
        letGo: { afterS: 120 },
        hint: 'Get out with {vehicle}, then talk with {interact}.',
      },
    ],
  },
  {
    id: 'copycat',
    title: 'Sincerest flattery',
    start: { x: -112, z: 1592, headingRad: WEST },
    medalS: 210,
    worth: 60_000,
    purse: 20,
    unlocks: 'There is only one {company} again',
    steps: [
      {
        id: 'tail',
        objective: 'Follow the founder in the blue vest. Stay back, and do not lose him',
        goal: {
          kind: 'follow',
          who: 'wrapperFounder',
          route: [
            { x: -130, z: 1597 },
            { x: -165, z: 1599 },
            { x: -190, z: 1600 },
            { x: -221, z: 1601.5 },
            { x: -217, z: 1640 },
            { x: -212, z: 1690 },
          ],
          paceMps: 1.9,
          nearM: 6,
          farM: 45,
        },
        people: [person('wrapperFounder', { x: -130, z: 1597, headingRad: WEST })],
        hint: 'Walk, do not run. He is showing people your site.',
      },
      {
        id: 'chase',
        objective: 'He saw you. Catch him!',
        goal: {
          kind: 'catch',
          who: 'wrapperFounder',
          route: [
            { x: -212, z: 1690 },
            { x: -211.2, z: 1725 },
            { x: -207.8, z: 1768 },
            { x: -150, z: 1766 },
            { x: -105, z: 1763.4 },
            { x: -60, z: 1758 },
          ],
          paceMps: 5.2,
        },
        people: [person('wrapperFounder', VALENCIA)],
        hint: 'Sprint with {sprint}. He has to stop for breath every few seconds.',
      },
      {
        id: 'verdict',
        objective: 'Decide what happens to Chase, who copied your site',
        goal: {
          kind: 'choose',
          who: 'wrapperFounder',
          name: 'Chase',
          key: 'rival',
          values: ['hire', 'shame'],
        },
        people: [
          person(
            'wrapperFounder',
            BY_CAFE,
            [
              'Fine! Fine. I am Chase. I copied {company}. I changed the blue. A bit.',
              'It is all I had. Everybody told me to wrap something, and yours was the nicest.',
            ],
            {
              stay: true,
              replies: [
                reply(
                  'Come and work for us instead.',
                  'With a title? I will take it. I will bring the vest.',
                ),
                reply(
                  'I am telling the whole street.',
                  'You would not. ... You would. Everybody already looks at me like that.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 240 },
      },
    ],
  },
  {
    id: 'money',
    title: 'Other people’s money',
    start: { x: -218, z: 1704, headingRad: NORTH },
    medalS: 210,
    worth: 2_000_000,
    purse: 20,
    pays: 120,
    unlocks: 'There is a bank account, and money in it',
    steps: [
      {
        id: 'mount',
        objective: 'Get on the bike with {vehicle}',
        goal: { kind: 'board', vehicle: 'bike' },
        vehicleAt: { x: -222.7, z: 1712, headingRad: SOUTH },
        hint: 'Gus left one unlocked by the parklet.',
      },
      {
        id: 'race',
        objective: 'Ride round the block to 16th before the investor leaves for his cabin',
        goal: {
          kind: 'visit',
          spots: [
            { x: -216, z: 1772 },
            { x: -120, z: 1765 },
            { x: -24, z: 1762 },
            { x: -30, z: 1680 },
            { x: -36, z: 1586 },
            { x: -130, z: 1589 },
            { x: -221, z: 1598 },
          ],
          inOrder: true,
          radiusM: 9,
          by: 'bike',
        },
        vehicleAt: { x: -222.7, z: 1712, headingRad: SOUTH },
        limitS: 160,
      },
      {
        id: 'terms',
        objective: 'Decide with Graham, by the café, whose money you take',
        goal: {
          kind: 'choose',
          who: 'investor',
          name: 'Graham',
          key: 'money',
          values: ['graham', 'neighbors', 'nobody'],
        },
        people: [
          person(
            'investor',
            BY_CAFE,
            [
              'You came by bicycle. Humble. I like humble. I have two of them.',
              'Two million dollars for a fifth of {company}. And I will have opinions.',
            ],
            {
              replies: [
                reply(
                  'Deal. Bring the opinions.',
                  'First one: you dress like a person. Founders have a look. Get a look.',
                ),
                reply(
                  'No. The neighbors will chip in.',
                  'The neighbors. How sweet. Call me when somebody asks for it back.',
                ),
                reply(
                  'No. We will live on what customers pay.',
                  'Revenue? In this neighborhood? I need to sit down.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 240 },
      },
      {
        id: 'look',
        when: when('money', 'graham'),
        objective: 'Buy something founder-like at the clothes shop. Graham pays',
        goal: { kind: 'count', event: 'buy', place: 'clothes-shop', times: 1 },
        marker: doorOf('clothes-shop'),
        inside: 'clothes-shop',
        dollars: 80,
        letGo: { afterS: 120 },
        hint: 'The shop is on 16th, just before the lane.',
      },
      {
        id: 'chipin',
        when: when('money', 'neighbors'),
        objective: 'Collect from the neighbors, and promise each of them the right thing',
        goal: {
          kind: 'meet',
          who: [
            { id: 'vinylSeller', name: 'Cornelius, on 16th', right: [1] },
            { id: 'plantDealer', name: 'Fern, on 16th', right: [0] },
            { id: 'nimby', name: 'Barbara, in the lane', right: [0] },
          ],
        },
        people: [
          person('vinylSeller', BY_RECORDS, ['I sold a rare pressing for this. What do I get?'], {
            replies: [
              reply('A fifty times return.', 'I said what do I get, not what do you dream.'),
              reply(
                'A say. One neighbor, one vote.',
                'I have never had a vote. I will use it on jazz.',
              ),
            ],
          }),
          person(
            'plantDealer',
            { x: -142, z: 1597.2, headingRad: NORTH },
            ['Here is the jar. It is mostly quarters. Will you move away when you are rich?'],
            {
              replies: [
                reply('No. We stay on this street.', 'Then take the jar as well.'),
                reply('We will open an office on Mars.', 'There are no ferns on Mars. Try again.'),
              ],
            },
          ),
          person(
            'nimby',
            DOORSTEP,
            ['I have a check, and eleven conditions. Will you read them?'],
            {
              replies: [
                reply('All eleven, out loud, every month.', 'Nobody has ever said that to me.'),
                reply(
                  'I will have somebody summarize them.',
                  'Then I will have somebody summarize the check.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
        hint: 'Wrong answer? Ask again and try the other one.',
      },
      {
        id: 'invoices',
        when: when('money', 'nobody'),
        objective: 'Earn the next month yourselves',
        goal: { kind: 'laptop', project: 'tickets' },
        marker: CAFE,
      },
    ],
  },
  {
    id: 'launch',
    title: 'Ship it',
    start: { x: -218, z: 1704, headingRad: NORTH },
    medalS: 330,
    worth: 8_000_000,
    purse: 30,
    pays: 60,
    unlocks: 'Ten thousand people use {company}. Eleven of them on purpose',
    steps: [
      {
        id: 'how',
        objective: 'Decide with Ingrid how to launch {company}',
        goal: {
          kind: 'choose',
          who: INGRID,
          name: 'Ingrid',
          key: 'ship',
          values: ['fast', 'careful'],
        },
        people: [
          person(
            INGRID,
            VALENCIA,
            ['It is nearly ready. Nearly is a big word. When do we launch?'],
            {
              replies: [
                reply(
                  'Today. We fix it while it runs.',
                  'On your head. I will sleep next to the server.',
                ),
                reply(
                  'When real people have tried it.',
                  'You want to test it? I could cry. I will not, but I could.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 240 },
      },
      {
        id: 'build',
        objective: 'Finish {company}',
        goal: { kind: 'laptop', project: 'own' },
        marker: CAFE,
      },
      {
        id: 'testers',
        when: when('ship', 'careful'),
        objective: 'Watch two people try {company}, and do not help them too much',
        goal: {
          kind: 'meet',
          who: [
            { id: 'tourist', name: 'Lars, who is lost, on 16th', right: [1] },
            { id: 'optimist', name: 'Bea, who likes everything, on 16th', right: [0] },
          ],
        },
        people: [
          person(
            'tourist',
            BY_CAFE,
            ['I pressed the button and now it is in Danish. Is that good?'],
            {
              replies: [
                reply('Press the other button.', 'Which other button? There are now four.'),
                reply(
                  'What did you expect it to do?',
                  'To say hello. ... You write that down? How nice.',
                ),
              ],
            },
          ),
          person(
            'optimist',
            MID_BLOCK,
            ['It is perfect! I love it! I could not get past the first page!'],
            {
              replies: [
                reply(
                  'Show me where you got stuck.',
                  'Here! And here! Being stuck was also lovely!',
                ),
                reply('Great, thanks!', 'You are welcome! It does not work at all!'),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
        hint: 'Both are on 16th, between the café and the record seller.',
      },
      {
        id: 'flyers',
        objective: 'Put up launch flyers in three places, in any order',
        goal: {
          kind: 'visit',
          spots: [
            { x: -53, z: 1607, name: 'the plaza on 16th' },
            { x: -24, z: 1762, name: '17th and Mission' },
            { x: -120, z: 1765, name: '17th and the lane' },
          ],
          inOrder: false,
          radiusM: 9,
          by: 'any',
        },
        limitS: 240,
        hint: 'Any way you like. A bike or a car is quicker.',
      },
    ],
  },
  {
    id: 'hiring',
    title: 'Culture fit',
    start: { x: -205, z: 1599.5, headingRad: EAST },
    medalS: 260,
    worth: 20_000_000,
    purse: 30,
    pays: 60,
    unlocks: 'You are somebody’s boss',
    steps: [
      {
        id: 'interviews',
        objective: 'Hear out three people who want the job',
        goal: {
          kind: 'meet',
          who: [
            { id: 'growthHacker', name: 'Dash, by the café' },
            { id: 'promptPoet', name: 'Juniper, on 16th' },
            { id: 'funemployed', name: 'Tomas, on 16th' },
          ],
        },
        people: [
          person('growthHacker', BY_CAFE, [
            'Dash. Growth. I will put your logo on things that did not know they were billboards.',
          ]),
          person('promptPoet', { x: -178, z: 1600.5, headingRad: NORTH }, [
            'Juniper. I talk to machines until they feel understood. I also do error messages.',
          ]),
          person('funemployed', MID_BLOCK, [
            'Tomas. I have not worked in a year. I am so rested that it frightens people.',
            'I will answer every customer. By name. I have the time, and I like them.',
          ]),
        ],
        letGo: { afterS: 180 },
      },
      {
        id: 'pick',
        objective: 'Tell Ingrid, in front of the record seller, who gets the job',
        goal: {
          kind: 'choose',
          who: INGRID,
          name: 'Ingrid',
          key: 'hire',
          values: ['dash', 'juniper', 'tomas'],
        },
        people: [
          person(INGRID, BY_RECORDS, ['I watched through the window. Who is it going to be?'], {
            replies: [
              reply('Dash. We need noise.', 'Then I will need earplugs. Fine.'),
              reply('Juniper. We need a voice.', 'The errors will rhyme. I can feel it.'),
              reply(
                'Tomas. We need somebody kind.',
                'Good. He is the only one who asked how I was.',
              ),
            ],
          }),
        ],
        letGo: { afterS: 240 },
      },
      {
        id: 'logos',
        when: when('hire', 'dash'),
        objective: 'Dash put your logo on every trash bag at the corner. Burst three of them',
        goal: { kind: 'count', event: 'binBroke', times: 3, withinM: 40 },
        marker: CORNER,
        bags: { start: 4, spots: CORNER_BAGS },
        hint: 'Stand close to a bag and keep pressing {punch} until it bursts.',
      },
      {
        id: 'poems',
        when: when('hire', 'juniper'),
        objective: 'The app answers in poems now. Tell two customers it is on purpose',
        goal: {
          kind: 'meet',
          who: [
            { id: 'plantDealer', name: 'Fern, on 16th', right: [1] },
            { id: 'nimby', name: 'Barbara, in the lane', right: [0] },
          ],
        },
        people: [
          person(
            'plantDealer',
            { x: -142, z: 1597.2, headingRad: NORTH },
            ['It said: “Your page has wilted, like us all.” Is my account all right?'],
            {
              replies: [
                reply('It is a bug.', 'Then why did I cry? Try again.'),
                reply('That is how it says “reload”.', 'Oh. That is better than reload.'),
              ],
            },
          ),
          person(
            'nimby',
            DOORSTEP,
            ['My complaint came back as a sonnet. I demand an explanation.'],
            {
              replies: [
                reply(
                  'All complaints deserve a sonnet.',
                  '... I will allow it. Fourteen lines. No more.',
                ),
                reply('We are looking into it.', 'So was the sonnet.'),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
      },
      {
        id: 'coffee',
        when: when('hire', 'tomas'),
        objective: 'Buy Tomas a latte for the first day, at any café',
        goal: { kind: 'have', item: 'coffee' },
        marker: CAFE,
        inside: 'cafe',
        dollars: 20,
      },
      {
        id: 'welcome',
        when: when('hire', 'tomas'),
        objective: 'Take the latte to Tomas, on 16th by the café',
        goal: { kind: 'meet', who: [{ id: 'funemployed', name: 'Tomas' }] },
        supply: { item: 'coffee', count: 1, afterS: 20 },
        gives: 'coffee',
        people: [
          person('funemployed', BY_CAFE, [
            'For me? On day one? I have already answered forty people. One of them was a wrong number.',
            'We talked for an hour. She is a customer now.',
          ]),
        ],
        letGo: { afterS: 120 },
      },
    ],
  },
  {
    id: 'outage',
    title: 'Everything is on fire',
    start: { x: -190, z: 1599, headingRad: WEST },
    medalS: 330,
    worth: 45_000_000,
    purse: 30,
    pays: 80,
    unlocks: '{company} is back up, and in the news for it',
    steps: [
      {
        id: 'smoke',
        when: when('ship', 'fast'),
        worth: 12_000_000,
        objective: 'You launched too early and the server is smoking. Run to Ingrid in the lane',
        goal: {
          kind: 'visit',
          spots: [{ x: -165, z: 1591 }, { x: -112, z: 1592 }, HOME],
          inOrder: true,
          radiusM: 7,
          by: 'any',
        },
        limitS: 60,
        hint: 'Sprint with {sprint}. East on 16th, then right into the lane.',
      },
      {
        id: 'router',
        when: when('ship', 'careful'),
        worth: 12_000_000,
        objective: 'Somebody threw your router out. Search the bags at the corner with {punch}',
        goal: { kind: 'count', event: 'binBroke', times: 3, withinM: 40 },
        marker: CORNER,
        bags: { start: 4, spots: CORNER_BAGS },
        hint: 'It is in the third bag. It is always in the third bag.',
      },
      {
        id: 'calm',
        worth: 12_000_000,
        objective: 'Calm down two angry customers before they tell everybody',
        goal: {
          kind: 'meet',
          who: [
            { id: 'nimby', name: 'Barbara, in the lane', right: [1] },
            { id: 'plantDealer', name: 'Fern, on 16th', right: [0] },
          ],
        },
        people: [
          person(
            'nimby',
            DOORSTEP,
            ['It has been down for an hour! I have complaints and nowhere to put them!'],
            {
              replies: [
                reply('It is not down, it is resting.', 'Do not get poetic with me.'),
                reply(
                  'Tell me all of them. I will write.',
                  '... Well. The first one is from 1987.',
                ),
              ],
            },
          ),
          person(
            'plantDealer',
            { x: -142, z: 1597.2, headingRad: NORTH },
            ['Is my data gone? I had a list of every fern I ever loved.'],
            {
              replies: [
                reply('It is safe. I will prove it tonight.', 'Good. Bernard is on that list.'),
                reply('What is data, really?', 'Out of my sight.'),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
      },
      {
        id: 'gossip',
        when: when('rival', 'shame'),
        worth: 12_000_000,
        objective: 'Chase, whom you embarrassed, is telling everybody. Talk him out of it',
        goal: {
          kind: 'meet',
          who: [{ id: 'wrapperFounder', name: 'Chase, by the café', right: [1] }],
        },
        people: [
          person(
            'wrapperFounder',
            BY_CAFE,
            ['Oh look who is down. Shall I tell the whole street? You did.'],
            {
              replies: [
                reply('Say one word and I sue.', 'That is four words. Everybody! Come and look!'),
                reply(
                  'That was unkind of me. I am sorry.',
                  '... Nobody ever says that. Fine. I saw nothing.',
                ),
              ],
            },
          ),
        ],
        letGo: { afterS: 180 },
      },
      {
        id: 'fix',
        worth: 12_000_000,
        objective: 'Fix {company}',
        goal: { kind: 'laptop', project: 'own' },
        marker: CAFE,
      },
      {
        id: 'blame',
        objective: 'It works again. Tell Ingrid whose fault it was',
        goal: {
          kind: 'choose',
          who: INGRID,
          name: 'Ingrid',
          key: 'blame',
          values: ['own', 'ingrid', 'fog'],
        },
        people: [
          person(
            INGRID,
            MID_BLOCK,
            [
              'It is up. Everybody wants to know what happened. Somebody has to say something.',
              'So. What are we telling them?',
            ],
            {
              replies: [
                reply('That it was my mistake.', 'It was not, all of it. But thank you.'),
                reply('That it was yours.', 'I see. I slept next to that server.'),
                reply('That it was the fog.', 'They will believe it, too. This city.'),
              ],
            },
          ),
        ],
        letGo: { afterS: 240 },
      },
    ],
  },
  {
    id: 'party',
    title: 'Everybody shows up',
    start: { x: -90, z: 1676, headingRad: SOUTH },
    medalS: 300,
    worth: 70_000_000,
    purse: 40,
    unlocks: 'Somebody at the party knows somebody at the airport',
    steps: [
      {
        id: 'office',
        objective:
          'Put up an office on the empty lot: pick the building with {slots}, press {place}',
        goal: { kind: 'count', event: 'place', times: 1, withinM: 30 },
        supply: { item: 'building', count: 1 },
        marker: PARTY_LOT,
        hint: 'Not in the first seven slots? Open {inventory} and move it there.',
      },
      {
        id: 'errands',
        objective: 'Fetch ice, a speaker and chairs for the office party, in any order',
        goal: {
          kind: 'visit',
          spots: [
            { x: -53, z: 1607, name: 'ice, plaza on 16th' },
            { x: -24, z: 1762, name: 'speaker, 17th and Mission' },
            PARKLET,
          ],
          inOrder: false,
          radiusM: 9,
          by: 'any',
        },
        hint: 'Any way you like: walk, ride, drive.',
      },
      ...partySteps(),
    ],
  },
  {
    id: 'hundred',
    title: 'The hundred million',
    start: { ...HOME, headingRad: SOUTH },
    medalS: 420,
    worth: 100_000_000,
    purse: 40,
    unlocks: 'Fog grounded every flight, so every investor signed',
    steps: [
      {
        id: 'papers',
        objective: 'Collect the papers from Ingrid in the lane',
        goal: { kind: 'meet', who: [{ id: INGRID, name: 'Ingrid' }] },
        people: [
          person(
            INGRID,
            DOORSTEP,
            [
              'This is it. If they sign these, {company} is worth a hundred million dollars.',
              'They fly out tonight. Papers have to be at the gate. You are faster than me.',
              'I am glad it is you and me. Go.',
            ],
            { when: when('trust', 'warm') },
          ),
          person(
            INGRID,
            DOORSTEP,
            [
              'The papers. If they sign, {company} is worth a hundred million dollars.',
              'They fly out tonight. You take them. You like being the one who does things.',
              'We should talk when you are back.',
            ],
            { when: when('trust', 'cold') },
          ),
        ],
        letGo: { afterS: 120 },
      },
      {
        id: 'car',
        objective: 'Wait at the light for the car to SFO',
        goal: { kind: 'arrive', from: KERB, radiusM: 5 },
        world: 'any',
        hint: 'No car? Step away from the light and back to it. Any Waymore will take you too.',
      },
      {
        id: 'doors',
        objective: 'Go into the terminal',
        goal: { kind: 'count', event: 'enter', place: 'airport', times: 1 },
        world: 'city',
        hint: 'Walk in through the big glass front. The doors open by themselves.',
      },
      {
        id: 'ticket',
        objective: 'Get a ticket at the desk, or they will not let you to the gates',
        goal: {
          kind: 'count',
          event: 'ticket',
          times: 1,
          wholeChapter: true,
          orHolding: 'boardingPass',
        },
        world: 'city',
        dollars: 200,
        hint: 'Any ticket will do. Find the desks or a machine and press {interact}.',
      },
      {
        id: 'security',
        objective: 'Get the papers through security',
        goal: { kind: 'count', event: 'security', times: 1, wholeChapter: true },
        world: 'city',
        hint: 'Security is past the ticket desk. Press {interact} when it is your turn.',
      },
      {
        id: 'gate',
        objective: 'Hand in the papers at the gate',
        goal: { kind: 'count', event: 'gate', times: 1, wholeChapter: true },
        world: 'city',
        hint: 'Past security, follow the signs. Press {interact} at the desk of any gate.',
      },
    ],
  },
  {
    id: 'ending',
    title: 'What happens next',
    start: { ...HOME, headingRad: SOUTH },
    medalS: 300,
    worth: 100_000_000,
    purse: 40,
    carry: true,
    steps: endingSteps(),
  },
]);

function partySteps(): readonly Step[] {
  const people: readonly StoryPerson[] = Object.freeze([
    person('nimby', inLine(1666), [
      'It is too loud. It is also a very good song. I am filing both.',
    ]),
    person('vinylSeller', inLine(1669), ['Wait for the bit where he sees a gull.']),
    person(
      'wrapperFounder',
      inLine(1672),
      ['I made the invitations! They look a lot like somebody else’s. I am getting help.'],
      { when: when('rival', 'hire') },
    ),
    person(
      'robotaxiHater',
      inLine(1672),
      ['I came by robotaxi. For research. It was very smooth and I am furious.'],
      { when: when('rival', 'shame') },
    ),
    person(
      'growthHacker',
      inLine(1681),
      ['I put your logo on the ice. It is melting. So on brand.'],
      {
        when: when('hire', 'dash'),
      },
    ),
    person(
      'promptPoet',
      inLine(1681),
      ['I wrote a poem for tonight. The app helped. It cried first.'],
      {
        when: when('hire', 'juniper'),
      },
    ),
    person(
      'funemployed',
      inLine(1681),
      ['I know everybody here by name. They are all customers.'],
      {
        when: when('hire', 'tomas'),
      },
    ),
    person(INGRID, inLine(1684), ['Look at that. We made a line of people. Out of two chairs.'], {
      when: when('trust', 'warm'),
    }),
    person(INGRID, inLine(1684), ['Nice party. You did not mention that I built the thing.'], {
      when: when('trust', 'cold'),
    }),
  ]);
  return [
    {
      id: 'return',
      objective: 'Bring it all back to the lot',
      goal: { kind: 'visit', spots: [PARTY_LOT], inOrder: true, radiusM: 9, by: 'any' },
      party: 'gathering',
      people,
    },
    {
      id: 'pinata',
      objective: 'Burst the piñata with {punch}. It is a trash bag, but it is yours',
      goal: { kind: 'count', event: 'binBroke', times: 1 },
      marker: PARTY_LOT,
      bags: { start: 1, spots: LOT_BAGS },
      party: 'on',
      people,
      hint: 'Stand close, face the bag, and keep pressing {punch} until it bursts.',
    },
    {
      id: 'dance',
      objective: 'Dance: jump five times with {jump}',
      goal: { kind: 'count', event: 'jump', times: 5 },
      marker: PARTY_LOT,
      party: 'on',
      people,
    },
    {
      id: 'home',
      objective: 'Stay as long as you like, then head home up the lane',
      goal: { kind: 'visit', spots: [HOME], inOrder: true, radiusM: 6, by: 'any' },
      untimed: true,
      party: 'on',
      people,
    },
  ];
}

function endingSteps(): readonly Step[] {
  const replies = [
    reply('We keep going. You and me.', 'Then we need a bigger office. There is room on the lot.'),
    reply('We should go our own ways.', 'Yes. I think I knew. Half the servers are mine, though.'),
    reply('We sell it. All of it.', 'Graham will faint. Somebody hand him the laptop.'),
    reply('We give it to the neighbors.', 'To Barbara? ... Yes. To Barbara. Go and tell them.'),
  ];
  return [
    {
      id: 'decide',
      objective: '{company} is worth {worth}. Decide with Ingrid what happens next',
      goal: {
        kind: 'choose',
        who: INGRID,
        name: 'Ingrid',
        key: 'ending',
        values: ['together', 'split', 'sell', 'neighbors'],
      },
      people: [
        person(
          INGRID,
          DOORSTEP,
          [
            'They signed. {worth}. We started with one latte, and you could not even pay for it.',
            'I would do it again. All of it. So: what do we do now?',
          ],
          { when: when('trust', 'warm'), replies },
        ),
        person(
          INGRID,
          DOORSTEP,
          [
            'They signed. {worth}. {share} of it is yours, as you like to point out.',
            'I am tired of finding out what we decided. So decide it with me, for once.',
          ],
          { when: when('trust', 'cold'), replies },
        ),
      ],
    },
    // Together: a second building, and everybody who was there at the start.
    {
      id: 'tower',
      when: when('ending', 'together'),
      objective: 'Build the new office on the empty lot: pick it with {slots}, press {place}',
      goal: { kind: 'count', event: 'place', times: 1, withinM: 30 },
      supply: { item: 'building', count: 1 },
      marker: PARTY_LOT,
      hint: 'Turn to open grass, away from the first office. {buildPrevious} and {buildNext} change what comes out.',
    },
    {
      id: 'opening',
      when: when('ending', 'together'),
      objective: 'Open the office with Ingrid, Lupe and Gus',
      goal: {
        kind: 'meet',
        who: [
          { id: INGRID, name: 'Ingrid' },
          { id: 'lupe', name: 'Lupe' },
          { id: 'gus', name: 'Gus' },
        ],
      },
      people: [
        person(INGRID, inLine(1672), [
          'Two desks, one kettle. Same chairs. I would not change a thing.',
        ]),
        person('lupe', inLine(1669), [
          'My cousin, with a building! I told everybody. I am still telling them.',
        ]),
        person('gus', inLine(1666), [
          'Dear neighbor. I shall be the receptionist. I have already received two people. Regards, Gus.',
        ]),
      ],
      letGo: { afterS: 180 },
    },
    // Apart, and how that goes depends on how it was before.
    {
      id: 'load',
      when: when('ending', 'split'),
      objective: "Get in the car with {vehicle}. Ingrid's half of the servers is in it",
      goal: { kind: 'board', vehicle: 'car' },
      vehicleAt: { x: -109.6, z: 1676, headingRad: SOUTH },
    },
    {
      id: 'move',
      when: when('ending', 'split'),
      objective: "Drive Ingrid's servers to her new office by the plaza",
      goal: {
        kind: 'visit',
        spots: [
          { x: -102, z: 1766 },
          { x: -18, z: 1762 },
          { x: -30, z: 1584 },
        ],
        inOrder: true,
        radiusM: 12,
        by: 'car',
      },
      vehicleAt: { x: -109.6, z: 1676, headingRad: SOUTH },
    },
    {
      id: 'goodbye',
      when: when('ending', 'split'),
      objective: 'Say goodbye to Ingrid at the plaza',
      goal: { kind: 'meet', who: [{ id: INGRID, name: 'Ingrid' }] },
      people: [
        person(
          INGRID,
          { x: -53, z: 1607, headingRad: NORTH },
          [
            'You drove them yourself. You did not have to. The first chair is still yours.',
            'Call me when yours breaks. It will. I know who wrote it.',
          ],
          { when: when('trust', 'warm') },
        ),
        person(
          INGRID,
          { x: -53, z: 1607, headingRad: NORTH },
          [
            'Leave them there. I have the contract here. I read it this time.',
            'It was good, you know. At the start, with the two chairs. Goodbye.',
          ],
          { when: when('trust', 'cold') },
        ),
      ],
      letGo: { afterS: 180 },
      hint: 'Get out with {vehicle}. She is on the plaza side of 16th.',
    },
    // Sold.
    {
      id: 'sign',
      when: when('ending', 'sell'),
      objective: 'Hand Graham the laptop, by the café',
      goal: { kind: 'meet', who: [{ id: 'investor', name: 'Graham' }] },
      supply: { item: 'laptop', count: 1 },
      gives: 'laptop',
      pays: 1_000,
      people: [
        person('investor', BY_CAFE, [
          'All of it? For {worth}? And the laptop. It is sticky. Is that latte?',
          'We are going to put {company} in the cloud, then in a drawer. Congratulations.',
        ]),
      ],
      letGo: { afterS: 180 },
    },
    {
      id: 'bench',
      when: when('ending', 'sell'),
      objective: 'You are free. Go and see Tomas on 16th, who knows about that',
      goal: { kind: 'meet', who: [{ id: 'funemployed', name: 'Tomas' }] },
      people: [
        person('funemployed', MID_BLOCK, [
          'So. {yours} and no plans. The first day is wonderful. The second one is a Tuesday.',
          'I know a very good latte. Six dollars. You could write something. Just for fun.',
        ]),
      ],
      letGo: { afterS: 180 },
    },
    // Given away.
    {
      id: 'keys',
      when: when('ending', 'neighbors'),
      objective: 'Give {company} to the four people who were there first',
      goal: {
        kind: 'meet',
        who: [
          { id: 'nimby', name: 'Barbara, on 16th by the café' },
          { id: 'plantDealer', name: 'Fern, on 16th' },
          { id: 'vinylSeller', name: 'Cornelius, on 16th' },
          { id: 'lupe', name: 'Lupe, in the lane' },
        ],
      },
      people: [
        person('nimby', BY_CAFE, [
          'I own it? Then I have nothing left to object to. I will have to start with myself.',
        ]),
        person('plantDealer', { x: -142, z: 1597.2, headingRad: NORTH }, [
          'A company that belongs to a street. Bernard would have liked that. He was a fern.',
        ]),
        person('vinylSeller', BY_RECORDS, [
          'My first act as an owner: hold music. Forty minutes. Ocean.',
        ]),
        person('lupe', DOORSTEP, [
          'You gave away a hundred million dollars. Grandma nodded. She has never nodded at me.',
        ]),
      ],
      letGo: { afterS: 180 },
    },
    {
      id: 'cheer',
      when: when('ending', 'neighbors'),
      objective: 'They are cheering. Jump three times with {jump}',
      goal: { kind: 'count', event: 'jump', times: 3 },
    },
  ];
}

/** Everywhere the story stands somebody in the street, and the doors it sends people through. */
export const STORY_POSTS: readonly Spot[] = Object.freeze([
  ...Object.values(PLACE_SITES),
  ...EMPLOYERS.map(({ at }) => at),
  ...CHAPTERS.flatMap(({ steps }) => steps)
    .filter(({ world }) => world !== 'city')
    .flatMap(({ people }) => people ?? [])
    .map(({ at }) => at),
]);
