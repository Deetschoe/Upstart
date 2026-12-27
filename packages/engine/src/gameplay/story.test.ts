import { describe, expect, it } from 'vitest';
import type { StagedPerson, WorldKind } from '../runtime/world-layer.js';
import { CAST } from '../people/cast.js';
import { LANES } from '../traffic/lanes-mission.js';
import { createLaneGraph, pointAlong } from '../traffic/lanes.js';
import { decodeStreets } from '../traffic/streets.js';
import { CHOICE_VALUES, type ChoiceKey, type Choices } from './company.js';
import type { ItemKind } from './inventory.js';
import { KEYBOARD_STORY_LABELS, STORY_ACTIONS, tokensIn } from './story-labels.js';
import { STORY_SAVE_KEY, type StoryStorage } from './story-save.js';
import { BROKE, CHAPTERS, JOBS, STORE, type Spot, type Step } from './story-script.js';
import {
  CLOSING_OBJECTIVE,
  createStory,
  type Story,
  type StoryCommand,
  type StoryEvent,
  type StoryFrame,
  type StoryView,
} from './story.js';

const DT_S = 0.1;
const SPEED_MPS = { foot: 6, bike: 8, car: 14 } as const;
const REACH_M = { bike: 1.8, car: 3 } as const;
const COMPANY_TOKENS: readonly string[] = ['company', 'does', 'worth', 'share', 'yours'];
const STEPS: readonly Step[] = [
  ...CHAPTERS.flatMap(({ steps }) => steps),
  ...JOBS.map(({ step }) => step),
  BROKE,
];

function memoryStorage(initial: Record<string, string> = {}): StoryStorage {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
}

type Way = 'gus' | 'nimby' | 'cans';

/** A pretend Mission: obeys commands, and moves only as fast as the game would. */
class World {
  x = -116;
  z = 1625;
  travel: 'foot' | 'bike' | 'car' = 'foot';
  /** Riding something taken off the street. */
  borrowed = false;
  world: WorldKind = 'mission';
  /** Turned off to stand for an airport that would not download. */
  roadsOpen = true;
  dollars = 0;
  alive = true;
  bag: ItemKind[] = [];
  bagOpen = false;
  bike: Spot | null = null;
  car: Spot | null = { x: -113.3, z: 1632 };
  bags: Spot[] = [];
  /** Turned off to stand for a city whose content never downloaded. */
  bikesExist = true;
  log: StoryCommand[] = [];
  elapsedS = 0;
  /** What to decide. Anything not in here is the first answer on offer. */
  pick: Choices = {};
  way: Way = 'gus';
  /** Said wrong first, to everybody who can be told something wrong. */
  clumsy = false;
  readonly said: string[] = [];
  private inside: string | null = null;
  private latte = false;
  private readonly tried = new Set<StagedPerson>();
  private pending: StoryEvent[] = [];

  constructor(readonly story: Story) {}

  has(item: ItemKind): number {
    return this.bag.filter((kept) => kept === item).length;
  }

  emit(event: StoryEvent): void {
    this.pending.push(event);
  }

  go(place: string | null): void {
    if (this.inside !== null) this.emit({ kind: 'leave', place: this.inside });
    if (place !== null) this.emit({ kind: 'enter', place });
    this.inside = place;
    this.latte = false;
  }

  tick(): StoryView {
    this.elapsedS += DT_S;
    if (this.travel === 'bike' && !this.borrowed) this.bike = { x: this.x, z: this.z };
    if (this.travel === 'car' && !this.borrowed) this.car = { x: this.x, z: this.z };
    const frame: StoryFrame = {
      dtS: DT_S,
      world: this.world,
      dollars: this.dollars,
      indoors: this.inside !== null,
      x: this.x,
      z: this.z,
      travel: this.travel,
      borrowed: this.borrowed,
      alive: this.alive,
      drunk: 0,
      bag: {
        food: this.has('food'),
        drink: this.has('drink'),
        building: this.has('building'),
        laptop: this.has('laptop'),
        coffee: this.has('coffee'),
        boardingPass: this.has('boardingPass'),
        free: 20 - this.bag.length,
      },
      bagOpen: this.bagOpen,
      bike: this.bike,
      car: this.car,
      events: this.pending,
    };
    this.pending = [];
    const { view, commands } = this.story.step(frame);
    for (const command of commands) this.obey(command);
    return view;
  }

