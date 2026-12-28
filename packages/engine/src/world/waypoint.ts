/**
 * Where the player is going, and everything that shows the way there.
 *
 * A place picked on the map, or on the phone, has a teal beam over it, a sign on the picture that
 * no house can hide, a sign on the compass at the top of the screen, a way along the real streets
 * on the map, and the first of it in chalk on the ground. The same is done for what somebody else
 * points at, the next step of a career or of the story, which have a light of their own.
 *
 * It goes when they get there, with a stamp.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import { createCompassStrip, type CompassMark } from '../hud/compass-strip.js';
import { createTargetMarker, type MarkerTarget } from '../hud/target-marker.js';
import type { SceneBudget } from '../render/scene-budget.js';
import type { StreetMap } from '../traffic/streets.js';
import type { IconName } from '../ui/icons.js';
import { GOAL_COLOUR, PIN_COLOURS } from '../ui/map-look.js';
import { pinIcon, type MapPin } from '../ui/map-pins.js';
import { INK } from '../ui/paper.js';
import { createBeacon } from './beacon.js';
import { createOnTrack, offCentre } from './compass.js';
import { pointOn } from './route.js';
import { createWayFinder, type Wayfarer } from './way-finder.js';
import { createWayTrail } from './way-trail.js';

/** This near, he can see the door for himself. A park or a tower says for itself how near. */
const ARRIVED_M = 7;
/** And this near to where the game sent them when it says that is done, they were there. */
const STEP_DONE_M = 16;
/** Where the game sends them may move this far in a frame and be the same place, walking off. */
const SAME_M = 20;
const TEAL = [0.15, 0.85, 0.78] as const;
/** Whether a house is in front of it is looked at this often, at so many points of the line. */
const LOOK_EVERY_S = 0.2;
const LOOKS = 28;
/** The line on the map is cut off behind the player in steps of this. */
const MAP_STEP_M = 8;
/** From here on the next corner is the one coming up now. */
const SOON_M = 45;

/** Somewhere the player is sent by the game and not by himself. */
export interface SentTo {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly icon?: IconName;
  /** The player has just asked for it, so it goes before what they had asked for earlier. */
  readonly isAsked?: boolean;
}

export interface WaypointFrame extends Wayfarer {
  readonly deltaS: number;
  /** The pins of the world the player is in. A waypoint in the other one is forgotten. */
  readonly pins: readonly MapPin[];
  /** Terrain or roof. */
  readonly groundY: (x: number, z: number) => number;
  /** The street as it is drawn, for what lies on it. */
  readonly streetY: (x: number, z: number) => number;
  readonly camera: PerspectiveCamera;
  /** Where the story is pointing. It has its own light, whatever the compass shows. */
  readonly story: SentTo | null;
  /** Where to point while the player has picked nothing: the career's next step. */
  readonly otherwise: SentTo | null;
  /** What else the compass should show, whether or not there is somewhere to go. */
  readonly marks: readonly CompassMark[];
  /** Under a roof or behind a menu. */
  readonly quiet: boolean;
  /** The map is open. The way is kept up to date for it, and nothing is drawn round its edges. */
  readonly isCovered: boolean;
}

export type WaypointCue = 'set' | 'clear' | 'onTrack' | 'arrived';

export interface WaypointOptions {
  readonly budget: SceneBudget;
  readonly container: HTMLElement;
  /** The streets of the world the player is in, `null` until they are there. */
  readonly streets: () => StreetMap | null;
  readonly onCue: (cue: WaypointCue) => void;
}

export interface Waypoint {
  readonly at: MapPin | null;
  /** The way still to go, `x, z, x, z`, for the map. A new list when it is another one. */
  readonly route: ArrayLike<number> | null;
  /** Goes to a pin, or stops going there if it is already the one. */
  toggle(pin: MapPin): void;
  /** Nowhere to go to any more: the player is there, or in another world. */
  clear(): void;
  update(frame: WaypointFrame): void;
  dispose(): void;
}

/** `120 m`, `1.4 km`: whole tens, because a flicker of digits is not information. */
export function formatAway(metres: number): string {
  if (metres >= 995) return `${(metres / 1000).toFixed(1)} km`;
  return `${String(Math.max(10, Math.round(metres / 10) * 10))} m`;
}

type Goal = SentTo & {
  readonly id: string;
  readonly icon: IconName;
  readonly colour: string;
  readonly ink?: string;
  /** Who sends them. Of their own choice nothing else on the screen says how far it is. */
  readonly by: 'self' | 'story' | 'game';
};

