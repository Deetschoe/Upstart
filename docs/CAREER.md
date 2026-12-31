# Story Mode (the career)

Players read **Story Mode**; the code, the save and `?mode=career` say career. What they read as **Online
Mode** is `free` in the code, and was called Free Roam.

Monday, 4 January 2027. The player arrives in San Francisco with $240, a laptop and a visitor
badge, walks into companies, gets hired, works, pays rent, is let into places that were locked, and
in the end starts a company of their own. It is played on the whole-city map, the one Online
Mode uses. The Mission story stays as it was, as the Neighborhood story: a slip under Story Mode in the menu.

## How it fits together

| Part                              | Where                                                         | Knows about                                    |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| Contracts for companies           | `packages/shared/src/company.ts`                              | nothing                                        |
| Rules, jobs, story, save          | `packages/game/src/career/`                                   | shared, and the types in the engine's contract |
| What the engine asks of the rules | `packages/engine/src/career/contract.ts`                      | nothing of the rules                           |
| Doors, lobby, elevator, offices   | `packages/engine/src/career/companies-layer.ts` and beside it | the contract                                   |
| Phone, work panels, pages         | `packages/engine/src/career/`                                 | the contract                                   |
| The companies on the phone        | `packages/game/src/career/startups.ts`                        | the rules of hiring and pay                    |
| The introduction                  | `src/career.ts`                                               | both sides                                     |
| Company data                      | `pipeline/src/companies/` to `content/companies/`             | shared                                         |

The rules are pure: no clock, no storage but the one handed in, no randomness but a seed in the
save. They answer with plain data and the engine draws it. Online Mode runs the same rules with
`freeWork`: see _Work in Online Mode_.

A row, a button or a page may carry a `look`: a picture, a few words and numbers. The panel then draws
that and keeps the full wording for a screen reader and for the opened row. The rules decide the words
and the numbers, the engine only the drawing.

## A day

Three slots: morning, afternoon, evening, and then the night. Nothing runs down in real time. A shift, an interview or a
story scene that says so takes one slot; walking, talking, driving and the phone take none. The
sky and every clock stand at one hour for each part of the day (`career/day-sky.ts`). Going to
bed ends the day from wherever it stands. With the evening used up it is night: no paid work, no clock,
the whole city to walk in, until the player sleeps at home. Whoever wakes there does so at 8, and it is 9:20 once they are out of
the house. Food ($150) is paid every seventh day, and rent, $1,000 for the room of the first day, every
28th: the first on Sunday 31 January, as the landlord's note at the door says (`calendar.ts`, `economy.ts`).
An arrest ends the day too, exactly as going to bed early does, after the $50: no rent, day or shift is
skipped by it. The slip is all there is to read then, but for the bill when a week is over. Whoever cannot pay the rent is put out of the room and sleeps on a couch, loses reputation at home and owes
it. Food that could not be paid is only owed. Neither ends the game.

## Ladder

One data file, `packages/game/src/career/ladder.ts`.

| Level             | Pay a shift | Opens with                           |
| ----------------- | ----------- | ------------------------------------ |
| 1 Errands and ops | $90         | nothing                              |
| 2 Support         | $130        | 3 good shifts                        |
| 2 Small fixes     | $130        | 3 good shifts                        |
| 3 Junior builder  | $190        | builder 2 and an interview           |
| 4 Senior builder  | $320        | builder 4 and somebody who vouches   |
| 5 Lead            | $500        | reputation 30 and a finished project |

Small fixes is reading changes before anybody calls the player a builder. Without it, nobody could
get builder to 2. Skills are builder, people and operations. Reputation is kept per person and per company. A lock
always says what is missing.

A shift that is given up before anything in it went right pays nothing. The questions of an interview are
chosen when it begins and are kept in the save, so that a text that arrives late cannot change them.

## Three kinds of work

Reading changes (13 shifts), the support queue (11) and courier rounds (11). None repeats until all of
its kind have been done. A drop is a real door within 900 m of the employer.

Beside these ordinary shifts, every trade of `company-trade.ts` has work of its own: three of each kind
for the bigger trades and one for the smallest, in `content/companies/work/<trade>.txt`. A payments
company has rounding to read, a delivery company cold soup to answer for. At a
company, work of its trade and ordinary work take turns, and the ordinary work is then a favor for a
client, as the brief says; in a lab everything is lab work. Work of the trade comes back after
three other shifts at the earliest. The same file has what the trade says
at an interview, in an offer, in a message and after a shift, and a `need` line for a company that
wants the work for a reason of its own. `work/trade-text.ts` says how a file is written and reads it, the
moment somebody goes to that company and never before. While it is on its way, or if it does not come,
the ordinary work is offered. Ids of shifts are in the saves and stay for good.