  private obey(command: StoryCommand): void {
    this.log.push(command);
    switch (command.kind) {
      case 'movePlayer':
        expect(this.world).toBe('mission');
        this.travel = 'foot';
        this.inside = null;
        this.x = command.pose.x;
        this.z = command.pose.z;
        break;
      case 'placeCar':
        this.car = command.pose;
        break;
      case 'placeBike':
        if (this.bikesExist) this.bike = command.pose;
        break;
      case 'grant':
        for (let left = command.count; left > 0 && this.bag.length < 20; left -= 1) {
          this.bag.push(command.item);
        }
        break;
      case 'take':
        this.spend(command.item);
        break;
      case 'pay':
        this.dollars += command.dollars;
        break;
      case 'purse':
        this.dollars = command.exact ? command.dollars : Math.max(this.dollars, command.dollars);
        break;
      case 'travel':
        if (this.roadsOpen) this.goTo(command.to === 'airport' ? 'city' : 'mission');
        break;
      case 'spawnBag':
        this.bags.push(command.at);
        break;
      case 'refresh':
      case 'chapterDone':
      case 'storyDone':
        break;
    }
  }

  wait(seconds: number): StoryView {
    let view = this.tick();
    for (let left = seconds - DT_S; left > 0; left -= DT_S) view = this.tick();
    return view;
  }

  /** Where either world puts somebody who has just arrived in it. */
  goTo(world: WorldKind): void {
    this.world = world;
    this.travel = 'foot';
    this.inside = null;
    this.x = world === 'city' ? 2590 : -116;
    this.z = world === 'city' ? 18_160 : 1625;
  }

  spend(item: ItemKind): boolean {
    const index = this.bag.indexOf(item);
    if (index === -1) return false;
    this.bag.splice(index, 1);
    return true;
  }

  die(): void {
    this.alive = false;
    this.travel = 'foot';
    this.inside = null;
    this.wait(2);
    // What the game does offline: back at the spawn, bag intact.
    this.alive = true;
    this.goTo(this.world);
    this.tick();
  }

  walkTo(target: Spot, paceMps: number = SPEED_MPS[this.travel]): void {
    const away = Math.hypot(target.x - this.x, target.z - this.z);
    const share = Math.min(1, (paceMps * DT_S) / Math.max(away, 0.001));
    this.x += (target.x - this.x) * share;
    this.z += (target.z - this.z) * share;
  }

  private near(target: Spot, withinM: number): boolean {
    return Math.hypot(target.x - this.x, target.z - this.z) < withinM;
  }

  /** Into the café, latte, chair, laptop. */
  private work(view: StoryView): void {
    if (this.inside !== 'cafe') {
      this.travel = 'foot';
      if (view.marker === null) this.go(null);
      else if (this.near(view.marker, 1.5)) this.go('cafe');
      else this.walkTo(view.marker);
    } else if (!this.latte) {
      if (this.dollars < 6) return;
      this.dollars -= 6;
      this.latte = true;
      this.bag.push('coffee');
      this.emit({ kind: 'buy', item: 'coffee', place: 'cafe' });
    } else if (this.has('laptop') > 0 && view.job !== undefined) {
      expect(view.objective).toContain('sit down');
      this.emit({ kind: 'ship', place: view.job });
      this.go(null);
    }
  }

  private earn(view: StoryView): void {
    if (this.inside !== null) this.go(null);
    this.travel = 'foot';
    if (this.way === 'cans') {
      // Out of the bags, and over the counter at $2 each.
      if (this.bags.length > 0) this.dollars += 2;
      this.bags.pop();
      return;
    }
    const boss = view.people?.find(({ id }) => id === this.way);
    if (boss === undefined) return;
    if (this.near(boss.at, 1.5)) this.emit({ kind: 'talk', who: this.way });
    else this.walkTo(boss.at);
  }

  private talk(view: StoryView): boolean {
    const { marker } = view;
    const person = view.people?.find(
      ({ at }) => marker !== null && at.x === marker.x && at.z === marker.z,
    );
    if (person === undefined || marker === null) return false;
    if (!this.near(marker, 1.5)) return false;
    const { replies, id } = person;
    if (replies === undefined) {
      this.emit({ kind: 'talk', who: id });
      return true;
    }
    const goal = STEPS.find((step) => step.people?.some((one) => one.replies === replies))?.goal;
    let choice = 0;
    if (goal?.kind === 'choose') {
      choice = Math.max(0, goal.values.indexOf(this.pick[goal.key] ?? ''));
    } else if (goal?.kind === 'meet') {
      const right = goal.who.find((one) => one.id === id)?.right?.[0] ?? 0;
      choice = this.clumsy && !this.tried.has(person) ? (right + 1) % replies.length : right;
      this.tried.add(person);
    }
    this.said.push(replies[choice]?.say ?? '');
    this.emit({ kind: 'talk', who: id, choice });
    return true;
  }

