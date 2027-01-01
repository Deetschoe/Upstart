/**
 * Everything the career puts on the screen, behind one door.
 *
 * For whoever hangs this on a layer:
 *
 * - Call {@link CareerScreens.update} every frame, after the player has moved.
 * - `busy` is the layer's `busy`: a panel has the controls. A courier shift is not busy.
 * - Ask {@link CareerScreens.prompt} and {@link CareerScreens.interact} before the layer's own.
 *   A parcel is handed over at the same door that would otherwise be walked through.
 * - {@link CareerScreens.play} tells the director `begin` and `finish` itself, once each. Nobody
 *   else may, or the shift would be paid twice.
 * - {@link CareerScreens.target} is where the beacon and the arrow should point.
 * - Panels ask to be closed and are, at the next `update`. None is ever torn down from inside
 *   its own button.
 */

import { pictured } from '../hud/prompt-text.js';
import { createLaptopPanel } from '../places/laptop-panel.js';
import type { PlacePanel } from '../places/panel.js';
import type { PhoneOut, WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { createCareerCard } from './career-card.js';
import type { CareerCard } from './contract.js';
import { arrowTurnDeg } from './day-dial.js';
import type {
  CareerDirector,
  CareerTarget,
  CourierDrop,
  CourierJob,
  WorkFeedback,
  WorkJob,
  WorkResult,
} from './contract.js';
import { createCourierHud, type CourierHud } from './courier-hud.js';
import { createCourierParcel, type CourierParcel } from './courier-parcel.js';
import { createCourierRun, DROP_REACH_M, dropWithin, type CourierRun } from './courier-run.js';
import { createFeedbackPanel } from './feedback-panel.js';
import { createPagePanel } from './page-panel.js';
import type { PhoneScreen } from './phone-app.js';
import type { PhoneLife } from './phone-life.js';
import { watchPhoneNews } from './phone-news.js';
import { createNoticeSlip } from './phone-notice.js';
import { createPhonePanel, type PhonePanel, type PhoneViews } from './phone-panel.js';
import { addPhoneStyle } from './phone-style.js';
import { createSupportPanel } from './support-panel.js';

/** Further out than the reach on foot, so that whoever drives past is told to stop. */
const KERB_M = 14;
const STILL_MPS = 1;

export interface TargetPlace {
  /** As the courier's list has it: "Old Salt Robotics". */
  readonly name: string;
  readonly x: number;
  readonly z: number;
}

export interface CareerScreensOptions {
  readonly host: WorldHost;
  readonly director: CareerDirector;
  /** Where a target's street door is, or `null` while that is not known. Cheap: every frame. */
  readonly locate: (target: CareerTarget) => TargetPlace | null;
  /** The next few steps towards it in the room the player is in, or `null` in the street. */
  readonly indoors?: (target: CareerTarget) => { readonly x: number; readonly z: number } | null;
  /** Whether something else has the screen: an elevator's buttons, or the dark between rooms. */
  readonly isCovered?: () => boolean;
  /** "Show me" on the phone. Left out, the phone does not offer it. */
  readonly onTarget?: (target: CareerTarget) => void;
  /** The apps of the phone that are more than rows of the director's. */
  readonly phoneViews?: PhoneViews;
  /** What goes on on it while it is in the pocket. */
  readonly phoneLife?: PhoneLife;
}

export type WorkDone = (result: WorkResult, feedback: WorkFeedback) => void;

export interface CareerScreens {
  /** False when something else is open. */
  openPhone(): boolean;
  /** Whether a page of the phone counts something unread. Fit for every frame. */
  readonly phoneHasNews: boolean;
  /** What a phone that is out asks of the picture behind it. */
  readonly phoneOut: PhoneOut | null;
  closePhone(): void;
  /**
   * Plays a shift, has it judged and shows what came of it. `done` runs when the player has read
   * that. False when there is a shift on already or a panel open, and then nothing has begun.
   */
  play(job: WorkJob, done?: WorkDone): boolean;
  /** Shows the director's page, if it has one and nothing is in the way. Fit for every frame. */
  showPage(): boolean;
  /** Breaks off the shift that is on, as unfinished: the player went to bed, or left the career. */
  stop(): void;
  update(frame: WorldFrame): void;
  /** What the interact button would do for a courier here: "to hand over two monitors". */
  prompt(): string | null;
  interact(): boolean;
  readonly busy: boolean;
  /** From `play` until its result, whether or not a panel is open. */
  readonly working: boolean;
  /** The next delivery, or else wherever the career card sends the player. */
  readonly target: CareerTarget | null;
  dispose(): void;
}

interface Round {
  readonly run: CourierRun;
  readonly hud: CourierHud;
  readonly parcel: CourierParcel;
  readonly end: (result: WorkResult) => void;
}

export function createCareerScreens(options: CareerScreensOptions): CareerScreens {
  const { host, director, locate, onTarget, phoneViews, phoneLife } = options;
  const { isCovered = () => false } = options;
  const { inventory } = host;
  // Now and not with the first phone: new rules make the browser look at the whole page again.
  addPhoneStyle();
  const card = createCareerCard(host.container, {
    skyMs: () => host.skyMs?.() ?? Date.now(),
  });
  /** The card during a round. Kept while the one under it is the same, so it is drawn once. */
  let roundCard: { readonly over: CareerCard; readonly card: CareerCard } | null = null;
  let frameNow: WorldFrame | null = null;
  let panel: PlacePanel | null = null;
  let phone: PhonePanel | null = null;
  /** What to do once the open panel is gone, or `null` while it is wanted. */
  let after: (() => void) | null = null;
  let round: Round | null = null;
  /** Ends the shift that is on, whichever kind it is. */
  let breakOff: (() => void) | null = null;
  let app: PhoneScreen | null = null;
  let isDisposed = false;

  const close = (then: () => void = () => undefined): void => {
    after ??= then;
  };
  const shut = (): void => {
    if (phone !== null) app = phone.app;
    panel?.dispose();
    panel = null;
    phone = null;
    after = null;
  };

  const metresTo = (place: { readonly x: number; readonly z: number } | null): number | null => {
    if (place === null || frameNow === null) return null;
    const { x, z } = frameNow.player;
    return Math.hypot(place.x - x, place.z - z);
  };
  const distanceTo = (target: CareerTarget): number | null => metresTo(locate(target));
  /** Which way to turn to face it, on screen. */
  const turnTo = (target: CareerTarget): number | null => {
    const place = options.indoors?.(target) ?? locate(target);
    if (place === null || frameNow === null) return null;
    const { player, forwardX, forwardZ } = frameNow;
    if (!Number.isFinite(forwardX + forwardZ)) return null;
    return arrowTurnDeg(
      { x: forwardX, z: forwardZ },
      { x: place.x - player.x, z: place.z - player.z },
    );
  };
  const placeOf = (drop: CourierDrop): TargetPlace | null => locate(drop.target);
  const isIndoors = (): boolean => (host.room?.() ?? null) !== null;

  /** The drop at this door, if the player is standing at it with empty hands. */
  const dropHere = (reachM: number): CourierDrop | null => {
    if (round === null || frameNow === null || isIndoors()) return null;
    const { player, world } = frameNow;
    if (world !== 'city' || !player.alive || player.flying) return null;
    return dropWithin(round.run.carried, player, placeOf, reachM);
  };
  const isOnFoot = (): boolean => frameNow?.player.mode === 'onFoot';

  const coffee = {
    count: (): number => inventory.slots.filter((item) => item === 'coffee').length,
    take(): boolean {
      const slot = inventory.slots.indexOf('coffee');
      if (slot === -1) return false;
      inventory.exchange(slot, null);
      host.emit({ kind: 'use', item: 'coffee' });
      return true;
    },
  };

  function endRound(): void {
    round?.hud.dispose();
    round?.parcel.dispose();
    round = null;
  }

  function startRound(job: CourierJob, end: (result: WorkResult) => void): Round {
    const started: Round = {
      run: createCourierRun(job),
      hud: createCourierHud(card.below, job.title),
      parcel: createCourierParcel(host),
      end,
    };
    if (!host.mixer.cue('pickup')) host.mixer.play('placeItem');
    host.haptics.play('pickup');
    round = started;
    return started;
  }

  function stepRound(frame: WorldFrame): void {
    if (round === null) return;
    const { run, hud, parcel, end } = round;
    // Nobody is late for a door the game has not found yet.
    const isLost = run.carried.every((drop) => placeOf(drop) === null);
    const isClear = panel === null && !isCovered();
    if (!frame.held && isClear && !isLost) run.step(frame.deltaS);
    parcel.update(frame, run.carried.length / Math.max(1, run.parcels.length), isIndoors());
    // A page over the windscreen at speed would end more than the shift.
    const isStill = isOnFoot() || Math.abs(frame.player.speedMps) < STILL_MPS;
    const isStuck = !isOnFoot() && dropHere(KERB_M) !== null;
    const out = frame.ride?.kind === 'bike' ? 'Get off first' : 'Get out first';
    hud.update(
      run,
      (drop) => {
        const place = placeOf(drop);
        const distanceM = distanceTo(drop.target);
        return place === null || distanceM === null ? null : { name: place.name, distanceM };
      },
      run.result !== null && !isStill
        ? 'Time is up. Pull over.'
        : isStuck
          ? `${out}, then hand it over at the door.`
          : '',
    );
    // The result waits for whatever is on the screen, so that it is not lost behind it.
    if (run.result !== null && isClear && isStill) end(run.result);
  }

  const hasNews = watchPhoneNews(director);
  const slip = createNoticeSlip({
    onto: host.container,
    ring: () => phoneLife?.prefs.ring ?? 'none',
  });
  /** Over the street, and never over anything that is being read. */
  function tellStreet(frame: WorldFrame): void {
    if (panel !== null || isCovered() || !frame.player.alive || frame.detached) {
      slip.clear();
      return;
    }
    if (frame.held) return;
    slip.update(frame.deltaS);
    // One at a time: what comes while there is one up waits for it to go.
    if (slip.isUp) return;
    const notice = phoneLife?.takeStreetNotice() ?? null;
    if (notice !== null) slip.show(notice);
  }

  return {
    get phoneHasNews() {
      return phoneLife?.hasNews ?? hasNews();
    },
    get phoneOut() {
      return after === null ? (phone?.out ?? null) : null;
    },

    openPhone(): boolean {
      if (panel !== null || isDisposed) return false;
      phone = createPhonePanel({
        host,
        director,
        app,
        distanceTo,
        ...(onTarget === undefined ? {} : { onTarget }),
        ...(phoneViews === undefined ? {} : { views: phoneViews }),
        ...(phoneLife === undefined
          ? {}
          : {
              prefs: phoneLife.prefs,
              unreadIn: phoneLife.unreadIn,
              takeNotice: phoneLife.takeNotice,
              isThere: phoneLife.isThere,
            }),
        onClose: () => {
          close();
        },
      });
      panel = phone;
      return true;
    },

    closePhone(): void {
      if (phone !== null) shut();
    },

    play(job, done): boolean {
      if (panel !== null || breakOff !== null || isDisposed) return false;
      let isTold = false;
      const end = (result: WorkResult, shipped: string | null = null): void => {
        if (isTold) return;
        isTold = true;
        breakOff = null;
        const feedback = director.finish(result);
        // Ahead of anything else that was about to close: this one has something to say.
        after = (): void => {
          endRound();
          panel = createFeedbackPanel({
            host,
            job,
            result:
              shipped === null ? result : { ...result, detail: `${result.detail}. ${shipped}` },
            feedback,
            onClose: () => {
              close(() => done?.(result, feedback));
            },
          });
        };
      };
      const unfinished = (): void => {
        end({ shiftId: job.shiftId, finished: false, score: 0, detail: 'left before the end' });
      };
      breakOff = unfinished;
      director.begin(job.shiftId);
      if (job.kind === 'support') {
        panel = createSupportPanel({
          host,
          job,
          onDone: (result) => {
            end(result);
          },
        });
      } else if (job.kind === 'review') {
        panel = createLaptopPanel({
          host,
          coffee,
          review: {
            job,
            done: (result, isShipped) => {
              end(result, isShipped ? job.shipped.replace(/\.$/, '') : null);
            },
          },
          onClose: unfinished,
        });
      } else {
        const { run } = startRound(job, end);
        breakOff = () => {
          end(run.leave());
        };
      }
      return true;
    },

    showPage(): boolean {
      if (panel !== null || isDisposed) return false;
      const page = director.page();
      if (page === null) return false;
      panel = createPagePanel({
        host,
        page,
        onChoice: (id) => {
          if (id !== null) director.act(id);
          close();
        },
      });
      return true;
    },

    stop(): void {
      breakOff?.();
    },

    update(frame): void {
      frameNow = frame;
      // Nobody reads while falling, or lying in the road.
      if (phone !== null && host.phone?.mayBeOut === false) close();
      if (!frame.player.alive) {
        if (phone !== null) close();
        // A shift at a desk ends with whoever sat at it. A round can wait for the ambulance.
        else if (round === null) breakOff?.();
      }
      stepRound(frame);
      if (after !== null) {
        const then = after;
        shut();
        then();
      }
      panel?.update(frame.held ? 0 : frame.deltaS);
      tellStreet(frame);
      const shown = director.card();
      const at = round?.run.carried[0]?.target ?? shown?.target ?? null;
      // A laptop would lie half across it.
      const isCovered = panel !== null && phone === null;
      if (shown !== null && round !== null && roundCard?.over !== shown) {
        const goal = 'Deliver what you are carrying.';
        const cardOnRound = { ...shown, goal, short: 'Deliver', note: null, isNews: false };
        roundCard = { over: shown, card: cardOnRound };
      }
      const said = round === null || shown === null ? shown : (roundCard?.card ?? shown);
      card.update(
        frame.detached || isCovered ? null : said,
        at === null ? null : metresTo(options.indoors?.(at) ?? locate(at)),
        at === null ? null : turnTo(at),
      );
    },

    prompt(): string | null {
      if (panel !== null || !isOnFoot()) return null;
      const drop = dropHere(DROP_REACH_M);
      return drop === null ? null : `to hand over ${drop.item}`;
    },

    interact(): boolean {
      if (panel !== null || round === null || !isOnFoot()) return false;
      const drop = dropHere(DROP_REACH_M);
      if (drop === null || !round.run.deliver(drop.id)) return false;
      if (!host.mixer.cue('putDown')) host.mixer.play('placeItem');
      host.haptics.play('pickup');
      const left = round.run.carried.length;
      const text = `Handed over ${drop.item}. ${left === 0 ? 'That was the last.' : `${String(left)} to go.`}`;
      host.note(
        `${pictured('parcel', drop.item)} ${pictured('check', left === 0 ? 'last one' : `${String(left)} to go`)}`,
      );
      card.announce(text);
      return true;
    },

    get busy() {
      return panel !== null;
    },
    get working() {
      return breakOff !== null;
    },
    get target() {
      return round?.run.carried[0]?.target ?? director.card()?.target ?? null;
    },

    dispose(): void {
      isDisposed = true;
      breakOff = null;
      shut();
      endRound();
      slip.clear();
      card.dispose();
    },
  };
}
