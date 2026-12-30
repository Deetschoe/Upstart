import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { STILL_INTENT, type InputEdges, type MoveIntent } from '../input/keyboard.js';

import {
  COMMIT_SPEED_MPS,
  FLIGHT_BOOST,
  FLIGHT_SPEED_MPS,
  RUN_SPEED_MPS,
  SPRINT_SPEED_MPS,
  createCharacterController,
} from './controller.js';

// Borrowed rather than spelled out. Every new edge used to break this file for no reason
// other than that it listed them all, and "nothing is pressed" is exactly what `STILL_INTENT`
// already means.
const NO_EDGES: InputEdges = STILL_INTENT.edges;

function intent(partial: Partial<MoveIntent> = {}): MoveIntent {
  return {
    x: 0,
    z: 0,
    sprint: false,
    sprintHeld: false,
    punchHeld: false,
    jumpHeld: false,
    descendHeld: false,
    lookBackHeld: false,
    skipHeld: false,
    hornHeld: false,
    focusHeld: false,
    bothPedals: 0,
    edges: NO_EDGES,
    slot: null,
    ...partial,
  };
}

/** 60 Hz. Every assertion below is in wall-clock seconds, not frames. */
const STEP_S = 1 / 60;

function run(
  controller: ReturnType<typeof createCharacterController>,
  seconds: number,
  moveIntent: MoveIntent,
  onStep?: () => void,
): void {
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP_S) {
    controller.update(STEP_S, moveIntent, 0);
    onStep?.();
  }
}

