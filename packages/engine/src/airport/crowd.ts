/**
 * Who is at the airport. The staff stand where they work and a few people sit and wait, and the
 * rest are on their way: in from the kerb, through security one at a time, along the pier, into
 * the queue at whichever gate is boarding, down the bridge, and in from the kerb again.
 */

import type { StagedPerson, WorldPose } from '../runtime/world-layer.js';
import type { PersonId } from '../people/cast-ids.js';

import { ARCH, CHECK } from './hall-plan.js';
import { FLOOR_Y } from './site.js';
import { atGate, turnOf, worldX, worldZ, type Gate, type Terminal } from './terminals.js';

/** Headings in the plan of a terminal, before it is turned into its place. */
const IN = Math.PI / 2;
const OUT = -Math.PI / 2;
const RIGHT = 0;
const LEFT = Math.PI;

/** At work, the button is their counter's, and what they have to say comes with it. */
const STAFF = Object.freeze({ serves: true });
const NOTHING: readonly string[] = Object.freeze([]);

type Point = readonly [a: number, b: number];

const WALK_MPS = 1.25;
/** From one back to the next in a queue. */
const APART_M = 1.15;
const SCAN_S = 3.2;
const TRAY_S = 3.5;
/** How near a bar somebody has to be for it to open for them. */
const LET_M = 1.7;

const CHECK_LINE: Point = [40, -3.5];
const PODIUM_SPOT: Point = [42.4, -2.7];
const TRAY: Point = [49.6, 2.5];
const PIER: Point = [68.8, 0];
/** Where nobody sees them turn up: along the front, past the ends of the glass. */
const KERBS: readonly Point[] = [
  [-4, 33],
  [-4, -33],
];

const LINES: Partial<Record<PersonId, readonly string[]>> = Object.freeze({
  tourist: Object.freeze(['We packed for sunshine. Nobody told us about July.']),
  newcomer: Object.freeze(['First trip home since I moved here.']),
  office1: Object.freeze(['Two meetings in Seattle, then straight back.']),
  office3: Object.freeze(['Is this the line for security?']),
  office5: Object.freeze(['I am always too early. I like it here.']),
  office6: Object.freeze(['Window seat. I never get the window seat.']),
  office8: Object.freeze(['My gate changed twice already.']),
  investor: Object.freeze(['Board meeting in New York. They could have called.']),
  doomer: Object.freeze(['One way. I might come back for the burritos.']),
  optimist: Object.freeze(['You can see the bay from the left side. Sit on the left.']),
  fogWatcher: Object.freeze(['I come for the planes. Watch the far runway.']),
  office10: Object.freeze(['Twelve hours in the air. I brought three books.']),
  office12: Object.freeze(['They are calling our row next, I think.']),
  teacher: Object.freeze(['Everybody still has their pass? Hold it up.']),
});

/** Everybody without a job at the airport is somebody else's cast on an ordinary day. */
const TRAVELLER = Object.freeze({ role: 'Traveller' });
const NAMES: Partial<Record<PersonId, string>> = {
  office1: 'Dana',
  office3: 'Ruben',
  office5: 'Mina',
  office6: 'Teddy',
  office8: 'Farah',
  office10: 'Joris',
  office12: 'Leila',
};

const WALKERS: readonly PersonId[] = [
  'tourist',
  'office1',
  'newcomer',
  'office3',
  'office8',
  'office6',
  'office5',
];

type Phase =
  'arriving' | 'checkLine' | 'podium' | 'check' | 'tray' | 'pier' | 'gateLine' | 'scan' | 'aboard';

/** Having the time to talk. In a line the button is for the scanner next to them. */
const AT_LEISURE: ReadonlySet<Phase> = new Set(['arriving', 'pier'] as const);
const BEFORE_PIER: ReadonlySet<Phase> = new Set([
  'arriving', 'checkLine', 'podium', 'check', 'tray',
] as const); // prettier-ignore

interface Traveller {
  readonly lead: { x: number; z: number; headingRad: number };
  a: number;
  b: number;
  facing: number;
  phase: Phase;
  path: Point[];
  waitS: number;
}

export interface Crowd {
  readonly staged: readonly StagedPerson[];
  /** Whom a bar is open for just now, besides the player. */
  readonly atCheck: boolean;
  readonly atArch: boolean;
  /** Somebody is on their way through the door of the gate that is boarding. */
  readonly atGate: boolean;
  /** True when there are other people to stage. */
  settle(t: Terminal, gate: Gate): boolean;
  /** Walks everybody on. The player, in the plan, is who they try not to appear in front of. */
  update(deltaS: number, a: number, b: number): void;
}

const inOf = (g: Gate): number => Math.atan2(-g.outA, -g.outB);