  /** One tick of a player who reads the card and does what it says. */
  playTick(): StoryView {
    const { view } = this.story;
    const { objective, marker } = view;
    const led = view.people?.find(({ lead }) => lead !== undefined);
    if (view.job !== undefined) {
      this.work(view);
    } else if (/^Earn \$/.test(objective) && view.progress?.unit === 'dollars') {
      this.earn(view);
    } else if (/^Buy (something|Tomas)/.test(objective)) {
      if (marker !== null && !this.near(marker, 1.5)) {
        this.travel = 'foot';
        this.walkTo(marker);
      } else if (this.dollars >= 6) {
        const place = objective.includes('Tomas') ? 'cafe' : 'clothes-shop';
        this.dollars -= 6;
        if (place === 'cafe') this.bag.push('coffee');
        this.emit({ kind: 'buy', place, ...(place === 'cafe' ? { item: 'coffee' } : {}) });
      }
    } else if (objective.startsWith('Go into the terminal')) {
      this.emit({ kind: 'enter', place: 'airport' });
    } else if (objective.startsWith('Get a ticket')) {
      this.emit({ kind: 'ticket' });
    } else if (objective.startsWith('Get the papers through')) {
      this.emit({ kind: 'security' });
    } else if (objective.startsWith('Hand in the papers')) {
      this.emit({ kind: 'gate' });
    } else if (objective.includes('{jump}')) {
      this.emit({ kind: 'jump' });
    } else if (objective.includes('{punch}') || objective.includes('Burst')) {
      if (marker !== null && !this.near(marker, 5)) this.walkTo(marker);
      else if (this.bags.length > 0) this.emit({ kind: 'binBroke' });
    } else if (objective.includes('{place}')) {
      if (marker !== null) this.walkTo(marker);
      if (this.has('building') > 0 && (view.distanceM ?? 0) < 5 && this.spend('building')) {
        this.emit({ kind: 'place' });
      }
    } else if (led !== undefined && marker !== null) {
      const chase = objective.includes('Catch');
      if (chase || !this.near(marker, 15)) this.walkTo(marker, chase ? 6.2 : 4);
    } else if (this.talk(view)) {
      // Done.
    } else if (marker !== null) {
      const wants = /\bbike\b|\bRide\b/.test(objective)
        ? 'bike'
        : /\bthe car with\b|Lupe's car|\bDrive\b/.test(objective)
          ? 'car'
          : null;
      if (this.travel !== 'foot' && this.travel !== wants) this.travel = 'foot';
      const reach = wants === null || this.travel === wants ? null : REACH_M[wants];
      if (wants !== null && reach !== null && (view.distanceM ?? Infinity) < reach) {
        this.travel = wants;
      }
      this.walkTo(marker);
    }
    return this.tick();
  }

  playUntil(stop: (view: StoryView) => boolean, limitS = 2400): StoryView {
    let view = this.tick();
    const until = this.elapsedS + limitS;
    while (!stop(view)) {
      if (this.elapsedS > until) {
        throw new Error(
          `Stuck in "${view.chapter.title}": ${view.objective} / $${String(this.dollars)}, in ${String(this.inside)}, holding ${this.bag.join()}`,
        );
      }
      view = this.playTick();
    }
    return view;
  }

  kinds(): readonly string[] {
    return this.log.map((command) => command.kind);
  }
}

function begin(
  from: 'beginning' | 'resume' | number = 'beginning',
  storage = memoryStorage(),
  pick: Choices = {},
): World {
  const story = createStory({ storage });
  story.start(from);
  const world = new World(story);
  world.pick = pick;
  return world;
}

const indexOf = (id: string): number => CHAPTERS.findIndex((chapter) => chapter.id === id);
const finished = (view: StoryView): boolean => view.finished;
const says =
  (part: string) =>
  (view: StoryView): boolean =>
    view.objective.includes(part);
const inChapter =
  (id: string) =>
  (view: StoryView): boolean =>
    view.chapter.number === indexOf(id) + 1;

