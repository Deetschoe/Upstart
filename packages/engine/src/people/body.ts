/**
 * The bodies people are drawn with. A fixed number of them, dressed again for whoever is next.
 *
 * Cloning a skeleton and building clothes is the dear part, so a body is only ever made or
 * dressed one to a frame, and it is kept when its person walks out of the world.
 */

import {
  Frustum,
  MathUtils,
  Matrix4,
  Mesh,
  Sphere,
  Vector3,
  type Group,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { createAnimator, type Animator } from '../character/animator.js';
import type { CrowdPaint } from '../character/crowd-paint.js';
import { dressCharacter, type DressedCharacter, type Expression } from '../character/dresser.js';
import type { LoadedCharacter } from '../character/loader.js';
import { BONE_PREFIX, LOADED_BONE_PREFIX } from '../character/rig.js';
import type { Mouth } from './bubbles.js';
import { createLimbs, FIGURE_HIPS_M, limbsOf, type Limbs } from './extra-pose.js';
import { isFighting, WINDUP_S } from './fight.js';
import { BRUSH, CARRIED, IN_HAND, KNIFE, PHONE, STAR, WARES, WORN, type Kit } from './kit.js';
import { createPoser, type Gesture, type Poser } from './pose.js';
import { pivotHeight } from './tumble.js';
import { isFloored, type Doing, type Walker } from './walker.js';

/** On something that is drawn every frame, which nobody may lag behind. */
const isRidden = ({ extra, isInPlace }: Walker): boolean =>
  isInPlace && extra !== null && (extra.doing === 'ride' || extra.doing === 'row');

/** Twenty cells of the thirty-one, which leaves the party its eight. */
export const MOST_BODIES = 22;

const EVERY_FRAME_M = 18;
const EVERY_OTHER_M = 36;
/** Past this a face is four pixels, and repainting one costs an upload. */
const FACE_M = 13;
const LOOK_M = 5.5;
const CHILD_SCALE = 0.72;
const MAX_LOOK_RAD = 1.1;
/** Nearer than this and the camera is inside somebody's hat. */
const CAMERA_CLEAR_M = 0.75;
/** Nobody new sets out nearer than this, so anybody who is nearer was there before us. */
const AT_ONCE_M = 16;
/** For making a body look like the next passer-by, out of one frame. */
const DRESSING_MS = 2.5;
/** Top of a chair, and how far above it the hip joint is. */
const SEAT_M = 0.45;
const HIP_OVER_SEAT_M = 0.1;
/** The death clip starts with a long look at the sky that nobody hit by a car gets to have. */
const FALL_FROM = 0.35;
const FALL_RATE = 1.9;
const RISE_RATE = -1.7;

/** Where in `punch` the arm is furthest back, and how fast it comes out from there. */
const DRAWN_BACK_S = 0.3;
const STRIKE_RATE = 1.2;
const HIT_PAUSE_S = 0.07;

const NO_PICTURES = (): null => null;

export interface Scenery {
  readonly camera: PerspectiveCamera;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerZ: number;
  /** Who has a bubble up. */
  isSpeaking(who: Walker): boolean;
  /** In the dialogue box: whether letters are coming, and how they feel about it. */
  readonly talkEnergy: number;
  readonly talkCross: boolean;
}

export interface Body extends Mouth {
  readonly who: Walker;
  readonly visible: boolean;
}

interface Figure extends Body {
  who: Walker;
  visible: boolean;
  free: boolean;
  readonly root: Group;
  readonly animator: Animator;
  readonly dressed: DressedCharacter;
  readonly poser: Poser;
  readonly head: Object3D | null;
  readonly hand: Object3D | null;
  /** Hips above the feet, standing. */
  hipsM: number;
  was: Doing;
  /** Punches already shown, and how long the last one stops everything. */
  blows: number;
  frozenS: number;
  isStriking: boolean;
  owedS: number;
  look: number;
  nod: number;
  fallS: number;
  /** 0..1: how much of the pose is that of the simple figure underneath, and the angles of it. */
  lent: number;
  readonly limbs: Limbs;
  mood: Expression;
  dogX: number;
  dogZ: number;
  dogYaw: number;
  dogStride: number;
}

export interface Crowd {
  /** Gives bodies to those who need one, one a frame, and draws everybody. */
  update(
    deltaS: number,
    elapsedS: number,
    walkers: readonly Walker[],
    isAbout: (who: Walker) => boolean,
    scenery: Scenery,
    kit: Kit,
  ): void;
  bodyOf(who: Walker): Body | null;
  setExpression(who: Walker, expression: Expression, seconds: number): void;
  readonly drawn: number;
  readonly triangles: number;
  dispose(): void;
}

function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Up out of their chair for a fight. */
function isAfoot(who: Walker): boolean {
  return isFighting(who) || who.doing === 'flee' || who.doing === 'fuming';
}

/** What their arms do while they answer the player, whatever else they were doing. */
function answerOf(who: Walker): Gesture | null {
  if (who.signalS <= 0) return null;
  const seated = who.spot?.seated === true;
  switch (who.signal) {
    case 'wave':
      return 'wave';
    case 'laugh':
      return seated ? 'lap' : 'hands-on-hips';
    case 'offended':
      return 'arms-crossed';
    default:
      return null;
  }
}

/** With their hands free, for as long as the horn has their attention. */
function heedGesture(who: Walker): Gesture {
  const { heed } = who;
  if (heed === null || heed.isGoing) return 'none';
  switch (heed.act) {
    case 'wave':
      return 'wave';
    case 'aside':
      return who.seed < 0.5 ? 'shrug' : 'hands-on-hips';
    case 'shrug':
      return 'shrug';
    case 'comeUp':
      return heed.lookS > 2.2 ? 'furious' : 'arms-crossed';
    case 'inspect':
      // A hand over their eyes.
      return 'look-up';
    default:
      return 'none';
  }
}

function gestureOf(who: Walker, scenery: Scenery): Gesture {
  if (isFloored(who)) return 'none';
  const startled = who.doing === 'fuming' || who.doing === 'dodge' || who.doing === 'flinch';
  const answer = startled ? null : answerOf(who);
  if (answer !== null) return answer;
  switch (who.doing) {
    case 'fuming':
      return 'furious';
    case 'flinch':
      // The clip has them clutching their ribs, which says it better.
      return who.hurtBy === 'punch' ? 'none' : 'shield';
    case 'dodge':
      return 'shield';
    case 'heed':
      return heedGesture(who);
    case 'hunt':
    case 'swing':
    case 'flee':
    case 'duty':
      return 'none';
    case 'talk':
      if (who.spot?.seated === true) return scenery.talkEnergy > 0 ? 'explain' : 'lap';
      return scenery.talkCross && scenery.talkEnergy === 0 ? 'arms-crossed' : 'explain';
    case 'chat':
      if (scenery.isSpeaking(who)) return 'explain';
      return who.seed < 0.35 ? 'arms-crossed' : who.seed < 0.55 ? 'hands-on-hips' : 'explain';
    default:
  }
  if (who.waveS > 0) return 'wave';
  if (scenery.isSpeaking(who)) return 'explain';
  if (who.staged?.hands !== undefined && who.doing === 'keep') return who.staged.hands;
  const companion = who.person?.with;
  if (companion === 'clipboard' || companion === 'bouquet') return 'carry';
  if (companion === 'camera') return 'photograph';
  if (companion === 'dog') return 'lead';
  if (companion === 'suitcase') return 'tow';
  if (who.doing === 'walk') return who.distracted ? 'phone' : 'none';
  if (who.doing === 'kerb') return who.distracted ? 'phone' : 'none';
  if (who.extra !== null) return 'none';
  if (who.idle === 'plain' || who.speedMps > 0.4) return who.spot?.seated === true ? 'lap' : 'none';
  if (who.spot?.seated === true && who.idle !== 'phone') return 'lap';
  return who.idle;
}

export function createCrowd(
  parent: Object3D,
  source: LoadedCharacter,
  paint: CrowdPaint,
  onLeave: (body: Body) => void,
): Crowd {
  const figures: Figure[] = [];
  const byWalker = new Map<Walker, Figure>();
  const frustum = new Frustum();
  const view = new Matrix4();
  const sphere = new Sphere(new Vector3(), 1.6);
  const pivot = new Vector3();
  const lead = new Vector3();
  const collar = new Vector3();
  const spark = new Vector3();
  let drawn = 0;
  let triangles = 0;
  let frame = 0;
  /** Somebody still far off, whose body is being made to look like them. */
  let dressing: {
    readonly figure: Figure;
    readonly who: Walker;
    readonly work: Generator<void, void>;
  } | null = null;

  const boneOf = (root: Object3D, name: string): Object3D | null =>
    root.getObjectByName(LOADED_BONE_PREFIX + name) ??
    root.getObjectByName(BONE_PREFIX + name) ??
    null;

  const make = (who: Walker): Figure => {
    const root = cloneSkeleton(source.root) as Group;
    root.name = 'person';
    // Turned before it is tipped, so somebody always goes over their own toes.
    root.rotation.order = 'YXZ';
    root.traverse((node) => {
      // One realtime caster among the characters is the budget, and it is the player.
      if (node instanceof Mesh) node.castShadow = false;
    });
    const dressed = dressCharacter({ root }, who.look, NO_PICTURES, { crowd: true, paint });
    const animator = createAnimator(root, source.clips);
    const head = boneOf(root, 'Head');
    const figure: Figure = {
      who,
      visible: false,
      free: false,
      root,
      animator,
      dressed,
      poser: createPoser(root, who.seed),
      head,
      hand: boneOf(root, 'RightHand'),
      hipsM: 0.95,
      was: who.doing,
      blows: 0,
      frozenS: 0,
      isStriking: false,
      owedS: 0,
      look: 0,
      nod: 0,
      fallS: 0,
      lent: 0,
      limbs: createLimbs(),
      mood: 'neutral',
      dogX: 0,
      dogZ: 0,
      dogYaw: 0,
      dogStride: 0,
      headAt(out) {
        if (head === null || figure.free) {
          out.set(figure.who.x, figure.who.y + 2, figure.who.z);
          return;
        }
        out.setFromMatrixPosition(head.matrixWorld);
        out.y += 0.36;
      },
    };
    parent.add(root);
    figures.push(figure);
    return figure;
  };

  const wear = (figure: Figure, who: Walker): void => {
    figure.who = who;
    figure.free = false;
    figure.was = 'walk';
    figure.blows = who.bout.blows;
    figure.frozenS = 0;
    figure.isStriking = false;
    figure.animator.setFighting(false);
    figure.owedS = 0;
    figure.look = 0;
    figure.nod = 0;
    figure.dressed.apply(who.look);
    if (who.person?.isChild === true) figure.root.scale.multiplyScalar(CHILD_SCALE);
    if (who.extra !== null) figure.root.scale.multiplyScalar(who.extra.size);
    figure.lent = -1;
    figure.mood = who.person?.mood ?? 'neutral';
    figure.dressed.setExpression(figure.mood);
    figure.animator.release();
    figure.poser.gesture = 'none';
    figure.poser.isSudden = true;
    figure.poser.seated = who.extra === null && who.spot?.seated === true;
    figure.dogX = who.x + Math.sin(who.headingRad + 0.5) * 0.9;
    figure.dogZ = who.z + Math.cos(who.headingRad + 0.5) * 0.9;
    figure.dogYaw = who.headingRad;
    const { root, animator } = figure;
    root.position.set(who.x, who.y, who.z);
    root.rotation.set(0, who.headingRad, 0);
    // Everybody at their own point in the breath, or a queue heaves like one animal.
    animator.update(who.seed * 4, 0);
    root.updateWorldMatrix(true, true);
    const hips = boneOf(root, 'Hips');
    if (hips !== null) {
      const standing = pivot.setFromMatrixPosition(hips.matrixWorld).y - who.y;
      if (standing > 0.5 && standing < 1.4) figure.hipsM = standing;
    }
    byWalker.set(who, figure);
  };

  const free = (figure: Figure): void => {
    byWalker.delete(figure.who);
    figure.free = true;
    figure.visible = false;
    figure.root.visible = false;
    // The next person in this body has not said any of it.
    onLeave(figure);
  };

  /** What a change of circumstances does to the clip and the face. */
  const react = (figure: Figure): void => {
    const { who, animator, dressed, was } = figure;
    if (who.bout.blows !== figure.blows) {
      figure.blows = who.bout.blows;
      dressed.setExpression('hurt', 1.2);
      if (who.doing === 'flinch') {
        figure.frozenS = HIT_PAUSE_S;
        animator.play('ribHit', { rate: 1.5, startS: 0.08 });
        figure.was = who.doing;
        return;
      }
    }
    if (who.doing === was) return;
    const guard = isFighting(who);
    if (guard !== animator.fighting) animator.setFighting(guard);
    figure.was = who.doing;
    const fall = animator.durations.get('death') ?? 2;
    switch (who.doing) {
      case 'thrown':
        figure.fallS = 0;
        animator.play('death', { rate: FALL_RATE, startS: fall * FALL_FROM });
        dressed.setExpression('hurt', 6);
        break;
      case 'rising':
        animator.play('death', { rate: RISE_RATE, startS: fall });
        break;
      case 'fuming':
        animator.release();
        dressed.setExpression('angry', 5);
        break;
      case 'swing':
        // Slowly back, so that there is time to see it coming, and then quickly out.
        figure.isStriking = false;
        animator.play('punch', { rate: DRAWN_BACK_S / WINDUP_S });
        dressed.setExpression('angry', 1.5);
        break;
      case 'hunt':
        // The end of a swing is played out unless their legs are needed.
        if (was !== 'swing') animator.release();
        dressed.setExpression('angry', 4);
        break;
      case 'duty':
        animator.release();
        dressed.setExpression('angry', 600);
        break;
      case 'flinch':
      case 'down':
        break;
      default:
        animator.release();
    }
  };

  /** What they keep on the pavement, which is there whether or not they are in the picture. */
  const setOut = ({ person, spot, staged, streetY }: Walker, kit: Kit): void => {
    const haunt = person?.haunt;
    if (haunt?.kind !== 'post' || spot === null || staged !== null) return;
    if (haunt.wares !== undefined) {
      kit.place(WARES[haunt.wares], spot.x, streetY, spot.z, spot.headingRad);
    }
    if (haunt.seated === true) kit.place(WARES.stool, spot.x, streetY, spot.z, spot.headingRad);
  };

  const showKit = (figure: Figure, elapsedS: number, deltaS: number, kit: Kit): void => {
    const { who, hand, poser } = figure;
    const { person } = who;
    if (hand !== null) {
      if (poser.gesture === 'phone') kit.hold(PHONE, hand.matrixWorld);
      else if (poser.gesture === 'paint') kit.hold(BRUSH, hand.matrixWorld);
      else if (poser.gesture === 'cut') kit.hold(KNIFE, hand.matrixWorld);
    }
    if (person?.with === undefined || isFloored(who)) return;
    if (person.with !== 'dog') {
      const held = IN_HAND[person.with];
      if (held === undefined || poser.gesture === held) {
        kit.place(CARRIED[person.with], who.x, who.y, who.z, who.headingRad);
      }
      const worn = WORN[person.with];
      // A camera is either in both hands or on its strap.
      const isOff = person.with === 'camera' && poser.gesture === held;
      if (worn !== undefined && !isOff) kit.place(worn, who.x, who.y, who.z, who.headingRad);
      return;
    }
    // It has its own ideas, on the end of about a metre of lead.
    const wantX = who.x + Math.sin(who.headingRad - 0.6) * 1.05;
    const wantZ = who.z + Math.cos(who.headingRad - 0.6) * 1.05;
    const share = 1 - Math.exp(-3.5 * deltaS);
    const movedX = (wantX - figure.dogX) * share;
    const movedZ = (wantZ - figure.dogZ) * share;
    figure.dogX += movedX;
    figure.dogZ += movedZ;
    const moved = Math.hypot(movedX, movedZ);
    if (deltaS > 0 && moved / deltaS > 0.25) {
      figure.dogYaw += angleTo(figure.dogYaw, Math.atan2(movedX, movedZ)) * share * 1.6;
      figure.dogStride += moved;
    }
    const happy = who.doing === 'talk' || who.speedMps < 0.2 ? 1 : 0.45;
    kit.dog(figure.dogX, who.y, figure.dogZ, figure.dogYaw, figure.dogStride, happy, elapsedS);
    if (hand !== null) {
      lead.setFromMatrixPosition(hand.matrixWorld);
      collar.set(
        figure.dogX + Math.sin(figure.dogYaw) * 0.24,
        who.y + 0.55,
        figure.dogZ + Math.cos(figure.dogYaw) * 0.24,
      );
      kit.string(lead, collar, '#d9573b');
    }
  };

  /** Stars, the way it is done in cartoons: round the head of the beaten, and off a fist. */
  const showPain = ({ who, head }: Figure, elapsedS: number, kit: Kit): void => {
    if (head === null) return;
    const { bout } = who;
    if (bout.joltS > 0) {
      spark.setFromMatrixPosition(head.matrixWorld);
      const out = 0.16 + (0.16 - bout.joltS) * 2.2;
      for (let ray = 0; ray < 6; ray += 1) {
        const angle = (ray / 6) * Math.PI * 2 + who.seed;
        const aside = Math.sin(angle) * out;
        kit.place(
          STAR,
          spark.x + Math.cos(who.headingRad) * aside,
          spark.y + Math.cos(angle) * out,
          spark.z - Math.sin(who.headingRad) * aside,
          who.headingRad,
        );
      }
    }
    if (!bout.out || who.doing !== 'down') return;
    spark.setFromMatrixPosition(head.matrixWorld);
    for (let index = 0; index < 4; index += 1) {
      const angle = elapsedS * 2.6 + (index * Math.PI) / 2;
      kit.place(
        STAR,
        spark.x + Math.sin(angle) * 0.34,
        spark.y + 0.42 + Math.sin(elapsedS * 4 + index * 2) * 0.03,
        spark.z + Math.cos(angle) * 0.34,
        angle,
      );
    }
  };

  /** In the very pose of the figure, and as high and as far over: on a blanket, a saddle, a stool. */
  const lend = (figure: Figure, deltaS: number): boolean => {
    const { who, root, poser, limbs } = figure;
    const { extra } = who;
    const isAtIt =
      extra !== null &&
      who.isInPlace &&
      (who.doing === 'keep' || (who.spot?.seated === true && !isFloored(who) && !isAfoot(who)));
    poser.limbs = isAtIt ? limbsOf(extra, limbs) : null;
    const to = isAtIt && limbs.hasLegs ? 1 : 0;
    if (figure.lent < 0) figure.lent = to;
    else figure.lent += (to - figure.lent) * (1 - Math.exp(-9 * deltaS));
    if (extra === null || figure.lent < 0.01) return false;
    root.rotation.set(extra.lean * figure.lent, who.headingRad, extra.tilt * figure.lent);
    // Hip on hip: the two are not of the same length below it.
    const up = extra.y - who.y;
    pivot.set(0, FIGURE_HIPS_M * extra.size - figure.hipsM, 0).applyEuler(root.rotation);
    root.position.set(
      who.x + pivot.x * figure.lent,
      who.y + (up + pivot.y) * figure.lent,
      who.z + pivot.z * figure.lent,
    );
    return to === 1;
  };

  const pose = (figure: Figure, deltaS: number, distance: number, scenery: Scenery): void => {
    const { who, root, animator, dressed, poser } = figure;
    react(figure);
    if (who.doing === 'swing' && !figure.isStriking && who.bout.swingS >= WINDUP_S) {
      figure.isStriking = true;
      animator.play('punch', { rate: STRIKE_RATE, startS: DRAWN_BACK_S });
    }
    poser.gesture = gestureOf(who, scenery);
    poser.seated =
      who.extra === null &&
      who.spot?.seated === true &&
      !isFloored(who) &&
      !isAfoot(who) &&
      who.speedMps < 0.05;
    const inBox = who.doing === 'talk' && who.person !== null;
    const speaking = inBox ? scenery.talkEnergy > 0 : scenery.isSpeaking(who);
    // Somebody listening moves their hands a little, and somebody talking a lot.
    poser.energy = inBox ? scenery.talkEnergy : speaking ? 1 : 0.12;

    const { tumble } = who;
    if (tumble !== null) {
      figure.fallS += deltaS;
      const rising = who.doing === 'rising';
      const lying = rising
        ? MathUtils.smoothstep(who.leftS, 0.1, 1.1)
        : MathUtils.smoothstep(figure.fallS, 0.1, 0.75);
      const height = pivotHeight(lying);
      root.rotation.set(tumble.pitch, who.headingRad, 0);
      pivot.set(0, height, 0).applyEuler(root.rotation);
      root.position.set(who.x - pivot.x, who.y + height - pivot.y, who.z - pivot.z);
    } else {
      const hop =
        who.doing === 'dodge' ? Math.sin(Math.min(1, who.hopS / 0.5) * Math.PI) * 0.32 : 0;
      const drop = poser.seated ? SEAT_M + HIP_OVER_SEAT_M - figure.hipsM : 0;
      root.position.set(who.x, who.y + hop + drop, who.z);
      root.rotation.set(0, who.headingRad, 0);
    }

    // Rolling along is not walking, whatever the speed of it.
    const isLent = tumble === null && lend(figure, deltaS);
    figure.frozenS -= deltaS;
    animator.update(figure.frozenS > 0 ? 0 : deltaS, isLent ? 0 : who.speedMps);
    poser.apply(deltaS);

    if (distance > FACE_M) return;
    let look = 0;
    let nod = 0;
    const isAlert = who.alertS > 0;
    if (poser.gesture === 'phone' && !isAlert) nod = 0.42;
    else if (who.doing === 'chat' && who.partner !== null) nod = 0;
    else if (poser.gesture === 'look-up' && who.doing !== 'heed') nod = -0.4;
    else if (poser.gesture === 'carry' && who.person?.with === 'clipboard') nod = 0.2;
    else if (poser.gesture === 'photograph') nod = 0;
    else if (!isFloored(who)) {
      const dx = scenery.playerX - who.x;
      const dz = scenery.playerZ - who.z;
      const off = angleTo(who.headingRad, Math.atan2(dx, dz));
      if ((isAlert || Math.hypot(dx, dz) < LOOK_M) && Math.abs(off) < 1.9) {
        look = MathUtils.clamp(off, -MAX_LOOK_RAD, MAX_LOOK_RAD);
      }
      if (poser.seated && figure.lent < 0.5) nod = -0.18;
      if (who.extra !== null && figure.lent > 0.5) nod = -(who.extra.swing[1] ?? 0);
    }
    const share = 1 - Math.exp(-6 * deltaS);
    figure.look += (look - figure.look) * share;
    figure.nod += (nod - figure.nod) * share;
    if (speaking) dressed.setExpression('talking', 0.25);
    // Over the easing and not through it, or a quick nod would be smoothed away to nothing.
    let bob = 0;
    let shake = 0;
    if (who.signalS > 0 && !isFloored(who)) {
      if (who.signal === 'nod') bob = Math.max(0, Math.sin(who.signalS * 9)) * 0.34;
      else if (who.signal === 'laugh') bob = Math.sin(who.signalS * 21) * 0.13 - 0.12;
      else if (who.signal === 'offended') shake = Math.sin(who.signalS * 8) * 0.38;
    }
    dressed.update(deltaS, figure.look + shake, figure.nod + bob);
  };

  return {
    get drawn() {
      return drawn;
    },
    get triangles() {
      return triangles;
    },
    bodyOf: (who) => byWalker.get(who) ?? null,
    setExpression(who, expression, seconds) {
      byWalker.get(who)?.dressed.setExpression(expression, seconds);
    },

    update(deltaS, elapsedS, walkers, isAbout, scenery, kit) {
      for (const figure of figures) {
        if (!figure.free && !walkers.includes(figure.who)) free(figure);
      }
      const { camera } = scenery;

      if (dressing !== null) {
        const until = performance.now() + DRESSING_MS;
        let isDone = false;
        while (!isDone && performance.now() < until) isDone = dressing.work.next().done === true;
        if (isDone) {
          const { figure, who } = dressing;
          dressing = null;
          // They may have gone home in the meantime. The body waits for somebody else.
          if (walkers.includes(who) && isAbout(who)) wear(figure, who);
        }
      }

      let next: Walker | null = null;
      let nearest = Infinity;
      for (const who of walkers) {
        if (byWalker.has(who) || !isAbout(who)) continue;
        // Whoever was asked for comes before whoever happens to be passing.
        const wait =
          Math.hypot(who.x - scenery.playerX, who.z - scenery.playerZ) +
          (who.staged === null ? 1000 : 0);
        if (wait >= nearest) continue;
        nearest = wait;
        next = who;
      }
      if (next !== null && dressing === null) {
        const spare = figures.find((figure) => figure.free);
        // Whoever is far off can be got ready over a few frames. Staged people never can.
        if (spare !== undefined && nearest > 1000 + AT_ONCE_M) {
          dressing = { figure: spare, who: next, work: spare.dressed.applying(next.look) };
        } else if (spare !== undefined) wear(spare, next);
        else if (figures.length < MOST_BODIES) wear(make(next), next);
      }

      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view);
      drawn = 0;
      triangles = 0;
      frame += 1;
      kit.begin();
      for (const [index, figure] of figures.entries()) {
        if (figure.free) continue;
        const { who, root } = figure;
        sphere.center.set(who.x, who.y + 1, who.z);
        const toCamera = sphere.center.distanceTo(camera.position);
        const seen =
          isAbout(who) &&
          frustum.intersectsSphere(sphere) &&
          Math.hypot(who.x - camera.position.x, who.z - camera.position.z) > CAMERA_CLEAR_M;
        figure.visible = seen;
        root.visible = seen;
        if (toCamera < 60 && isAbout(who)) setOut(who, kit);
        figure.owedS = Math.min(0.25, figure.owedS + deltaS);
        if (!seen) {
          // The clip can wait. Which clip it is cannot.
          if (who.doing !== figure.was || who.bout.blows !== figure.blows) react(figure);
          continue;
        }
        drawn += 1;
        triangles += figure.dressed.triangles;
        // Taking turns, so that the odd frames are no cheaper than the even ones.
        const turns =
          toCamera < EVERY_FRAME_M || isFloored(who) || isRidden(who)
            ? 1
            : toCamera < EVERY_OTHER_M
              ? 2
              : 4;
        if ((frame + index) % turns === 0) {
          pose(figure, figure.owedS, toCamera, scenery);
          figure.owedS = 0;
        } else if (figure.lent < 0.01) {
          root.position.x = who.x;
          root.position.z = who.z;
        }
        if (toCamera < 45) showKit(figure, elapsedS, deltaS, kit);
        showPain(figure, elapsedS, kit);
      }
      kit.end();
    },

    dispose() {
      for (const figure of figures) {
        figure.root.removeFromParent();
        figure.animator.dispose();
        figure.dressed.dispose();
      }
      figures.length = 0;
      byWalker.clear();
    },
  };
}
