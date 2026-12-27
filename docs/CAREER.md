# Career

Monday, 4 January 2027. The player arrives in San Francisco with $240, a laptop and a visitor
badge, walks into companies, gets hired, works, pays rent, is let into places that were locked, and
in the end starts a company of their own. It is played on the whole-city map, the one Free Roam
uses. The Mission story stays as it was, under the name Neighborhood story.

## How it fits together

| Part                              | Where                                                         | Knows about                                    |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| Contracts for companies           | `packages/shared/src/company.ts`                              | nothing                                        |
| Rules, jobs, story, save          | `packages/game/src/career/`                                   | shared, and the types in the engine's contract |
| What the engine asks of the rules | `packages/engine/src/career/contract.ts`                      | nothing of the rules                           |
| Doors, lobby, elevator, offices   | `packages/engine/src/career/companies-layer.ts` and beside it | the contract                                   |
| Phone, work panels, pages         | `packages/engine/src/career/`                                 | the contract                                   |
| The introduction                  | `src/career.ts`                                               | both sides                                     |
| Company data                      | `pipeline/src/companies/` to `content/companies/`             | shared                                         |

The rules are pure: no clock, no storage but the one handed in, no randomness but a seed in the
save. They answer with plain data and the engine draws it. In Free Roam there is no director: the
same companies are there to visit and to ask about, and nobody hires.

## A day

Three slots: morning, afternoon, evening. Nothing runs down in real time. A shift, an interview or a
story scene that says so takes one slot; walking, talking, driving and the phone take none. Going to
bed ends the day from wherever it stands. Rent ($350) and living ($150) fall due every seventh day.
Missing rent moves the player to a worse bed, costs reputation at home and is owed; it never ends
the game.

## Ladder

One data file, `packages/game/src/career/ladder.ts`.

| Level             | Pay a shift | Opens with                         |
| ----------------- | ----------- | ---------------------------------- |
| 1 Errands and ops | $90         | nothing                            |
| 2 Support         | $130        | 3 good shifts                      |
| 3 Junior builder  | $190        | builder 2 and an interview         |
| 4 Senior builder  | $320        | builder 4 and somebody who vouches |
| 5 Lead            | $500        | reputation and a finished project  |

Skills are builder, people and operations. Reputation is kept per person and per company. A lock
always says what is missing.

## Invented companies

Everything that goes wrong in the story goes wrong at one of these. The ids are fixed.

| Id                  | Name              | What it is                                            | Template        |
| ------------------- | ----------------- | ----------------------------------------------------- | --------------- |
| `parcel-theory`     | Piano By Noon     | Same-day delivery for things that do not fit in a van | `startup-floor` |
| `second-ticket`     | Forty Unread      | Customer support for companies that have none         | `shared-desk`   |
| `halfstack`         | Friday Leftovers  | Finishes software other people started                | `loft`          |
| `tenor-grid`        | Tenor Grid        | Forecasts for the power grid                          | `tower`         |
| `old-salt-robotics` | Old Salt Robotics | Robots that clean boats                               | `lab`           |
| `slow-lantern`      | Politely Busy     | A calendar that says no                               | `shared-desk`   |

## Real companies

Neutral public facts, each with a source and a date. Offices, people, pay and tasks are made up, and
the directory, the phone and the office sign say so: "The company is real. This office, its people
and its work are invented." No logos, founders, employees or suggestion of endorsement.
`withdrawn: true` takes a company off the map; a save that names it moves that job to an invented
company and says so once.

## Where things are

Positions are local metres on the city model as it is drawn. That model is a mercator export, so the
plain `geodeticToLocal` result is about 60 m, and up to 130 m, away from the drawn building. The
pipeline therefore converts with the model's own fit:
`x = (mercX + 13627020.152) * 0.7901985237203235 + 489.34501119073946`,
`z = -(mercY - 4548809.86) * 0.7901985237203235 - 453.2260088773706`.
Salesforce Tower, the Transamerica Pyramid, 555 California Street and 548 Market Street all come out
on their own buildings, within about 20 m.

## Save

`grandfun.career` in local storage, separate from the wallet, the story and the memory of people.
`{ version, seed, day, slot, dollars, ... }`, with every field checked when it is read. A corrupt
save is set aside under `grandfun.career.broken` and a new career begins; blocked storage plays on in
memory and says so once. Later versions step forward one at a time in `save.ts`.

## Decisions

- Career is played on the city map, not in the Mission. The owner asked for that.
- Company data is served from `content/companies/` and is no part of `dist/`.