describe('character controller', () => {
  it('keeps a sprint alive through a hard turn, at a cost', () => {
    // The reported glitch: turning while sprinting used to stall the character. Lerping a
    // velocity vector's components makes the magnitude dip toward zero as the direction
    // flips, which drops speed through the animator's thresholds mid-stride.
    //
    // A turn is not free either — without a cost you zig-zag across the map at top speed.
    // The contract is a floor, not a constant: never below 70%, and back to full once the
    // heading has come round.
    const controller = createCharacterController(new Object3D());
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);

    let lowest = Number.POSITIVE_INFINITY;
    // A full reversal, the worst case the cap has to survive.
    run(controller, 1, intent({ z: 1, sprint: true }), () => {
      lowest = Math.min(lowest, controller.speedMps);
    });

    expect(lowest).toBeGreaterThan(SPRINT_SPEED_MPS * 0.69);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);
  });

  it('turns fast enough to feel responsive and slow enough to see', () => {
    // Both halves are complaints that were actually made. Too slow reads as the character
    // drifting rather than responding; too fast reads as a teleport to a new facing, and a
    // 180 in particular then looks like a glitch to the right rather than a spin.
    const quarter = createCharacterController(new Object3D());
    run(quarter, 1, intent({ z: -1 }));
    const from = quarter.headingRad;
    run(quarter, 0.2, intent({ x: 1 }));
    expect(Math.abs(shortest(quarter.headingRad - from))).toBeCloseTo(Math.PI / 2, 2);

    const half = createCharacterController(new Object3D());
    run(half, 1, intent({ z: -1 }));
    const start = half.headingRad;
    // Not yet round at a fifth of a second: the turn is visible rather than instant.
    run(half, 0.2, intent({ z: 1 }));
    expect(Math.abs(shortest(half.headingRad - start))).toBeLessThan(Math.PI * 0.75);
    // Round by four tenths.
    run(half, 0.2, intent({ z: 1 }));
    expect(Math.abs(shortest(half.headingRad - start))).toBeCloseTo(Math.PI, 2);
  });

  it('turns the short way across the heading seam', () => {
    // Heading wraps at +/-PI. Without a signed shortest-angle step, a turn that crosses the
    // seam spins the long way round — a full visible pirouette for a small input change.
    const controller = createCharacterController(new Object3D());
    run(controller, 1, intent({ x: -0.05, z: 1 }));
    const before = controller.headingRad;

    let travelled = 0;
    let previous = before;
    run(controller, 0.5, intent({ x: 0.05, z: 1 }), () => {
      travelled += Math.abs(shortest(controller.headingRad - previous));
      previous = controller.headingRad;
    });

    // The two headings are ~0.1 rad apart across the seam. Going the long way is ~6.2.
    expect(travelled).toBeLessThan(0.5);
  });

  it('reports takeoff and landing exactly once per jump', () => {
    const controller = createCharacterController(new Object3D());
    let takeoffs = 0;
    let landings = 0;
    const count = (): void => {
      if (controller.tookOff) {
        takeoffs += 1;
      }
      if (controller.landed) {
        landings += 1;
      }
    };

    // The keyboard reports `jump` as a one-frame edge, so that is how it is fed here.
    controller.update(STEP_S, intent({ edges: { ...NO_EDGES, jump: true } }), 0);
    count();
    expect(controller.grounded).toBe(false);

    // A jump edge arriving mid-air must be dropped rather than queued or re-triggered:
    // re-entering the takeoff branch every frame is what would restart the clip forever.
    run(controller, 0.3, intent({ edges: { ...NO_EDGES, jump: true } }), count);
    expect(controller.grounded).toBe(false);

    run(controller, 1, intent(), count);

    expect(takeoffs).toBe(1);
    expect(landings).toBe(1);
    expect(controller.grounded).toBe(true);
  });

  it('scales every gait by speedScale, and refuses to be scaled to a standstill', () => {
    // Being drunk slows the character rather than only slowing the clip, so that the drunk
    // pack's 0.63 m/s shuffle is not played at triple rate over a full-speed sprint.
    const controller = createCharacterController(new Object3D());
    controller.speedScale = 0.5;
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS * 0.5, 3);

    // A zero scale would strand the player with no visible cause.
    controller.speedScale = 0;
    run(controller, 2, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeGreaterThan(0);
  });

  it('accepts sprint only until stamina runs out, then locks it', () => {
    const controller = createCharacterController(new Object3D());
    run(controller, 7, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);

    // Releasing and immediately re-pressing must not restore the sprint — otherwise
    // stutter-tapping Shift buys unlimited speed for free.
    run(controller, 0.5, intent({ z: -1 }));
    run(controller, 0.2, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);

    // It does come back, once enough has actually recovered.
    run(controller, 4, intent({ z: -1 }));
    run(controller, 0.2, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(true);
  });

  it('charges a jump some speed and gives it back over a visible ramp', () => {
    // A leap used to be free — speed went through the air untouched, and ground acceleration
    // repaid any shortfall in under a twentieth of a second, so landing was a step change with
    // no ramp behind it. That step is the pop you can see when the run loop resumes.
    const controller = createCharacterController(new Object3D());
    const forward = intent({ z: -1 });
    run(controller, 2, forward);
    expect(controller.speedMps).toBeCloseTo(RUN_SPEED_MPS, 3);

    controller.update(STEP_S, { ...forward, edges: { ...NO_EDGES, jump: true } }, 0);
    const airborne = controller.speedMps;
    expect(airborne).toBeLessThan(RUN_SPEED_MPS * 0.8);
    // And it stays paid for. Air control at the first value tried repaid two thirds of the
    // cut before touchdown, so the ramp was over before anyone could see it.
    run(controller, 0.5, forward);
    expect(controller.grounded).toBe(false);
    expect(controller.speedMps).toBeLessThan(RUN_SPEED_MPS * 0.8);
    // Never below the animator's run exit, or the gait flips to a walk and back mid-jump.
    expect(controller.speedMps).toBeGreaterThan(2.5);

    // The recovery has to be watchable: still short of full a fifth of a second after landing.
    run(controller, 0.1, forward);
    expect(controller.grounded).toBe(true);
    run(controller, 0.15, forward);
    expect(controller.speedMps).toBeLessThan(RUN_SPEED_MPS);
    expect(controller.speedMps).toBeGreaterThan(airborne);
    // And it does finish, rather than leaving the character permanently slower.
    run(controller, 0.5, forward);
    expect(controller.speedMps).toBeCloseTo(RUN_SPEED_MPS, 3);
  });

  it('still brakes at full rate on landing', () => {
    // The landing ramp slows getting *faster*, not stopping. A character who cannot brake on
    // touchdown slides through whatever he was trying to stop at.
    const controller = createCharacterController(new Object3D());
    run(controller, 2, intent({ z: -1 }));
    controller.update(STEP_S, { ...intent({ z: -1 }), edges: { ...NO_EDGES, jump: true } }, 0);
    run(controller, 0.6, intent({ z: -1 }));
    expect(controller.grounded).toBe(true);

    run(controller, 0.12, intent());
    expect(controller.speedMps).toBe(0);
  });

  it('caps how far a committed character actually travels', () => {
    // The requirement is about metres, not about playback rate: throwing a punch while
    // jogging away from what you are punching is what made combat feel weightless. The clip
    // keeps its authored speed; the *body* barely moves.
    const controller = createCharacterController(new Object3D());
    const forward = intent({ z: -1, sprint: true });
    run(controller, 2, forward);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);

    controller.commit(1, 0.2);
    const from = controller.object.position.z;
    // Stopped a little short of the full second, so the assertions describe the commitment
    // rather than the frame it expires on.
    run(controller, 0.9, forward);

    expect(controller.sprinting).toBe(false);
    expect(controller.speedMps).toBeCloseTo(COMMIT_SPEED_MPS, 3);
    // A free second at a sprint covers 6.4 m. Some of this second is spent decelerating out
    // of that sprint, which is why the bound is 2 rather than 1.1.
    expect(Math.abs(controller.object.position.z - from)).toBeLessThan(2);

    // And it ends by itself, without anything having to release it.
    run(controller, 1, forward);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);
  });

  it('pins the facing for the lock, then lets it turn slowly', () => {
    const controller = createCharacterController(new Object3D());
    run(controller, 1, intent({ z: -1 }));
    const aimed = controller.headingRad;

    controller.commit(1, 0.2);
    // A full reversal requested on every frame of the lock, and the punch still lands where
    // it was aimed. Exactly equal, not approximately: pinned means pinned.
    run(controller, 0.15, intent({ z: 1 }));
    expect(controller.headingRad).toBe(aimed);

    // Past the lock it steers again, at roughly a third of the usual rate — enough to track
    // someone backing away, not enough to spin through the swing. The free rate would have
    // covered 2.7 rad in this window and finished the reversal outright.
    run(controller, 0.3, intent({ z: 1 }));
    const turned = Math.abs(shortest(controller.headingRad - aimed));
    expect(turned).toBeGreaterThan(0.1);
    expect(turned).toBeLessThan(1);
  });

  it('takes the slower of the commitment and speedScale rather than replacing it', () => {
    // A drunk character throwing a punch must not be *sped up* by the punch. The cap is a
    // ceiling, so at a scale this low the drunk shuffle is what wins.
    const controller = createCharacterController(new Object3D());
    controller.speedScale = 0.2;
    controller.commit(2, 0);
    run(controller, 1, intent({ z: -1, sprint: true }));
    expect(controller.speedMps).toBeCloseTo(RUN_SPEED_MPS * 0.2, 3);
  });

  it('still lets a committed character jump', () => {
    // Deliberate: it is the one escape a player reaches for, and taking it away reads as the
    // controls having stopped responding rather than as weight.
    const controller = createCharacterController(new Object3D());
    controller.commit(1, 0.2);
    controller.update(STEP_S, intent({ edges: { ...NO_EDGES, jump: true } }), 0);
    expect(controller.grounded).toBe(false);
  });

  it('climbs, hovers and descends while flying, and never through the floor', () => {
    const controller = createCharacterController(new Object3D());
    controller.flying = true;

    // `Space` held, not tapped: an edge cannot express a sustained climb.
    run(controller, 1, intent({ jumpHeld: true }));
    expect(controller.object.position.y).toBeCloseTo(FLIGHT_SPEED_MPS, 1);
    expect(controller.grounded).toBe(false);

    // Nothing held is a hover, not a fall. Gravity is off, so altitude is held rather than
    // fought for — which is the difference between flying and jumping repeatedly.
    const held = controller.object.position.y;
    run(controller, 2, intent());
    expect(controller.object.position.y).toBeCloseTo(held, 6);

    // `C` descends, and the ground still stops the character.
    run(controller, 4, intent({ descendHeld: true }));
    expect(controller.object.position.y).toBe(0);
    expect(controller.grounded).toBe(true);
  });

  it('boosts flight by 5x while the latch is engaged, in both axes', () => {
    // The vertical is boosted with the horizontal because Twin Peaks is 280 m of hill you
    // would otherwise fly into at 32 m/s while climbing at 8.
    const climb = createCharacterController(new Object3D());
    climb.flying = true;
    climb.boosting = true;
    run(climb, 1, intent({ jumpHeld: true }));

    expect(climb.object.position.y).toBeCloseTo(FLIGHT_SPEED_MPS * FLIGHT_BOOST, 1);

    const cruise = createCharacterController(new Object3D());
    cruise.flying = true;
    cruise.boosting = true;
    run(cruise, 3, intent({ z: 1 }));

    expect(cruise.speedMps).toBeCloseTo(SPRINT_SPEED_MPS * FLIGHT_BOOST, 1);
  });

  it('descends on Shift while flying, and sprints on it on the ground', () => {
    // One key, two states, and the states never overlap: you cannot sprint in the air and
    // there is nothing to descend to on the ground. This is where Minecraft puts it, which
    // is the whole argument for it — the boost moved to a double-tap of `W` to make room.
    const airborne = createCharacterController(new Object3D());
    airborne.flying = true;
    airborne.teleport(0, 40, 0);
    run(airborne, 1, intent({ sprint: true }));

    expect(airborne.object.position.y).toBeCloseTo(40 - FLIGHT_SPEED_MPS, 1);

    const grounded = createCharacterController(new Object3D());
    run(grounded, 3, intent({ z: 1, sprint: true }));

    expect(grounded.sprinting).toBe(true);
    expect(grounded.object.position.y).toBe(0);
  });

  it('ignores the latch on the ground', () => {
    // The runtime drops it on landing, but the controller does not depend on that: `boosting`
    // is a flight speed, and 32 m/s on foot is a car.
    const controller = createCharacterController(new Object3D());
    controller.boosting = true;
    run(controller, 3, intent({ z: 1 }));

    expect(controller.speedMps).toBeCloseTo(RUN_SPEED_MPS, 1);
  });

  it('does not boost a sprint on the ground', () => {
    // Five times running speed is 32 m/s. That is a car, and it is not what Shift means down
    // here — the boost is a travel speed for a city you are flying over.
    const controller = createCharacterController(new Object3D());
    run(controller, 3, intent({ z: 1, sprint: true }));

    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 1);
  });

  it('does not spend stamina on a boost', () => {
    // Stamina is the cost of running. Hanging in the air is not running, and a boost that
    // ran out over the bay would strand you there — eight seconds is longer than the six the
    // bar holds on the ground.
    const controller = createCharacterController(new Object3D());
    controller.flying = true;
    controller.boosting = true;
    run(controller, 8, intent({ z: 1 }));

    expect(controller.stamina).toBe(1);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS * FLIGHT_BOOST, 1);
  });

  it('does not report a takeoff for leaving the ground under power', () => {
    // `tookOff` is what the runtime plays a jump clip off. A character who flew away has not
    // jumped, and playing the hop at him would drop him back into a crouch he never made.
    const controller = createCharacterController(new Object3D());
    controller.flying = true;
    let takeoffs = 0;

    run(controller, 1, intent({ jumpHeld: true, edges: { ...NO_EDGES, jump: true } }), () => {
      if (controller.tookOff) {
        takeoffs += 1;
      }
    });

    expect(takeoffs).toBe(0);
    expect(controller.object.position.y).toBeGreaterThan(1);
  });

  it('steers at full acceleration in the air while flying', () => {
    // The air penalty is 0.4 m/s², which exists so a jump cannot be steered like a walk. Left
    // in, creative would take the better part of a minute to reach its own top speed.
    const controller = createCharacterController(new Object3D());
    controller.flying = true;
    run(controller, 0.5, intent({ jumpHeld: true }));

    run(controller, 0.3, intent({ z: -1, jumpHeld: true }));

    expect(controller.grounded).toBe(false);
    expect(controller.speedMps).toBeCloseTo(RUN_SPEED_MPS, 3);
  });

  it('falls when flight is switched off mid-air, without coasting on the climb', () => {
    // Dropping back to survival has to hand the character to gravity on the same frame.
    // Carrying the commanded climb rate over would send him further *up* for half a second
    // after the mode that produced it stopped existing.
    const controller = createCharacterController(new Object3D());
    controller.flying = true;
    run(controller, 1, intent({ jumpHeld: true }));
    const apex = controller.object.position.y;

    controller.flying = false;
    run(controller, 0.2, intent({ jumpHeld: true }));

    expect(controller.object.position.y).toBeLessThan(apex);
  });

  it('sprints for free when told to, and charges for it again when not', () => {
    const controller = createCharacterController(new Object3D());
    controller.unlimitedSprint = true;

    // Well past the six seconds that empties the bar in survival.
    run(controller, 20, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(true);
    expect(controller.stamina).toBe(1);
    expect(controller.speedMps).toBeCloseTo(SPRINT_SPEED_MPS, 3);

    // And survival gets its cost back immediately, from a full bar rather than from whatever
    // was left when the mode changed.
    controller.unlimitedSprint = false;
    run(controller, 7, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);
  });

  it('hands the sprint back on the same frame it is made unlimited', () => {
    // Switching into creative while exhausted must not leave the player waiting out a 1.5 s
    // re-arm that the mode is supposed to have removed.
    const controller = createCharacterController(new Object3D());
    run(controller, 7, intent({ z: -1, sprint: true }));
    expect(controller.sprinting).toBe(false);

    controller.unlimitedSprint = true;
    controller.update(STEP_S, intent({ z: -1, sprint: true }), 0);

    expect(controller.sprinting).toBe(true);
  });

  it('extends a commitment rather than shortening it', () => {
    // The combo re-commits mid-punch. Taking the second call at face value would cut a
    // two-second combo down to the jab it was chained from.
    const controller = createCharacterController(new Object3D());
    controller.commit(2, 0.2);
    run(controller, 0.5, intent());
    controller.commit(0.1, 0.2);
    expect(controller.committedS).toBeGreaterThan(1.4);
  });

  it('keeps its feet on the ground down a hill, at a walk and at a sprint', () => {
    for (const sprint of [false, true]) {
      const body = new Object3D();
      const controller = createCharacterController(body);
      // One in three, steeper than any street in the city.
      const heightAt = (_x: number, z: number): number => 40 + z / 3;
      controller.groundHeightAt = heightAt;
      controller.teleport(0, heightAt(0, 0), 0);
      run(controller, 0.2, intent());
      run(controller, 3, intent({ z: 1, sprint }), () => {
        expect(controller.grounded).toBe(true);
        expect(body.position.y).toBeCloseTo(heightAt(0, body.position.z), 5);
      });
      expect(body.position.z).toBeLessThan(-5);
    }
  });

  it('falls off the edge of a roof instead of walking on the air', () => {
    const body = new Object3D();
    const controller = createCharacterController(body);
    controller.groundHeightAt = (_x, z) => (z > -3 ? 8 : 0);
    controller.teleport(0, 8, 0);
    let fell = false;
    run(controller, 4, intent({ z: 1 }), () => {
      fell ||= !controller.grounded && body.position.y < 7 && body.position.y > 1;
    });
    expect(body.position.z).toBeLessThan(-3);
    expect(fell).toBe(true);
    expect(body.position.y).toBe(0);
    expect(controller.grounded).toBe(true);
  });
});

/** Wraps a difference into (-PI, PI], so tests compare turns rather than raw angles. */
function shortest(delta: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = delta % twoPi;
  if (wrapped > Math.PI) {
    wrapped -= twoPi;
  } else if (wrapped < -Math.PI) {
    wrapped += twoPi;
  }
  return wrapped;
}
