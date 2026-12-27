/**
 * Kinematic character controller.
 *
 * Kinematic, not physical: the character is moved directly rather than by integrating
 * forces. A life-sim wants a character that stops when you stop, and a rigidbody wants to
 * slide, tip and jitter.
 *
 * The world enters through two hooks — {@link CharacterController.groundHeightAt} and
 * {@link CharacterController.resolveWalls} — and nothing else. This file is handed a bare
 * `Object3D` and never learns that tiles, streaming or Three.js scenes exist, which is what
 * keeps it testable in Node.
 */

import { Euler, type Object3D, Quaternion, Vector3 } from 'three';

import type { MoveIntent } from '../input/keyboard.js';
import type { WalkerPose } from '../world/blockers.js';

export const WALK_SPEED_MPS = 1.5;
export const RUN_SPEED_MPS = 4.2;
export const SPRINT_SPEED_MPS = 6.4;

/** Metres per second squared. Reaching full speed in ~0.15 s reads as responsive without
 * looking instantaneous. */
const ACCELERATION = 28;
const DECELERATION = 34;

/**
 * Radians per second. A 90 takes ~0.17 s and a full 180 ~0.35 s.
 *
 * This was 16 for one revision and that was too fast: the turn completed inside four
 * frames, which does not read as turning at all — it reads as the character teleporting to
 * a new facing. A 180 in particular has to pick a side (`shortestAngle` resolves an exact
 * reversal clockwise), and at 16 rad/s that choice looked like a glitch to the right rather
 * than a spin. Slow enough to see, fast enough not to feel like steering a boat.
 */
const TURN_RATE = 9;

/** Below this the character is effectively standing, so heading snaps instead of turning.
 * Arcing out of a standstill looks like indecision; arcing at speed looks like momentum. */
const SNAP_SPEED_MPS = 0.6;

/**
 * Speed retained when running exactly backwards from the current heading, blending to full
 * speed as the heading comes into line.
 *
 * Without a cost, a turn is free: you hold full sprint through every direction change and
 * can zig-zag across the map at top speed, which is both too quick and weightless. With too
 * much cost you get the bug this replaced, where speed collapsed to near-zero mid-turn and
 * stalled the character. 0.7 is a cost you can feel that never drops the animator out of
 * its run band.
 */
const TURN_SPEED_FLOOR = 0.7;

/**
 * Top speed while an action has the character committed — a shuffle, not a walk.
 *
 * This is a **ceiling on the character's actual travel**, not a slowed animation. Throwing a
 * punch while jogging away from what you are punching is what made combat feel weightless;
 * throwing one while the clip plays at half rate would just look broken. So the clip runs at
 * its authored speed and the body barely moves, which is the whole trick.
 */
export const COMMIT_SPEED_MPS = 1.1;

/**
 * Turn rate while committed, once the facing lock has expired. Roughly a third of normal:
 * enough to adjust your aim mid-swing, not enough to pirouette through a punch.
 */
const COMMIT_TURN_RATE = 2.8;

const GRAVITY_MPS2 = -22;
const JUMP_SPEED_MPS = 6.2;

/**
 * Vertical speed while flying, m/s. Creative mode only.
 *
 * Sized against the city rather than against the character: a storey is about 3 m, so 8 m/s
 * clears a six-floor building in a little over two seconds. Faster than that and holding
 * `Space` for even a moment puts the camera above the rooftops with nothing to judge height
 * against; slower and crossing a block vertically takes longer than driving round it.
 *
 * It is a *commanded* rate, not an acceleration. Flight here is a camera you happen to be
 * standing in — the point is to get somewhere and look at it — and momentum in the vertical
 * axis only means overshooting the floor you were aiming for.
 */
export const FLIGHT_SPEED_MPS = 8;

/**
 * What {@link CharacterController.boosting} multiplies flight by.
 *
 * San Francisco is 6.8 km on its long side. At the 6.5 m/s sprint that is seventeen minutes
 * corner to corner, which is not travel, it is waiting — and it is the thing that made `/sf`
 * feel like a map rather than a place. 5x puts the crossing at three and a half minutes and
 * a neighbourhood at twenty seconds, which is about what a fast-travel screen would have
 * cost anyway.
 *
 * It scales the vertical too. Boosting forward while climbing at the unboosted 8 m/s means
 * flying into a hill you cannot out-climb, and Twin Peaks is 280 m of exactly that.
 *
 * Only while flying. On the ground the sprint is the sprint it has always been: five times
 * running speed is 32 m/s, which is a car, and stamina exists precisely so that running is
 * not free.
 */
