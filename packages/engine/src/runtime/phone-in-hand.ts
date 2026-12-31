/**
 * The phone in the player's hand, as far as the world has to know about it.
 *
 * What is on its screen belongs to a layer. This looks through the player's eyes while it is up,
 * lets the legs and the wheel do the little that a hand with a phone in it leaves them, and gives
 * its camera the picture the game has just drawn.
 */

import { Quaternion, Vector3, type Object3D, type PerspectiveCamera } from 'three';

import {
  createPhoneView,
  mayHoldPhone,
  SELFIE_REACH_M,
  SELFIE_REACH_SEATED_M,
  type PhoneSafety,
} from '../camera/phone-view.js';
import { CUTS } from '../character/clothes-mesh.js';
import { shirtUnderVest } from '../character/clothing-texture.js';
import type { CharacterLook } from '../character/look.js';
import { clamp } from '../core/math.js';
import { STILL_INTENT, type MoveIntent } from '../input/keyboard.js';
import type { MapLand, MapSource } from '../ui/map-land.js';
import type { MapPin } from '../ui/map-pins.js';
import type { StreetMap } from '../traffic/streets.js';
import { boneOf } from '../vehicle/limbs.js';
import { createWayFinder } from '../world/way-finder.js';
import type { PhoneHost, PhoneOut, PhoneShot } from './world-layer.js';

/** A stroll: nobody runs with their eyes on a screen. */
const STROLL = 0.5;
/** How fast walking sideways turns you, since there is nobody to be seen from behind. */
const TURN_RAD_S = 1.7;
/** Slower than this the brake is the reverse gear, and only fit for taking off the last of it. */
const CREEPING_MPS = 0.8;
const STANDING_MPS = 0.02;
/**
 * A foot that rests on the brake, about 2 m/s². A car left to roll goes sixty metres from the
 * speed of a side street, and over a crossroads in them, with nobody looking.
 */
const RESTING_BRAKE = 0.15;
/** Up and down, as far as a neck goes, and round from a seat. */
const TILT_MOST_RAD = 1.15;
const SEATED_TURN_RAD = 1.9;
/** Down a little, where a phone is held. */
const TILT_AT_FIRST_RAD = -0.05;
/** How quickly the eyes follow the head. The bob of a walk is no use to somebody reading. */
const HEAD_RATE = 5;
/** A new body, or a new seat: there at once. */
const HEAD_JUMP_M = 0.7;
/** Where a head is on a body that has no bones yet. */
const HEAD_GUESS_M = 1.62;

export interface PhoneBody {
  /** The player, standing or in a seat. */
  readonly root: Object3D;
  readonly mode: 'onFoot' | 'driving' | 'passenger';
  /** Their own speed on foot, and that of what they drive. */
  readonly speedMps: number;
  readonly safety: PhoneSafety;
  /** Something nobody can look out of, with nobody drawn in it. */
  readonly isShutIn: boolean;
}

export interface PhoneInHandOptions {
  readonly camera: PerspectiveCamera;
  readonly clearance: (from: Vector3, to: Vector3) => number;
  /** Where the game is drawn. */
  readonly canvas: HTMLCanvasElement;
  readonly follow: { readonly yawRad: number; setYaw(yawRad: number): void };
  readonly isStill: () => boolean;
  /** What they have on now: it is asked for again whenever it is drawn. */
  readonly look: () => CharacterLook;
  readonly body: () => PhoneBody;
  /** Turns whoever stands there round, for a picture of their face. */
  readonly face: (headingRad: number) => void;
  readonly waypoint: { readonly at: MapPin | null; toggle(pin: MapPin): void; clear(): void };
  /** The streets out there, for the way to a place that is only being looked at. */
  readonly streets: () => StreetMap | null;
  readonly land: MapLand;
  readonly landSource: () => MapSource | null;
}

/**
 * The map and a word to somebody are asked for with the phone out as well as without. Then it goes
 * away, and this is what is left of the press. `null` when nothing of the kind was asked for.
 */
