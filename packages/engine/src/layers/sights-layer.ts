/**
 * The famous places that can be walked into, and what goes on round them.
 *
 * Only the nearest one is ever in memory. Its code is fetched when the player comes near, its
 * picture is painted and its yard and halls are put up a few milliseconds at a time, and all of
 * it goes again when he has left. This file knows nothing about any of them: they are in
 * `sights/`, and `sights/scene.ts` says what one is made of.
 */

import { Color, type HemisphereLight, type Light } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { isIslandAhead } from '../freeway/over-bay.js';
import { createDoorFade } from '../places/door-fade.js';
import { fromDoor } from '../places/doors.js';
import { freeSpot } from '../places/free-spot.js';
import { placeStandIns } from '../places/stand-ins.js';
import { CITY_UNIFORMS, setTowerClocks } from '../render/city-shader.js';
import type { FarShore } from '../northshore/afar.js';
import { NORTH_SITES } from '../northshore/sites-plan.js';
import type { Room, WorldFrame, WorldHost, WorldLayer, WorldPose } from '../runtime/world-layer.js';
import { bayBridge, type BayBridge } from '../sights/bay-bridge.js';
import { createPicture, PICTURE_PX, type Picture } from '../sights/picture.js';
import type { Building, Hall, Sight, SightScene, Spot, Step, Way, Yard } from '../sights/scene.js';
import { SIGHT_SITES, type SightSite } from '../sights/sites.js';
import { hangDoors, type StreetDoors } from '../sights/street-doors.js';
import { yerbaBuena, type Island } from '../sights/yerba-buena.js';
import type { Blocker } from '../world/blockers.js';

/** Of every frame, for putting things up. */
const BUILD_MS = 1.6;
/** Halls are built from this far from the door, twelve seconds at a run. */
const HALLS_M = 75;
const FORGOTTEN = 1.25;
/** How much nearer, as a share of its reach, another place has to be to take over. */
const HANDOVER = 0.16;
/** From this far off the northern shore can be made out, and its stand-ins are fetched. */
const SHORE_SEEN_M = 2600;
const DOOR_REACH_M = 1.7;
const DOORWAY_HALF_M = 1;
const THROUGH_OUT_M = 1.15;
const THROUGH_IN_M = 0.62;
const EXIT_REACH_M = 1.5;
const FACING_RAD = 0.9;
const WALKING_MPS = 0.5;
/** Away from the floor by more than this and the player has been moved by somebody else. */
const LOST_M = 8;
const STAND_M = 1.35;

interface Live {
  readonly site: SightSite;
  readonly sight: Sight;
  readonly picture: Picture;
  readonly halls: Map<string, { readonly hall: Hall; readonly night: boolean }>;
  /** What is being put up now. */
  job: Building<void> | null;
  isPainted: boolean;
  yard: Yard | null;
  isYardByNight: boolean;
  doors: StreetDoors | null;
}

interface Inside {
  readonly name: string;
  hall: Hall;
  night: boolean;
}

const shareOf = (one: SightSite, x: number, z: number): number =>
  Math.hypot(one.x - x, one.z - z) / one.nearM;

/** Of all the places in reach, the one that is nearest for its size. */
export function siteAt(x: number, z: number): SightSite | undefined {
  let best: SightSite | undefined;
  for (const one of SIGHT_SITES) {
    const share = shareOf(one, x, z);
    if (share < 1 && (best === undefined || share < shareOf(best, x, z))) best = one;
  }
  return best;
}

const turned = (rad: number): number => Math.atan2(Math.sin(rad), Math.cos(rad));