/** From security to the end of the queue, down the middle of whatever pier the gate is on. */
export function wayTo(t: Terminal, g: Gate): Point[] {
  const end = atGate(g, -9.4, 2.7);
  if (t.international) {
    const side = Math.sign(g.b);
    return [PIER, [PIER[0], side * 32], [74, side * 36], [74, end[1]], end];
  }
  if (Math.abs(g.b) < 30) return [PIER, [end[0], 0], end];
  const middle = Math.sign(g.b) * 67;
  return [PIER, [PIER[0], middle], [g.a, middle], end];
}

export function createCrowd(): Crowd {
  let terminal: Terminal | null = null;
  let gate: Gate | null = null;
  let staged: readonly StagedPerson[] = Object.freeze([]);
  const checkLine: Traveller[] = [];
  const gateLine: Traveller[] = [];
  const travellers: Traveller[] = WALKERS.map(() => ({
    lead: { x: 0, z: 0, headingRad: 0 },
    a: 0,
    b: 0,
    facing: IN,
    phase: 'arriving',
    path: [],
    waitS: 0,
  }));

  const poseOf = (t: Terminal, a: number, b: number, facing: number): WorldPose => ({
    x: worldX(t, a, b),
    z: worldZ(t, a, b),
    headingRad: facing + turnOf(t),
  });

  function person(
    t: Terminal,
    id: PersonId,
    [a, b]: Point,
    facing: number,
    more: Partial<StagedPerson> = {},
  ): StagedPerson {
    const name = NAMES[id];
    const says = LINES[id];
    return Object.freeze({
      id,
      at: Object.freeze(poseOf(t, a, b, facing)),
      y: FLOOR_Y,
      ...(says === undefined ? {} : { says }),
      ...(name === undefined ? {} : { name, ...TRAVELLER }),
      ...more,
    });
  }

  function put(one: Traveller): void {
    if (terminal === null) return;
    one.lead.x = worldX(terminal, one.a, one.b);
    one.lead.z = worldZ(terminal, one.a, one.b);
    one.lead.headingRad = one.facing + turnOf(terminal);
  }

  function place(one: Traveller, phase: Phase, [a, b]: Point, facing: number): void {
    one.phase = phase;
    one.path = [];
    one.waitS = 0;
    one.a = a;
    one.b = b;
    one.facing = facing;
  }

  const checkSlot = (n: number): Point => [CHECK_LINE[0] - n * APART_M, CHECK_LINE[1]];
  const gateSlot = (g: Gate, n: number): Point => atGate(g, -2.9 - n * APART_M, 2.7);

  /** @param isNew The terminal is another. If it is only the gate, the line at security stays. */
  function begin(t: Terminal, g: Gate, isNew: boolean): void {
    if (isNew) checkLine.length = 0;
    gateLine.length = 0;
    const out = inOf(g) + Math.PI;
    travellers.forEach((one, n) => {
      if (!isNew) {
        if (BEFORE_PIER.has(one.phase)) return;
        place(one, 'gateLine', gateSlot(g, gateLine.length), out);
        gateLine.push(one);
      } else if (n < 3) {
        place(one, 'checkLine', checkSlot(n), IN);
        checkLine.push(one);
      } else if (n < 6) {
        place(one, 'gateLine', gateSlot(g, n - 3), out);
        gateLine.push(one);
      } else {
        place(one, 'arriving', [6, 1.6], IN);
        one.path = arrival().slice(2);
      }
      put(one);
    });
    const sit = { seated: true };
    // Benches come in rows of two, back to back, and people keep a seat between them.
    const seat = (side: number, out0: number): Point => atGate(g, out0, side);
    const aside = inOf(g) + Math.PI / 2;
    staged = Object.freeze([
      person(t, 'ticketAgent', [32.6, -13], OUT, STAFF),
      person(t, 'securityOfficer', [44.8, -3.4], OUT, STAFF),
      person(t, 'gateAgent', atGate(g, -1.7, -3.9), inOf(g), STAFF),
      person(t, 'investor', [8.2, 17.5], OUT, sit),
      person(t, 'doomer', [17.2, 19.5], IN, sit),
      person(t, 'office10', seat(-12.4, -3.2), aside - Math.PI, sit),
      person(t, 'optimist', seat(-8.2, -4.9), aside - Math.PI, sit),
      person(t, 'office12', seat(8.2, -2.6), aside, sit),
      person(t, 'fogWatcher', atGate(g, -0.75, 5.6), out),
      person(t, 'teacher', [20.6, 11.2], IN),
      Object.freeze({ id: 'pupil1', at: poseOf(t, 21.4, 12.3, RIGHT + 0.4), y: FLOOR_Y }),
      Object.freeze({ id: 'pupil2', at: poseOf(t, 21.9, 10.2, LEFT - 0.6), y: FLOOR_Y }),
      ...travellers.flatMap((one, n) => {
        const id = WALKERS[n];
        if (id === undefined) return [];
        const words = LINES[id] ?? NOTHING;
        const who = person(t, id, [one.a, one.b], IN, { lead: one.lead });
        return [
          Object.freeze({
            ...who,
            serves: true,
            get says() {
              return AT_LEISURE.has(one.phase) ? words : NOTHING;
            },
          }),
        ];
      }),
    ]);
  }

  /** In through the doors, past the machines, and round to the back of the line. */
  function arrival(): Point[] {
    return [
      [-4, 0.9],
      [3, 0.9],
      [22, -1.2],
      [30.6, -3.5],
    ];
  }

  function join(line: Traveller[], one: Traveller, phase: Phase): void {
    one.phase = phase;
    line.push(one);
  }

  /** What somebody does when they have got to where they were going and have waited there. */
  function next(one: Traveller, g: Gate, t: Terminal, a: number, b: number): void {
    switch (one.phase) {
      case 'arriving':
        join(checkLine, one, 'checkLine');
        break;
      case 'podium':
        one.phase = 'check';
        one.path = [[44, -0.6], [CHECK.a, 0], [47.6, 0.6], TRAY];
        one.waitS = TRAY_S;
        break;
      case 'check':
        one.phase = 'tray';
        one.path = [
          [52, 0],
          [ARCH.a, 0],
          [57, 0],
        ];
        break;
      case 'tray':
        one.phase = 'pier';
        one.path = wayTo(t, g);
        break;
      case 'pier':
        join(gateLine, one, 'gateLine');
        break;
      case 'scan':
        one.phase = 'aboard';
        one.path = [atGate(g, 0.2, 0), atGate(g, 2.6, 0)];
        one.waitS = 4;
        break;
      case 'aboard': {
        const far = (p: Point): number => Math.hypot(p[0] - a, p[1] - b);
        const from = [...KERBS].sort((p, q) => far(q) - far(p))[0] ?? [-4, 33];
        place(one, 'arriving', from, IN);
        one.path = arrival();
        break;
      }
      case 'checkLine':
      case 'gateLine':
        break;
    }
  }

  /** Moves up, or waits. Returns whether they are where they were told to be. */
  function step(one: Traveller, to: Point, deltaS: number): boolean {
    const [da, db] = [to[0] - one.a, to[1] - one.b];
    const left = Math.hypot(da, db);
    const go = WALK_MPS * deltaS;
    if (left > 0.02) one.facing = Math.atan2(da, db);
    if (left <= go) {
      [one.a, one.b] = to;
      return true;
    }
    one.a += (da / left) * go;
    one.b += (db / left) * go;
    return false;
  }

  const isAnybody = (phase: Phase, a: number, b: number): boolean =>
    travellers.some((one) => one.phase === phase && Math.hypot(one.a - a, one.b - b) < LET_M);

  return {
    get staged() {
      return staged;
    },
    get atCheck() {
      return isAnybody('check', CHECK.a, 0);
    },
    get atArch() {
      return isAnybody('tray', ARCH.a, 0);
    },
    get atGate() {
      const g = gate;
      if (g === null) return false;
      return isAnybody('aboard', g.a + g.outA * 0.8, g.b + g.outB * 0.8);
    },
    settle(t, g) {
      if (t === terminal && g === gate) return false;
      const isNew = t !== terminal;
      terminal = t;
      gate = g;
      begin(t, g, isNew);
      return true;
    },
    update(deltaS, a, b) {
      const [t, g] = [terminal, gate];
      if (t === null || g === null) return;
      const isFree = (phase: Phase): boolean => !travellers.some((one) => one.phase === phase);
      for (const [line, slot, facing] of [
        [checkLine, checkSlot, IN],
        [gateLine, (n: number) => gateSlot(g, n), inOf(g) + Math.PI],
      ] as const) {
        line.forEach((one, n) => {
          if (step(one, slot(n), deltaS)) one.facing = facing;
        });
        const [first] = line;
        if (first === undefined || first.facing !== facing) continue;
        const phase = line === checkLine ? 'podium' : 'scan';
        const nextPhase = line === checkLine ? 'check' : 'aboard';
        if (!isFree(phase) || !isFree(nextPhase)) continue;
        line.shift();
        first.phase = phase;
        // Past the end of the rope before turning to the scanner, not over it.
        first.path =
          phase === 'podium' ? [PODIUM_SPOT] : [atGate(g, -1.5, 2.7), atGate(g, -1.5, 1)];
        first.waitS = SCAN_S;
      }
      for (const one of travellers) {
        if (one.phase !== 'checkLine' && one.phase !== 'gateLine') {
          const [to] = one.path;
          if (to !== undefined) {
            if (step(one, to, deltaS)) one.path.shift();
          } else if (one.waitS > 0) {
            one.waitS -= deltaS;
            if (one.phase === 'podium') one.facing = Math.atan2(44.8 - one.a, -3.4 - one.b);
          } else next(one, g, t, a, b);
        }
        put(one);
      }
    },
  };
}

export const NOBODY: readonly StagedPerson[] = Object.freeze([]);