## Talk in the offices

The front desk and everybody at a desk near enough can be talked to, in Story Mode and Online Mode.
`career/office-talk.ts` in the engine picks what they say, by the trade, the company, its size and floor,
the hour, and whether the player works there, was turned down or has been in before. The words are in
`career/talk/<trade>.ts`, loaded while the elevator is on its way. Featured companies and landmarks
have a greeting and questions of their own. Of all that fits, whatever has been heard least comes next.
What a real company does comes from its record alone, and what goes wrong is small and made up.

## Labs

A company with the template `wet-lab` is a life science company, about one in five. The steps of the
ladder, their pay and their locks are the same, but `wordsFor` in `ladder.ts` gives them the names of a
lab, from sample runner to research associate, and `work/lab-*.ts` has work, questions and
rounds of its own. The shape of the save is as it was, with
the same names for the steps, so what the summary in the menu calls the player is the ordinary name of the step.

## What an office looks like

The six templates give the plan of a floor. On top of it comes the look of the trade
(`tradeOf`, `career/office-themes.ts`): colours, what stands at the back wall, along the sides and by the
sofas, what hangs on the walls and is on the screens and desks, and who works there and how. The best known
companies have a room of their own in `career/office-brands.ts`, in colours that remind of them. There is never a
logo, and the sign that the office is made up stays. The directory in the lobby, the counter there and the
front desk upstairs carry the same colour (`accentOf`).

Companies of one building are counted, and each gets the next palette, furniture and pictures of its trade, so
that no two of them look alike; `office-themes.test.ts` checks that for every company there is. Laboratories
also differ in what stands beside the freezers (`career/lab-bays.ts`). To give a company a room of its own, add
its id to `BRANDS`; what it leaves out comes from its trade.

## Story

- **Act 1.** Arrival and the first weeks, different for each of the three first employers, up to the
  first rent.
- **Act 2.** One evening with two promises in it, Walt's card for Tenor Grid, and Gus, who asks for
  company at the airport on the day of Priya's deadline. Both answers cost something, and Gus, Priya
  and the office remember which it was.
- **Act 3.** Quitting or keeping the job, and who comes along.
- **Act 4.** Giving up the space, the pay or the evenings, and a scene for each of the endings. In
  the last one the player hands a visitor badge to somebody else on their first day.

## The player's own company

Opens with $3,000 saved and a cofounder met; $2,000 of it goes into the company. The player picks a
problem somebody really told them about, a cofounder and a space. Each week takes two of build, talk
to customers, sell, hire, raise and rest. Cash, product, customers and morale are counted, and it
ends profitable, acquired, small and happy, or shut down, which leads back to work with every skill
and friend kept.

## Work in Online Mode

The same companies, jobs and locks, without days, rent or a story, and with the same home. Errands are open to
anyone and pay $90; good shifts open the better paid work and the locked buildings. Pay goes into the
wallet Online Mode already has. It is saved under `upstart.freework`, apart from the career.

**Paid work begins between 8 and midnight, in both modes** (`isWorkHour` in `packages/shared`). What was
begun before midnight may be finished and is paid. After that offices are dark, with a moon at the
door and on every row of jobs, and one short line says when they open.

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
The shape and colour over a street door are made up too, one per building (`career/entrance-marks.ts`).
Founders, Inc. at Fort Mason is not in the file: which house it has is not confirmed, and its street is not in the
model the doors are measured on. It is a place on the map with a hall of its own (`northshore/founders-hall.ts`), and
the same notice hangs inside its door.
`withdrawn: true` takes a company off the map; a save that names it moves that job to an invented
company and says so once.

## Data sources and terms

`node pipeline/tools/run.mjs companies fetch|build|check` makes `content/companies/companies.json`, and
`candidates.json` with every company considered, its rank and why it is in or out. Then
`node scripts/places/place-companies.mjs` puts the doors on the drawn walls. At the end it
lists every building without a door, why, whether it had one before, and which companies nobody can
visit because of it; `--why` counts the reasons per wall. A match is a candidate until something
confirms it:

- **verified**: the company's own page, or another official one, names the address.
- **likely**: registered there under the same name, in a fitting line of business.
- **unverified**: the name matches and nothing more.
- `sharedAddress`: 100 or more businesses are registered there, so it may be a mailbox.

