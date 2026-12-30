/**
 * Alamo Square to walk about in: the stairs of the painted houses, what stands in the park, the
 * bell of the mansion on the corner, and the people who are always there.
 *
 * What it looks like is part of the city's model, see `alamo/victorians.ts`. This is what the feet,
 * the ears and the button have of it.
 */

import { Vector3 } from 'three';

import { onPlot } from '../alamo/plots.js';
import { Doorbell } from '../alamo/doorbell.js';
import { FLIGHTS, GROUPS, parkBlockers, seatsOf, seedOf, turnOf } from '../alamo/park-plan.js';
import { type Steps, stepAt, stepsOf } from '../alamo/park-steps.js';
import { MANSION_ID, Stoops } from '../alamo/stoops.js';
import type { StagedPerson, WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createCompany, type Company } from '../wharf/sitters.js';
import type { Blocker } from '../world/blockers.js';

/** The top of the hill, and from how far off the neighbourhood is somebody's business. */
const HILL = Object.freeze({ x: -1366, z: 281 });
const NEAR_M = 420;
/** Everything that stands in the park is this close to the top of it. */
const PARK_M = 185;
/** How far off the landing the bell is still within reach. */
const REACH_M = 0.7;
const HEARD_M = 30;
/** Nobody is put out on the lawn before the player is nearly there, and none stay for long. */
const PEOPLE_M = 150;

const REGULARS: readonly StagedPerson[] = Object.freeze([
  {
    id: 'tourist',
    at: { x: -1243.6, z: 319.5, headingRad: 2.05 },
    says: ['Now everybody say cheese!', 'The houses, I mean. They are very good at it.'],
  },
  { id: 'optimist', at: { x: -1242, z: 317.8, headingRad: 1.9 } },
  { id: 'dogWalker', at: { x: -1397, z: 291, headingRad: -1.1 } },
]);
const COMPANY = 'alamo-company';
const NOBODY: readonly StagedPerson[] = Object.freeze([]);

export function createAlamoLayer(host: WorldHost): WorldLayer {
  const stoops = new Stoops();
  const mansion = stoops.all.find(({ plot }) => plot.id === MANSION_ID);
  const bell = new Doorbell();
  /** Known once the ground is there to stand them on. */
  let steps: readonly Steps[] = [];
  let furnishings: readonly Blocker[] = [];
  let isLaid = false;
  /** Those who sit in the grass. */
  let company: Company | null = null;
  let isHere = false;
  const ahead = new Vector3();
  let isAtBell = false;

  const isNear = (x: number, z: number, radiusM: number): boolean =>
    Math.hypot(x - HILL.x, z - HILL.z) < radiusM;

  function lay(): void {
    const groundAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);
    const laid = FLIGHTS.map((flight) => stepsOf(flight, groundAt));
    furnishings = parkBlockers(groundAt);
    steps = laid;
    isLaid = true;
    const seats = GROUPS.flatMap((group) =>
      seatsOf(group).map(([x, z], i) => ({
        x,
        z,
        y: groundAt(x, z),
        yaw: turnOf(group, i),
        doing: 'lounge' as const,
        seatM: 0.12,
        beat: (seedOf(group) + i * 7) % 19,
      })),
    );
    company = createCompany(host, COMPANY, 'alamo', seats);
    host.budget.addMergedStatic(COMPANY, company.mesh, 'whoever sits in the grass of Alamo Square');
  }

  /** On the landing of the mansion, or a step below it. */
  function findBell({ player, ride }: WorldFrame): boolean {
    if (mansion === undefined || ride !== null || !player.alive || player.flying) return false;
    const { plot, entry } = mansion;
    if (Math.abs(player.y - entry.floorY) > 1) return false;
    const { u, w } = onPlot(plot, player.x, player.z);
    return (
      u > entry.u0 && u < entry.u1 && w > entry.doorW && w < Math.min(entry.headW + REACH_M, 1.6)
    );
  }

  return {
    id: 'alamo',

    update(frame): void {
      const { player } = frame;
      isHere = frame.world === 'city' && isNear(player.x, player.z, NEAR_M);
      if (!isHere) {
        isAtBell = false;
        bell.darken();
        host.stage('alamo', NOBODY);
        if (company !== null) company.mesh.visible = false;
        return;
      }
      if (!isLaid) lay();
      if (company !== null) {
        frame.camera.getWorldDirection(ahead);
        company.mesh.visible = true;
        company.step({ elapsedS: frame.elapsedS, eye: frame.camera.position, ahead });
      }
      const isOut = (host.room?.() ?? null) === null;
      host.stage(
        'alamo',
        isOut && isNear(player.x, player.z, PARK_M + PEOPLE_M) ? REGULARS : NOBODY,
      );
      isAtBell = isOut && !bell.isPlaying && findBell(frame);
      if (bell.update(frame.deltaS) && mansion !== undefined) {
        const awayM = Math.hypot(player.x - mansion.x, player.z - mansion.z);
        if (awayM < HEARD_M) host.haptics.play('slotTick');
      }
    },

    prompt: () => (isAtBell ? 'to ring the bell' : null),

    interact(): boolean {
      if (!isAtBell) return false;
      isAtBell = false;
      host.haptics.play('menuConfirm');
      host.mixer.musicBox(bell.ring());
      return true;
    },

    landAt(x, z): number | null {
      if (!isHere) return null;
      const stoop = stoops.heightAt(x, z);
      if (stoop !== null || !isNear(x, z, PARK_M)) return stoop;
      for (const flight of steps) {
        const level = stepAt(flight, x, z);
        if (level !== null) return level;
      }
      return null;
    },

    surfaceAt(x, z) {
      return this.landAt?.(x, z) == null ? null : 'pavement';
    },

    collectBlockers(x, z, radiusM, out): void {
      if (!isHere) return;
      stoops.collect(x, z, radiusM, out);
      if (!isNear(x, z, PARK_M + radiusM)) return;
      for (const one of furnishings) {
        if (
          one.minX < x + radiusM &&
          one.maxX > x - radiusM &&
          one.minZ < z + radiusM &&
          one.maxZ > z - radiusM
        ) {
          out.push(one);
        }
      }
    },

    dispose(): void {
      bell.darken();
      if (company !== null) host.budget.remove(COMPANY);
      company?.dispose();
      company = null;
    },
  };
}
