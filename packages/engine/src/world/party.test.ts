import {
  AnimationClip,
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshLambertMaterial,
  type Mesh,
  PerspectiveCamera,
  Scene,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { ClipName } from '../character/clips.js';
import { CROWD_CELLS } from '../character/crowd-paint.js';
import type { LoadedCharacter } from '../character/loader.js';
import { GUESTS, openSpot, partyStage, seat, type DanceMove } from '../gameplay/story-party.js';
import { CHAPTERS, PARTY_LOT } from '../gameplay/story-script.js';
import type { StoryView } from '../gameplay/story.js';
import { CITY_UNIFORMS, setStreetLamps } from '../render/city-shader.js';
import { SceneBudget, triangleCount } from '../render/scene-budget.js';
import type { Blocker } from './blockers.js';
import { buildDecor } from './party-decor.js';
import { createDancePose, createDancer, dancePose } from './party-dance.js';
import { PARTY_DECOR_ID, createParty, type Party } from './party.js';

const MOVES: readonly DanceMove[] = ['wave', 'pump', 'groove', 'clap', 'shoulders'];

const FAR = { x: PARTY_LOT.x - 130, z: PARTY_LOT.z };
const HERE = { x: PARTY_LOT.x, z: PARTY_LOT.z };

function view(changes: Partial<StoryView>): StoryView {
  return {
    active: true,
    finished: false,
    chapter: { number: 8, count: 8, title: 'Everybody shows up' },
    objective: '',
    note: null,
    progress: null,
    remainingS: null,
    chapterS: 0,
    medalS: 0,
    marker: null,
    distanceM: null,
    banner: null,
    ...changes,
  };
}
const GATHERING = view({ party: 'gathering' });
const ON = view({ party: 'on' });
const OVER = view({ finished: true });

function wall(minX: number, minZ: number, maxX: number, maxZ: number): Blocker {
  return { minX, minZ, maxX, maxZ, maxY: 20 };
}

const inside = (at: { x: number; z: number }, box: Blocker): boolean =>
  at.x > box.minX && at.x < box.maxX && at.z > box.minZ && at.z < box.maxZ;

/** One skinned mesh and the bones a dance moves, bound arms-out as the real rig is. */
function character(): LoadedCharacter & { readonly freed: ReturnType<typeof vi.fn> } {
  const root = new Group();
  const bones: Bone[] = [];
  const add = (name: string, parent: Bone | Group, x: number, y: number): Bone => {
    const bone = new Bone();
    bone.name = `mixamorig${name}`;
    bone.position.set(x, y, 0);
    parent.add(bone);
    bones.push(bone);
    return bone;
  };
  const hips = add('Hips', root, 0, 1);
  const spine = add('Spine1', hips, 0, 0.3);
  add('Head', spine, 0, 0.3);
  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    const shoulder = add(`${side}Shoulder`, spine, sign * 0.05, 0.2);
    shoulder.rotation.z = (-sign * Math.PI) / 2;
    const arm = add(`${side}Arm`, shoulder, 0, 0.1);
    add(`${side}ForeArm`, arm, 0, 0.3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(12), 4));
  geometry.setIndex([0, 1, 2]);
  const freed = vi.fn();
  geometry.addEventListener('dispose', freed);
  const mesh = new SkinnedMesh(geometry, new MeshLambertMaterial());
  root.add(mesh);
  mesh.bind(new Skeleton(bones));
  return {
    root,
    clips: new Map<ClipName, AnimationClip>([['idle', new AnimationClip('idle', 1, [])]]),
    rig: { boneCount: bones.length, missing: [], sanitised: [] },
    heightM: 1.8,
    unrecognised: [],
    freed,
  };
}

interface Rig {
  readonly party: Party;
  readonly scene: Scene;
  readonly source: ReturnType<typeof character>;
  readonly built: { blockers: Blocker[]; revision: number };
  readonly loads: ReturnType<typeof vi.fn>;
  step(view: StoryView | null, at?: { x: number; z: number }, frames?: number): void;
  guests(): Group[];
  decor(): Mesh | null;
}

function rig(): Rig {
  // As the baked street leaves them once it has streamed in.
  setStreetLamps([]);
  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const source = character();
  const built = { blockers: [] as Blocker[], revision: 0 };
  const loads = vi.fn(() => Promise.resolve(source));
  const party = createParty({
    budget,
    parent: scene,
    material: new MeshLambertMaterial(),
    load: loads,
    groundAt: () => 12,
    built,
  });
  const camera = new PerspectiveCamera();
  camera.position.set(0, 50, 0);
  return {
    party,
    scene,
    source,
    built,
    loads,
    step(next, at = HERE, frames = 1) {
      for (let frame = 0; frame < frames; frame += 1) {
        party.update(1 / 60, next, at, false, { x: 0, z: 0 }, camera);
      }
    },
    guests: () =>
      scene.children.filter((node): node is Group => node.name.startsWith('story-guest-')),
    decor: () =>
      (budget.list().find((element) => element.id === PARTY_DECOR_ID)?.object as
        Mesh | undefined) ?? null,
  };
}