export const FLIGHT_BOOST = 5;

/**
 * How far the floor may drop in one frame and still be walked down rather than fallen off. A
 * kerb and a couple of stairs are under it; the lowest roof in the city is well over.
 */
const STEP_DOWN_M = 0.4;

/**
 * What a jump costs, and how long it takes to get it back.
 *
 * A leap used to be free: speed was carried through the air untouched and, because ground
 * acceleration is 28 m/s², any shortfall was repaid in under a twentieth of a second. So the
 * character left the ground at a sprint, landed at a sprint, and the transition back into the
 * run loop was a step-change with no ramp behind it — which is the pop you can see on landing.
 *
 * - **Takeoff costs 28% of the speed.** Pushing off sideways-and-up is not free momentum, and
 *   losing a little is what makes the leap read as effort rather than as a hop that happens to
 *   move you. It is a cut rather than a cap, so a sprinting leap still lands faster than a
 *   jogging one.
 * - **Air control is 0.4 m/s², near nothing.** This started at 1.2 and was wrong: over the
 *   0.56 s of flight it repaid two thirds of the cut before touchdown, so the ramp the cut
 *   exists to create was over before it could be seen. It is not zero because releasing the
 *   keys in mid-air should still read as letting off, just weakly.
 * - **Landing recovers at 3.5 m/s², bounded at 0.35 s.** A 4.2 m/s run leaves the ground at
 *   3.02, touches down at 3.25 and takes ~0.27 s to come back — slow enough to watch, short
 *   enough that it is a recovery and not a penalty. Deceleration is untouched: releasing the
 *   keys on landing must still stop the character normally.
 *
 * The cut is sized to stay inside the animator's run band, which is left at 2.5 m/s. A run
 * that landed below it would flip to the walk clip for a quarter-second and flip back.
 */
const JUMP_SPEED_COST = 0.72;
const AIR_ACCELERATION = 0.4;
const LANDING_RECOVERY_S = 0.35;
const LANDING_ACCELERATION = 3.5;

/** Stamina is spent while sprinting and recovers when not. Sprint is unavailable until
 * it has recovered past this, so it cannot be stutter-tapped for free speed. */
const STAMINA_MAX_S = 6;
const STAMINA_RECOVERY_PER_S = 0.6;
const SPRINT_REARM_S = 1.5;

