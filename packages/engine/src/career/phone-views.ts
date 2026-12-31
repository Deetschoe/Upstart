/** The apps of the phone that are more than a page of rows, and what each needs of the game. */

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { browserPads, type PadDevice } from '../input/gamepad.js';
import type { MapPin } from '../ui/map-pins.js';
import { createSnapshotAlbum, openSnapshots, type SnapshotAlbum } from '../ui/snapshot-album.js';
import { marksInShot } from '../world/photo-marks.js';
import { playPhoneSound } from '../audio/phone-sound.js';
import { placeText } from '../gameplay/place-text.js';
import type { CareerDirector, CareerTarget, StartupOffer } from './contract.js';
import { dialFace } from './day-dial.js';
import { createPhoneCamera } from './phone-camera.js';
import { createPhoneFriends } from './phone-friends.js';
import { createPhoneJobs } from './phone-jobs.js';
import { createMarketMemory, createPhoneMarket } from './phone-market.js';
import type { CompanySign, PhoneLife } from './phone-life.js';
import { skyOf } from './phone-light.js';
import { createPhoneMessages } from './phone-messages.js';
import type { PhoneViews } from './phone-panel.js';
import { createPhonePhotos } from './phone-photos.js';
import { createPhonePlaces } from './phone-places.js';
import { createPhoneSettings } from './phone-settings.js';
import { createPhoneStartups, createStartupsMemory } from './phone-startups.js';
import { FRIENDS_TALK, friendTalk } from './phone-talks.js';
import type { Startup } from './startup-list.js';

export interface CareerPhoneViewsOptions {
  readonly host: WorldHost;
  readonly director: CareerDirector;
  /** By company. The same map until the catalogue is there. */
  readonly signs: () => ReadonlyMap<string, CompanySign>;
  /** Their room in the story, or `null` where there is no story. */
  readonly home: MapPin | null;
  readonly life: PhoneLife;
  /** How far a target is, or `null` where it cannot be shown. */
  readonly distanceTo: (target: CareerTarget) => number | null;
  readonly onTarget: (target: CareerTarget) => void;
  readonly frame: () => WorldFrame | null;
}

