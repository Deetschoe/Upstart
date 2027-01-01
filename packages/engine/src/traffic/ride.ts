/**
 * A ride in a Waymore: the panel on the door, the trip, and getting out at the other end.
 *
 * The trip is a real car on real streets for a quarter of a minute, watched from the back seat.
 * It then skips the boring part, because nobody ever wanted to see all of a taxi ride.
 */

import type { PerspectiveCamera } from 'three';
import { Euler, Vector3 } from 'three';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { createMenuPad, type MenuPad } from '../ui/menu-pad.js';
import { createMenuShell, type MenuShell } from '../ui/menu-view.js';
import type { Car, Drive } from './driving.js';
import { faresFrom, type Fare } from './fares.js';
import type { LaneGraph } from './lanes.js';
import { findRoute } from './routes.js';
import { FOCUS, INK, INK_SOFT, inkVeil, PAPER, paperVeil, PARK } from '../ui/paper.js';
import { releasePointer } from '../input/pointer-lock.js';
import { isTouchLabels } from '../ui/touch-labels.js';

const FADE_S = 0.3;
const TRIP_S = 14;
/** Out of town is a cover and a download away, so the part on the street is shorter. */
const FAR_TRIP_S = 8;
/** The world fills in round the player, so the player is brought along. */
const FOLLOW_S = 0.7;
const STYLE_ID = 'upstart-ride-style';
const STYLE = `
.gfr-cover{position:absolute;inset:0;z-index:30;background:#10141b;opacity:0;pointer-events:none;transition:opacity ${String(FADE_S)}s}
.gfr-cover[data-on]{opacity:1}
.gfr{position:absolute;left:50%;bottom:calc(28px + env(safe-area-inset-bottom));z-index:31;transform:translateX(-50%);box-sizing:border-box;width:min(520px,calc(100% - 32px));padding:14px 16px 14px 18px;border-radius:12px;
display:grid;grid-template-columns:1fr auto;gap:4px 16px;align-items:center;color:${INK};background:${PAPER};box-shadow:0 0 0 1.5px ${INK};font:500 16px/1.4 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}
.gfr-to{font-size:14px;color:${INK_SOFT}}
.gfr-line{min-height:1.4em}
.gfr button{grid-row:1/3;grid-column:2;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:${INK};color:${PAPER};font:600 15px/1 inherit;font-family:inherit;cursor:pointer}
.gfr kbd{margin-left:9px;padding:2px 7px;border-radius:5px;background:${paperVeil(0.2)};font:600 12px/1.4 inherit;font-family:inherit}
.gfr button:hover{background:#26355a}
.gfr button:focus-visible{outline:3px solid ${FOCUS};outline-offset:2px}
.gfr-track{grid-column:1/3;height:4px;margin-top:6px;border-radius:2px;background:${inkVeil(0.16)};overflow:hidden}
.gfr-bar{height:100%;border-radius:2px;background:${PARK};transform-origin:0 0;transform:scaleX(0)}
@media (prefers-reduced-motion:reduce){.gfr-cover{transition:none}}
`;

interface Trip {
  readonly fare: Fare;
  readonly car: Car;
  phase: 'boarding' | 'riding' | 'leaving' | 'away';
  /** Seconds into the phase. */
  atS: number;
  followS: number;
}

export interface Ride {
  readonly busy: boolean;
  /** Paid, and not out at the other end yet, whatever the picture shows. */
  readonly isTravelling: boolean;
  /** The car the player is sitting in, while the camera is in there too. */
  readonly aboard: Car | null;
  /** The car somebody is getting into or riding in. It must not be taken off the street. */
  readonly car: Car | null;
  /** Opens the panel on this car's door. */
  offer(car: Car, frame: WorldFrame): void;
  update(frame: WorldFrame): void;
  /** The streets have changed under it. */
  drop(): void;
  dispose(): void;
}

export interface RideOptions {
  readonly host: WorldHost;
  streets(): { readonly graph: LaneGraph; readonly drive: Drive } | null;
  /** The player is out, at the far end. */
  onArrive(fare: Fare): void;
}

