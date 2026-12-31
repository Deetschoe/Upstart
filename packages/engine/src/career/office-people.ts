/** Who is in an office, where, and what they can be asked. */

import type { CompanyRecord } from '@upstart/shared';

import type { PersonId } from '../people/cast-ids.js';
import type { Spot } from '../places/room-kit.js';
import { dice } from '../places/sheet.js';
import type { StagedPerson } from '../runtime/world-layer.js';
import type { CareerDirector, CareerPerson } from './contract.js';
import type { Origin } from './office-room.js';
import { LOBBY_PORTER } from './lobby.js';
import { seedOf, type Office } from './offices.js';

const STAFF: readonly PersonId[] = Object.freeze<PersonId[]>([
  'office1',
  'office2',
  'office3',
  'office4',
  'office5',
  'office6',
  'office7',
  'office8',
  'office9',
  'office10',
  'office11',
  'office12',
]);
/** Whoever is at a bench is in a white coat, and so there are fewer of them to go round. */
const LAB_STAFF: readonly PersonId[] = Object.freeze<PersonId[]>([
  'lab1',
  'lab2',
  'lab3',
  'lab4',
  'lab5',
]);
/** People at desks who are only there to work. Every one of them is skinned every frame. */
const MOST_STAFF = 5;

type Reply = NonNullable<StagedPerson['replies']>[number];

const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/** About the room, which is ours, and never about what the company does in it. */
const LAB_REPLIES: readonly Reply[] = Object.freeze([
  {
    say: 'What is that humming?',
    answer: [
      'The freezers. Minus eighty, day and night.',
      'You stop hearing it. Then you go home.',
    ],
  },
]);

/** Only what the record says. Where it says nothing, so does whoever is asked. */
export function companyReplies(company: CompanyRecord): readonly Reply[] {
  const { line, audience, hiring, kind } = company;
  const real = kind === 'real';
  let jobs = 'I would check their website.';
  if (hiring === true) {
    jobs = real ? 'Their public listing said so when we looked. Check it is still up.' : 'We are.';
  } else if (hiring === false) {
    jobs = real ? 'Not going by the public listing when we looked.' : 'Not at the moment.';
  } else if (!real) {
    jobs = 'Nobody has told me either way.';
  }
  return [
    { say: 'What does the company do?', answer: [sentence(line)] },
    { say: 'Who is it for?', answer: [sentence(`It's for ${audience}`)] },
    { say: 'Is it hiring?', answer: [jobs] },
    ...(company.template === 'wet-lab' ? LAB_REPLIES : []),
  ];
}

/** Somebody of the director's, standing where the layer puts him. */
export function stagePerson(
  person: CareerPerson,
  at: Spot,
  director: CareerDirector,
  how: { readonly y?: number; readonly seated?: boolean } = {},
): StagedPerson {
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    at: { x: at.x, z: at.z, headingRad: at.headingRad },
    ...how,
    ...(person.says.length === 0 ? {} : { says: person.says }),
    ...(person.replies.length === 0 ? {} : { replies: person.replies }),
    onHeard: (choice) => {
      director.heard(person.talkId, choice);
    },
  };
}

interface Place {
  readonly spot: Spot;
  readonly seated: boolean;
}

export function staffOffice(
  company: CompanyRecord,
  office: Office,
  origin: Origin,
  director: CareerDirector | null,
): readonly StagedPerson[] {
  const own = director?.office(company.id).people ?? [];
  const random = dice(seedOf(`${company.id} staff`));
  const inWorld = ({ x, z, headingRad }: Spot): Spot => ({
    x: origin.x + x,
    z: origin.z + z,
    headingRad,
  });

  const standing = (spot: Spot): Place => ({ spot, seated: false });
  const reception = office.layout.reception.map(standing);
  const lounge = office.layout.lounge.map((spot) => ({ spot, seated: spot.seated }));
  const seats = office.seats.map((spot) => ({ spot, seated: true }));
  const free: Readonly<Record<CareerPerson['place'], Place[]>> = {
    reception,
    lounge,
    desk: seats,
  };

  const people: StagedPerson[] = [];
  for (const person of own) {
    // The last place at the front belongs to whoever answers questions, and with more people than
    // chairs of a kind the rest wait wherever there is room.
    const full = person.place === 'reception' && reception.length === 1;
    const place =
      (full ? undefined : free[person.place].shift()) ?? lounge.shift() ?? seats.shift();
    if (place === undefined || director === null) continue;
    people.push(
      stagePerson(person, inWorld(place.spot), director, { y: origin.y, seated: place.seated }),
    );
  }
  // Gone home, and only whoever waits for the player is still there.
  if (director?.isNight?.() === true) return people;

  const taken = new Set(own.map(({ id }) => id));
  // Another order for every company, the same one every time.
  const dealt = (ids: readonly PersonId[]): PersonId[] =>
    ids
      .filter((id) => !taken.has(id))
      .map((id) => ({ id, order: random() }))
      .sort((a, b) => a.order - b.order)
      .map(({ id }) => id);
  const staff = dealt(STAFF);
  // Whoever came with the trade first, and then as many of the others as there is room for.
  const trade = dealt(office.style.staff);
  const seated = [...trade, ...(company.template === 'wet-lab' ? dealt(LAB_STAFF) : staff)];

  const front = reception.shift() ?? lounge.shift() ?? seats.shift();
  const guide = staff.shift();
  if (front !== undefined && guide !== undefined) {
    people.push({
      id: guide,
      role: 'Front desk',
      at: inWorld(front.spot),
      y: origin.y,
      seated: front.seated,
      says: [`This is ${sentence(company.name)} Ask me anything short.`],
      replies: companyReplies(company),
    });
  }

  const wanted = Math.min(
    MOST_STAFF,
    company.people - people.length,
    Math.floor(seats.length * 0.7),
  );
  const posts = office.posts.slice(0, wanted);
  for (const { spot, seated: isSeated, hands } of posts) {
    const id = seated.shift();
    if (id === undefined) break;
    people.push({ id, at: inWorld(spot), y: origin.y, seated: isSeated, hands });
  }
  for (let i = posts.length; i < wanted; i += 1) {
    const [place] = seats.splice(Math.floor(random() * Math.min(seats.length, 10)), 1);
    const id = seated.shift();
    if (place === undefined || id === undefined) break;
    people.push({ id, at: inWorld(place.spot), y: origin.y, seated: true });
  }
  return people;
}

export function staffLobby(
  companies: readonly CompanyRecord[],
  origin: Origin,
): readonly StagedPerson[] {
  const [only] = companies;
  const list =
    companies.length === 1 && only !== undefined
      ? `${only.name}, floor ${String(only.floor)}.`
      : `${String(companies.length)} companies. The list is on the wall.`;
  return [
    {
      id: 'walt',
      at: {
        x: origin.x + LOBBY_PORTER.x,
        z: origin.z + LOBBY_PORTER.z,
        headingRad: LOBBY_PORTER.headingRad,
      },
      y: origin.y,
      serves: true,
      says: ['Morning, or whatever it is by now. Elevator is in the corner.'],
      replies: [
        { say: 'Who is in this building?', answer: [list] },
        {
          say: 'Can I just go up?',
          answer: ['You can press the button. It says so if they are not expecting you.'],
        },
      ],
    },
  ];
}