const looking = new Vector3();

export function createWaypoint({ budget, container, streets, onCue }: WaypointOptions): Waypoint {
  const beam = createBeacon(budget, { id: 'waypoint-beacon', colour: TEAL });
  const trail = createWayTrail(budget);
  const marker = createTargetMarker(container);
  const strip = createCompassStrip(container);
  const finder = createWayFinder(streets);
  const onTrack = createOnTrack();
  let at: MapPin | null = null;
  let last: Goal | null = null;
  let isHidden = false;
  let lookInS = 0;
  let route: number[] | null = null;
  let routeKey: unknown = null;
  let routeFrom = 0;

  const ownGoal = (pin: MapPin): Goal => ({
    id: pin.id,
    name: pin.name,
    x: pin.x,
    z: pin.z,
    icon: pinIcon(pin),
    colour: PIN_COLOURS[pin.kind],
    by: 'self',
  });
  /** The same one for as long as it is the same place: this is asked every frame. */
  let lent: Goal | null = null;
  let steps = 0;
  function sentGoal({ name, x, z, icon = 'flag' }: SentTo, by: 'story' | 'game'): Goal {
    const isSame = lent?.name === name && lent.icon === icon && lent.by === by;
    if (lent !== null && isSame && lent.x === x && lent.z === z) return lent;
    // By where it is as well as by name: the steps of a story are all called the same.
    if (lent === null || !isSame || Math.hypot(lent.x - x, lent.z - z) >= SAME_M) steps += 1;
    lent = { id: `sent:${String(steps)}`, name, x, z, icon, colour: GOAL_COLOUR, ink: INK, by };
    return lent;
  }
  let own: { readonly pin: MapPin; readonly goal: Goal } | null = null;
  function goalOf({ story, otherwise }: WaypointFrame): Goal | null {
    // What they picked themselves is what they look for up there. The story's light still burns.
    if (at !== null) {
      if (own?.pin !== at) own = { pin: at, goal: ownGoal(at) };
      return own.goal;
    }
    if (story !== null) return sentGoal(story, 'story');
    return otherwise === null ? null : sentGoal(otherwise, 'game');
  }

  let asked: SentTo | null = null;
  /** Asked for on the phone after a place was picked on the map: the last one asked for counts. */
  function heed({ otherwise }: WaypointFrame): void {
    const now = otherwise?.isAsked === true ? otherwise : null;
    if (now !== null && now !== asked) at = null;
    asked = now;
  }

  /** Whether whoever sent them to `last` has nothing more for them there, and they are there. */
  function isStepDone({ story, otherwise, x, z, quiet, isCovered }: WaypointFrame): boolean {
    if (last === null || last.by === 'self' || quiet || isCovered) return false;
    if (Math.hypot(last.x - x, last.z - z) >= STEP_DONE_M) return false;
    const now = last.by === 'story' ? story : otherwise;
    // Another place asked for at the door of the first is a change of mind.
    if (now?.isAsked === true) return false;
    return now === null || Math.hypot(now.x - last.x, now.z - last.z) >= SAME_M;
  }

  /** Whether a roof or a hill is in the way. A tree or a car is not worth the asking. */
  function isBehind(camera: PerspectiveCamera, to: MarkerTarget, frame: WaypointFrame): boolean {
    const { x, y, z } = camera.position;
    for (let i = 1; i < LOOKS; i += 1) {
      const t = i / LOOKS;
      const [px, pz] = [x + (to.x - x) * t, z + (to.z - z) * t];
      // The wall the door is in is not in front of the door.
      if (Math.hypot(to.x - px, to.z - pz) < 12) return false;
      if (frame.groundY(px, pz) > y + (to.y + 3 - y) * t) return true;
    }
    return false;
  }

  function drawRoute(): void {
    const { way, atM } = finder;
    if (way === null) {
      route = null;
      routeKey = null;
      return;
    }
    if (routeKey === way && Math.abs(atM - routeFrom) < MAP_STEP_M) return;
    routeKey = way;
    routeFrom = atM;
    // From beside them, and not from the next corner, which may be a block away.
    const here = pointOn(way, atM);
    const left: number[] = here === null ? [] : [here.x, here.z];
    way.alongM.forEach((m, point) => {
      if (m > atM) left.push(way.xz[point * 2]!, way.xz[point * 2 + 1]!);
    });
    route = left;
  }

  function stop(camera: PerspectiveCamera, frame: WaypointFrame): void {
    finder.forget();
    onTrack.reset();
    last = null;
    route = null;
    routeKey = null;
    beam.update(null, 0, camera);
    marker.update(null, camera, false);
    trail.update({ ...frame, way: null, atM: 0, leftM: 0, groundAt: frame.streetY });
  }

  /** Takes note of where a friend has got to, and of being there. */
  function arrive({ pins, x, z, quiet, isCovered }: WaypointFrame): void {
    if (at === null) return;
    const { id } = at;
    const now = pins.find((pin) => pin.id === id);
    // A friend walks on while somebody is on the way to them.
    if (now?.kind === 'friend') at = now;
    const nearM = at.nearM ?? ARRIVED_M;
    const isThere = [at, at.stand ?? at].some(
      (there) => Math.hypot(there.x - x, there.z - z) < nearM,
    );
    if (isThere) {
      // Behind a menu nobody would see it, and somebody whose door it was is already inside.
      if (!quiet && !isCovered) strip.arrive(ownGoal(at));
      onCue('arrived');
      at = null;
    } else if (at.kind !== 'spot' && now === undefined) {
      // A bare spot is on nobody's list. It is there for as long as somebody wants to go to it.
      at = null;
    }
  }

  return {
    get at(): MapPin | null {
      return at;
    },
    get route(): ArrayLike<number> | null {
      return route;
    },
    toggle(pin): void {
      at = at?.id === pin.id ? null : pin;
      onCue(at === null ? 'clear' : 'set');
    },
    clear(): void {
      at = null;
    },
    update(frame): void {
      const { x, z, camera, deltaS, marks } = frame;
      heed(frame);
      arrive(frame);
      const goal = goalOf(frame);
      // A step the game has ticked off while they stood there is an arrival like any other.
      if (last !== null && isStepDone(frame)) {
        strip.arrive(last);
        // The story has a sound of its own for this.
        if (last.by === 'game') onCue('arrived');
        last = null;
      }
      looking.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const yawRad = Math.atan2(-looking.x, -looking.z);
      const compass = { yawRad, deltaS, x, z };
      if (goal === null || frame.quiet) {
        stop(camera, frame);
        strip.update({ ...compass, target: null, marks: frame.quiet ? [] : marks });
        return;
      }
      if (goal.id !== last?.id) {
        onTrack.reset();
        lookInS = 0;
      }
      last = goal;
      const y = frame.groundY(goal.x, goal.z);
      beam.update(goal.by === 'story' ? null : goal, y, camera);

      const bearing = finder.update(frame, goal, deltaS);
      const offRad = offCentre(yawRad, bearing.dx, bearing.dz);
      if (onTrack.update(offRad, deltaS) && !frame.isCovered) onCue('onTrack');
      drawRoute();
      trail.update({
        way: finder.way,
        atM: finder.atM,
        x,
        z,
        byCar: frame.byCar,
        leftM: bearing.leftM,
        groundAt: frame.streetY,
      });
      if (frame.isCovered) {
        marker.update(null, camera, false);
        strip.update({ ...compass, target: null, marks: [] });
        return;
      }
      // Before the strip: it asks the page how large it is, which is only free while nothing on it
      // has just changed.
      const over: MarkerTarget = {
        icon: goal.icon,
        colour: goal.colour,
        ...(goal.ink === undefined ? {} : { ink: goal.ink }),
        x: goal.x,
        y,
        z: goal.z,
      };
      lookInS -= deltaS;
      if (lookInS <= 0) {
        lookInS = LOOK_EVERY_S;
        isHidden = isBehind(camera, over, frame);
      }
      marker.update(over, camera, isHidden);

      const { turn } = bearing;
      strip.update({
        ...compass,
        marks,
        target: {
          id: goal.id,
          name: goal.name,
          icon: goal.icon,
          colour: goal.colour,
          ...(goal.ink === undefined ? {} : { ink: goal.ink }),
          offRad,
          isOnTrack: onTrack.isOn,
          away: goal.by === 'self' ? formatAway(bearing.leftM) : '',
          turn:
            turn === null || !frame.byCar
              ? null
              : {
                  kind: turn.kind,
                  away: turn.inM === 0 ? '' : formatAway(turn.inM),
                  isSoon: turn.inM < SOON_M,
                },
        },
      });
    },
    dispose(): void {
      beam.dispose();
      trail.dispose();
      marker.dispose();
      strip.dispose();
    },
  };
}