describe('the script', () => {
  const spoken = STEPS.flatMap((step) =>
    (step.people ?? []).flatMap((someone) => [
      ...(someone.says ?? []),
      ...(someone.replies ?? []).flatMap(({ say, answer }) => [say, ...answer]),
    ]),
  );

  it('names only controls that exist', () => {
    const texts = STEPS.flatMap((step) => [step.objective, step.hint ?? '']);
    for (const text of texts) {
      for (const token of tokensIn(text)) {
        expect([...STORY_ACTIONS, ...COMPANY_TOKENS] as readonly string[], text).toContain(token);
      }
    }
    expect(Object.keys(KEYBOARD_STORY_LABELS).sort()).toEqual([...STORY_ACTIONS].sort());
  });

  it('keeps everything anybody says short enough for the panel, and free of buttons', () => {
    expect(spoken.length).toBeGreaterThan(100);
    for (const text of spoken) {
      expect(text.length, text).toBeLessThanOrEqual(110);
      for (const token of tokensIn(text)) expect(COMPANY_TOKENS, text).toContain(token);
    }
  });

  it('quotes nobody on the card', () => {
    for (const { objective, hint } of STEPS) {
      for (const text of [objective, hint ?? '']) {
        expect(text).not.toMatch(/[“”]/);
        expect(text.length, text).toBeLessThanOrEqual(110);
      }
    }
  });

  it('stages everybody it asks the player to talk to, and nothing in the city', () => {
    for (const step of STEPS) {
      const { goal } = step;
      const staged = (step.people ?? []).map((someone) => someone.id);
      if (goal.kind === 'meet') {
        expect(staged).toEqual(expect.arrayContaining(goal.who.map((one) => one.id)));
        expect(step.letGo, step.id).toBeDefined();
        for (const { id, right } of goal.who) {
          const { replies = [] } = step.people?.find((one) => one.id === id) ?? {};
          expect(replies.length > 0, `${step.id}: ${id}`).toBe(right !== undefined);
          for (const index of right ?? []) expect(replies[index]).toBeDefined();
          if (right !== undefined) expect(right.length).toBeLessThan(replies.length);
        }
      }
      if (goal.kind === 'choose') {
        expect(goal.values).toEqual(CHOICE_VALUES[goal.key]);
        const asking = (step.people ?? []).filter((one) => one.id === goal.who);
        expect(asking.length, step.id).toBeGreaterThan(0);
        for (const { replies } of asking) expect(replies).toHaveLength(goal.values.length);
      }
      if (goal.kind === 'follow' || goal.kind === 'catch') expect(staged).toContain(goal.who);
      if (step.world === 'city') {
        expect(step.marker ?? step.vehicleAt ?? step.bags ?? step.people).toBeUndefined();
        expect(goal.kind).not.toBe('visit');
      }
    }
  });

  it('stands nobody in the way of the traffic, or on top of somebody else', () => {
    const { lanes } = createLaneGraph(decodeStreets(LANES));
    const point = { x: 0, y: 0, z: 0 };
    for (const step of STEPS) {
      const people = step.people ?? [];
      const posts = CAST.flatMap(({ id, haunt }) =>
        haunt.kind === 'post' && !people.some((one) => one.id === id) ? [haunt] : [],
      );
      for (const one of people) {
        const { id, at } = one;
        const awayM = (other: Spot): number => Math.hypot(other.x - at.x, other.z - at.z);
        for (const lane of lanes) {
          for (let s = 0; s <= lane.lengthM; s += 0.5) {
            pointAlong(lane, s, point);
            // Half a van, and half a person.
            if (awayM(point) < 2) throw new Error(`${step.id}: ${id} stands in the road.`);
          }
        }
        // Two who are never there at the same time may share a spot.
        const others = people.filter(
          (each) =>
            each.id !== id &&
            (each.when === undefined ||
              one.when === undefined ||
              each.when.key !== one.when.key ||
              each.when.is.some((value) => one.when?.is.includes(value))),
        );
        for (const other of [...posts, ...others.map((each) => each.at)])
          expect(awayM(other), `${step.id}: ${id}`).toBeGreaterThan(2);
      }
    }
  });

  it('gives every chapter and step its own id', () => {
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
    for (const chapter of CHAPTERS) {
      expect(new Set(chapter.steps.map((s) => s.id)).size).toBe(chapter.steps.length);
    }
  });

  it('is not one long walk from one conversation to the next', () => {
    const kinds = new Set(STEPS.map(({ goal }) => goal.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(11);
    expect(STEPS.filter(({ limitS }) => limitS !== undefined).length).toBeGreaterThanOrEqual(5);
  });
});

describe('playing the story', () => {
  const keys = Object.keys(CHOICE_VALUES) as ChoiceKey[];
  /** Every answer there is at least once, and every ending from both kinds of partnership. */
  const PATHS: readonly Choices[] = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
    const path = Object.fromEntries(
      keys.map((key) => {
        const values = CHOICE_VALUES[key];
        return [key, values[n % values.length]];
      }),
    ) as Choices;
    return n < 4
      ? { ...path, split: 'equal', ship: n % 2 === 0 ? 'careful' : 'fast', blame: 'own' }
      : { ...path, split: 'mine', ship: 'fast', blame: 'ingrid' };
  });

  it.each(PATHS)(
    'reaches $ending with $product, $money and $hire, a hundred million up',
    (path) => {
      const storage = memoryStorage();
      const world = begin('beginning', storage, path);
      const last = world.playUntil(says('Decide with Ingrid what happens next'), 6000);
      expect(last.objective).toMatch(/worth \$1\d\dM/);
      expect(last.company?.worth).toMatch(/^\$1\d\dM$/);
      const view = world.playUntil(finished);
      expect(view.ending?.id).toBe(path.ending);
      expect(view.note).toContain('1 of 4');
      const saved = JSON.parse(storage.getItem(STORY_SAVE_KEY) ?? '') as { choices: Choices };
      expect(saved.choices).toEqual(path);
    },
  );

  it('says it is over, says how to leave, and then gets out of the way', () => {
    const world = begin(indexOf('ending'));
    const view = world.playUntil(finished);
    expect(view.objective).toBe(CLOSING_OBJECTIVE);
    expect(view.marker).toBeNull();
    const later = world.wait(60);
    expect(later).toMatchObject({ active: true, finished: true, objective: '', note: null });
    expect(world.kinds().filter((kind) => kind === 'storyDone')).toHaveLength(1);
  });

  it('offers the other endings afterwards, and counts them', () => {
    const storage = memoryStorage();
    let seen = 0;
    for (const ending of CHOICE_VALUES.ending) {
      const world = begin(seen === 0 ? indexOf('ending') : 'resume', storage, { ending });
      expect(world.tick().chapter.title).toBe('What happens next');
      const view = world.playUntil(finished);
      seen += 1;
      expect(view.ending).toMatchObject({ id: ending, seen, count: 4 });
    }
  });

  for (const [index, chapter] of CHAPTERS.entries()) {
    it(`survives dying at every step of "${chapter.title}"`, () => {
      const world = begin(index);
      const died = new Set<string>();
      world.playUntil((view) => {
        if (view.chapter.number === index + 1 && !view.finished && !died.has(view.objective)) {
          died.add(view.objective);
          world.die();
        }
        return view.chapter.number !== index + 1 || view.finished;
      }, 4000);
    });

    it(`can be left during "${chapter.title}" and picked up on another visit`, () => {
      const storage = memoryStorage();
      const first = begin(index, storage);
      for (let tick = 0; tick < 25; tick += 1) first.playTick();
      const second = begin('resume', storage);
      expect(second.tick().chapter.number).toBe(index + 1);
      second.playUntil(
        (view) => view.finished || view.chapter.number > Math.min(index + 1, CHAPTERS.length - 1),
      );
    });

    it(`can be skipped at "${chapter.title}"`, () => {
      const world = begin(index);
      world.tick();
      world.story.skipChapter();
      const view = world.wait(1);
      expect(view.finished || view.chapter.number === index + 2).toBe(true);
    });
  }

  it('never puts a bag down on top of the player', () => {
    const world = begin();
    world.playUntil((view) => {
      const last = world.log.at(-1);
      if (last?.kind === 'spawnBag') {
        expect(Math.hypot(last.at.x - world.x, last.at.z - world.z)).toBeGreaterThan(2);
      }
      return view.chapter.number === 3;
    });
  });
});