const settle = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

async function inFullSwing(): Promise<Rig> {
  const made = rig();
  made.step(GATHERING, FAR);
  await settle();
  made.step(GATHERING, FAR, GUESTS.length);
  made.step(ON);
  return made;
}

describe('when there is a party', () => {
  it('is only ever started by the chapter about it', () => {
    for (const chapter of CHAPTERS) {
      const stages = chapter.steps.map((step) => step.party ?? null);
      if (chapter.id === 'party') {
        expect(stages).toEqual([null, null, 'gathering', 'on', 'on', 'on']);
      } else {
        expect(stages.every((stage) => stage === null)).toBe(true);
      }
    }
  });

  it('follows the step, and stops with the story', () => {
    expect(partyStage(GATHERING, null, 200)).toBe('gathering');
    expect(partyStage(ON, 'gathering', 0)).toBe('on');
    expect(partyStage(view({}), 'on', 0)).toBeNull();
    expect(partyStage(view({ active: false, party: 'on' }), 'on', 0)).toBeNull();
    expect(partyStage(null, 'on', 0)).toBeNull();
  });

  it('outlasts the ending until the player walks off, and does not come back', () => {
    expect(partyStage(OVER, 'on', 10)).toBe('on');
    expect(partyStage(OVER, 'on', 90)).toBeNull();
    expect(partyStage(OVER, null, 10)).toBeNull();
  });
});

describe('the guests', () => {
  it('are eight different people, Lupe and Gus among them, with a paint cell each', () => {
    expect(GUESTS.map((guest) => guest.name)).toEqual(expect.arrayContaining(['Lupe', 'Gus']));
    expect(new Set(GUESTS.map((guest) => JSON.stringify(guest.look))).size).toBe(GUESTS.length);
    expect(GUESTS.length).toBeLessThanOrEqual(CROWD_CELLS);
  });

  it('leave the middle of the lot, and the way to it, open', () => {
    for (const guest of GUESTS) expect(Math.hypot(guest.x, guest.z)).toBeGreaterThan(3.5);
  });

  it('are found a place outside whatever was built', () => {
    const house = wall(-6, -6, 6, 6);
    const spots = seat(
      GUESTS.map((guest) => ({ x: guest.x, z: guest.z, radiusM: 0.5 })),
      [house],
    );
    for (const spot of spots) expect(inside(spot, house)).toBe(false);
    spots.forEach((spot, index) => {
      for (const other of spots.slice(index + 1)) {
        expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThan(0.9);
      }
    });
  });

  it('stay put when there is room, and when there is none anywhere', () => {
    expect(openSpot({ x: 1, z: 2 }, 0.5, [])).toEqual({ x: 1, z: 2 });
    expect(openSpot({ x: 1, z: 2 }, 0.5, [wall(-99, -99, 99, 99)])).toEqual({ x: 1, z: 2 });
  });
});

describe('the dancing', () => {
  it('never writes a direction that cannot be aimed at', () => {
    const pose = createDancePose();
    for (const move of MOVES) {
      for (let beats = 0; beats < 4; beats += 0.05) {
        for (const cheer of [0, 0.5, 1]) {
          dancePose(move, beats, cheer, pose);
          for (const arm of [pose.leftUpper, pose.leftFore, pose.rightUpper, pose.rightFore]) {
            expect(arm.length()).toBeGreaterThan(0.2);
          }
          expect(pose.hopM).toBeGreaterThanOrEqual(0);
          expect(pose.hopM).toBeLessThan(0.3);
        }
      }
    }
  });

  it('puts every arm up to cheer', () => {
    const pose = createDancePose();
    for (const move of MOVES) {
      dancePose(move, 0.3, 1, pose);
      expect(pose.leftFore.y).toBeCloseTo(1);
      expect(pose.rightFore.y).toBeCloseTo(1);
    }
  });

  it('points the arms where the pose says, whichever way the dancer faces, for good', () => {
    const { root } = character();
    root.rotation.y = 2.1;
    const dancer = createDancer(root, 'wave', 0);
    // Long enough that anything added on top of last frame's would have wound right round.
    for (let frame = 0; frame < 600; frame += 1) {
      dancer.advance(1 / 60, 0);
      dancer.apply();
    }
    root.updateMatrixWorld(true);
    const elbow = root.getObjectByName('mixamorigLeftForeArm');
    const arm = root.getObjectByName('mixamorigLeftArm');
    const spine = root.getObjectByName('mixamorigSpine1');
    if (elbow === undefined || arm === undefined || spine === undefined) throw new Error('no arm');
    const along = elbow
      .getWorldPosition(new Vector3())
      .sub(arm.getWorldPosition(new Vector3()))
      .normalize();
    const wanted = dancer.pose.leftUpper
      .clone()
      .normalize()
      .applyAxisAngle(new Vector3(0, 1, 0), 2.1);
    expect(along.distanceTo(wanted)).toBeLessThan(1e-3);
    expect(Math.abs(spine.rotation.z)).toBeLessThan(0.2);
  });
});