/** Nothing at all where there is no hand to hold it: every one of these looks at the world. */
export function careerPhoneViews(options: CareerPhoneViewsOptions): PhoneViews {
  const { host, director, signs, home, frame, life, distanceTo, onTarget } = options;
  const { phone: lens, mixer, haptics, places, friends } = host;
  const { talks, prefs } = life;
  if (lens === undefined) return {};
  const player = (): { x: number; z: number; headingRad: number } => {
    const now = frame()?.player;
    return { x: now?.x ?? 0, z: now?.z ?? 0, headingRad: now?.headingRad ?? 0 };
  };

  const memory = createStartupsMemory();
  const marketMemory = createMarketMemory();
  let madeOf: readonly unknown[] = [];
  let startups: readonly Startup[] = [];
  function startupsNow(offers: readonly StartupOffer[]): readonly Startup[] {
    const from = [offers, signs()];
    if (from.every((each, at) => each === madeOf[at])) return startups;
    madeOf = from;
    startups = offers.flatMap((offer) => {
      const sign = signs().get(offer.companyId);
      return sign === undefined ? [] : [{ ...offer, ...sign }];
    });
    return startups;
  }

  /** Opened with the first app that wants it, and then for as long as the game runs. */
  let album: SnapshotAlbum | null = null;
  const theAlbum = (): SnapshotAlbum => (album ??= createSnapshotAlbum(openSnapshots()));

  /** What the piece of the window in `box` is a picture of. */
  function marksIn(box: DOMRect): readonly string[] {
    const now = frame();
    if (now?.world !== 'city') return [];
    const { left, top, width, height } = host.container.getBoundingClientRect();
    const across = (x: number): number => ((x - left) / Math.max(1, width)) * 2 - 1;
    const up = (y: number): number => 1 - ((y - top) / Math.max(1, height)) * 2;
    return marksInShot({
      camera: now.camera,
      frame: {
        left: across(box.left),
        right: across(box.right),
        bottom: up(box.bottom),
        top: up(box.top),
      },
      groundAt: host.groundAt,
    }).map(({ name }) => name);
  }

  /** The door they go to work through: the first of the jobs they have. */
  function workPin(): MapPin | null {
    const jobs = director.phone().find(({ app }) => app === 'jobs')?.rows ?? [];
    const job = jobs.find((row) => row.job?.stamp === 'hired')?.job;
    return job === undefined ? null : (signs().get(job.companyId)?.pin ?? null);
  }

  const when = (): string => {
    const { clock } = dialFace(host.skyMs?.() ?? Date.now());
    const day = director.card()?.when;
    return day === undefined ? clock : `${day}, ${clock}`;
  };

  return {
    messages: ({ close, focus }) =>
      createPhoneMessages({
        talks,
        director,
        prefs,
        friends: home === null ? (friends ?? null) : null,
        lens,
        player,
        pins: life.pins,
        distanceTo,
        onTarget,
        close,
        focus,
      }),
    jobs: ({ close, focus }) =>
      createPhoneJobs({
        director,
        signOf: (companyId) => signs().get(companyId),
        distanceTo,
        onTarget,
        close,
        focus,
      }),
    market: ({ focus }) => createPhoneMarket({ lens, player, memory: marketMemory, focus }),
    settings: ({ refresh }) =>
      createPhoneSettings({
        prefs,
        sky: () => skyOf(host.skyMs?.() ?? Date.now()),
        onChange: refresh,
      }),
    ...(places === undefined
      ? {}
      : {
          map: ({ open, close, focus }) =>
            createPhonePlaces({
              lens,
              player,
              saved: places.saved,
              finder: places.finder,
              pins: places.pins,
              room: home,
              work: workPin,
              onShare: () =>
                home !== null || friends === undefined || friends.names.size === 0
                  ? null
                  : (pin) => {
                      if (!talks.say(FRIENDS_TALK, placeText(pin))) {
                        playPhoneSound('error');
                        return;
                      }
                      open('messages', FRIENDS_TALK);
                      playPhoneSound('send');
                    },
              sound: playPhoneSound,
              close,
              focus,
            }),
        }),
    ...(friends === undefined || home !== null
      ? {}
      : {
          friends: ({ open, close, focus }) =>
            createPhoneFriends({
              friends,
              player,
              onMessage: (name) => {
                open('messages', friendTalk(name));
              },
              close,
              focus,
            }),
        }),
    camera: ({ open }) =>
      createPhoneCamera({
        lens,
        album: theAlbum(),
        marksIn,
        when,
        feedback: (what) => {
          if (what === 'shot') mixer.cue('key', { rate: 0.7 });
          else mixer.cue(what === 'stamp' ? 'pickup' : what === 'turn' ? 'uiMove' : 'uiDenied');
          haptics.play(what === 'shot' ? 'menuConfirm' : 'menuMove');
        },
        padLabels: () => host.padLabels(),
        readPad: () => padInHand(),
        onPhotos: () => {
          open('photos');
        },
      }),
    photos: ({ open, turn, focus }) =>
      createPhonePhotos({
        album: theAlbum(),
        onTurn: turn,
        onCamera: () => {
          open('camera');
        },
        feedback: (what) => {
          mixer.cue(what === 'open' ? 'uiSelect' : what === 'gone' ? 'putDown' : 'uiMove');
        },
        focus,
      }),
    ...(director.startups === undefined
      ? {}
      : {
          startups: () =>
            createPhoneStartups({
              lens,
              startups: () => startupsNow(director.startups?.() ?? []),
              player,
              memory,
              home,
              feedback: (what) => {
                mixer.cue(what === 'mark' ? 'waypoint' : what === 'unmark' ? 'uiBack' : 'uiMove');
                haptics.play('pickup');
              },
            }),
        }),
  };
}

function padInHand(): Pick<PadDevice, 'buttons'> | null {
  return browserPads().find((pad) => pad?.connected === true && pad.mapping === 'standard') ?? null;
}