| Source                                            | Used for              | Terms                                             |
| ------------------------------------------------- | --------------------- | ------------------------------------------------- |
| DataSF Registered Business Locations, `g8m3-pdis` | addresses             | PDDL, as is. Owners' names are never requested    |
| DataSF addresses `3mea-di5p`, parcels `acdm-wktn` | where a building is   | PDDL                                              |
| DataSF land use `c5ge-t6pj`                       | parks and empty land  | CC0                                               |
| `yc-oss.github.io/api`                            | names, size, activity | **No licence of its own.** See below              |
| A company's own page                              | confirming an address | Read once. The link and the day are kept, no text |

Life science companies are seldom in the public list of start-ups, so those are written by hand in
`pipeline/src/companies/curated.json`, each with the page that names its address and the day it was
read. Whoever moved, closed or could not be confirmed stands in the same file with the reason, so that
nobody looks them up twice. Several share a house: it is one door and one lobby.

**Before a commercial release:** Y Combinator's terms forbid scraping and commercial copying, and the
public copy of its list gives no licence. Only bare facts are used here (name, city, size band,
active, hiring), and every description is our own words. The owner should still get permission or
replace that source.

## Where things are

Positions are local metres on the city model as it is drawn. That model is a mercator export, so the
plain `geodeticToLocal` result is about 60 m, and up to 130 m, away from the drawn building. The
pipeline therefore converts with the model's own fit:
`x = (mercX + 13627020.152) * 0.7901985237203235 + 489.34501119073946`,
`z = -(mercY - 4548809.86) * 0.7901985237203235 - 453.2260088773706`.
Salesforce Tower, the Transamerica Pyramid, 555 California Street and 548 Market Street all come out
on their own buildings, within about 20 m.

## Save

`upstart.career` in local storage, separate from the wallet, the story and the memory of people.
`{ version, seed, day, slot, dollars, ... }`, with every field checked when it is read. A corrupt
save is set aside under `upstart.career.broken` (three of them, then it is left where it is and nothing
is saved) and a new career begins; blocked storage plays on in
memory and says so once. Later versions step forward one at a time in `save.ts`.

`dollars` may be below nothing after a fine. Rent is then owed in full and takes nothing.

## Decisions

- Career is played on the city map, not in the Mission. The owner asked for that.
- Company data and the work of the trades (`work/`, 0.27 MB, one file of about 12 KB at a time) are served
  from `content/companies/` and are no part of `dist/`.
- A new player sees Story Mode and Online Mode, and may press either. Story Mode begins with an introduction
  of 90 seconds at most (`career/welcome.ts` in the engine): eleven steps that follow one another by
  themselves, Enter for the next one, and "Achievement unlocked" at its end. Online Mode has a shorter one,
  the seven steps about keys, in under a minute: walk, run or jump, type to somebody, doors and cars, map,
  bag, phone. Whoever does what a step is about reads "Done" for a second and is on to the next. The clock
  stands while they are at it: the plate is out of sight behind the map, the bag and a door, waits for a
  line being typed, and stands beside the phone. Whoever had that first is told only the other four in Story
  Mode. Online Mode tells nobody who has an older save, a shift worked or a night slept.
- Story Mode has its own money. Shops and taxis take from it; the wallet of Online Mode is not touched, and
  the menu shows both, each on its own poster. `career/shared-money.ts` in the engine is the only join.
- Working at a café table pays nothing in a career. The job is at the desk that hired the player.
- Nobody flies in a career: a round would be over in seconds.
- Four invented companies were renamed because real ones had their first names. The ids stayed.
- Home is on Valencia Street. Piano By Noon is on San Carlos Street near 18th, 780 m
  from the bed as the crow flies, and the player's own car stands at the kerb: the first way to work is short.

## Sixty days, two hundred players of each kind

From `sim.ts`. Three numbers are the 5th, 50th and 95th player in a hundred.

| Player   | Money after 60 days       | Rents or food missed | Can start a company on day |
| -------- | ------------------------- | -------------------- | -------------------------- |
| Careful  | $29,560 / 31,237 / 32,292 | 0 / 0 / 0            | 18 / 18 / 18               |
| Average  | $10,129 / 14,695 / 19,741 | 0 / 0 / 0            | 18 / 20 / 24               |
| Careless | $174 / 481 / 855          | 1 / 1 / 2            | not within 60 days         |

All of the careless miss one, and all of them have paid it back within 90 days.
