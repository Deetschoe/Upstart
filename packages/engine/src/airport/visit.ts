/** A visit to the airport: what the interact button does where, and the way through to the gate. */

import type { ItemKind } from '../gameplay/inventory.js';
import type { Room, WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import { CROWD, NOBODY } from './crowd.js';
import {
  ARCH,
  BART_SPOT,
  CHECK,
  DESK_A,
  GATE_DESK,
  HALL,
  HALL_BLOCKERS,
  insideHall,
  KIOSKS,
  RIDE_SPOT,
  SHUT,
  TAXI_STAND,
  toBlocker,
  TRAY_SPOT,
} from './hall-plan.js';
import { createJourney, type Fare } from './journey.js';
import { openBag, openBooking, openGate, type AirportPanel } from './panels.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';
import type { GateId } from './terminal-view.js';

type SpotId = 'desk' | 'kiosk' | 'officer' | 'tray' | 'gate' | 'ride' | 'taxi' | 'bart';

interface Spot {
  readonly id: SpotId;
  readonly a: number;
  readonly b: number;
  readonly reachM: number;
}

const spot = (id: SpotId, a: number, b: number, reachM: number): Spot =>
  Object.freeze({ id, a, b, reachM });

const SPOTS: readonly Spot[] = Object.freeze([
  spot('desk', DESK_A - 1.2, -13, 2.2),
  ...KIOSKS.map(({ a, b }) => spot('kiosk', a - 0.9, b, 1.5)),
  spot('officer', 42.6, -1, 2.3),
  spot('tray', TRAY_SPOT.a, TRAY_SPOT.b, 2.2),
  spot('gate', GATE_DESK.a0 - 1.2, (GATE_DESK.b0 + GATE_DESK.b1) / 2, 2.5),
  spot('ride', RIDE_SPOT.a, RIDE_SPOT.b, 2.2),
  spot('taxi', TAXI_STAND.a - 1, TAXI_STAND.b, 3),
  spot('bart', BART_SPOT.a, BART_SPOT.b, 2.6),
]);

/** Standing people about: only once somebody could be coming in. */
const CROWD_M = 450;
const GATES: readonly GateId[] = Object.freeze(['check', 'arch', 'exit']);
const BARS: Readonly<Record<GateId, Blocker>> = Object.freeze({
  check: toBlocker(SHUT.check),
  arch: toBlocker(SHUT.arch),
  exit: toBlocker(SHUT.exit),
});

export interface Visit {
  readonly room: Room | null;
  readonly busy: boolean;
  /** Everything solid in the hall just now, for somebody walking up to it from outside. */
  readonly solid: readonly Blocker[];
  isShut(id: GateId): boolean;
  update(frame: WorldFrame): void;
  prompt(): string | null;
  interact(): boolean;
  useItem(kind: ItemKind): boolean;
  /** The visit is over, from wherever in the building it had got to. */
  vacate(): void;
  dispose(): void;
}

export function createVisit(host: WorldHost): Visit {
  const journey = createJourney();
  const shut: Record<GateId, boolean> = { check: true, arch: true, exit: true };
  let solid: readonly Blocker[] = Object.freeze([...HALL_BLOCKERS, ...Object.values(BARS)]);
  let panel: AirportPanel | null = null;
  let near: Spot | null = null;
  let inside = false;
  let detached = false;
  let staged = false;
  let closedForStory = false;

  const roomOf = (): Room =>
    Object.freeze({
      id: 'airport',
      floorAt: (x: number, z: number) => (insideHall(x, z) ? FLOOR_Y : null),
      blockers: solid,
    });
  let room = roomOf();

  function close(): void {
    panel?.dispose();
    panel = null;
  }

  const holdsPass = (): boolean => host.inventory.slots.includes('boardingPass');

  function handOver(): void {
    if (!holdsPass() && !host.inventory.add('boardingPass')) {
      host.note('Your bag is full, so the pass is on your phone. 4% battery.');
    }
    journey.carrying(holdsPass());
  }

  function buy(fare: Fare): boolean {
    if (fare.dollars > 0 && !host.wallet.spend(fare.dollars)) return false;
    journey.sell(fare);
    host.note(
      fare.dollars === 0
        ? 'One standby ticket. You are number 4,012. Security is straight ahead.'
        : `One ticket to ${fare.to}. Security is straight ahead.`,
    );
    handOver();
    if (!host.mixer.cue('boardingPass')) host.mixer.play('placeItem', { rate: 1.4 });
    if (fare.dollars > 0) host.mixer.cue('till', { delayS: 0.3 });
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'ticket', place: 'airport' });
    return true;
  }

  function book(self: boolean): void {
    if (closedForStory) {
      host.note('Karl Air opens after the party. There is a party. Go to the party.');
      return;
    }
    if (journey.lost && !host.inventory.full) {
      handOver();
      host.note(`Lost it already? Here is another. Still ${journey.destination ?? 'Standby'}.`);
      host.emit({ kind: 'ticket', place: 'airport' });
      return;
    }
    panel = openBooking(host, self, journey.destination, buy, close);
  }

  function showPass(): void {
    if (journey.check()) {
      if (!host.mixer.cue('scanner')) host.mixer.doorChime();
      host.haptics.play('menuConfirm');
      host.note('"That is you? Huh. Go on." Put your bag on the belt.');
    } else if (journey.stage === 'none') {
      host.note('"Boarding pass?" The Karl Air desk is behind you, on the left. Standby is free.');
    } else {
      host.note('"I have seen it. It was fine the first time." Bag on the belt, please.');
    }
  }

  function search(): void {
    if (journey.stage === 'cleared' || journey.stage === 'searched') {
      host.note('Your bag has been through enough. Walk through the arch.');
      return;
    }
    host.mixer.cue('suitcase');
    panel = openBag(
      host,
      (thing) => {
        host.mixer.play(thing.id === 'water' ? 'drink' : 'eat');
      },
      () => {
        journey.searched();
        close();
        host.note('Walk through the arch. Slowly. Not that slowly.');
      },
      close,
    );
  }

  function throughArch(): void {
    if (!host.mixer.cue('scanner')) host.mixer.play('placeItem', { rate: 2.2, gain: 0.7 });
    if (host.inventory.slots.includes('building')) {
      for (const delayS of [0.2, 0.4, 0.6]) {
        host.mixer.play('placeItem', { rate: 2.6, gain: 0.8, delayS });
      }
      host.note('Beep. "There is a building in your pocket." "It is a small one." "Fine. Go."');
    } else {
      host.note('No beep. They look a little disappointed. The gate is ahead of you.');
    }
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'security', place: 'airport' });
  }

  /** The story and the Mission begin in the Mission; free roam begins in all of it. */
  const home = host.isFreeRoam === true ? 'city' : 'Mission';

  function goHome(how: string): void {
    close();
    host.note(how);
    void host.travel(host.isFreeRoam === true ? 'city' : 'mission');
  }

  function atGate(): void {
    if (journey.stage !== 'cleared') {
      host.note('"You have not been through security. How are you here? Never mind."');
      return;
    }
    if (!host.mixer.cue('announce')) host.mixer.doorChime();
    host.haptics.play('objectiveDone');
    host.emit({ kind: 'gate', place: 'airport' });
    panel = openGate(
      host,
      journey.destination,
      () => {
        goHome('The robotaxi is on time. It cannot see the fog either.');
      },
      close,
    );
  }

  function bar(id: GateId, wanted: boolean): boolean {
    if (shut[id] === wanted) return false;
    shut[id] = wanted;
    return true;
  }

  /** Nothing here may ever lock somebody in, so a gate only shuts on people outside it. */
  function setBars(a: number): void {
    const { stage } = journey;
    const moved = [
      bar('check', a < CHECK.a && (stage === 'none' || stage === 'ticketed')),
      bar('arch', a < ARCH.a && stage !== 'searched' && stage !== 'cleared'),
      bar('exit', a < HALL.gates - 0.6 && stage !== 'cleared'),
    ].includes(true);
    if (!moved) return;
    solid = Object.freeze([
      ...HALL_BLOCKERS,
      ...GATES.filter((id) => shut[id]).map((id) => BARS[id]),
    ]);
    room = roomOf();
  }

  function promptFor(id: SpotId): string {
    switch (id) {
      case 'desk':
        return journey.stage === 'none' ? 'to buy a ticket' : 'to change your ticket';
      case 'kiosk':
        return 'to use the ticket machine';
      case 'officer':
        return 'to show your boarding pass';
      case 'tray':
        return 'to put your bag on the belt';
      case 'gate':
        return 'to board';
      case 'ride':
        return 'to call a Waymore home';
      case 'taxi':
        return `to ride a Waymore to the ${home}`;
      case 'bart':
        return `to take BART to the ${home}`;
    }
  }

  return {
    get room() {
      return inside && !detached ? room : null;
    },
    get busy() {
      return panel !== null;
    },
    get solid() {
      return solid;
    },
    isShut: (id) => shut[id],
    update(frame) {
      const { x, y, z, alive, mode, flying } = frame.player;
      detached = frame.detached;
      // The body is still standing in the queue while the building camera is somewhere else.
      const here = frame.world === 'city';
      const away = here ? Math.hypot(x - FRONT_X - 30, z - DOOR_Z) : Infinity;
      if (staged !== away < CROWD_M) {
        staged = !staged;
        host.stage('airport', staged ? CROWD : NOBODY);
      }
      const story = frame.story;
      closedForStory =
        story !== null &&
        story.active &&
        !story.finished &&
        story.world !== 'city' &&
        frame.chaptersDone < story.chapter.count - 1;

      const a = x - FRONT_X;
      const b = z - DOOR_Z;
      // Flying over the roof is not a visit.
      const now =
        here && mode === 'onFoot' && !flying && insideHall(x, z) && Math.abs(y - FLOOR_Y) < 3;
      if (now !== inside) {
        inside = now;
        if (!now) journey.leave();
        host.emit({ kind: now ? 'enter' : 'leave', place: 'airport' });
      }
      if (panel !== null && (!alive || !here || detached)) close();
      near = null;
      if (away > 120) return;
      journey.carrying(holdsPass());
      setBars(a);
      if (inside && a > ARCH.a + 0.4 && journey.passArch()) throughArch();
      if (mode !== 'onFoot' || flying || !alive || detached || panel !== null) return;
      let nearest = Infinity;
      for (const each of SPOTS) {
        const far = Math.hypot(each.a - a, each.b - b);
        if (far > each.reachM || far >= nearest) continue;
        // One side of a desk or a wall is not the other.
        if (each.id === 'officer' && (a > CHECK.a || !shut.check)) continue;
        if (each.id === 'tray' && (a < CHECK.a || a > ARCH.a || !shut.arch)) continue;
        nearest = far;
        near = each;
      }
    },
    prompt: () => (near === null ? null : promptFor(near.id)),
    interact() {
      if (near === null) return false;
      switch (near.id) {
        case 'desk':
          book(false);
          break;
        case 'kiosk':
          book(true);
          break;
        case 'officer':
          showPass();
          break;
        case 'tray':
          search();
          break;
        case 'gate':
          atGate();
          break;
        case 'ride':
          goHome('A Waymore is waiting. It has been waiting politely.');
          break;
        case 'taxi':
          goHome('No driver, no small talk, five stars.');
          break;
        case 'bart':
          goHome(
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
      else if (near?.id === 'gate') atGate();
      else {
        host.note(
          `Karl Air. SFO to ${journey.destination ?? 'wherever it says'}. Seat: eventually.`,
        );
      }
      return true;
    },
    vacate() {
      close();
      near = null;
      if (!inside) return;
      inside = false;
      journey.leave();
      host.emit({ kind: 'leave', place: 'airport' });
    },
    dispose() {
      close();
      host.stage('airport', NOBODY);
    },
  };
}