export interface CharacterController {
  readonly object: Object3D;
  /** Horizontal ground speed, m/s. Drives animation rate. */
  readonly speedMps: number;
  /**
   * Vertical velocity, m/s, negative while falling. With {@link speedMps} and
   * {@link headingRad} this is the controller's whole velocity vector — the honest source
   * for the network snapshot, with no divide-by-delta hazard a frame difference carries.
   */
  readonly verticalMps: number;
  /** Ground-plane heading in radians, matching the mesh's yaw. */
  readonly headingRad: number;
  readonly grounded: boolean;
  /** True on the frame the character leaves the ground. */
  readonly tookOff: boolean;
  /** True on the frame the character lands. */
  readonly landed: boolean;
  /** 0..1, for the HUD. */
  readonly stamina: number;
  readonly sprinting: boolean;
  /**
   * Multiplier on walk, run and sprint speed. Defaults to 1.
   *
   * Being drunk is the case that needs it. The drunk clips are authored at 0.63 m/s walking
   * against a sober 1.84, so a drunk character running at the sober 4.2 m/s would play a
   * stagger at triple rate — which reads as comedy, not impairment. Slowing the *character*
   * rather than only the clip is also the honest reading of "being drunk is bad for you":
   * it costs you something, instead of being a filter over the same movement.
   */
  speedScale: number;
  /**
   * Gravity off; the vertical axis is driven straight from `jumpHeld` and `sprint`. Defaults
   * to false, which is survival.
   *
   * Flight goes through the controller rather than through the mesh deliberately. The engine
   * is authoritative for position — the animator is fed a ground speed and writes a pose on
   * top of whatever the controller decided — so a feature that moved the mesh instead would
   * be overwritten by the next clip update, and would fight the animator rather than drive it.
   *
   * Jumping is disabled while this is on, and nothing is lost: you cannot usefully jump when
   * you can already fly, and it frees `Space` to mean the one thing flight actually needs.
   */
  flying: boolean;
  /**
   * Travel speed while flying: {@link FLIGHT_BOOST} times as fast, in every axis. Defaults
   * to false, and means nothing on the ground.
   *
   * Set from outside rather than read off `intent.sprint`, because it is a *latched* state
   * with a gesture behind it — double-tap `W`, hold `W` to keep it — and that gesture needs
   * a clock this file does not have. `character/flight-boost.ts` owns it, the same split
   * `flight.ts` already uses for the double-tap that got the character up here.
   */
  boosting: boolean;
  /**
   * Sprinting costs no stamina and the exhaustion lock never arms. Defaults to false.
   *
   * A separate flag rather than an infinite `STAMINA_MAX_S`, because the HUD reads
   * {@link stamina} as a fraction and a bar pinned to full by an enormous denominator is a
   * bar that quietly stops meaning anything.
   */
  unlimitedSprint: boolean;
  /**
   * Commits the character to an action it cannot walk out of.
   *
   * For `durationS` seconds the character is capped to {@link COMMIT_SPEED_MPS} and cannot
   * sprint; for the first `faceLockS` of that the heading is **pinned outright**, and after
   * it the character steers at {@link COMMIT_TURN_RATE} instead of the usual rate.
   *
   * The facing lock is what makes a punch land where you aimed it. Without it the character
   * turns to face the movement keys on the same frame the clip starts, so the swing that
   * looks like it is going forward is already pointing somewhere else — and a punch you
   * cannot aim is a punch that reads as random.
   *
   * A second call extends the commitment rather than shortening it, and re-pins the facing,
   * so a combo stays committed throughout instead of unlocking between its punches.
   *
   * Jumping is deliberately *not* blocked. It is the one escape a player reaches for, and
   * taking it away reads as the controls having stopped responding rather than as weight.
   */
  commit(durationS: number, faceLockS: number): void;
  /** Seconds left on the current commitment. Zero when the character is free. */
  readonly committedS: number;
  /**
   * Terrain height under a point, in local ENU metres. Defaults to a flat floor at `y = 0`.
   *
   * The baked city is at its true elevation — the Mission's pavement is 9 to 15 metres up —
   * so a controller with `y = 0` hardwired as the floor puts the character underground the
   * moment a real tile streams in. This is the hook that fixes that, and it is a *hook*
   * rather than a scene raycast inside this file because the controller must stay
   * Three.js-scene-agnostic: it is fed a bare `Object3D` and knows nothing about tiles.
   *
   * It is called at most twice a frame, so a query that walks the whole scene graph is too
   * expensive; the runtime's implementation raycasts one tile's ground mesh and caches.
   */
  groundHeightAt: (x: number, z: number) => number;
  /**
   * Pushes the character out of any wall the step ended inside. Defaults to a clear world.
   *
   * This exists because {@link groundHeightAt} counts a rooftop, and it has to: walk onto a
   * roof and you are standing on it. But without a wall test, walking *into* a building
   * samples the roof as the floor and snaps the character 20 metres up the side of it —
   * which reads as an invisible barrier you end up standing on top of, past the visible edge.
   *
   * Called once per frame, after the move and before the floor sample, so the ground under
   * the character is the ground where the walls have left them rather than where they aimed.
   * `feetY` is passed so the resolver can let a flyer over a roof through; the controller
   * itself has no idea how tall anything is.
   *
   * The pose handed in is reused between frames — a resolver must not retain it.
   */
  resolveWalls: (pose: WalkerPose, feetY: number) => WalkerPose;
  update(deltaS: number, intent: MoveIntent, cameraYawRad: number): void;
  teleport(x: number, y: number, z: number): void;
  /** Turns the body to a heading at once. For a scene that is placed rather than walked into. */
  face(headingRad: number): void;
}

