import type { CompanyBuilding, CompanyCatalogue, CompanyRecord } from '@upstart/shared';
import { BufferGeometry, Material, PerspectiveCamera, Scene, type Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DOORS } from '../places/doors.js';
import type { PlacePanel } from '../places/panel.js';
import { HINGE } from '../places/shopfronts.js';
import type { StagedPerson, WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { LOBBY_ELEVATOR } from './lobby.js';
import { createCompaniesLayer, roomOrigin } from './companies-layer.js';
import type { CareerDirector, OfficeState, WorkJob } from './contract.js';
import type * as ElevatorPanel from './elevator-panel.js';
import { buildOffice } from './offices.js';

interface PanelOptions {
  readonly stops: readonly ElevatorPanel.ElevatorStop[];
  readonly onGo: (company: CompanyRecord | null) => void;
}
const panels = vi.hoisted((): { last: PanelOptions | null; open: number } => ({
  last: null,
  open: 0,
}));
// The buttons need a browser. What is on them, and what they do, is the real thing.
vi.mock('./elevator-panel.js', async (load) => ({
  ...(await load<typeof ElevatorPanel>()),
  createElevatorPanel: (options: PanelOptions): PlacePanel => {
    panels.last = options;
    panels.open += 1;
    return {
      update: () => undefined,
      dispose: () => {
        panels.open -= 1;
      },
    };
  },
}));

const building = (id: string, x: number, z: number): CompanyBuilding => ({
  id,
  name: `Building ${id}`,
  address: `${id} Test Street`,
  floors: 10,
  door: { x, z, headingRad: 0 },
});
const company = (over: Partial<CompanyRecord>): CompanyRecord => ({
  id: 'open-co',
  name: 'Open Co',
  kind: 'invented',
  line: 'Doors.',
  audience: 'walls',
  industry: 'Hardware',
  size: '1-10',
  hiring: true,
  buildingId: 'a',
  floor: 3,
  confidence: 'verified',
  sharedAddress: false,
  tier: 'standard',
  template: 'startup-floor',
  colour: '#3f6f6a',
  desks: 8,
  people: 6,
  sources: [],
  withdrawn: false,
  ...over,
});
const CATALOGUE: CompanyCatalogue = {
  schemaVersion: 1,
  generated: '2026-01-01',
  buildings: [building('a', 0, 0), building('empty', 12, 0)],
  companies: [
    company({}),
    company({ id: 'gone', name: 'Gone', withdrawn: true }),
    company({ id: 'also-gone', buildingId: 'empty', withdrawn: true }),
  ],
};
const JOB: WorkJob = {
  kind: 'support',
  shiftId: 's1',
  companyId: 'open-co',
  title: 'Answer the phones',
  brief: '',
  payDollars: 10,
  timeS: 60,
  patienceS: 20,
  tickets: [],
};

function createDirector() {
  const state = {
    revision: 1,
    bed: 'bad' as 'good' | 'bad',
    office: {
      people: [
        {
          id: 'mara',
          name: 'Mara Ellison',
          role: 'Founder',
          place: 'reception',
          says: ['You found it.'],
          replies: [{ say: 'I did.', answer: ['Good.'] }],
          talkId: 'mara-hello',
        },
      ],
      work: null,
      noWork: 'Nothing today.',
    } as OfficeState,
  };
  const heard = vi.fn();
  const visited = vi.fn();
  const sleep = vi.fn(() => {
    state.bed = 'good';
  });
  const director = {
    get revision() {
      return state.revision;
    },
    door: () => ({ open: true, missing: [] }),
    office: () => state.office,
    outdoors: () => [{ ...state.office.people[0], id: 'kiko', x: 4, z: 9, headingRad: 1 }],
    heard,
    visited,
    sleep,
    sleepPrompt: () => 'to end Monday',
    bed: () => state.bed,
  } as unknown as CareerDirector;
  return { director, state, heard, visited, sleep };
}

function createBench(
  options: Parameters<typeof createCompaniesLayer>[0],
  at: { x: number; z: number } = { x: 0, z: 1.4 },
) {
  const meshes = new Map<string, Mesh>();
  const staged = new Map<string, readonly StagedPerson[]>();
  const notes: string[] = [];
  const player = {
    x: at.x,
    y: 14,
    z: at.z,
    headingRad: 0,
    speedMps: 0,
    alive: true,
    mode: 'onFoot' as 'onFoot' | 'driving',
    flying: false,
  };
  const camera = new PerspectiveCamera(60, 1, 0.1, 900);
  const host = {
    container: { append: () => undefined },
    scene: new Scene(),
    materials: { get: (name: string) => Object.assign(new Material(), { name }) },
    budget: {
      addMergedStatic: (id: string, mesh: Mesh) => {
        if (meshes.has(id)) throw new Error(`twice: ${id}`);
        meshes.set(id, mesh);
      },
      remove: (id: string) => meshes.delete(id),
    },
    mixer: { cue: () => true, doorChime: () => undefined },
    haptics: { play: () => undefined },
    streetAt: () => 14,
    stage: (owner: string, people: readonly StagedPerson[]) => staged.set(owner, people),
    note: (text: string) => notes.push(text),
    movePlayer: (pose: WorldPose, y = 14) => Object.assign(player, pose, { y }),
    room: () => layer.room ?? null,
  } as unknown as WorldHost;
  const layer = createCompaniesLayer(options)(host);
  const step = (count = 1, world: 'city' | 'mission' = 'city'): void => {
    for (let i = 0; i < count; i += 1) {
      layer.update({
        deltaS: 0.05,
        elapsedS: 0,
        world,
        held: false,
        detached: false,
        player,
        ride: null,
        car: null,
        camera,
        forwardX: 0,
        forwardZ: 1,
        lookBack: false,
        story: null,
        chaptersDone: 0,
      } satisfies WorldFrame);
    }
  };
  /** Until the fade is over. */
  const press = (): void => {
    expect(layer.interact?.()).toBe(true);
    step(40);
  };
  const origin = roomOrigin({ x: 0, z: 0 });
  const stand = (x: number, z: number): void => {
    Object.assign(player, { x: origin.x + x, z: origin.z + z });
    step();
  };
  const goUp = (): void => {
    stand(-2.3, 6.3);
    press();
    const target = panels.last?.stops.find(({ company: one }) => one !== null)?.company;
    panels.last?.onGo(target ?? null);
    step(40);
  };
  return { layer, step, press, stand, goUp, player, camera, meshes, staged, notes, origin };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

beforeEach(() => {
  panels.last = null;
  panels.open = 0;
  vi.stubGlobal('document', {
    createElement: () => ({ style: {}, remove: () => undefined, getContext: () => null }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the companies of the city', () => {
  it('have the parcel of a courier drawn behind the loading screen, before anybody has a job', () => {
    const { layer } = createBench({ catalogue: () => Promise.resolve(CATALOGUE), director: null });
    const names = (layer.standIns?.() ?? []).map(({ material }) =>
      Array.isArray(material) ? '' : material.name,
    );
    expect(names).toContain('landmarks');
    layer.dispose();
  });

  it('are not asked for before the city is there', async () => {
    const catalogue = vi.fn(() => Promise.resolve(CATALOGUE));
    const { step } = createBench({ catalogue, director: null });
    step(5, 'mission');
    expect(catalogue).not.toHaveBeenCalled();
    step(5);
    await settle();
    expect(catalogue).toHaveBeenCalledTimes(1);
  });

  it('leave a city without them, and one warning, when they do not come', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { layer, step, meshes } = createBench({
      catalogue: () => Promise.reject(new Error('offline')),
      director: null,
    });
    step();
    await settle();
    step(100);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(meshes.size).toBe(0);
    expect(layer.prompt?.()).toBeNull();
  });

  it('have three draw calls in the street, and no door without a tenant', async () => {
    const { layer, step, meshes, player } = createBench({
      catalogue: () => Promise.resolve(CATALOGUE),
      director: null,
    });
    step();
    await settle();
    step(10);
    expect([...meshes.keys()]).toEqual([
      'company-doors',
      'company-door-names',
      'company-door-leaf',
    ]);
    expect(layer.prompt?.()).toBe('to enter Building a');
    const walls: Blocker[] = [];
    layer.collectBlockers?.(0, 0, 2, walls);
    // One wall, and the pot on either side of the door.
    expect(walls).toHaveLength(3);
    player.x = 12;
    step(10);
    expect(layer.prompt?.()).toBeNull();
  });

  it('can be walked into and out of', async () => {
    const { layer, step, player } = createBench({
      catalogue: () => Promise.resolve(CATALOGUE),
      director: null,
    });
    step();
    await settle();
    step(40);
    Object.assign(player, { z: 1, headingRad: Math.PI, speedMps: 1.4 });
    step(40);
    expect(player.y).toBe(-120);
    expect(layer.room?.id).toBe('building a');
    const { x, z } = roomOrigin({ x: 0, z: 0 });
    expect(layer.stepTo('open-co')).toEqual({
      x: x + LOBBY_ELEVATOR.x,
      z: z + LOBBY_ELEVATOR.z,
    });
    expect(layer.stepTo(null)).toEqual({ x, z });
    expect(Math.abs(player.headingRad)).toBeLessThan(0.01);
    Object.assign(player, { z: roomOrigin({ x: 0, z: 0 }).z + 0.5, headingRad: Math.PI });
    step(40);
    expect(player.y).toBe(14);
    expect(layer.room).toBeNull();
    expect(player.z).toBeCloseTo(1.35);
  });

  it('let people out looking towards the hinge, past the open door and not through it', async () => {
    const { step, press, player } = createBench({
      catalogue: () => Promise.resolve(CATALOGUE),
      director: null,
    });
    step();
    await settle();
    step(10);
    press();
    expect(player.y).toBe(-120);
    press();
    expect(player.y).toBe(14);
    // The camera is behind them, so the leaf has to be on the side they look to.
    expect(Math.sin(player.headingRad) * Math.sign(HINGE.x)).toBeGreaterThan(0.9);
  });

  it('keep nothing after fifty visits', async () => {
    const made = new Set<BufferGeometry>();
    const set = vi.spyOn(BufferGeometry.prototype, 'computeBoundingSphere');
    set.mockImplementation(function (this: BufferGeometry) {
      made.add(this);
    });
    const dispose = vi.spyOn(BufferGeometry.prototype, 'dispose');
    dispose.mockImplementation(function (this: BufferGeometry) {
      made.delete(this);
    });
    const { director } = createDirector();
    const { layer, step, press, stand, goUp, meshes, staged, camera, player } = createBench({
      catalogue: () => Promise.resolve(CATALOGUE),
      director,
    });
    step();
    await settle();
    step(10);
    const street = [...meshes.keys()];
    const kept = made.size;
    for (let visit = 0; visit < 50; visit += 1) {
      press();
      expect(layer.room?.id).toBe('building a');
      goUp();
      expect(layer.room?.id).toBe('open-co');
      expect(camera.far).toBe(61);
      // Sent away in the middle of it every third time.
      if (visit % 3 === 0) {
        layer.vacate?.();
        Object.assign(player, { x: 0, y: 14, z: 1.4 });
        expectStreet();
        continue;
      }
      stand(0, 1);
      press();
      panels.last?.onGo(null);
      step(40);
      stand(0, 1.2);
      press();
      expectStreet();
    }
    function expectStreet(): void {
      step(2);
      expect(layer.room).toBeNull();
      expect([...meshes.keys()]).toEqual(street);
      expect(staged.get('companies')?.map(({ id }) => id)).toEqual(['kiko']);
      expect(camera.far).toBe(900);
    }
    expect(made.size).toBe(kept);
    expect(panels.open).toBe(0);
    layer.dispose();
    expect(meshes.size).toBe(0);
    expect(made.size).toBe(0);
    expect(staged.get('companies')).toEqual([]);
    // A hundred rooms built for real, on a machine that may be busy with everything else.
  }, 30_000);

  it('have a robot in a lab that works for as long as somebody is there', async () => {
    const labs = CATALOGUE.companies.map((one) => ({ ...one, template: 'wet-lab' as const }));
    const { step, press, stand, goUp, meshes } = createBench({
      catalogue: () => Promise.resolve({ ...CATALOGUE, companies: labs }),
      director: null,
    });
    step();
    await settle();
    step(10);
    press();
    expect(meshes.has('company-room-arm')).toBe(false);
    goUp();
    const arm = meshes.get('company-room-arm');
    const before = arm?.rotation.y;
    step(30);
    expect(before).toBeDefined();
    expect(arm?.rotation.y).not.toBe(before);
    stand(0, 1);
    press();
    panels.last?.onGo(null);
    step(40);
    expect(meshes.has('company-room-arm')).toBe(false);
  });

  it('have the people and the work of the director, and somebody to ask', async () => {
    const { director, state, heard, visited } = createDirector();
    const onWork = vi.fn();
    const { layer, step, press, goUp, stand, staged, notes, origin } = createBench({
      catalogue: () => Promise.resolve(CATALOGUE),
      director,
      onWork,
    });
    step();
    await settle();
    step(10);
    press();
    goUp();
    expect(panels.last?.stops.map(({ name }) => name)).toEqual(['Lobby', 'Open Co']);
    expect(visited).toHaveBeenCalledExactlyOnceWith('open-co');
    const people = staged.get('companies') ?? [];
    expect(people.find(({ id }) => id === 'mara')?.name).toBe('Mara Ellison');
    expect(people.some(({ replies }) => replies?.length === 3)).toBe(true);
    const mara = people.find(({ id }) => id === 'mara');
    // The arrow goes to her, and for anywhere else to the elevator.
    expect(layer.stepTo('open-co')).toEqual(mara?.at);
    expect(layer.stepTo(null)).toEqual({ x: origin.x, z: origin.z + 0.6 });
    mara?.onHeard?.(0);
    expect(heard).toHaveBeenCalledWith('mara-hello', 0);

    // Nobody starts his day again until something has changed.
    step(20);
    expect(staged.get('companies')).toBe(people);

    // The desk with the lamp on, wherever this company's is.
    const { workDesk } = buildOffice(company({}), origin, false);
    stand(workDesk.x, workDesk.z);
    expect(layer.prompt?.()).toBe('to ask about work');
    press();
    expect(notes).toEqual(['Nothing today.']);
    state.office = { ...state.office, work: JOB };
    state.revision += 1;
    step();
    expect(layer.prompt?.()).toBe('to start: Answer the phones');
    expect(layer.stepTo('open-co')).toEqual({
      x: origin.x + workDesk.x,
      z: origin.z + workDesk.z,
    });
    press();
    expect(onWork).toHaveBeenCalledExactlyOnceWith(JOB);
    expect(staged.get('companies')).not.toBe(people);
  });
});

describe('the rooms under the street', () => {
  it('are out of reach of the doors of the shops above', () => {
    for (const door of DOORS) {
      if (door.world !== 'city') continue;
      const at = roomOrigin(door);
      for (const other of DOORS) {
        if (other.world !== 'city') continue;
        for (const z of [0, 15, 32]) {
          expect(Math.hypot(other.x - at.x, other.z - at.z - z)).toBeGreaterThan(20);
        }
      }
    }
  });
});