export function createRide({ host, streets, onArrive }: RideOptions): Ride {
  if (document.getElementById(STYLE_ID) === null) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.append(style);
  }
  const cover = document.createElement('div');
  cover.className = 'gfr-cover';
  host.container.append(cover);

  let panel: { readonly shell: MenuShell; readonly car: Car } | null = null;
  let trip: Trip | null = null;
  let card: {
    readonly root: HTMLElement;
    readonly line: HTMLElement;
    readonly bar: HTMLElement;
    readonly pad: MenuPad;
  } | null = null;
  const seat = new Vector3();
  const look = new Euler(0, 0, 0, 'YXZ');

  const lessMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function closePanel(): void {
    panel?.shell.dispose();
    panel = null;
  }

  function closeCard(): void {
    card?.pad.dispose();
    card?.root.remove();
    card = null;
  }

  function skip(): void {
    if (trip?.phase !== 'riding') return;
    trip.phase = 'leaving';
    trip.atS = 0;
    cover.toggleAttribute('data-on', true);
    closeCard();
  }

  function openCard(fare: Fare): void {
    const root = document.createElement('section');
    root.className = 'gfr';
    root.setAttribute('aria-label', 'Your ride');
    const to = document.createElement('div');
    to.className = 'gfr-to';
    to.textContent = `Waymore to ${fare.name}`;
    const line = document.createElement('div');
    line.className = 'gfr-line';
    line.setAttribute('role', 'status');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-menu-initial', '');
    button.append('Skip');
    const labels = host.padLabels();
    // Fingers press the word itself.
    if (labels !== null && !isTouchLabels(labels)) {
      const key = document.createElement('kbd');
      key.textContent = labels.south;
      button.append(key);
    }
    button.setAttribute('aria-label', 'Skip the ride');
    button.addEventListener('click', skip);
    const track = document.createElement('div');
    track.className = 'gfr-track';
    const bar = document.createElement('div');
    bar.className = 'gfr-bar';
    track.append(bar);
    root.append(to, line, button, track);
    host.container.append(root);
    const pad = createMenuPad({ root, onBack: skip, passKeys: ['KeyZ'] });
    pad.focus();
    card = { root, line, bar, pad };
  }

  function board(car: Car, fare: Fare): void {
    if (!host.wallet.spend(fare.dollars)) {
      host.haptics.play('menuMove');
      host.mixer.cue('taxiChime');
      closePanel();
      host.note(
        `Not enough money. ${fare.label} is $${String(fare.dollars)}, you have $${String(host.wallet.dollars)}.`,
      );
      return;
    }
    closePanel();
    host.haptics.play('carDoor');
    host.mixer.cue('coinsOut');
    host.mixer.cue('taxiChime', { delayS: 0.9 });
    if (host.mixer.cue('carDoorOpen')) host.mixer.cue('carDoorClose', { delayS: 0.7 });
    else host.mixer.play('carEnter', { gain: 0.6 });
    cover.toggleAttribute('data-on', true);
    trip = { fare, car, phase: 'boarding', atS: 0, followS: 0 };
  }

  function bringPlayer(car: Car): void {
    // Behind the back seat, where the camera never looks.
    const back = car.spec.lengthM / 2 + 1.2;
    host.movePlayer({
      x: car.x - Math.sin(car.headingRad) * back,
      z: car.z - Math.cos(car.headingRad) * back,
      headingRad: car.headingRad,
    });
  }

  function besideKerb(car: Car): void {
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const right = car.spec.widthM / 2 + 1;
    host.movePlayer({
      x: car.x - fz * right,
      z: car.z + fx * right,
      headingRad: car.headingRad,
    });
  }

  function finish(): void {
    trip = null;
    closeCard();
    cover.toggleAttribute('data-on', false);
  }

  function setOff(now: Trip): void {
    const { car, fare } = now;
    const map = streets();
    const at = fare.at;
    if (map !== null && at !== undefined) {
      const lane = car.path.kind === 'lane' ? car.path : car.path.to;
      map.drive.send(car, findRoute(map.graph, lane, at.x, at.z).lanes);
    }
    car.pauseS = 0;
    car.hazardsS = 0;
    car.hurried = true;
    host.emit({ kind: 'ride', place: fare.id });
    bringPlayer(car);
    openCard(fare);
    cover.toggleAttribute('data-on', false);
    now.phase = 'riding';
    now.atS = 0;
  }

  function arrive(now: Trip): void {
    const { fare, car } = now;
    car.hurried = false;
    if (fare.travel !== undefined) {
      now.phase = 'away';
      now.atS = 0;
      // The runtime's own cover goes over this one before this one lifts.
      void host.travel(fare.travel).then((isThere) => {
        if (trip !== now) return;
        if (isThere) onArrive(fare);
        else {
          host.wallet.refund(fare.dollars);
          host.note('The ride was cancelled. Your fare is back in your wallet.');
          besideKerb(car);
        }
        finish();
      });
      return;
    }
    if (fare.at !== undefined) host.movePlayer(fare.at);
    host.mixer.cue('taxiChime');
    if (host.mixer.cue('carDoorOpen')) host.mixer.cue('carDoorClose', { delayS: 0.6 });
    else host.mixer.play('carExit', { gain: 0.6 });
    host.haptics.play('carDoor');
    onArrive(fare);
    finish();
  }

  function sit(camera: PerspectiveCamera, car: Car, atS: number, lookBack: boolean): void {
    // From the middle of the back seat, with the car's own rise and dive in it.
    const sway = lessMotion() ? 0 : 1;
    look.set(
      -(car.pitchRad + car.diveRad * sway) - 0.06,
      car.headingRad + Math.PI + Math.sin(atS * 0.5) * 0.04 * sway + car.steerRad * 0.12 * sway,
      -(car.bankRad + car.rollRad * sway),
    );
    const fx = Math.sin(car.headingRad);
    const fz = Math.cos(car.headingRad);
    const rise = -Math.sin(car.pitchRad);
    if (lookBack) {
      // Out of the back window, from between the headrests.
      const back = car.spec.lengthM / 2 + 0.25;
      seat.set(car.x - fx * back, car.y + 1.5 - rise * back, car.z - fz * back);
      camera.position.copy(seat);
      camera.rotation.set(car.pitchRad - 0.06, car.headingRad, car.rollRad * sway, 'YXZ');
      camera.updateMatrixWorld();
      return;
    }
    seat.set(car.x - fx * 1.15, car.y + 1.38 - rise * 1.15, car.z - fz * 1.15);
    camera.position.copy(seat);
    camera.rotation.copy(look);
    camera.updateMatrixWorld();
  }

  return {
    get busy() {
      return panel !== null || trip !== null;
    },
    get isTravelling() {
      return trip !== null;
    },
    get aboard() {
      return trip !== null && trip.phase !== 'boarding' && trip.phase !== 'away' ? trip.car : null;
    },
    get car() {
      return trip?.car ?? panel?.car ?? null;
    },

    offer(car, frame): void {
      if (panel !== null || trip !== null) return;
      releasePointer();
      const fares = faresFrom(frame.world, frame.player.x, frame.player.z, host.isFreeRoam);
      const shell = createMenuShell({
        container: host.container,
        label: 'Waymore',
        variant: 'pause',
        home: () => ({
          heading: 'Waymore',
          subheading: `Where to? You have $${String(host.wallet.dollars)}.`,
          items: [
            ...fares.map((fare) => ({
              id: fare.id,
              label: `${fare.label}, $${String(fare.dollars)}`,
              description: fare.line,
              run: () => {
                board(car, fare);
              },
            })),
            {
              id: 'walk',
              label: 'Cancel',
              description: 'Stay here and walk.',
              minor: true,
              run: closePanel,
            },
          ],
        }),
        onHomeBack: closePanel,
        onFeedback: (kind) => {
          host.haptics.play(kind === 'confirm' ? 'menuConfirm' : 'menuMove');
        },
        reduceMotion: lessMotion(),
      });
      panel = { shell, car };
      shell.showHome();
    },

    update(frame): void {
      if (panel !== null) {
        // It waits for as long as the door is open.
        panel.car.pauseS = Math.max(panel.car.pauseS, 1);
        if (!frame.player.alive || panel.car.loose !== null) closePanel();
        return;
      }
      if (trip === null) return;
      const now = trip;
      if (!frame.player.alive && now.phase !== 'away') {
        // Nobody left to deliver. The car keeps the seat and gives back the fare.
        now.car.hurried = false;
        host.wallet.refund(now.fare.dollars);
        finish();
        return;
      }
      // Waiting for a gap is not the part anybody paid for.
      const isStuck = now.phase === 'riding' && now.car.speedMps < 0.8;
      if (!frame.held) now.atS += frame.deltaS * (isStuck ? 0.45 : 1);
      if (now.phase === 'boarding') {
        now.car.pauseS = 1;
        if (now.atS > FADE_S + 0.15) setOff(now);
        return;
      }
      if (now.phase === 'away') return;
      sit(frame.camera, now.car, frame.elapsedS, frame.lookBack);
      if (now.phase === 'leaving') {
        if (now.atS > FADE_S + 0.1) arrive(now);
        return;
      }
      now.followS += frame.deltaS;
      if (now.followS > FOLLOW_S) {
        now.followS = 0;
        bringPlayer(now.car);
      }
      const lengthS = now.fare.travel === undefined ? TRIP_S : FAR_TRIP_S;
      const part = Math.min(1, now.atS / lengthS);
      if (card !== null) {
        card.bar.style.transform = `scaleX(${part.toFixed(3)})`;
        // Written only when it changes, or a screen reader would say it sixty times a second.
        const text = part < 0.7 ? 'On the way' : 'Nearly there';
        if (card.line.textContent !== text) card.line.textContent = text;
      }
      const { at } = now.fare;
      const isNear = at !== undefined && Math.hypot(at.x - now.car.x, at.z - now.car.z) < 16;
      if (part >= 1 || (isNear && now.atS > 4) || now.car.done || now.car.loose !== null) skip();
    },

    drop(): void {
      closePanel();
      // On the way to another world the streets go first and the promise ends the trip.
      if (trip !== null && trip.phase !== 'away') finish();
    },

    dispose(): void {
      closePanel();
      trip = null;
      closeCard();
      cover.remove();
    },
  };
}