describe('having no money', () => {
  it('starts with nothing, whatever was in the pocket', () => {
    const world = begin();
    world.dollars = 900;
    world.tick();
    expect(world.dollars).toBe(0);
  });

  it.each<Way>(['gus', 'nimby', 'cans'])('can be got out of by way of %s', (way) => {
    const world = begin();
    world.way = way;
    world.playUntil(inChapter('first-site'), 600);
    expect(world.dollars).toBeGreaterThanOrEqual(6);
  });

  it('counts dollars on the card, and points at the store once the cans in the bag are enough', () => {
    const world = begin();
    world.playUntil(says('Earn $6'));
    world.dollars = 2;
    const view = world.tick();
    expect(view.progress).toEqual({ done: 2, total: 6, unit: 'dollars' });
    world.bag.push('drink', 'drink');
    expect(world.tick().marker).toEqual(STORE);
  });

  it('is a detour, not a dead end, when the latte money went on something else', () => {
    const world = begin(indexOf('first-site'));
    world.tick();
    expect(world.dollars).toBe(6);
    world.dollars = 0;
    expect(world.wait(1).objective).toContain('Earn $6');
    world.playUntil(says('Show Gus'));
    // And again, as often as it takes.
    const later = begin(indexOf('launch'));
    later.playUntil(says('Finish'));
    later.dollars = 5;
    expect(later.wait(1).objective).toContain('Earn $6');
    later.playUntil(inChapter('hiring'));
  });

  it('lets a job be given up for the other one', () => {
    const world = begin();
    world.playUntil(says('parcel'));
    world.story.retry();
    expect(world.wait(1).objective).toContain('Earn $6');
    world.way = 'nimby';
    world.playUntil(inChapter('first-site'));
  });

  it('keeps what was earned on an ordinary return, and helps an older save out', () => {
    const storage = memoryStorage();
    begin(indexOf('server'), storage).tick();
    const again = begin('resume', storage);
    again.dollars = 3;
    again.tick();
    expect(again.dollars).toBe(3);

    const old = begin(
      'resume',
      memoryStorage({
        [STORY_SAVE_KEY]: JSON.stringify({ version: 2, chapter: 'gus', finished: false, best: {} }),
      }),
    );
    expect(old.tick().chapter.number).toBeGreaterThan(1);
    expect(old.dollars).toBeGreaterThanOrEqual(6);
    old.playUntil(inChapter('customers'));
  });
});

