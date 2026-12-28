/** Coit Tower: the painted hall at its foot, the ride, and the open gallery at the top. */

import { COIT } from '../../world/landmarks/coit-plan.js';
import type { Sight, SightHost } from '../scene.js';
import { COIT_ART, paintCoit } from './coit-art.js';
import { coitLift } from './coit-lift.js';
import { coitLobby, lobbyLanding } from './coit-lobby.js';
import { coitTop, TOP_Y, topLanding } from './coit-top.js';

const TURN = (COIT.turnDeg * Math.PI) / 180;
const LOBBY_Y = -400;
const LIFT_Y = -420;

export function coitTower(sight: SightHost): Sight {
  const [cos, sin] = [Math.cos(TURN), Math.sin(TURN)];
  // On the face of the base that looks over the turning circle.
  const front = { x: COIT.x + (COIT.base + 0.02) * cos, z: COIT.z - (COIT.base + 0.02) * sin };
  const lobby = { ...front, y: LOBBY_Y };
  const cabin = { ...front, y: LIFT_Y };
  let isGoingUp = true;
  const ride = (up: boolean): void => {
    isGoingUp = up;
    sight.go({ hall: 'lift', to: { x: cabin.x, z: cabin.z + 1, headingRad: 0 }, y: LIFT_Y });
  };
  return {
    doors: [
      {
        ...front,
        headingRad: Math.atan2(cos, -sin),
        name: 'Coit Tower',
        hex: 0x274a5c,
        sign: COIT_ART.name,
        mark: COIT_ART.mark,
        view: COIT_ART.view,
        way: {
          hall: 'lobby',
          to: { x: lobby.x, z: lobby.z + 1, headingRad: 0, lookRad: 0 },
          y: LOBBY_Y,
        },
      },
    ],
    paint: () => paintCoit(sight.picture),
    halls: {
      lobby: (night) =>
        coitLobby(sight, lobby, night, () => {
          if (sight.isReady('lift') && sight.isReady('top')) ride(true);
        }),
      lift: () =>
        coitLift(
          sight,
          cabin,
          () => isGoingUp,
          () => {
            if (isGoingUp) sight.go({ hall: 'top', to: topLanding(), y: TOP_Y });
            else sight.go({ hall: 'lobby', to: lobbyLanding(lobby), y: LOBBY_Y });
          },
        ),
      top: (night) =>
        coitTop(sight, night, () => {
          ride(false);
        }),
    },
  };
}
