/**
 * Some nights a man in an orange suit stands in the middle of Valencia Street with a telescope as
 * long as he is, and lets anybody look through it who waits their turn. Nothing says so anywhere.
 */

import type { WorldHost } from '../runtime/world-layer.js';

import { createEyepiece } from './eyepiece.js';
import { buildFigure, somebody } from './folk-shapes.js';
import type { Actor } from './folk.js';
import { createLine, LOOK_S, LOST_M, type LineRules, type Spot, type Waiting } from './line.js';
import { eveningOf, isAskedFor, isHisEvening, isOutLate } from './night.js';
import { hold, marvel, peer, point, reach, smooth, stand, tell, walk } from './poses.js';
import { CASE, CONES, conesFigure, EYE, lanternFigure, scopeFigure } from './scope-shapes.js';
import { yawOf, type Playing, type Scene, type Stage } from './stage.js';

/** Where the foot of the telescope is: between the lanes, uphill of 21st, looking south. */
export const AT: Spot = Object.freeze({ u: 0.2, v: 630 });
const VIEWER: Spot = Object.freeze({ u: AT.u + EYE.x - 0.36, v: AT.v + EYE.z });
export const HIM: Spot = Object.freeze({ u: 0.88, v: AT.v + 0.75 });
const PEOPLE = 12;
/** Only the tip counts: nobody minds the wing of a car over the foot of a cone. */
export const CONE_M = 0.03;
/** Metres of the way for a left and a right. */
const STRIDE_M = 1.35;
/** How near the line somebody has to be to stand in it. */
const JOIN_M = 1.9;
/** At the telescope the player is let go of when they step away this far. */
const STEP_AWAY_M = 0.75;

export const RULES: LineRules = Object.freeze({
  eye: VIEWER,
  first: { u: -0.58, v: AT.v - 1.35 },
  stepM: 0.95,
  marvel: { u: VIEWER.u - 0.12, v: VIEWER.v + 1.15 },
  talk: [
    { u: -0.65, v: AT.v + 3.7 },
    { u: 0.4, v: AT.v + 3.4 },
    { u: 0.7, v: AT.v + 4.5 },
    { u: -0.25, v: AT.v + 5 },
    { u: -0.7, v: AT.v + 6 },
  ],
  round: [
    { u: 5.4, v: AT.v + 6.4 },
    { u: 9.5, v: AT.v + 5.6 },
    { u: 9.6, v: AT.v - 11.6 },
    { u: 5.2, v: AT.v - 13 },
    { u: 0.9, v: AT.v - 12.4 },
  ],
  at: { u: AT.u, v: AT.v + 0.6 },
});

const suit = (): ReturnType<typeof somebody> =>
  somebody(
    77,
    {
      skin: 0xd9a27c,
      hair: 0xc9c4bc,
      cut: 'curls',
      beard: true,
      top: 0xe8702a,
      legs: 0xe8702a,
      shoes: 0xf1ede2,
      glasses: true,
      shortSleeves: false,
      isSuit: true,
    },
    true,
  );

function pose(actor: Actor, one: Waiting, n: number, t: number): void {
  const { pose: body } = actor;
  if (one.isWalking && one.doing !== 'marvels') {
    walk(body, one.walkedM / STRIDE_M, 0.8);
    if (one.doing === 'strolls' && n % 3 === 0) body.look = Math.sin(t * 0.7 + n) * 0.4;
    return;
  }
  stand(body, t, n * 3 + 1);
  switch (one.doing) {
    case 'waits':
      if (n % 4 === 1) hold(body, t, n);
      // Now and then somebody looks up to see whether they can see it from here.
      else if (Math.sin(t * 0.21 + n * 2.1) > 0.8) body.up += 0.5;
      else if (n % 3 === 0) tell(body, t, n, Math.max(0, Math.sin(t * 0.4 + n)) * 0.6);
      return;
    case 'looks':
      peer(body, t, Math.min(one.forS / 0.8, (LOOK_S - one.forS) / 0.5), EYE.y);
      return;
    case 'marvels':
      marvel(body, t, one.forS / 0.45);
      return;
    case 'talks': {
      const turn = Math.sin(one.forS * 0.9 + n * 1.7);
      if (turn > 0.35) point(body, t, (turn - 0.35) * 3);
      else tell(body, t, n, 0.9);
      return;
    }
    case 'strolls':
  }
}

export function stargazerOf(host: WorldHost): Scene {
  const isAsked = isAskedFor();
  return {
    ...AT,
    isCrowd: true,
    corners: 60_000,
    isOn(minutes): boolean {
      if (isAsked) return true;
      return isOutLate(minutes) && isHisEvening(eveningOf(host.skyMs?.() ?? 0));
    },
    *open(stage: Stage) {
      const things = [scopeFigure(), conesFigure()].map((figure, n) => {
        const actor = stage.add(figure, 1, false, 0.17);
        if (actor !== null) {
          stage.put(actor, n === 0 ? AT.u : 0, AT.v);
          actor.yawRad = yawOf(0, 1);
        }
        return actor;
      });
      const lantern = stage.add(lanternFigure(), 1, false, 1);
      if (lantern !== null) {
        stage.put(lantern, AT.u + CASE.x - 0.1, AT.v + CASE.z + 0.27, things[0] === null ? 0 : 0.445);
      } // prettier-ignore
      stage.block(AT.u, AT.v + 0.1, 0.3, 1);
      stage.block(AT.u, AT.v + 0.85, 0.34, 1.7);
      stage.block(AT.u + CASE.x, AT.v + CASE.z, 0.26, 0.6);
      for (const [u, z] of CONES) stage.block(u, AT.v + z, CONE_M, 0.6);
      yield;
      const him = stage.add(buildFigure(suit()), 1.03, false, 0.2);
      yield;
      const line = createLine(PEOPLE, RULES);
      const actors: (Actor | null)[] = [];
      for (let n = 0; n < line.people.length; n += 1) {
        const clothes = somebody(300 + n * 5, n % 4 === 1 ? { holds: 'cup' } : {});
        actors.push(stage.add(buildFigure(clothes), 0.94 + ((n * 7) % 10) * 0.012, false, 0.19));
        yield;
      }
      return playing(host, stage, line, actors, him);
    },
  };
}