describe('the corner store', () => {
  it('is not a wrong turning for somebody who has cans to sell', () => {
    const world = begin(indexOf('six-dollars'));
    world.playUntil((view) => view.objective.includes('sell cans'));
    world.go('corner-store');
    expect(world.tick().note ?? '').not.toContain('Leave through the door');
    world.go('clothes-shop');
    expect(world.tick().note).toContain('Leave through the door');
  });
});

describe('the laptop', () => {
  it('asks for one thing at a time, and starts again when the player walks out', () => {
    const world = begin(indexOf('first-site'));
    expect(world.tick()).toMatchObject({ job: 'gus' });
    expect(world.tick().objective).toContain('go into a café');
    // Any of them: there are more than one, with names of their own.
    world.go('paper-moon');
    expect(world.tick().objective).toContain('$6');
    world.emit({ kind: 'buy', item: 'coffee', place: 'paper-moon' });
    expect(world.tick().objective).toContain('sit down');
    world.go(null);
    expect(world.tick().objective).toContain('go into a café');
    world.go('corner-store');
    world.emit({ kind: 'buy', item: 'coffee', place: 'corner-store' });
    expect(world.tick().objective).toContain('go into a café');
  });

  it('does not take somebody else’s job for the one it asked for', () => {
    const world = begin(indexOf('first-site'));
    world.tick();
    world.emit({ kind: 'ship', place: 'rent' });
    expect(world.tick().job).toBe('gus');
    world.emit({ kind: 'ship', place: 'gus' });
    expect(world.tick().job).toBeUndefined();
  });
});

describe('people', () => {
  it('takes no for an answer, and asks again', () => {
    const world = begin(indexOf('customers'));
    world.clumsy = true;
    let doubted = false;
    world.playUntil((view) => {
      doubted ||= view.note?.startsWith('Not convinced') === true;
      return view.chapter.number > indexOf('customers') + 1;
    });
    expect(doubted).toBe(true);
    expect(world.said).toHaveLength(6);
  });

  it('decides nothing for a player who walks off in the middle', () => {
    const world = begin(indexOf('co-founder'));
    world.playUntil(says('Pitch Ingrid'));
    world.emit({ kind: 'talk', who: 'infraEngineer' });
    expect(world.tick().objective).toContain('Pitch Ingrid');
  });

  it('keeps somebody who has to be found to themselves for a while', () => {
    const world = begin(indexOf('co-founder'));
    expect(world.wait(1).marker).toBeNull();
    expect(world.wait(80).marker).not.toBeNull();
  });

  it('moves on when nobody turns up', () => {
    const world = begin();
    world.x = -106;
    world.z = 1634;
    expect(world.wait(95).objective).toContain('Earn $6');
  });

  it('hands the same people over until the step changes', () => {
    const world = begin(indexOf('customers'));
    const before = world.wait(1).people;
    expect(world.wait(1).people).toBe(before);
  });

  it('lets what was decided change who is there and what they say', () => {
    const partyWith = (pick: Choices): readonly string[] => {
      const world = begin(indexOf('co-founder'), memoryStorage(), pick);
      return (
        world
          .playUntil((view) => view.party === 'on', 6000)
          .people?.map(({ says: lines = [] }) => lines.join(' ')) ?? []
      );
    };
    const kind = partyWith({ split: 'equal', ship: 'careful', blame: 'own', hire: 'dash' });
    const cold = partyWith({ split: 'mine', ship: 'fast', blame: 'ingrid', hire: 'tomas' });
    expect(kind.join()).toContain('two chairs');
    expect(cold.join()).toContain('did not mention');
    expect(kind.filter((line) => !cold.includes(line)).length).toBeGreaterThanOrEqual(2);
  });
});