export function pastThePhone(typed: MoveIntent): MoveIntent | null {
  const { map, chat, chatCommand } = typed.edges;
  if (!map && !chat && !chatCommand) return null;
  return { ...STILL_INTENT, edges: { ...STILL_INTENT.edges, map, chat, chatCommand } };
}

export interface PhoneInHand {
  /** What the layers get. */
  readonly host: PhoneHost;
  readonly hidesBody: boolean;
  /** Which pose to hold in front of the lens, or `null` when there is none to be held. */
  readonly pose: number | null;
  /** What is left for the legs and the wheel. */
  intent(typed: MoveIntent, out: PhoneOut, deltaS: number): MoveIntent;
  /** After the camera and everybody's seat, before the draw. */
  update(deltaS: number, out: PhoneOut | null): void;
  /** Right after the draw, in the same task: a canvas is empty again after that. */
  afterDraw(): void;
}

export function createPhoneInHand(options: PhoneInHandOptions): PhoneInHand {
  const { camera, canvas, follow, isStill, body, face, waypoint, land, landSource } = options;
  const preview = createWayFinder(options.streets);
  const view = createPhoneView(camera, options.clearance);
  const head = new Vector3();
  const at = new Vector3();
  const forward = new Vector3();
  const facing = new Quaternion();
  /** The head as the body carries it, which is the same place in it wherever the body goes. */
  const carried = new Vector3(0, NaN, 0);

  let bones: { readonly root: Object3D; readonly head: Object3D } | null = null;
  let tiltRad = TILT_AT_FIRST_RAD;
  let asideRad = 0;
  let modeBefore: PhoneBody['mode'] | null = null;
  const pushed = { x: 0, z: 0, brake: 0 };
  let wanted: PhoneShot | null = null;
  let selfiePose: number | null = null;

  function headBone(root: Object3D): Object3D | null {
    // A new coat is a new skeleton, and the old bone then hangs in nothing.
    if (bones?.root !== root || root.getObjectByName(bones.head.name) !== bones.head) {
      const found = boneOf(root, 'Head');
      bones = found === undefined ? null : { root, head: found };
    }
    return bones?.head ?? null;
  }

  function findHead(root: Object3D, mode: PhoneBody['mode'], deltaS: number): void {
    root.updateWorldMatrix(true, true);
    const bone = headBone(root);
    if (bone === null) at.set(0, HEAD_GUESS_M, 0);
    else root.worldToLocal(bone.getWorldPosition(at));
    // On foot the eyes stay over the feet: a body that turns on the spot swings its head about.
    if (mode === 'onFoot') at.set(0, at.y, 0);
    if (Number.isNaN(carried.y) || carried.distanceTo(at) > HEAD_JUMP_M) carried.copy(at);
    else carried.lerp(at, 1 - Math.exp(-deltaS * HEAD_RATE));
    head.copy(carried);
    root.localToWorld(head);
  }

  const host: PhoneHost = {
    get hand() {
      const { skin, top, topColour } = options.look();
      if (CUTS[top].sleeveM !== null) return { skin, sleeve: null };
      // A vest has no arms of its own.
      return { skin, sleeve: top === 'vest' ? shirtUnderVest(topColour) : topColour };
    },
    get headingRad() {
      camera.getWorldDirection(forward);
      return Math.atan2(forward.x, -forward.z);
    },
    get mayBeOut() {
      return mayHoldPhone(body().safety);
    },
    get canSelfie() {
      return !body().isShutIn;
    },
    look(yawRad, pitchRad): void {
      tiltRad = clamp(tiltRad + pitchRad, -TILT_MOST_RAD, TILT_MOST_RAD);
      if (body().mode === 'onFoot') follow.setYaw(follow.yawRad + yawRad);
      else asideRad = clamp(asideRad + yawRad, -SEATED_TURN_RAD, SEATED_TURN_RAD);
    },
    push(x, z, brake): void {
      Object.assign(pushed, { x, z, brake });
    },
    take(shot): void {
      wanted = shot;
    },
    get waypoint() {
      return waypoint.at;
    },
    toggleWaypoint: (pin) => {
      waypoint.toggle(pin);
    },
    clearWaypoint: () => {
      waypoint.clear();
    },
    wayTo(to, deltaS) {
      const { root, mode, speedMps } = body();
      forward.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(facing));
      const { leftM } = preview.update(
        {
          x: root.position.x,
          z: root.position.z,
          headingRad: Math.atan2(forward.x, forward.z),
          speedMps,
          byCar: mode !== 'onFoot',
          isFlying: false,
        },
        to,
        deltaS,
      );
      return { leftM, xz: preview.way?.xz ?? null };
    },
    land,
    get landSource() {
      return landSource();
    },
  };

  return {
    host,
    get hidesBody() {
      return view.hidesBody;
    },
    get pose() {
      return selfiePose;
    },

    intent(typed, out, deltaS): MoveIntent {
      const x = clamp(typed.x + pushed.x, -1, 1);
      const z = clamp(typed.z + pushed.z, -1, 1);
      const isBraking = pushed.brake > 0.2 || z < -0.2;
      // Said once a frame by whoever reads the stick, and not at all once it is let go of.
      Object.assign(pushed, { x: 0, z: 0, brake: 0 });
      const { mode, speedMps } = body();
      if (mode === 'passenger') return STILL_INTENT;
      if (mode === 'driving') {
        // It rolls to a stand, and can be steered and stopped. A foot on the gas takes both eyes.
        if (speedMps <= STANDING_MPS) return { ...STILL_INTENT, x };
        const isStopping = isBraking && speedMps > CREEPING_MPS;
        return { ...STILL_INTENT, x, z: isStopping ? -1 : -RESTING_BRAKE };
      }
      // Standing for a picture is standing still, whichever way the lens looks.
      if (out.view === 'selfie') return STILL_INTENT;
      if (x !== 0) follow.setYaw(follow.yawRad - x * TURN_RAD_S * deltaS);
      return { ...STILL_INTENT, z: z * STROLL };
    },

    update(deltaS, out): void {
      const isOut = out !== null;
      selfiePose = null;
      if (!isOut && view.amount === 0) {
        [tiltRad, asideRad, modeBefore, carried.y] = [TILT_AT_FIRST_RAD, 0, null, NaN];
        return;
      }
      const { root, mode } = body();
      if (mode !== modeBefore) {
        modeBefore = mode;
        asideRad = 0;
        carried.y = NaN;
      }
      findHead(root, mode, deltaS);
      let headingRad = follow.yawRad + Math.PI;
      let slopeRad = 0;
      if (mode !== 'onFoot') {
        forward.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(facing));
        headingRad = Math.atan2(forward.x, forward.z) + asideRad;
        // Looking out of the side window, a hill is a slant and no slope.
        slopeRad = Math.asin(clamp(forward.y, -1, 1)) * Math.cos(asideRad);
      }
      const isSelfie = out?.view === 'selfie';
      if (isSelfie) {
        selfiePose = out.pose;
        if (mode === 'onFoot') face(headingRad);
        else headingRad -= asideRad;
      }
      view.apply({
        deltaS,
        isOut,
        isInstant: isStill(),
        isSelfie,
        zoom: out?.zoom ?? 1,
        head,
        headingRad,
        tiltRad: clamp(tiltRad + slopeRad, -TILT_MOST_RAD, TILT_MOST_RAD),
        reachM: mode === 'onFoot' ? SELFIE_REACH_M : SELFIE_REACH_SEATED_M,
      });
    },

    afterDraw(): void {
      if (wanted === null) return;
      const { left, top, width, height, onto } = wanted;
      const shot = wanted;
      wanted = null;
      const box = canvas.getBoundingClientRect();
      const across = canvas.width / Math.max(1, box.width);
      const down = canvas.height / Math.max(1, box.height);
      onto
        .getContext('2d')
        ?.drawImage(
          canvas,
          (left - box.left) * across,
          (top - box.top) * down,
          width * across,
          height * down,
          0,
          0,
          onto.width,
          onto.height,
        );
      shot.onTaken();
    },
  };
}
