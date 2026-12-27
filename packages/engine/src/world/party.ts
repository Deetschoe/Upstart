/**
 * The party at the end of the story: eight guests in the lot, dancing, under string lights.
 *
 * ## It exists for one chapter
 *
 * Nothing here is loaded, drawn or updated until the story says a party is due, and everything is
 * freed when it is over. It arrives while the player is still a street away bringing the ice back,
 * a guest per frame, so nobody sees it happen.
 *
 * ## Guests are scenery
 *
 * They are local to this screen: never sent to the relay, never in the list that punches and cars
 * are tested against. They have no collision either. Instead they step out of the way, because a
 * ring of eight people who cannot be pushed past is a cage.
 *
 * ## What it costs
 *
 * Nine draw calls. The guests wear the material and the painted texture that the people in the
 * street already have (`people/people-paint.ts`), or one of their own where there is no street,
 * and the decorations are a single mesh on a material the city already has.
 *
 * ## They are people
 *
 * Every guest is somebody from the cast, and says where they are through `people/presence.ts`, so
 * the player can talk to them here and does not meet them twice.
 */

import { Mesh, MathUtils, type Camera, type Group, type Material, type Object3D } from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { createAnimator, type Animator } from '../character/animator.js';
import type { ClipName } from '../character/clips.js';
import { createCrowdPaint, type CrowdPaint } from '../character/crowd-paint.js';
import { dressCharacter, type DressedCharacter } from '../character/dresser.js';
import type { LoadedCharacter } from '../character/loader.js';
import { GUESTS, partyStage, seat, type Guest } from '../gameplay/story-party.js';
import type { StoryView } from '../gameplay/story.js';
import { PARTY_LOT, type PartyStage } from '../gameplay/story-script.js';
import { streetPaint } from '../people/people-paint.js';
import { reportPartyGoers } from '../people/presence.js';
import type { PersonId } from '../people/cast-ids.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { SceneBudget } from '../render/scene-budget.js';
import type { Blocker } from './blockers.js';
import { buildDecor, POLE_HEIGHT_M, type Ground } from './party-decor.js';
import { createDancer, type Dancer } from './party-dance.js';

export const PARTY_DECOR_ID = 'story-party-decor';

export interface PartyOptions {
  readonly budget: SceneBudget;
  /** Where the guests go: the scene. */
  readonly parent: Object3D;
  /** The registry's `car-body`. See `party-decor.ts` for why that one. */
  readonly material: Material;
  readonly load: () => Promise<LoadedCharacter>;
  readonly groundAt: (x: number, z: number) => number;
  /** What the player has built. Read again whenever `revision` moves. */
  readonly built: { readonly blockers: readonly Blocker[]; readonly revision: number };
}

/** The player, or the car they left on the grass: something a guest keeps clear of. */
export interface Obstacle {
  readonly x: number;
  readonly z: number;
}

export interface Party {
  /** `null` for no story, or for a world that has no lot in it. */
  update(
    deltaS: number,
    view: StoryView | null,
    player: Obstacle,
    driving: boolean,
    car: Obstacle,
    camera: Camera,
  ): void;
  readonly stage: PartyStage | null;
  readonly guests: number;
  dispose(): void;
}

const GUEST_RADIUS_M = 0.5;
/** Past this a guest is a few pixels tall, and stands still. */
const ANIMATE_WITHIN_M = 60;
const NOTICE_WITHIN_M = 9;
/** As far as a neck goes. The rest of the way they turn on their feet. */
const MAX_LOOK_RAD = 1.1;
/** Nearer than this and the camera is inside somebody's hat. */
const CAMERA_CLEAR_M = 0.9;
const PLAYER_CLEAR_M = 1.05;
const CAR_CLEAR_M = 2.7;
const CHEER_S = 2.6;
const TURN_RATE = 3;
const STEP_ASIDE_RATE = 7;

/** From the middle of the lot. The tree by the street is why they are not a square. */
const POLES = Object.freeze([
  { x: -8, z: -8.5, radiusM: 0.3 },
  { x: 7.5, z: -8.5, radiusM: 0.3 },
  { x: 8, z: 7.5, radiusM: 0.3 },
  { x: -4.6, z: 8.5, radiusM: 0.3 },
]);
/** The first chair is beside Gus. The last line of the story gives it away. */
const CHAIRS = Object.freeze([
  { x: 6, z: 2.6, radiusM: 0.45 },
  { x: 6.3, z: 1.1, radiusM: 0.45 },
  { x: 5.3, z: 4.1, radiusM: 0.45 },
]);
const SPEAKER = Object.freeze({ x: -5.9, z: -3.9, radiusM: 0.5 });
const ICE = Object.freeze({ x: -5.2, z: -5.6, radiusM: 0.6 });