describe('following and catching', () => {
  it('starts again when the player is noticed, or falls behind', () => {
    const world = begin(indexOf('copycat'));
    expect(world.tick().marker?.x).toBeCloseTo(-130, 0);
    world.x = -131;
    world.z = 1600;
    expect(world.wait(0.5).note).toContain('Too close');
    expect(world.wait(2).note).toContain('noticed');
    const again = world.wait(4);
    expect(again.marker?.x).toBeGreaterThan(-137);
    expect(world.x).toBe(-112);

    world.x = -118;
    world.wait(1);
    world.x = -40;
    world.z = 1600;
    expect(world.wait(1).note).toContain('losing');
    expect(world.wait(5).note).toContain('lost');
    world.wait(4);
    world.playUntil(says('Catch'));
  });

  it('can be lost, tried again and won, and the caught one stands where it happened', () => {
    const world = begin(indexOf('copycat'));
    world.playUntil(says('Catch'));
    for (let tick = 0; tick < 30; tick += 1) world.playTick();
    let away = false;
    for (let tick = 0; tick < 600 && !away; tick += 1) {
      away = world.tick().note?.includes('got away') === true;
    }
    expect(away).toBe(true);
    world.wait(4);
    const view = world.playUntil(says('Decide what happens to Chase'));
    const chase = view.people?.[0];
    expect(Math.hypot((chase?.at.x ?? 0) - world.x, (chase?.at.z ?? 0) - world.z)).toBeLessThan(6);
  });
});

describe('never stuck', () => {
  it('puts a lost bike back at the last checkpoint', () => {
    const world = begin(indexOf('money'));
    world.playUntil((view) => view.objective.startsWith('Ride') && view.progress?.done === 3);
    world.travel = 'foot';
    world.bike = null;
    expect(world.wait(1).note).toContain('by bike');
    world.wait(6);
    expect(world.bike).toMatchObject({ x: -24, z: 1762 });
  });

  it('points at the car, not the checkpoint, once the player gets out', () => {
    const world = begin(indexOf('server'));
    world.playUntil((view) => (view.progress?.done ?? 0) === 2);
    const parked = { x: world.x, z: world.z };
    world.travel = 'foot';
    world.x += 20;
    expect(world.tick().marker).toEqual(parked);
  });

  it('moves the car back when it was left on the other side of town', () => {
    const world = begin(indexOf('server'));
    world.car = { x: 200, z: 1900 };
    world.wait(0.5);
    expect(world.car).toMatchObject({ x: -250, z: 1595.6 });
  });

  it('is not fooled by a stolen car, and says which one it means', () => {
    const world = begin(indexOf('server'));
    const boarding = world.wait(0.5).objective;
    Object.assign(world, { travel: 'car', borrowed: true, x: -240, z: 1600 });
    const stolen = world.wait(1);
    expect(stolen.objective).toBe(boarding);
    expect(stolen.note).toContain('Wrong car');
    expect(stolen.marker).toMatchObject({ x: -250, z: 1595.6 });
    world.travel = 'foot';
    world.borrowed = false;
    world.playUntil((view) => view.progress?.done === 2);
    const server = { x: world.x, z: world.z };
    Object.assign(world, { travel: 'car', borrowed: true, x: world.x + 30 });
    expect(world.wait(0.3).marker).toEqual(server);
  });

  it('takes a parcel by any bike', () => {
    const world = begin(indexOf('six-dollars'));
    world.playUntil(says("Ride Gus's parcel"));
    Object.assign(world, { travel: 'bike', borrowed: true, x: -120, z: 1765 });
    expect(world.wait(1).objective).not.toContain('parcel');
  });

  it('starts the delivery again when the battery dies', () => {
    const world = begin(indexOf('server'));
    world.playUntil((view) => (view.progress?.done ?? 0) === 4);
    const limit = world.story.view.remainingS ?? 0;
    expect(world.wait(limit + 0.5).note).toContain('Out of time');
    const view = world.wait(4);
    expect(view.progress?.done).toBe(0);
    expect(Math.hypot(world.x + 250, world.z - 1595.6)).toBeLessThan(5);
    expect(view.remainingS).toBeGreaterThan(300);
    world.playUntil(inChapter('copycat'));
  });

  it('gives the building back when it was put up somewhere else', () => {
    const world = begin(indexOf('party'));
    world.wait(3);
    expect(world.has('building')).toBe(1);
    world.x = -300;
    world.spend('building');
    world.emit({ kind: 'place' });
    world.wait(3);
    expect(world.has('building')).toBe(1);
  });

  it('warns about leaving town and then carries the player home', () => {
    const world = begin(indexOf('first-site'));
    world.tick();
    world.x = 400;
    expect(world.wait(1).note).not.toBeNull();
    world.wait(20);
    expect(world.x).toBeLessThan(260);
  });

  it('refills the company card when the clothes money went on something else', () => {
    const world = begin(indexOf('money'), memoryStorage(), { money: 'graham' });
    world.playUntil(says('Buy something'));
    world.wait(0.5);
    expect(world.dollars).toBeGreaterThanOrEqual(80);
    world.dollars = 1;
    expect(world.wait(1.6).note).toContain('card');
    world.tick();
    expect(world.dollars).toBe(80);
  });

  it('hands the latte over, and takes it out of the bag', () => {
    const world = begin(indexOf('hiring'), memoryStorage(), { hire: 'tomas' });
    world.playUntil(says('Take the latte'));
    expect(world.has('coffee')).toBe(1);
    world.playUntil(inChapter('outage'));
    expect(world.has('coffee')).toBe(0);
  });
});