describe('the decorations', () => {
  const at = (x: number, z: number) => ({ x: 500 + x, y: 12, z: 900 + z });
  const layout = {
    origin: at(0, 0),
    poles: [at(-8, -8), at(8, -8), at(8, 8), at(-8, 8)],
    chairs: [at(6, 1), at(6, 3)],
    speaker: at(-6, -4),
    ice: at(-5, -6),
  };

  it('are one small mesh, measured from the lot, with bulbs that light and wires that do not', () => {
    const { geometry } = buildDecor(layout);
    expect(triangleCount(geometry)).toBeLessThan(6000);
    expect(geometry.boundingSphere?.center.length()).toBeLessThan(5);
    const lamp = [...geometry.getAttribute('lamp').array];
    expect(lamp).toContain(1);
    expect(lamp).toContain(0);
    expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
  });

  it('hang their lights above a jumping player', () => {
    const { geometry } = buildDecor(layout);
    const position = geometry.getAttribute('position');
    const lamp = geometry.getAttribute('lamp');
    for (let index = 0; index < position.count; index += 1) {
      // The speaker's own small light is the only other thing at full brightness.
      if (lamp.getX(index) === 1 && position.getY(index) > 1.5) {
        expect(position.getY(index)).toBeGreaterThan(3);
      }
    }
  });
});

describe('the party', () => {
  it('costs nothing until it is due', () => {
    const { step, loads, scene } = rig();
    step(null);
    step(view({}), HERE, 5);
    expect(loads).not.toHaveBeenCalled();
    expect(scene.children).toHaveLength(0);
  });

  it('arrives a guest a frame, with lights, and adds what was fetched on the way back', async () => {
    const { step, guests, decor } = rig();
    step(GATHERING, FAR);
    await settle();
    step(GATHERING, FAR, 3);
    expect(guests()).toHaveLength(3);
    step(GATHERING, FAR, 20);
    expect(guests()).toHaveLength(GUESTS.length);
    const mesh = decor();
    if (mesh === null) throw new Error('no lights');
    const all = mesh.geometry.getAttribute('position').count;
    expect(mesh.geometry.drawRange.count).toBeLessThan(all);
    step(ON);
    expect(mesh.geometry.drawRange.count).toBeGreaterThanOrEqual(all);
  });

  it('makes way for the player and closes up again behind them', async () => {
    const { step, guests } = await inFullSwing();
    const lupe = guests()[0];
    if (lupe === undefined) throw new Error('nobody came');
    const home = { x: lupe.position.x, z: lupe.position.z };
    step(ON, home, 120);
    expect(Math.hypot(lupe.position.x - home.x, lupe.position.z - home.z)).toBeGreaterThan(0.95);
    step(ON, HERE, 240);
    expect(Math.hypot(lupe.position.x - home.x, lupe.position.z - home.z)).toBeLessThan(0.02);
  });

  it('turns to face the player', async () => {
    const { step, guests } = await inFullSwing();
    const at = { x: PARTY_LOT.x - 8, z: PARTY_LOT.z - 7 };
    step(ON, at, 240);
    const lupe = guests()[0];
    if (lupe === undefined) throw new Error('nobody came');
    const towards = Math.atan2(at.x - lupe.position.x, at.z - lupe.position.z);
    const off = lupe.rotation.y - towards;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.8);
  });

  it('moves out from under a building put up during it', async () => {
    const { step, guests, built } = await inFullSwing();
    const house = wall(PARTY_LOT.x - 6, PARTY_LOT.z - 5, PARTY_LOT.x, PARTY_LOT.z + 5);
    built.blockers.push(house);
    built.revision += 1;
    step(ON, FAR);
    step(ON, HERE, 2);
    for (const guest of guests()) expect(inside(guest.position, house)).toBe(false);
  });

  const endings: readonly (readonly [string, (rig: Rig) => void])[] = [
    ['the story starts again', ({ step }) => step(view({}))],
    ['there is no story', ({ step }) => step(null)],
    ['the player leaves after the end', ({ step }) => (step(OVER), step(OVER, FAR))],
    ['the mode is left', ({ party }) => party.dispose()],
  ];
  it.each(endings)('clears everything away when %s', async (_why, end) => {
    const made = await inFullSwing();
    expect(made.guests()).toHaveLength(GUESTS.length);
    expect(CITY_UNIFORMS.lamps.value.filter((lamp) => lamp.w === 1)).toHaveLength(2);
    end(made);
    expect(made.scene.children).toHaveLength(0);
    expect(made.party.guests).toBe(0);
    expect(made.source.freed).toHaveBeenCalled();
    expect(CITY_UNIFORMS.lamps.value.every((lamp) => lamp.w === 0)).toBe(true);
    made.step(OVER, HERE, 3);
    expect(made.scene.children).toHaveLength(0);
  });

  it('frees a character that arrives after it is over', async () => {
    const { step, source, guests } = rig();
    step(GATHERING, FAR);
    step(null);
    await settle();
    step(null);
    expect(source.freed).toHaveBeenCalledTimes(1);
    expect(guests()).toHaveLength(0);
  });
});