/** The city shader lights the ground round eight lamps, and the bake has six. */
const LAMP_REACH = Object.freeze([-3, 3]);

interface Dancing {
  readonly guest: Guest;
  readonly root: Group;
  readonly animator: Animator;
  readonly dressed: DressedCharacter;
  readonly dancer: Dancer;
  /** Where they are, for `people/presence.ts`. */
  readonly whereabouts: { readonly id: PersonId; x: number; y: number; z: number };
  homeX: number;
  homeZ: number;
  /** How far they have stepped aside. */
  asideX: number;
  asideZ: number;
  groundY: number;
  yaw: number;
  look: number;
}

const NO_PICTURES = (): null => null;

/** What each guest does with their legs. */
function footwork(guest: Guest, available: ReadonlySet<ClipName>): ClipName {
  const wanted: ClipName = guest.move === 'shoulders' ? 'idle' : 'fightingIdle';
  return available.has(wanted) ? wanted : 'idle';
}

function turnTowards(from: number, to: number, share: number): number {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;
}

export function createParty(options: PartyOptions): Party {
  const { budget, parent, material, load, groundAt, built } = options;

  let stage: PartyStage | null = null;
  let source: LoadedCharacter | null = null;
  /** Bumped when a party ends, so a load that was for the last one knows it is late. */
  let visit = 0;
  let paint: CrowdPaint | null = null;
  /** Made here rather than borrowed from the street, so it is ours to throw away. */
  let ownPaint: CrowdPaint | null = null;
  let decor: Mesh | null = null;
  let withoutFetched = 0;
  let builtRevision = -1;
  let cheerS = 0;
  let lastDone = 0;
  let lastFinished = false;
  let disposed = false;
  const dancing: Dancing[] = [];
  let seats: readonly Obstacle[] = [];

  const lamps = CITY_UNIFORMS.lamps.value;

  function lightGround(on: boolean): void {
    LAMP_REACH.forEach((x, index) => {
      const slot = lamps[lamps.length - 1 - index];
      if (slot === undefined) return;
      const mine = slot.w === 1 && slot.x === PARTY_LOT.x + x && slot.z === PARTY_LOT.z;
      if (on && slot.w === 0) {
        const y = groundAt(PARTY_LOT.x, PARTY_LOT.z) + POLE_HEIGHT_M;
        slot.set(PARTY_LOT.x + x, y, PARTY_LOT.z, 1);
      } else if (!on && mine) {
        slot.set(0, 0, 0, 0);
      }
    });
  }

  function removeDecor(): void {
    if (decor === null) return;
    budget.remove(PARTY_DECOR_ID);
    decor.geometry.dispose();
    decor = null;
  }

  /** Works out where everything goes round whatever has been built, and builds the decorations. */
  function lay(): void {
    builtRevision = built.revision;
    const at = (want: { readonly x: number; readonly z: number; readonly radiusM: number }) => ({
      x: PARTY_LOT.x + want.x,
      z: PARTY_LOT.z + want.z,
      radiusM: want.radiusM,
    });
    const things = [...POLES, ...CHAIRS, SPEAKER, ICE];
    const spots = seat(
      [
        ...things.map(at),
        ...GUESTS.map((guest) => at({ x: guest.x, z: guest.z, radiusM: GUEST_RADIUS_M })),
      ],
      built.blockers,
    );
    const standing = spots
      .slice(0, things.length)
      .map((spot): Ground => ({ x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z }));
    seats = spots.slice(things.length);
    for (const [index, one] of dancing.entries()) settle(one, seats[index]);

    const speaker = standing[POLES.length + CHAIRS.length];
    const ice = standing[POLES.length + CHAIRS.length + 1];
    if (speaker === undefined || ice === undefined) return;
    removeDecor();
    const origin = {
      x: PARTY_LOT.x,
      y: groundAt(PARTY_LOT.x, PARTY_LOT.z),
      z: PARTY_LOT.z,
    };
    const made = buildDecor({
      origin,
      poles: standing.slice(0, POLES.length),
      chairs: standing.slice(POLES.length, POLES.length + CHAIRS.length),
      speaker,
      ice,
    });
    withoutFetched = made.withoutFetched;
    decor = new Mesh(made.geometry, material);
    decor.position.set(origin.x, origin.y, origin.z);
    decor.castShadow = false;
    budget.addMergedStatic(
      PARTY_DECOR_ID,
      decor,
      'story party: lights, balloons, what was fetched',
    );
    showFetched();
  }

  function showFetched(): void {
    decor?.geometry.setDrawRange(0, stage === 'on' ? Infinity : withoutFetched);
  }

  function settle(one: Dancing, spot: Obstacle | undefined): void {
    if (spot === undefined) return;
    one.homeX = spot.x;
    one.homeZ = spot.z;
    one.groundY = groundAt(spot.x + one.asideX, spot.z + one.asideZ);
  }

  function invite(guest: Guest, from: LoadedCharacter, crowd: CrowdPaint): void {
    const root = cloneSkeleton(from.root) as Group;
    root.name = `story-guest-${guest.name}`;
    // Turned before it is tilted, so a lean is always to the guest's own side.
    root.rotation.order = 'YXZ';
    root.traverse((node) => {
      // One realtime caster among the characters is the budget, and it is the player.
      if (node instanceof Mesh) node.castShadow = false;
    });
    const dressed = dressCharacter({ root }, guest.look, NO_PICTURES, {
      crowd: true,
      paint: crowd,
    });
    dressed.setExpression('happy');
    const animator = createAnimator(root, from.clips);
    animator.hold(footwork(guest, animator.available));
    const one: Dancing = {
      guest,
      root,
      animator,
      dressed,
      dancer: createDancer(root, guest.move, guest.offBeat * 2),
      whereabouts: { id: guest.id, x: 0, y: 0, z: 0 },
      homeX: 0,
      homeZ: 0,
      asideX: 0,
      asideZ: 0,
      groundY: 0,
      yaw: Math.atan2(-guest.x, -guest.z),
      look: 0,
    };
    settle(one, seats[dancing.length]);
    root.position.set(one.homeX, one.groundY, one.homeZ);
    root.rotation.y = one.yaw;
    // Otherwise eight people breathe in at once.
    animator.update(guest.offBeat * 3 + dancing.length * 0.37, 0);
    parent.add(root);
    dancing.push(one);
    one.whereabouts.x = one.homeX;
    one.whereabouts.y = one.groundY;
    one.whereabouts.z = one.homeZ;
    reportPartyGoers(dancing.map((each) => each.whereabouts));
  }

  function open(): void {
    paint = streetPaint();
    if (paint === null) {
      ownPaint = createCrowdPaint();
      paint = ownPaint;
    }
    cheerS = 0;
    lastDone = 0;
    lastFinished = false;
    lay();
    const mine = visit;
    load()
      .then((loaded) => {
        if (disposed || mine !== visit) disposeCharacter(loaded);
        else source = loaded;
      })
      .catch((error: unknown) => {
        // The lights are up and the chapter can still be finished. A party with no guests is
        // what this used to be.
        console.warn('[grandfun] party guests failed to load:', error);
      });
  }

  function close(): void {
    visit += 1;
    stage = null;
    for (const one of dancing) {
      one.root.removeFromParent();
      one.animator.dispose();
      one.dressed.dispose();
    }
    dancing.length = 0;
    reportPartyGoers([]);
    seats = [];
    if (source !== null) disposeCharacter(source);
    source = null;
    ownPaint?.dispose();
    ownPaint = null;
    paint = null;
    removeDecor();
    lightGround(false);
  }

  /** Eases a guest off anybody standing in them, and back again once they have gone. */
  function stepAside(
    one: Dancing,
    deltaS: number,
    player: Obstacle,
    playerClearM: number,
    car: Obstacle,
  ): void {
    let x = one.homeX;
    let z = one.homeZ;
    for (let turn = 0; turn < 2; turn += 1) {
      const from = turn === 0 ? car : player;
      const clear = turn === 0 ? CAR_CLEAR_M : playerClearM;
      const dx = x - from.x;
      const dz = z - from.z;
      const apart = Math.hypot(dx, dz);
      if (apart >= clear) continue;
      // Dead centre has no way out of its own, so they go the way they were not looking.
      const awayX = apart > 0.01 ? dx / apart : -Math.sin(one.yaw);
      const awayZ = apart > 0.01 ? dz / apart : -Math.cos(one.yaw);
      x = from.x + awayX * clear;
      z = from.z + awayZ * clear;
    }
    const share = 1 - Math.exp(-STEP_ASIDE_RATE * deltaS);
    const movedX = (x - one.homeX - one.asideX) * share;
    const movedZ = (z - one.homeZ - one.asideZ) * share;
    if (Math.abs(movedX) + Math.abs(movedZ) < 1e-4) return;
    one.asideX += movedX;
    one.asideZ += movedZ;
    one.groundY = groundAt(one.homeX + one.asideX, one.homeZ + one.asideZ);
  }

  function dance(
    one: Dancing,
    deltaS: number,
    player: Obstacle,
    playerClearM: number,
    car: Obstacle,
    camera: Camera,
  ): void {
    stepAside(one, deltaS, player, playerClearM, car);
    const { root, dancer } = one;
    const x = one.homeX + one.asideX;
    const z = one.homeZ + one.asideZ;
    const near = Math.hypot(player.x - x, player.z - z) < NOTICE_WITHIN_M;
    // Company first; with nobody about they dance to the middle of the lot.
    const towards = near
      ? Math.atan2(player.x - x, player.z - z)
      : Math.atan2(PARTY_LOT.x - x, PARTY_LOT.z - z);
    const share = 1 - Math.exp(-TURN_RATE * deltaS);
    const off = turnTowards(one.yaw, towards, 1) - one.yaw;
    if (Math.abs(off) > 0.5) one.yaw = turnTowards(one.yaw, towards, share);

    const cheer = MathUtils.smoothstep(Math.min(cheerS, CHEER_S - cheerS), 0, 0.25);
    dancer.advance(deltaS, cheer);
    const { pose } = dancer;
    root.position.set(x, one.groundY + pose.hopM, z);
    one.whereabouts.x = x;
    one.whereabouts.y = one.groundY;
    one.whereabouts.z = z;
    root.rotation.set(0, one.yaw + pose.twist, 0);
    root.visible =
      Math.hypot(camera.position.x - x, camera.position.z - z) > CAMERA_CLEAR_M ||
      camera.position.y > one.groundY + 2.2;

    one.animator.update(deltaS, 0);
    dancer.apply();
    const glance = near ? turnTowards(root.rotation.y, towards, 1) - root.rotation.y : 0;
    one.look += (MathUtils.clamp(glance, -MAX_LOOK_RAD, MAX_LOOK_RAD) - one.look) * share;
    one.dressed.update(deltaS, one.look);
  }

  return {
    get stage() {
      return stage;
    },
    get guests() {
      return dancing.length;
    },

    update(deltaS, view, player, driving, car, camera) {
      const away = Math.hypot(player.x - PARTY_LOT.x, player.z - PARTY_LOT.z);
      const next = partyStage(view, stage, away);
      if (next === null) {
        if (stage !== null) close();
        return;
      }
      if (stage === null) {
        stage = next;
        open();
      } else if (next !== stage) {
        stage = next;
        showFetched();
        cheerS = CHEER_S;
      }
      if (built.revision !== builtRevision) lay();
      lightGround(true);

      const guest = GUESTS[dancing.length];
      if (guest !== undefined && source !== null && paint !== null) invite(guest, source, paint);

      // They cheer at every jump, and at the end.
      const done = view?.progress?.done ?? 0;
      const finished = view?.finished ?? false;
      if (done > lastDone || (finished && !lastFinished)) cheerS = Math.max(cheerS, CHEER_S * 0.9);
      lastDone = done;
      lastFinished = finished;
      cheerS = Math.max(0, cheerS - deltaS);

      if (away > ANIMATE_WITHIN_M) return;
      const clear = driving ? CAR_CLEAR_M : PLAYER_CLEAR_M;
      for (const one of dancing) dance(one, deltaS, player, clear, car, camera);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      close();
    },
  };
}

function disposeCharacter(loaded: LoadedCharacter): void {
  loaded.root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const { material } = node;
    for (const one of Array.isArray(material) ? material : [material]) one.dispose();
  });
}
