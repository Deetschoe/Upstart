/** A visit to the airport: what the interact button does where, and the way through to the plane. */

import type { CompassMark } from '../hud/compass-strip.js';
import type { ItemKind } from '../gameplay/inventory.js';
import type { Room, WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';
import { reportCrime, wantedStars } from '../wanted/bus.js';
import type { Blocker } from '../world/blockers.js';

import { arrivalsAt, isAnybodyBy } from './arrivals.js';
import { createAirportClock } from './clock.js';
import { createCrowd, NOBODY } from './crowd.js';
import { openEscape, type Escape } from './escape.js';
import { boardOf, departureOf, minuteOf, serviceAt, servicesFrom, type Flight } from './flights.js';
import {
  ARCH, BART_SPOT, CHECK, DESK_A, gateDoor, KIOSKS, RIDE_SPOT, SHUT, SOLID, TAXI_STAND, TRAY_SPOT,
} from './hall-plan.js'; // prettier-ignore
import { createJourney, type TicketShelf } from './journey.js';
import { openBag, openBooking, type AirportPanel } from './panels.js';
import { createPassCard, hexOf } from './pass-card.js';
import { bridgeFloor } from './shell-mesh.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';
import { BARS, type BarId, type ViewState } from './terminal-view.js';
import {
  atGate, awayFrom, findGate, insideTerminal, localA, localB, onBridge, terminalOf, TERMINALS,
  toBlocker, worldX, worldZ, type Gate, type Terminal,
} from './terminals.js'; // prettier-ignore

type SpotId = 'desk' | 'kiosk' | 'officer' | 'tray' | 'gate' | 'ride' | 'taxi' | 'bart';

interface Spot {
  readonly id: SpotId;
  readonly a: number;
  readonly b: number;
  readonly reachM: number;
  readonly gate?: Gate;
}

const spot = (id: SpotId, a: number, b: number, reachM: number, gate?: Gate): Spot =>
  Object.freeze({ id, a, b, reachM, ...(gate === undefined ? {} : { gate }) });

/** What there is to do in a terminal. The train and the taxis are at Terminal 2. */
function spotsOf(t: Terminal): readonly Spot[] {
  return Object.freeze([
    spot('desk', DESK_A - 1.2, -13, 2.2),
    ...KIOSKS.map(({ a, b }) => spot('kiosk', a - 0.9, b, 1.5)),
    spot('officer', 43.4, -1, 2.6),
    spot('tray', TRAY_SPOT.a, TRAY_SPOT.b, 2.2),
    spot('ride', RIDE_SPOT.a, RIDE_SPOT.b, 2.2),
    // At the desk, and at the scanner by the door, which is where the line leads.
    ...t.gates.flatMap((g) =>
      [atGate(g, -4.5, -3.9), atGate(g, -1.6, 0.4)].map(([a, b]) => spot('gate', a, b, 2.4, g)),
    ),
    ...(t.id === 't2'
      ? [
          spot('taxi', TAXI_STAND.a - 1, TAXI_STAND.b, 3),
          spot('bart', BART_SPOT.a, BART_SPOT.b, 2.6),
        ]
      : []),
  ]);
}

const SPOTS = new Map(TERMINALS.map((t) => [t.id, spotsOf(t)]));
const solidOf = (t: Terminal): readonly Blocker[] =>
  SOLID.find(({ terminal }) => terminal === t)?.blockers ?? [];

/** People are about only once somebody could be coming in, and stay until they are well away. */
const CROWD_M = 60;
const CROWD_GONE_M = 90;
/** Far enough from a gate that its queue may be one at another gate by the next look. */
const NOT_SEEN_M = 40;
/** The planes are in sight from here, and keep their hours while they are. */
const CLOCK_M = 3600;
/** From here the way there is worth a sign on the compass. */
const SIGN_M = 900;
/** The door to a bridge stands open for this long after a plane is in. */
const OFF_MIN = 2.6;
/** Beside the aircraft door. */
const ABOARD_M = 14.6;
/** In the dark for longer than this, somebody is put down at the kerb instead. */
const HOMING_S = 12;
/** On the pavement at the front of the airport, as everybody arrives. */
export const KERB: WorldPose = Object.freeze({
  x: FRONT_X - 12.5,
  z: DOOR_Z,
  headingRad: Math.PI / 2,
});
const NO_MARKS: readonly CompassMark[] = Object.freeze([]);

function browserShelf(): TicketShelf | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Further than this from where a panel was opened, nobody is at the counter any more. */
const MOVED_M = 4;

export interface Visit {
  readonly room: Room | null;
  readonly busy: boolean;
  /** Everything solid in the nearest terminal just now, for whoever walks up from outside. */
  readonly solid: readonly Blocker[];
  /** What there is to see of all this. */
  readonly view: ViewState;
  /** Where the pass says to go next, while it is not far. */
  readonly marks: readonly CompassMark[];
  isShut(id: BarId): boolean;
  update(frame: WorldFrame): void;
  prompt(): string | null;
  interact(): boolean;
  useItem(kind: ItemKind): boolean;
  /** The visit is over, from wherever in the building it had got to. */
  vacate(): void;
  dispose(): void;
}

export function createVisit(host: WorldHost, shelf: TicketShelf | null = browserShelf()): Visit {
  const mode = host.isCareer === true ? 'career' : host.isFreeRoam === true ? 'free' : 'story';
  const journey = createJourney(shelf, mode);
  const crowd = createCrowd();
  const clock = createAirportClock(() => host.skyMs?.() ?? Date.now());
  const skyMs = (): number => clock.nowMs;
  const card = createPassCard(host, skyMs);
  const shut: Record<BarId, boolean> = { check: true, arch: true, exit: true };
  let t: Terminal = terminalOf('t2');
  let doorOf: string | null = null;
  let solid: readonly Blocker[] = [];
  let panel: AirportPanel | null = null;
  /** Where they stood when it opened. A respawn or a correction can take them away from it. */
  let openedAt: { readonly a: number; readonly b: number } | null = null;
  let escape: Escape | null = null;
  /** Seconds since `Go home` was pressed, and from where. */
  let homing: { s: number; readonly x: number; readonly z: number } | null = null;
  let near: Spot | null = null;
  let inside = false;
  let detached = false;
  let isStaged = false;
  let isStory = false;
  let closedForStory = false;
  /** How far in they were a frame ago, to tell walking past somebody from having been put there. */
  let wasA = 0;
  let isTold = false;
  let isKnownToPolice = false;
  let marks = NO_MARKS;
  let markFor = '';

  const roomOf = (): Room => {
    const here = t;
    return Object.freeze({
      id: 'airport',
      floorAt(x: number, z: number) {
        const [a, b] = [localA(here, x, z), localB(here, x, z)];
        if (insideTerminal(here, a, b)) return FLOOR_Y;
        const on = onBridge(here, a, b);
        return on === null ? null : FLOOR_Y + bridgeFloor(on.out);
      },
      blockers: solid,
    });
  };

  function rebuild(): void {
    solid = Object.freeze([
      ...solidOf(t),
      ...BARS.filter((id) => shut[id]).map((id) => toBlocker(t, SHUT[id])),
      ...t.gates.filter((g) => g.id !== doorOf).map((g) => toBlocker(t, gateDoor(g))),
    ]);
    room = roomOf();
  }
  let room: Room = roomOf();
  rebuild();

  const holdsPass = (): boolean => host.inventory.slots.includes('boardingPass');

  function close(): void {
    panel?.dispose();
    panel = null;
  }

  /** Into the bag, and into the hand if there is a finger free for it. */
  function handOver(): void {
    if (!holdsPass() && !host.inventory.add('boardingPass')) {
      host.note('Your bag is full, so the pass is on your phone.');
    }
    const at = host.inventory.slots.indexOf('boardingPass');
    if (at >= 0 && at < host.inventory.quickSlots) host.inventory.select(at);
    journey.carrying(holdsPass());
    card.show(journey.flight);
    if (!host.mixer.cue('boardingPass')) host.mixer.play('placeItem', { rate: 1.4 });
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'ticket', place: 'airport' });
  }

  function mayPay(flight: Flight): boolean {
    const { dollars } = host.wallet;
    return flight === journey.flight || dollars + journey.paid >= journey.price(flight, dollars);
  }

  function buy(flight: Flight): boolean {
    if (!mayPay(flight)) return false;
    if (flight !== journey.flight || !journey.isSold) {
      const cost = journey.price(flight, host.wallet.dollars);
      if (journey.paid > 0) host.wallet.refund(journey.paid);
      if (cost > 0) {
        host.wallet.spend(cost);
        host.mixer.cue('till', { delayS: 0.3 });
      }
      journey.sell(flight, cost);
    }
    handOver();
    return true;
  }

  function book(isDesk: boolean): void {
    if (closedForStory) {
      host.note('The desks open after the party. Go to the party.');
      return;
    }
    if (journey.lost && !host.inventory.full) {
      handOver();
      host.note('Here is another copy of your pass.');
      return;
    }
    card.hide();
    panel = openBooking(
      host,
      {
        title: isDesk ? 'Tickets' : 'Self-service tickets',
        now: journey.flight,
        skyMs: skyMs(),
        price: (flight) => journey.price(flight, host.wallet.dollars),
        mayPay,
        buy,
      },
      close,
    );
  }

  function beep(times: number, rate = 2.6): void {
    for (let n = 0; n < times; n += 1) {
      host.mixer.play('placeItem', { rate, gain: 0.8, delayS: 0.05 + n * 0.2 });
    }
  }

  function showPass(): void {
    const { flight } = journey;
    if (flight === null) {
      card.show(null);
      host.mixer.cue('refused');
      host.haptics.play('menuMove');
      host.note('"I need to see a boarding pass."');
    } else if (flight.terminal !== t.id) {
      card.show(flight);
      host.mixer.cue('refused');
      host.note(`"Wrong terminal. You want ${terminalOf(flight.terminal).name}."`);
    } else if (journey.check()) {
      card.show(flight);
      if (!host.mixer.cue('scanner')) host.mixer.doorChime();
      host.haptics.play('objectiveDone');
      host.note('"Thank you. Bag on the belt, please."');
    }
  }

  function search(): void {
    host.mixer.cue('suitcase');
    const done = (): void => {
      journey.searched();
      host.note('Walk through the arch.');
    };
    // Once is a story. After that it is only a queue.
    if (journey.isKnown) {
      done();
      return;
    }
    card.hide();
    panel = openBag(
      host,
      (thing) => {
        host.mixer.play(thing.id === 'water' ? 'drink' : 'eat');
      },
      () => {
        close();
        done();
      },
      close,
    );
  }

  function throughArch(): void {
    if (!host.mixer.cue('scanner')) host.mixer.play('placeItem', { rate: 2.2, gain: 0.7 });
    if (host.inventory.slots.includes('building')) {
      beep(3);
      host.note('Beep. "There is a building in your pocket." "It is a small one." "Fine. Go."');
    } else host.note(`Gate ${journey.flight?.gate ?? ''}. Follow the signs.`);
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'security', place: 'airport' });
  }

  /** Past somebody else's back while the bar was open for them, or over it. */
  function notice(a: number, b: number): void {
    // Whoever was put there by a respawn or a net correction never went past anybody.
    if (a - wasA > 3) return;
    // On this side of the building there is only the way out, and it is guarded at its far end.
    const isWayOut = b > SHUT.exit.b0;
    if (journey.stage === 'none' || journey.stage === 'ticketed') {
      if (!isWayOut && wasA <= CHECK.a && a > CHECK.a && !isTold) {
        isTold = true;
        beep(2);
        card.show(journey.flight);
        host.note('"Excuse me. Your pass, please. Back this way."');
      }
    }
    if (journey.stage === 'cleared' || journey.stage === 'searched') return;
    const line = isWayOut ? SHUT.exit.a1 : ARCH.a;
    if (wasA <= line && a > line && a < line + 2 && !isKnownToPolice) {
      isKnownToPolice = true;
      beep(6, 2.9);
      host.haptics.play('hurt');
      host.note('"Stop! Security to the arch, please."');
      reportCrime('trespass');
    }
  }

  /** The story and the Mission begin in the Mission; free roam begins in all of it. */
  const home = host.isFreeRoam === true ? 'city' : 'Mission';

  function rideHome(how: string): void {
    close();
    host.note(how);
    void host.travel(host.isFreeRoam === true ? 'city' : 'mission').then((went) => {
      // Among friends nobody is taken out of the world, but there is still a way across it.
      if (!went && wantedStars() === 0) host.goHome?.();
    });
  }

  function atDesk(g: Gate): void {
    const { flight } = journey;
    const announce = (): void => {
      if (!host.mixer.cue('announce')) host.mixer.doorChime();
    };
    if (flight === null) {
      card.show(null);
      host.note('"Do you have a boarding pass?"');
      return;
    }
    if (journey.stage !== 'cleared') {
      host.note('"You have not been through security. Back that way, please."');
      return;
    }
    // The story is about papers, and somebody is waiting for them. Flying is for afterwards.
    if (isStory) {
      announce();
      host.haptics.play('objectiveDone');
      host.emit({ kind: 'gate', place: 'airport' });
      host.note('"Thank you. I will see that these get on board."');
      return;
    }
    if (flight.gate !== g.id) {
      card.show(flight);
      host.mixer.cue('refused');
      const right = findGate(flight.gate);
      const where = right === null || right.terminal === t ? '' : `, ${right.terminal.name}`;
      host.note(`"${flight.to.name} boards at gate ${flight.gate}${where}."`);
      return;
    }
    if (wantedStars() > 0) {
      host.mixer.cue('refused');
      host.note('"There are police asking for you. I cannot let you board."');
      return;
    }
    if (!journey.board(g.id)) return;
    if (!host.mixer.cue('scanner')) host.mixer.doorChime();
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'gate', place: 'airport' });
    host.note(`"Have a good flight to ${flight.to.name}. Straight down the bridge."`);
  }

  function board(x: number, z: number): void {
    close();
    card.hide();
    // Used from here on, whatever becomes of the page.
    journey.fly();
    for (let n = host.inventory.slots.indexOf('boardingPass'); n >= 0;) {
      host.inventory.exchange(n, null);
      n = host.inventory.slots.indexOf('boardingPass');
    }
    host.mixer.cue('travel');
    escape = openEscape(host, () => {
      homing = { s: 0, x, z };
      if (host.goHome?.() === true) return;
      void host.travel(host.isFreeRoam === true ? 'city' : 'mission').then((went) => {
        if (!went) host.movePlayer(KERB);
      });
    });
  }

  /** Dark until there is somewhere else to look at. */
  function stepHoming(frame: WorldFrame): void {
    if (homing === null || escape === null) return;
    homing.s += frame.deltaS;
    const { x, z } = frame.player;
    const isThere = frame.world !== 'city' || Math.hypot(x - homing.x, z - homing.z) > 30;
    if (!isThere && homing.s > HOMING_S) host.movePlayer(KERB);
    else if (!isThere) return;
    escape.lift();
    escape = null;
    homing = null;
  }

  /**
   * Nothing here may ever lock somebody in, so a bar only shuts on people outside it, and it opens
   * for whoever's turn it is.
   */
  function setBars(a: number, on: { gate: Gate; out: number } | null): void {
    const { stage } = journey;
    const minute = minuteOf(skyMs());
    const isOut = isAnybodyBy(t, minute, [SHUT.exit.a0, 24], 2.4);
    const wanted: Record<BarId, boolean> = {
      check: a < CHECK.a && (stage === 'none' || stage === 'ticketed') && !crowd.atCheck,
      arch: a < ARCH.a && stage !== 'searched' && stage !== 'cleared' && !crowd.atArch,
      exit: a < SHUT.exit.a1 && stage !== 'cleared' && !isOut,
    };
    const door =
      on !== null
        ? on.gate.id
        : (journey.boarding ??
          (crowd.atGate
            ? (shownGate?.id ?? null)
            : (arrivalsAt(t, minute).find(({ sinceMin }) => sinceMin < OFF_MIN)?.gate.id ?? null)));
    if (door === doorOf && BARS.every((id) => shut[id] === wanted[id])) return;
    Object.assign(shut, wanted);
    doorOf = door;
    rebuild();
  }

  let shownGate: Gate | null = null;
  let shownFor = '';

  /** The gate with the queue: the player's own, or whichever leaves next from here. */
  function setCrowd(away: number, a: number, b: number): void {
    const wanted = away < CROWD_M || (isStaged && away < CROWD_GONE_M);
    if (!wanted) {
      if (isStaged) host.stage('airport', NOBODY);
      isStaged = false;
      return;
    }
    const { flight } = journey;
    const own = flight !== null && flight.terminal === t.id ? flight.gate : null;
    const word = `${t.id} ${own ?? ''}`;
    // Their plane has gone, and so have they, unless somebody is watching them stand there.
    const shown = shownGate === null || own !== null ? null : serviceAt(shownGate.id);
    const isGone =
      shown !== null &&
      departureOf(shown, skyMs()).inMin <= 0 &&
      Math.hypot(a - (shownGate?.a ?? 0), b - (shownGate?.b ?? 0)) > NOT_SEEN_M;
    if (word !== shownFor || shownGate === null || isGone) {
      shownFor = word;
      const [next] = boardOf(servicesFrom(t.id), skyMs(), null).filter((one) => one.inMin > 2);
      const id = own ?? next?.flight.gate ?? '';
      shownGate = t.gates.find((g) => g.id === id) ?? t.gates[0] ?? null;
    }
    if (shownGate === null) return;
    if (crowd.settle(t, shownGate) || !isStaged) host.stage('airport', crowd.staged);
    isStaged = true;
  }

  function setMarks(away: number, a: number): void {
    const { flight } = journey;
    let word = '';
    if (flight !== null && holdsPass() && away < SIGN_M) {
      const isHere = inside && flight.terminal === t.id;
      word = `${flight.code} ${!isHere ? 'doors' : a < ARCH.a ? 'security' : 'gate'}`;
    }
    if (word === markFor) return;
    markFor = word;
    const goal = flight === null ? null : findGate(flight.gate);
    if (word === '' || flight === null || goal === null) {
      marks = NO_MARKS;
      return;
    }
    const [at, bt] = word.endsWith('doors')
      ? [-3, 0]
      : word.endsWith('security')
        ? [CHECK.a, 0]
        : atGate(goal.gate, -4.5, -3.9);
    marks = Object.freeze([
      Object.freeze({
        id: `airport-${word}`,
        x: worldX(goal.terminal, at, bt),
        z: worldZ(goal.terminal, at, bt),
        icon: 'plane' as const,
        colour: hexOf(flight.airline.main),
      }),
    ]);
  }

  function promptFor(id: SpotId): string {
    switch (id) {
      case 'desk':
        return journey.stage === 'none' ? 'to buy a ticket' : 'to change your ticket';
      case 'kiosk':
        return journey.stage === 'none' ? 'to buy a ticket' : 'to use the ticket machine';
      case 'officer':
        return 'to show your boarding pass';
      case 'tray':
        return 'to put your bag on the belt';
      case 'gate':
        return 'to show your boarding pass';
      case 'ride':
        return 'to call a Waymore home';
      case 'taxi':
        return `to ride a Waymore to the ${home}`;
      case 'bart':
        return `to take BART to the ${home}`;
    }
  }

  function leave(): void {
    inside = false;
    isTold = false;
    isKnownToPolice = false;
    journey.leave();
    host.emit({ kind: 'leave', place: 'airport' });
  }

  return {
    get room() {
      return inside && !detached ? room : null;
    },
    get busy() {
      return panel !== null || escape !== null;
    },
    get solid() {
      return solid;
    },
    get marks() {
      return marks;
    },
    view: {
      get terminal() {
        return t.id;
      },
      isShut: (id) => shut[id],
      get openGate() {
        return doorOf;
      },
      get held() {
        return journey.flight?.code ?? null;
      },
      get skyMs() {
        return skyMs();
      },
    },
    isShut: (id) => shut[id],
    update(frame) {
      const { x, y, z, alive, mode: how, flying } = frame.player;
      detached = frame.detached;
      const here = frame.world === 'city';
      card.update(frame.deltaS);
      if (!frame.held) clock.update(frame.deltaS, here && Math.hypot(x - t.x, z - t.z) < CLOCK_M);
      stepHoming(frame);
      let away = Infinity;
      if (here) {
        let nearest = t;
        for (const one of TERMINALS) {
          const gap = awayFrom(one, x, z);
          if (gap < away) [nearest, away] = [one, gap];
        }
        if (nearest !== t) {
          t = nearest;
          doorOf = null;
          rebuild();
        }
      }
      const story = frame.story;
      isStory = story !== null && story.active && !story.finished;
      closedForStory =
        isStory && story?.world !== 'city' && frame.chaptersDone < (story?.chapter.count ?? 0) - 1;

      const [a, b] = [localA(t, x, z), localB(t, x, z)];
      const on = onBridge(t, a, b);
      const floor = FLOOR_Y + (on === null ? 0 : bridgeFloor(on.out));
      // Flying over the roof is not a visit.
      const now =
        here &&
        how === 'onFoot' &&
        !flying &&
        (on !== null || insideTerminal(t, a, b)) &&
        Math.abs(y - floor) < 3;
      if (now && !inside) {
        inside = true;
        wasA = a;
        host.emit({ kind: 'enter', place: 'airport' });
      } else if (!now && inside) leave();
      if (!alive || !here) {
        close();
        card.hide();
        if (homing === null) {
          escape?.dispose();
          escape = null;
        }
      } else if (detached) close();
      if (panel === null) openedAt = null;
      else {
        openedAt ??= { a, b };
        if (Math.hypot(a - openedAt.a, b - openedAt.b) > MOVED_M) close();
      }
      near = null;
      journey.carrying(holdsPass());
      setCrowd(away, a, b);
      setMarks(away, a);
      if (away > 120) return;
      if (isStaged && !frame.held) crowd.update(Math.min(frame.deltaS, 0.1), a, b);
      if (inside) {
        notice(a, b);
        wasA = a;
        if (a > ARCH.a + 0.4 && b < SHUT.exit.b0 && journey.passArch()) throughArch();
      }
      setBars(a, on);
      if (how !== 'onFoot' || flying || !alive || detached || panel !== null || escape !== null) {
        return;
      }
      if (inside && on !== null && on.out > ABOARD_M && journey.boarding === on.gate.id) {
        board(x, z);
        return;
      }
      if (on !== null) return;
      let nearest = Infinity;
      for (const each of SPOTS.get(t.id) ?? []) {
        const far = Math.hypot(each.a - a, each.b - b);
        if (far > each.reachM || far >= nearest) continue;
        const { stage } = journey;
        // One side of a desk or a wall is not the other, and nobody is asked twice.
        if (each.id === 'officer' && (a > CHECK.a || (stage !== 'none' && stage !== 'ticketed'))) {
          continue;
        }
        if (each.id === 'tray' && (a < CHECK.a || a > ARCH.a || stage !== 'checked')) continue;
        if (each.gate !== undefined && journey.boarding === each.gate.id) continue;
        nearest = far;
        near = each;
      }
    },
    prompt: () => (near === null ? null : promptFor(near.id)),
    interact() {
      if (near === null) return false;
      switch (near.id) {
        case 'desk':
          book(true);
          break;
        case 'kiosk':
          book(false);
          break;
        case 'officer':
          showPass();
          break;
        case 'tray':
          search();
          break;
        case 'gate':
          if (near.gate !== undefined) atDesk(near.gate);
          break;
        case 'ride':
          rideHome('A Waymore is waiting outside.');
          break;
        case 'taxi':
          rideHome('No driver, no small talk, five stars.');
          break;
        case 'bart':
          rideHome(
            host.isFreeRoam === true
              ? 'Next train to the city. The noise is normal.'
              : 'Next train to 24th Street. The noise is normal.',
          );
          break;
      }
      return true;
    },
    useItem(kind) {
      if (kind !== 'boardingPass') return false;
      if (near?.id === 'officer') showPass();
      else if (near?.gate !== undefined) atDesk(near.gate);
      else if (card.isUp) card.hide();
      else card.show(journey.flight);
      return true;
    },
    vacate() {
      close();
      card.hide();
      near = null;
      if (inside) leave();
    },
    dispose() {
      close();
      card.hide();
      escape?.dispose();
      host.stage('airport', NOBODY);
    },
  };
}