function playing(
  host: WorldHost,
  stage: Stage,
  line: ReturnType<typeof createLine>,
  actors: readonly (Actor | null)[],
  him: Actor | null,
): Playing {
  const eyepiece = createEyepiece(host);
  const player = { u: 0, v: 0 };
  let isAfoot = false;
  let leashM = LOST_M;
  let wasTurn = false;
  /** Since the player looked through it. */
  let nodS = Infinity;

  /** How far the player is from the nearest who waits, or from the end of the line. */
  function awayFromLine(): number {
    let away = Math.hypot(player.u - line.end.u, player.v - line.end.v);
    for (const one of line.people) {
      if (one.doing !== 'waits') continue;
      away = Math.min(away, Math.hypot(player.u - one.u, player.v - one.v));
    }
    return away;
  }

  function leave(): void {
    if (eyepiece.isOpen) {
      eyepiece.shut();
      nodS = 0;
    }
    line.leave();
  }

  function follow(): void {
    const spot = line.playerSpot;
    if (spot === null) return;
    const away = Math.hypot(player.u - spot.u, player.v - spot.v);
    // Called up, they have further to go than they may otherwise be away.
    if (line.isPlayersTurn && !wasTurn) leashM = Math.max(leashM, away + 1.2);
    wasTurn = line.isPlayersTurn;
    if (!isAfoot) leave();
    else if (eyepiece.isOpen) {
      if (away > STEP_AWAY_M) leave();
    } else if (away > leashM) leave();
    else {
      // Whoever comes from the front has some way to go, and may not wander off on it.
      leashM = Math.max(LOST_M, Math.min(leashM, away + 1.2));
      if (line.isPlayersTurn && away < 0.3) eyepiece.open();
    }
  }

  function himself(t: number): void {
    if (him === null) return;
    const { pose: body } = him;
    stage.put(him, HIM.u, HIM.v);
    const isNodding = nodS < 2.4;
    const to = isNodding ? player : VIEWER;
    const want = yawOf(to.u - HIM.u, to.v - HIM.v);
    him.yawRad += Math.atan2(Math.sin(want - him.yawRad), Math.cos(want - him.yawRad)) * 0.06;
    stand(body, t, 4);
    if (isNodding) {
      body.up = -Math.abs(Math.sin(nodS * 3.4)) * 0.34 * smooth(2.4 - nodS);
      body.look = 0;
      return;
    }
    // A hand on the tube, and with the other one he shows where it is.
    reach(body.right, 0.4, 0.22, body.lean);
    body.right.out = 0.15;
    const shows = smooth((Math.sin(t * 0.37) - 0.55) * 4);
    body.left.fore += shows * 2.1;
    body.left.out += shows * 0.35;
    body.up += shows * 0.45;
  }

  return {
    step(now): void {
      player.u = now.u;
      player.v = now.v;
      isAfoot = now.isAfoot;
      nodS += now.deltaS;
      line.step(now.deltaS, isAfoot ? player : null);
      follow();
      line.people.forEach((one, n) => {
        const actor = actors[n] ?? null;
        if (actor === null) return;
        stage.put(actor, one.u, one.v);
        actor.yawRad = yawOf(one.du, one.dv);
        pose(actor, one, n, now.t);
      });
      himself(now.t);
      eyepiece.step(now.deltaS, now.t, now.camera);
    },
    prompt: () =>
      isAfoot && line.playerSpot === null && !eyepiece.isOpen && awayFromLine() < JOIN_M
        ? 'to look at the sky'
        : null,
    interact(): boolean {
      if (!isAfoot) return false;
      if (eyepiece.isOpen) {
        leave();
        return true;
      }
      if (line.playerSpot !== null || awayFromLine() >= JOIN_M) return false;
      line.join();
      const spot = line.playerSpot ?? player;
      leashM = Math.max(LOST_M, Math.hypot(player.u - spot.u, player.v - spot.v) + 1.2);
      host.mixer.cue('uiOpen', { strength: 0.4 });
      return true;
    },
    walksTo() {
      const spot = line.playerSpot;
      if (spot === null || eyepiece.isOpen) return null;
      // Down the side of the line first, and not through everybody in it.
      if (!line.isPlayersTurn && player.v - spot.v > 0.75) {
        return { u: (player.u < spot.u ? -1 : 1) * 0.64, v: spot.v - 0.2 };
      }
      return spot;
    },
    isBent: () => eyepiece.isOpen,
    close(): void {
      eyepiece.dispose();
    },
  };
}