export function createCharacterController(object: Object3D): CharacterController {
  // Heading and speed are tracked separately rather than as a velocity vector. Lerping
  // the components independently makes the *magnitude* dip whenever direction changes —
  // a hard turn passes through near-zero speed, which stalls the character mid-sprint and
  // flickers the animation across its speed thresholds. Steering a heading instead keeps
  // speed constant through a turn, so a sprint curves rather than stopping.
  let headingRad = 0;
  let speedMps = 0;
  let verticalMps = 0;
  let grounded = true;
  let tookOff = false;
  let landed = false;
  let staminaS = STAMINA_MAX_S;
  let sprintLocked = false;
  let sprinting = false;
  let speedScale = 1;
  let flying = false;
  let boosting = false;
  let unlimitedSprint = false;
  /** Flat floor at the frame origin until the runtime hands over a real terrain query. */
  let groundHeightAt: (x: number, z: number) => number = () => 0;
  /** An empty world until the runtime hands over the footprints around the player. */
  let resolveWalls: (pose: WalkerPose, feetY: number) => WalkerPose = (pose) => pose;
  let commitRemainingS = 0;
  let faceLockRemainingS = 0;
  let landingRecoveryS = 0;

  // Reused every frame. Allocating vectors in the update loop is how a game acquires a
  // sawtooth heap profile and a stutter every few seconds.
  const desired = new Vector3();
  const walkerPose = { x: 0, z: 0 };
  const facing = new Euler(0, 0, 0, 'YXZ');
  const targetQuat = new Quaternion();

  return {
    object,

    get speedMps(): number {
      return speedMps;
    },

    get verticalMps(): number {
      return verticalMps;
    },

    get headingRad(): number {
      return headingRad;
    },

    get grounded(): boolean {
      return grounded;
    },

    get tookOff(): boolean {
      return tookOff;
    },

    get landed(): boolean {
      return landed;
    },

    get stamina(): number {
      return staminaS / STAMINA_MAX_S;
    },

    get sprinting(): boolean {
      return sprinting;
    },

    get speedScale(): number {
      return speedScale;
    },

    set speedScale(next: number) {
      // A zero or negative scale would leave the character unable to move with no visible
      // cause, so the floor is a slow shuffle rather than a standstill.
      speedScale = Math.max(0.1, next);
    },

    get flying(): boolean {
      return flying;
    },

    set flying(next: boolean) {
      if (next === flying) {
        return;
      }
      flying = next;
      // Leaving flight drops the commanded climb rate rather than carrying it into the fall,
      // so switching back to survival mid-ascent starts from rest and falls, instead of
      // coasting upward on a velocity nothing is producing any more.
      verticalMps = 0;
    },

    get boosting(): boolean {
      return boosting;
    },

    set boosting(next: boolean) {
      boosting = next;
    },

    get unlimitedSprint(): boolean {
      return unlimitedSprint;
    },

    set unlimitedSprint(next: boolean) {
      unlimitedSprint = next;
    },

    get groundHeightAt(): (x: number, z: number) => number {
      return groundHeightAt;
    },

    set groundHeightAt(next: (x: number, z: number) => number) {
      groundHeightAt = next;
    },

    get resolveWalls(): (pose: WalkerPose, feetY: number) => WalkerPose {
      return resolveWalls;
    },

    set resolveWalls(next: (pose: WalkerPose, feetY: number) => WalkerPose) {
      resolveWalls = next;
    },

    get committedS(): number {
      return commitRemainingS;
    },

    commit(durationS: number, faceLockS: number): void {
      commitRemainingS = Math.max(commitRemainingS, durationS);
      // Clamped to the commitment: a lock outliving it would leave the character free to
      // run at full speed while still unable to turn, which is the worst of both.
      faceLockRemainingS = Math.max(0, Math.min(faceLockS, commitRemainingS));
    },

    teleport(x: number, y: number, z: number): void {
      object.position.set(x, y, z);
      speedMps = 0;
      verticalMps = 0;
      grounded = y <= 0;
      commitRemainingS = 0;
      faceLockRemainingS = 0;
      landingRecoveryS = 0;
    },

    face(next: number): void {
      headingRad = next;
      object.rotation.set(0, next, 0);
    },

    update(deltaS: number, intent: MoveIntent, cameraYawRad: number): void {
      const wantsMove = intent.x !== 0 || intent.z !== 0;

      commitRemainingS = Math.max(0, commitRemainingS - deltaS);
      faceLockRemainingS = Math.max(0, faceLockRemainingS - deltaS);
      const committed = commitRemainingS > 0;

      // Camera-relative. Forward is the camera's heading projected onto the ground; the
      // character then turns to face wherever that points, which is why there is no
      // walk-backwards clip — pressing S simply aims the character at the camera.
      const sin = Math.sin(cameraYawRad);
      const cos = Math.cos(cameraYawRad);
      desired.set(intent.x * cos - intent.z * sin, 0, -intent.x * sin - intent.z * cos);

      // `unlimitedSprint` is folded into the *permission* rather than bolted on after it, so
      // switching into creative while already exhausted hands the sprint back on the same
      // frame instead of after the 1.5 s re-arm. The mode removes the constraint; it does not
      // wait it out.
      //
      // Flight is excluded outright: in the air `Shift` is descent, not sprint, and the fast
      // state is the latch — see {@link boosting}. Leaving it in would mean coming down and
      // speeding up on the same key, and would spend stamina on hanging in the air.
      const canSprint =
        !flying &&
        intent.sprint &&
        wantsMove &&
        !committed &&
        (unlimitedSprint || (!sprintLocked && staminaS > 0));
      sprinting = canSprint;
      // Nothing about flight is tiring, so the boost costs no stamina and never locks out —
      // one that ran out halfway across the bay would strand you over it.
      const boosted = flying && boosting;

      if (unlimitedSprint) {
        // Pinned to the top rather than merely left alone, so the HUD's stamina bar reads
        // full — and so dropping back to survival starts from a fresh bar rather than from
        // whatever was left when the mode changed.
        staminaS = STAMINA_MAX_S;
        sprintLocked = false;
      } else if (canSprint) {
        staminaS = Math.max(0, staminaS - deltaS);
        if (staminaS === 0) {
          // Lock until meaningfully recovered, so an exhausted sprint cannot be
          // re-triggered by mashing Shift.
          sprintLocked = true;
        }
      } else {
        staminaS = Math.min(STAMINA_MAX_S, staminaS + deltaS * STAMINA_RECOVERY_PER_S);
        if (sprintLocked && staminaS >= SPRINT_REARM_S) {
          sprintLocked = false;
        }
      }

      // The mesh faces +z in bind pose, so atan2(x, z) is the yaw that points it along the
      // desired direction. Computed before the speed cap because the cap depends on it.
      const targetHeading = wantsMove ? Math.atan2(desired.x, desired.z) : headingRad;
      const headingError = shortestAngle(headingRad, targetHeading);

      // Turning costs speed, but only some of it. Scaling by cos(error) alone would take a
      // 180 down to zero and stall the character mid-sprint; lifting the floor to 0.7 keeps
      // the turn continuous while still making a hard change of direction cost something.
      const alignment = (Math.cos(headingError) + 1) / 2;
      const cap = TURN_SPEED_FLOOR + (1 - TURN_SPEED_FLOOR) * alignment;

      // The commitment is a ceiling rather than a replacement, so it composes with
      // `speedScale`: a drunk character throwing a punch keeps the slower of the two.
      // A boost in the air is not a sprint, it is a travel speed — see {@link FLIGHT_BOOST}.
      const boost = boosted ? FLIGHT_BOOST : 1;
      const free = (canSprint || boosted ? SPRINT_SPEED_MPS : RUN_SPEED_MPS) * speedScale * boost;
      const full = committed ? Math.min(free, COMMIT_SPEED_MPS) : free;
      // A key is all or nothing and a stick is not: half a push is a stroll. Capped because a
      // normalised diagonal lands a hair either side of one.
      const push = Math.min(1, Math.hypot(intent.x, intent.z));
      const targetSpeed = wantsMove ? full * cap * push : 0;
      // Speeding up and slowing down are different rates, and only speeding up is affected by
      // the air and by the landing — a character who cannot brake on touchdown is a character
      // who slides through the wall he was trying to stop at.
      let rate: number;
      if (!grounded && !flying) {
        // Flight is exempt: the air penalty exists to stop a jump from being steered like a
        // walk, and applying it to a character who is *meant* to be up there would leave
        // creative accelerating at 0.4 m/s² — around a minute to reach its own top speed.
        rate = AIR_ACCELERATION;
      } else if (targetSpeed > speedMps) {
        rate = landingRecoveryS > 0 ? LANDING_ACCELERATION : ACCELERATION;
      } else {
        rate = DECELERATION;
      }
      speedMps = approach(speedMps, targetSpeed, rate * deltaS);

      // Steer the heading toward the requested direction. Speed is capped rather than
      // zeroed above, so a turn at a sprint stays a sprint — the character curves around
      // and slows a little instead of stopping dead.
      if (wantsMove && faceLockRemainingS <= 0) {
        // The snap is suppressed while committed. A commitment holds the character near
        // walking pace, which is under the snap threshold, so leaving it in would hand back
        // an instant 180 — exactly the thing the commitment exists to prevent.
        if (speedMps < SNAP_SPEED_MPS && !committed) {
          headingRad = targetHeading;
        } else {
          const step = (committed ? COMMIT_TURN_RATE : TURN_RATE) * deltaS;
          headingRad +=
            Math.abs(headingError) <= step ? headingError : Math.sign(headingError) * step;
        }
      }

      landingRecoveryS = Math.max(0, landingRecoveryS - deltaS);

      if (flying) {
        // Commanded, not integrated: `Space` up, `Shift` down, nothing means hover. Both at
        // once cancels, which is the honest reading of "you asked for both".
        //
        // `Shift` and `C` both descend. `Shift` is the binding a player arrives with and `C`
        // is the one this had before it; keeping the old one costs a boolean and saves the
        // hands that already learned it.
        //
        // `tookOff` stays false throughout. It is the signal the runtime plays a jump clip
        // off, and a character who leaves the ground by flying has not jumped.
        const descending = intent.descendHeld || intent.sprint;
        verticalMps = ((intent.jumpHeld ? 1 : 0) - (descending ? 1 : 0)) * FLIGHT_SPEED_MPS * boost;
        tookOff = false;
        if (verticalMps > 0) {
          // Leaving the ground under power is still leaving the ground. `grounded` is
          // otherwise only ever cleared by the jump branch, which flight skips — so without
          // this the character rises with `grounded` still true, the ground clamp below never
          // reads as a landing, and switching flight off at altitude leaves him hanging there
          // because gravity is gated on the same flag.
          grounded = false;
        }
      } else {
        if (grounded && intent.edges.jump) {
          verticalMps = JUMP_SPEED_MPS;
          grounded = false;
          tookOff = true;
          // Charged once, on the frame of the push. Applying it per-frame while airborne would
          // make a long fall cost more than a jump, which is backwards.
          speedMps *= JUMP_SPEED_COST;
        } else {
          tookOff = false;
        }
        if (!grounded) {
          verticalMps += GRAVITY_MPS2 * deltaS;
        }
      }

      // Travel along the heading, not along the raw input. This is what makes the turn an
      // arc rather than a sideways snap.
      object.position.x += Math.sin(headingRad) * speedMps * deltaS;
      object.position.z += Math.cos(headingRad) * speedMps * deltaS;
      object.position.y += verticalMps * deltaS;

      // Walls before the floor. Resolving horizontally first means the height sampled below
      // is the height of whatever the character has been pushed onto, so clipping a corner
      // reads as sliding along a wall instead of stepping up onto its roof.
      walkerPose.x = object.position.x;
      walkerPose.z = object.position.z;
      const resolved = resolveWalls(walkerPose, object.position.y);
      object.position.x = resolved.x;
      object.position.z = resolved.z;

      landed = false;
      // Sampled after the move, so the floor is the one under where the character now is
      // rather than where it was — walking up a hill has to raise the floor on the same
      // frame the step lands, or every step up reads as a fall through the pavement.
      const floorY = groundHeightAt(object.position.x, object.position.z);
      if (object.position.y <= floorY) {
        object.position.y = floorY;
        verticalMps = 0;
        landed = !grounded;
        grounded = true;
        // Not while flying. The recovery ramp is the cost of a ballistic arc you cannot steer
        // out of; a controlled descent has no impact to absorb, and charging it anyway drops
        // creative to 3.5 m/s² of acceleration every time you touch the pavement.
        if (landed && !flying) {
          landingRecoveryS = LANDING_RECOVERY_S;
        }
      } else if (grounded && !flying) {
        // The floor went down under a character who was standing on it. A slope is followed; a
        // roof edge is not. Without this gravity never starts and they walk off along the air.
        if (object.position.y - floorY <= Math.max(STEP_DOWN_M, speedMps * deltaS * 1.5)) {
          object.position.y = floorY;
        } else {
          grounded = false;
        }
      }

      facing.y = headingRad;
      targetQuat.setFromEuler(facing);
      object.quaternion.copy(targetQuat);
    },
  };
}

/** Signed shortest rotation from `from` to `to`, in (-PI, PI]. Without this a turn past
 * the ±PI seam spins the long way round. */
function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let delta = (to - from) % twoPi;
  if (delta > Math.PI) {
    delta -= twoPi;
  } else if (delta < -Math.PI) {
    delta += twoPi;
  }
  return delta;
}

function approach(current: number, target: number, maxDelta: number): number {
  const difference = target - current;
  if (Math.abs(difference) <= maxDelta) {
    return target;
  }
  return current + Math.sign(difference) * maxDelta;
}