export function createSightsLayer(host: WorldHost): WorldLayer {
  const { scene, budget } = host;
  const fade = createDoorFade(host.container);
  const material = host.materials.get('sights');
  // With a picture from the start, or its shader would be another one once there is.
  const blank = createPicture(4);
  if ('map' in material) material.map = blank.texture;
  const warm = new Color(1, 0.985, 0.96);

  let live: Live | null = null;
  let coming: SightSite | null = null;
  let inside: Inside | null = null;
  let offer: Spot | null = null;
  /** Where the player last had the floor of a hall under him. */
  const footing = { x: 0, z: 0 };
  let isMeasuring = false;
  /** A new yard is measured on the bare ground, not on the floors of the one it replaces. */
  let isYardIgnored = false;
  let isWalking = false;
  let frameNow: WorldFrame | null = null;
  let streetBefore: number | null = null;
  let farBefore: number | null = null;
  let farNow = 0;
  let isDisposed = false;
  let checkS = 0;
  let clockMinute = -1;
  let now: Step | null = null;
  let bridge: BayBridge | null = null;
  const bridgeWork = bayBridge(host);
  let island: Island | null = null;
  let islandWork: Building<Island> | null = null;
  let shore: FarShore | null = null;
  let shoreWork: Building<FarShore> | null = null;
  let isShoreAsked = false;

  const isNight = (): boolean => CITY_UNIFORMS.night.value > 0.5;
  const lightOf = (name: string): Light | undefined =>
    scene.getObjectByName(name) as Light | undefined;

  // -- Putting up and taking down ----------------------------------------------------------------

  function show(one: SightScene, note: string): void {
    for (const mesh of one.meshes) budget.addMergedStatic(mesh.name, mesh, note);
    host.stage('sights', one.people ?? []);
  }
  function hide(one: SightScene): void {
    one.leave?.();
    for (const mesh of one.meshes) budget.remove(mesh.name);
  }
  const scrap = (one: SightScene): void => {
    for (const mesh of one.meshes) mesh.geometry.dispose();
  };

  function* putUp(at: Live): Building<void> {
    if (!at.isPainted) {
      yield* at.sight.paint();
      at.isPainted = true;
      if ('map' in material) material.map = at.picture.texture;
      yield;
    }
    if (at.yard === null && at.sight.yard !== undefined) {
      at.isYardByNight = isNight();
      const yard = yield* at.sight.yard(at.isYardByNight);
      at.yard = yard;
      if (inside === null) show(yard, `round ${at.site.id}`);
      else for (const mesh of yard.meshes) budget.addMergedStatic(mesh.name, mesh, at.site.id);
    }
  }

  const isYardInUse = (yard: Yard): boolean =>
    yard.inSeat === true || yard.isSteering === true || yard.busy === true;

  /** The lamps come on, and go out, for whoever stands there while it happens too. */
  function* changeYard(at: Live, before: Yard, build: NonNullable<Sight['yard']>): Building<void> {
    const night = isNight();
    const work = build(night);
    const next = (): IteratorResult<void, Yard> => {
      isYardIgnored = true;
      try {
        return work.next();
      } finally {
        isYardIgnored = false;
      }
    };
    let piece = next();
    while (piece.done !== true) {
      yield;
      piece = next();
    }
    const yard = piece.value;
    // Nobody has the thing he sits on taken away: there is another try once he is up.
    if (isYardInUse(before)) {
      scrap(yard);
      return;
    }
    hide(before);
    scrap(before);
    at.yard = yard;
    at.isYardByNight = night;
    if (inside === null) show(yard, `round ${at.site.id}`);
    else for (const mesh of yard.meshes) budget.addMergedStatic(mesh.name, mesh, at.site.id);
  }

  function* putUpHall(at: Live, name: string): Building<void> {
    const build = at.sight.halls[name];
    if (build === undefined) return;
    const night = isNight();
    const hall = yield* build(night);
    const before = at.halls.get(name);
    at.halls.set(name, { hall, night });
    if (inside?.name === name) {
      hide(inside.hall);
      inside.hall = hall;
      inside.night = night;
      show(hall, `inside ${at.site.id}`);
    }
    if (before !== undefined) scrap(before.hall);
  }

  /** The next thing worth building, if there is one. */
  function nextJob(at: Live, frame: WorldFrame): Building<void> | null {
    if (!at.isPainted || (at.yard === null && at.sight.yard !== undefined)) return putUp(at);
    const { yard, sight } = at;
    if (
      sight.isLitByNight === true &&
      sight.yard !== undefined &&
      yard !== null &&
      at.isYardByNight !== isNight() &&
      !isYardInUse(yard)
    )
      return changeYard(at, yard, sight.yard);
    const { x, z } = frame.player;
    const isNear =
      inside !== null ||
      at.sight.doors.some((door) => Math.hypot(door.x - x, door.z - z) < HALLS_M);
    if (!isNear || inside?.hall.busy === true) return null;
    for (const name of Object.keys(at.sight.halls)) {
      if (at.halls.get(name)?.night !== isNight()) return putUpHall(at, name);
    }
    return null;
  }

  function build(at: Live, frame: WorldFrame): void {
    at.job ??= nextJob(at, frame);
    if (at.job === null) return;
    const until = performance.now() + BUILD_MS;
    do {
      if (at.job.next().done === true) {
        at.job = null;
        return;
      }
    } while (performance.now() < until);
  }

  /** One piece of the bridge a frame, before anybody is near enough to anything else. */
  function raiseBridge(): void {
    const piece = bridgeWork.next();
    if (piece.done !== true) return;
    bridge = piece.value;
    budget.addMergedStatic(bridge.mesh.name, bridge.mesh, 'the bridge across the bay');
  }

  /** The same for the island at its far end, once somebody is on the way there. */
  function raiseIsland(x: number, z: number): void {
    if (islandWork === null && !isIslandAhead(x, z)) return;
    islandWork ??= yerbaBuena(host);
    const piece = islandWork.next();
    if (piece.done !== true) return;
    island = piece.value;
    budget.addMergedStatic(island.mesh.name, island.mesh, 'the island at the end of the bridge');
  }

  /** What stands on the northern shore for those who are not near it, fetched once it can be seen. */
  function raiseShore(x: number, z: number): void {
    if (!isShoreAsked) {
      const isSeen = Object.values(NORTH_SITES).some(
        (one) => Math.hypot(one.x - x, one.z - z) < SHORE_SEEN_M,
      );
      if (!isSeen) return;
      isShoreAsked = true;
      void import('../northshore/afar.js')
        .then(({ farShore }) => {
          if (!isDisposed) shoreWork = farShore(host);
        })
        .catch((error: unknown) => {
          console.warn('[upstart] the northern shore could not be fetched:', error);
        });
      return;
    }
    const piece = shoreWork?.next();
    if (piece?.done !== true) return;
    shoreWork = null;
    shore = piece.value;
    for (const mesh of shore.meshes) budget.addMergedStatic(mesh.name, mesh, 'the northern shore');
  }

  function fetchSight(site: SightSite): void {
    coming = site;
    const picture = createPicture(site.isFine === true ? PICTURE_PX * 2 : PICTURE_PX);
    void site
      .load()
      .then((make) => {
        if (isDisposed || coming !== site) {
          picture.dispose();
          return;
        }
        coming = null;
        const sight = make({
          host,
          picture,
          go,
          isReady: (name) => live?.halls.has(name) ?? false,
        });
        live = {
          site,
          sight,
          picture,
          halls: new Map(),
          job: null,
          isPainted: false,
          yard: null,
          isYardByNight: false,
          doors: null,
        };
      })
      .catch((error: unknown) => {
        // Not fetched: the building is still there to look at, and the next visit asks again.
        coming = null;
        picture.dispose();
        console.warn('[upstart] a sight could not be fetched:', error);
      });
  }

  function forget(): void {
    if (live === null) return;
    leaveHall();
    if (live.yard !== null) {
      hide(live.yard);
      scrap(live.yard);
    }
    host.stage('sights', []);
    for (const { hall } of live.halls.values()) scrap(hall);
    live.doors?.dispose();
    if ('map' in material) material.map = blank.texture;
    live.picture.dispose();
    live = null;
    offer = null;
  }

  function lookRound(frame: WorldFrame): void {
    const { x, z } = frame.player;
    const isCity = frame.world === 'city';
    if (live !== null) {
      const away = Math.hypot(live.site.x - x, live.site.z - z);
      const next = isCity ? siteAt(x, z) : undefined;
      // Two places can be in reach at once, along the water. The nearer one has it, but not on
      // the first step over the middle, or somebody who stands there would see them take turns.
      const isBetter =
        next !== undefined &&
        next !== live.site &&
        shareOf(next, x, z) < away / live.site.nearM - HANDOVER;
      if (inside === null && (!isCity || isBetter || away > live.site.nearM * FORGOTTEN)) forget();
      return;
    }
    if (!isCity || coming !== null) return;
    const site = siteAt(x, z);
    if (site !== undefined) fetchSight(site);
  }

  // -- In and out --------------------------------------------------------------------------------

  /** Takes the hall away without moving anybody. */
  function leaveHall(): void {
    if (inside === null) return;
    hide(inside.hall);
    inside = null;
    host.stage('sights', live?.yard?.people ?? []);
  }

  function go(way: Way): void {
    isWalking = false;
    fade.run(() => {
      arrive(way);
    });
  }

  function arrive(way: Way, to: WorldPose = way.to): void {
    const frame = frameNow;
    if (live === null || frame === null) return;
    if (!frame.player.alive || frame.player.mode !== 'onFoot') return;
    const built = way.hall === null ? null : live.halls.get(way.hall);
    if (built === undefined) return;
    leaveHall();
    if (built !== null && way.hall !== null) {
      inside = { name: way.hall, hall: built.hall, night: built.night };
      show(built.hall, `inside ${live.site.id}`);
    }
    footing.x = to.x;
    footing.z = to.z;
    host.movePlayer(to, way.y);
  }

  /** What was ahead stays ahead, for somebody who walks through a door. */
  function through(frame: WorldFrame, turnRad: number): { headingRad: number; lookRad: number } {
    const look = Math.atan2(frame.forwardX, frame.forwardZ);
    return {
      headingRad: turned(frame.player.headingRad + turnRad),
      lookRad: turned(look + turnRad),
    };
  }

  function useDoor(index: number, isOut: boolean, onFoot: boolean): void {
    const door = live?.sight.doors[index];
    if (door === undefined) return;
    if (!host.mixer.cue('shopBell')) host.mixer.doorChime();
    isWalking = onFoot;
    fade.run(() => {
      const frame = frameNow;
      if (frame === null) return;
      if (!isOut) {
        const { to } = door.way;
        const turn = to.headingRad - door.headingRad - Math.PI;
        arrive(door.way, onFoot ? { ...to, ...through(frame, turn) } : to);
        return;
      }
      const exit = inside?.hall.exits.find((one) => one.door === index);
      const turn = door.headingRad - (exit?.headingRad ?? door.headingRad);
      const facing = onFoot
        ? through(frame, turn)
        : { headingRad: door.headingRad, lookRad: door.headingRad };
      arrive({
        hall: null,
        to: { ...freeSpot(door, 0, frame.car, host, collectStreet), ...facing },
        ...(door.groundY === undefined ? {} : { y: door.groundY }),
      });
    });
  }

  function collectStreet(x: number, z: number, radiusM: number, out: Blocker[]): void {
    live?.doors?.collectBlockers(x, z, radiusM, out);
    live?.yard?.collectBlockers?.(x, z, radiusM, out);
  }

  function findOffer(at: Live, step: Step): Spot | null {
    if (!step.onFoot || fade.busy) return null;
    const hall = inside?.hall;
    if (hall !== undefined) {
      if (hall.busy === true) return hall.offer?.(step) ?? null;
      const exit = hall.exits.find(
        (one) => Math.hypot(one.x - step.x, one.z - step.z) < EXIT_REACH_M,
      );
      if (exit === undefined) return hall.offer?.(step) ?? null;
      return {
        prompt: 'to go outside',
        run: () => {
          useDoor(exit.door, true, false);
        },
      };
    }
    const index = at.sight.doors.findIndex((door) => {
      const { along, out } = fromDoor(door, step.x, step.z);
      return Math.hypot(along, out - STAND_M) < DOOR_REACH_M && at.halls.has(door.way.hall ?? '');
    });
    const door = at.sight.doors[index];
    if (door !== undefined && at.doors !== null) {
      return {
        prompt: `to enter ${door.name}`,
        run: () => {
          useDoor(index, false, false);
        },
      };
    }
    return at.yard?.offer?.(step) ?? null;
  }

  function walkThrough(at: Live, step: Step): void {
    if (!step.onFoot || step.held || fade.busy || step.speedMps < WALKING_MPS) return;
    if (inside !== null) {
      if (inside.hall.busy === true) return;
      for (const exit of inside.hall.exits) {
        const { along, out } = fromDoor(
          { ...exit, headingRad: exit.headingRad + Math.PI },
          step.x,
          step.z,
        );
        const faces = Math.abs(turned(step.headingRad - exit.headingRad)) < FACING_RAD;
        if (out < THROUGH_IN_M && Math.abs(along) < DOORWAY_HALF_M && faces) {
          useDoor(exit.door, true, true);
          return;
        }
      }
      return;
    }
    at.sight.doors.forEach((door, index) => {
      if (fade.busy || !at.halls.has(door.way.hall ?? '') || at.doors?.isOpen(index) !== true)
        return;
      const { along, out } = fromDoor(door, step.x, step.z);
      const faces = Math.abs(turned(step.headingRad - door.headingRad - Math.PI)) < FACING_RAD;
      if (out < THROUGH_OUT_M && out > -1.6 && Math.abs(along) < DOORWAY_HALF_M && faces) {
        useDoor(index, false, true);
      }
    });
  }

  function isLost(hall: Hall, frame: WorldFrame): boolean {
    const { x, y, z } = frame.player;
    if (frame.world !== 'city') return true;
    const floor = hall.room.floorAt(x, z);
    // A room under the sky has no floor beyond its walls: put down out there is as far from it.
    if (floor === null) return Math.hypot(x - footing.x, z - footing.z) > LOST_M;
    footing.x = x;
    footing.z = z;
    return Math.abs(floor - y) > LOST_M;
  }

  // -- Light -------------------------------------------------------------------------------------

  /** In a hall the light is in the walls already, and the lamps of the sky only show it. */
  function lightHall(frame: WorldFrame): void {
    const street = lightOf('street-light');
    const light = inside?.hall.light ?? null;
    if (light === null) {
      if (streetBefore !== null && street !== undefined) street.intensity = streetBefore;
      streetBefore = null;
    } else {
      const sun = lightOf('sun');
      const sky = lightOf('sky-fill') as HemisphereLight | undefined;
      if (sky !== undefined) {
        sky.intensity = light.sky;
        sky.color.copy(warm);
        sky.groundColor.setRGB(0.8, 0.74, 0.68);
      }
      if (sun !== undefined) {
        sun.intensity = light.sun;
        sun.color.copy(warm);
      }
      if (street !== undefined) {
        streetBefore ??= street.intensity;
        street.intensity = 0;
      }
    }
    const { camera } = frame;
    if (
      farBefore !== null &&
      camera.far === farNow &&
      (light === null || inside?.hall.farM !== farNow)
    ) {
      camera.far = farBefore;
      camera.updateProjectionMatrix();
    }
    if (light === null || inside === null) {
      farBefore = null;
      return;
    }
    if (!frame.detached && camera.far !== inside.hall.farM) {
      farBefore = camera.far;
      farNow = inside.hall.farM;
      camera.far = farNow;
      camera.updateProjectionMatrix();
    }
  }

  const levelOf = (light: Light | undefined): number =>
    light === undefined
      ? 0
      : (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);

  function boostNow(): number {
    const level =
      levelOf(lightOf('sky-fill')) +
      levelOf(lightOf('street-light')) +
      levelOf(lightOf('sun')) * 0.35;
    return Math.min(6, Math.max(1, 0.95 / Math.max(0.05, level)));
  }

  function rewrite(frame: WorldFrame): Step {
    const { player } = frame;
    const next: Step = {
      deltaS: frame.held ? 0 : Math.min(frame.deltaS, 0.1),
      elapsedS: frame.elapsedS,
      held: frame.held,
      x: player.x,
      y: player.y,
      z: player.z,
      headingRad: player.headingRad,
      speedMps: player.speedMps,
      onFoot: player.mode === 'onFoot' && player.alive && !player.flying,
      steerX: frame.steerX ?? 0,
      steerZ: frame.steerZ ?? 0,
      night: isNight(),
      boost: now?.boost ?? 1,
      skyMs: host.skyMs?.() ?? 0,
      camera: frame.camera,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  return {
    id: 'sights',
    standIns: () => [
      ...placeStandIns([material, host.materials.get('mirror')]),
      // The people at the wharf stand in the sun, and the sea lions lie in it.
      ...placeStandIns([material, host.materials.get('people')], true),
    ],
    update(frame): void {
      frameNow = frame;
      const isMoved = fade.step(frame.held ? 0 : frame.deltaS);
      const step = rewrite(frame);
      if (inside !== null && !isMoved && isLost(inside.hall, frame)) leaveHall();
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = 0.25;
        lookRound(frame);
        const minute = Math.floor(step.skyMs / 60_000);
        if (minute !== clockMinute) {
          clockMinute = minute;
          setTowerClocks(minutesOfDay(step.skyMs));
        }
        if (inside === null) step.boost = boostNow();
        if (live?.isPainted === true && live.doors?.night !== step.night) {
          live.doors?.dispose();
          live.doors = hangDoors(host, live.site.id, live.sight.doors, step.night);
        }
      }
      if (bridge === null) raiseBridge();
      else if (inside === null || inside.hall.light === null) {
        bridge.step(step.x, step.z, step.boost);
      } else bridge.mesh.visible = false;
      if (island === null) raiseIsland(step.x, step.z);
      else if (inside === null || inside.hall.light === null) {
        island.step(step.x, step.z, step.boost);
      } else island.mesh.visible = false;
      const isOutside = inside === null || inside.hall.light === null;
      if (shore === null) raiseShore(step.x, step.z);
      else if (isOutside) {
        const standing = live !== null && live.yard !== null ? live.site.id : null;
        shore.step(step.x, step.z, standing, step.night, step.boost);
      } else for (const mesh of shore.meshes) mesh.visible = false;
      const at = live;
      if (at !== null) {
        build(at, frame);
        if (inside === null || inside.hall.light === null) {
          at.doors?.step(step);
          at.yard?.step?.(step);
        }
        // On the frame of a move the frame still says where the player was.
        if (!isMoved) {
          inside?.hall.step?.(step);
          walkThrough(at, step);
        }
      }
      lightHall(frame);
      offer = at === null || isMoved ? null : findOffer(at, step);
    },
    prompt: () => offer?.prompt ?? null,
    interact(): boolean {
      if (offer === null) return false;
      const taken = offer;
      offer = null;
      taken.run();
      return true;
    },
    hear({ x, z, isBell }): void {
      if (inside === null && !isBell) live?.yard?.hear?.(x, z);
    },
    landAt(x, z): number | null {
      // A yard measures the city under it with `host.groundAt`, which comes back here.
      if (live === null || isMeasuring) return null;
      isMeasuring = true;
      try {
        const laid = live.doors?.landAt(x, z) ?? null;
        return laid ?? (isYardIgnored ? null : (live.yard?.landAt?.(x, z) ?? null));
      } finally {
        isMeasuring = false;
      }
    },
    surfaceAt: (x, z) => live?.yard?.surfaceAt?.(x, z) ?? null,
    collectBlockers(x, z, radiusM, out): void {
      if (inside === null) collectStreet(x, z, radiusM, out);
    },
    get room(): Room | null {
      return inside?.hall.room ?? null;
    },
    get inSeat(): boolean {
      return (inside?.hall ?? live?.yard)?.inSeat === true;
    },
    get isSteering(): boolean {
      return (inside?.hall ?? live?.yard)?.isSteering === true;
    },
    get busy(): boolean {
      return (inside?.hall ?? live?.yard)?.busy === true || (fade.busy && !isWalking);
    },
    vacate(): void {
      fade.forget();
      live?.yard?.leave?.();
      leaveHall();
      if (frameNow !== null) lightHall(frameNow);
      offer = null;
    },
    dispose(): void {
      isDisposed = true;
      forget();
      if (bridge !== null) {
        budget.remove(bridge.mesh.name);
        bridge.dispose();
      }
      if (island !== null) {
        budget.remove(island.mesh.name);
        island.dispose();
      }
      if (shore !== null) {
        for (const mesh of shore.meshes) budget.remove(mesh.name);
        shore.dispose();
      }
      if (frameNow !== null) lightHall(frameNow);
      blank.dispose();
      fade.dispose();
    },
  };
}