describe('two worlds', () => {
  const inTerminal = says('Go into the terminal');

  it('sends a car for a player who waits, and takes any other way of getting there', () => {
    const waited = begin(indexOf('hundred'));
    waited.playUntil(inTerminal);
    expect(waited.kinds().filter((kind) => kind === 'travel')).toHaveLength(1);
    expect(waited.story.view).toMatchObject({ world: 'city', marker: null });

    const rode = begin(indexOf('hundred'));
    rode.playUntil(says('Wait at the light'));
    rode.goTo('city');
    rode.playUntil(inTerminal);
    expect(rode.kinds()).not.toContain('travel');
  });

  it('is not carried home from an airport outside the Mission', () => {
    const world = begin(indexOf('hundred'));
    world.playUntil(inTerminal);
    const before = world.log.length;
    expect(world.wait(60).objective).toContain('terminal');
    expect(world.log).toHaveLength(before);
  });

  it('brings the player home for the ending', () => {
    const world = begin(indexOf('hundred'));
    world.playUntil(says('Hand in the papers'));
    expect(world.world).toBe('city');
    const view = world.playUntil(says('Decide with Ingrid'));
    expect(world.world).toBe('mission');
    expect(view.banner?.title).toBe('The hundred million');
    expect(view.banner?.worth).toMatch(/^\$1\d\dM$/);
  });

  it('waits, and says how to get back, when the player is in the other world', () => {
    const world = begin(indexOf('server'));
    world.playUntil((view) => (view.progress?.done ?? 0) === 2);
    const left = world.story.view.remainingS;
    world.goTo('city');
    const away = world.wait(400);
    expect(away.objective).toContain('Mission');
    expect(away.marker).toBeNull();
    world.goTo('mission');
    expect(world.tick().remainingS).toBeCloseTo((left ?? 0) - DT_S, 5);
  });

  it('does not ask over and over for a road that is closed', () => {
    const world = begin(indexOf('hundred'));
    world.roadsOpen = false;
    world.playUntil(says('Wait at the light'));
    for (let index = 0; index < 400; index += 1) world.playTick();
    expect(world.kinds().filter((kind) => kind === 'travel')).toHaveLength(1);
    world.roadsOpen = true;
    world.story.retry();
    world.playUntil(finished);
  });
});

describe('times', () => {
  it('records a best time and only replaces it with a better one', () => {
    const storage = memoryStorage();
    const read = (): number =>
      (JSON.parse(storage.getItem(STORY_SAVE_KEY) ?? '') as { best: Record<string, number> }).best[
        'customers'
      ] ?? 0;
    const quick = begin(indexOf('customers'), storage);
    const view = quick.playUntil(inChapter('server'));
    expect(view.banner).toMatchObject({ title: 'Please clap', newBest: false, paidDollars: 45 });
    const best = read();
    expect(best).toBeGreaterThan(0);
    // Nothing to beat the first time. After that, only a quicker one counts.
    const slow = begin(indexOf('customers'), storage);
    slow.wait(30);
    expect(slow.playUntil(inChapter('server')).banner?.newBest).toBe(false);
    expect(read()).toBe(best);
  });

  it('starts at the beginning when asked for a chapter that is not there', () => {
    expect(begin(99).tick().chapter.number).toBe(1);
  });

  it('plays on without storage', () => {
    const story = createStory({ storage: null });
    story.start('beginning');
    new World(story).playUntil(inChapter('first-site'));
  });
});
