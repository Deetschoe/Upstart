/**
 * Mission Bay and the new half of the Dogpatch, building by building, and what the bought model
 * left out along the Embarcadero.
 *
 * The model is older than most of what stands in Mission Bay: where the hospital, the arena and the
 * laboratories are it has bare land, and a few boxes that it paints as houses. North of there it has
 * nothing at all where a house has a yard in it, and paints the sheds on the piers as homes. Those
 * are taken out and the buildings of `content/osm/mission-bay.txt` stand in their places, each with
 * the look of its kind (`render/sf-lab-shader.ts`), its real outline and its real number of floors.
 *
 * Offline only, like the landmarks, whose vertex format this shares. A line `b` of the file is a
 * building: its id on the map, its floors, its name and its address. Every `v` under it is one block of
 * it: look, paint, ground floor, variant, then storey, foot and top in decimetres, then the outline and
 * the yards inside it as steps in decimetres of the game's metres.
 */
import { type BufferGeometry, Matrix4, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Footprint } from '../outer/bake/houses.js';
import { squareAt, squareName } from '../outer/ground.js';
import { LAB_GROUND, SF_LAB_SURFACE } from '../render/sf-lab-shader.js';
import { Model, SINK_M, paint, type Corner, type Ring, type Skin } from './landmark-model.js';

export interface Spot {
  readonly x: number;
  readonly z: number;
}

const LOOKS = Object.freeze({
  R: SF_LAB_SURFACE.ribbon,
  G: SF_LAB_SURFACE.glass,
  T: SF_LAB_SURFACE.panels,
  H: SF_LAB_SURFACE.homes,
  O: SF_LAB_SURFACE.decks,
  B: SF_LAB_SURFACE.brick,
  S: SF_LAB_SURFACE.shed,
  V: SF_LAB_SURFACE.louvres,
});
type Look = keyof typeof LOOKS;

const GROUNDS: Readonly<Record<string, number>> = Object.freeze({
  n: LAB_GROUND.same,
  l: LAB_GROUND.lobby,
  s: LAB_GROUND.shops,
  g: LAB_GROUND.blank,
  h: LAB_GROUND.homes,
});

export interface Volume {
  readonly look: Look;
  readonly paint: number;
  readonly ground: number;
  readonly variant: number;
  readonly storeyM: number;
  readonly fromM: number;
  readonly toM: number;
  /** The outline, then its yards. */
  readonly rings: readonly (readonly Spot[])[];
}

export interface QuarterBuilding {
  readonly id: string;
  readonly floors: number;
  readonly name: string;
  readonly address: string;
  readonly volumes: readonly Volume[];
  readonly centre: Spot;
}

/** Walls go on this far over the roof they hide. */
const PARAPET_M = 0.9;
const COPING_M = 0.35;
/** A side shorter than this has no room for a coping that is mitred round its corners. */
const SHORT_M = 0.8;
/** The variant of a shed that stands on a pier. */
const PIER = 2;
/** Between two looks at the ground along a wall. */
const LOOK_M = 5;
/** As much of an old house as this under a new one, and it goes. */
export const GONE_SHARE = 0.3;
/** Outlines of two surveys differ by about as much. */
const SLACK_M = 1.5;

/**
 * Where nothing is left of what the model had. North of it, in the Dogpatch and on the piers there
 * are houses that still stand, and only those under a new one go.
 */
const CLEARED: readonly Spot[] = Object.freeze(
  [
    [1890, 900],
    [2160, 590],
    [2390, 435],
    [2560, 270],
    [2700, 260],
    [2800, 640],
    [2960, 760],
    [2960, 1500],
    [2800, 1625],
    [2330, 1640],
    [2290, 1560],
    [2080, 1190],
    [1945, 900],
  ].map(([x = 0, z = 0]) => ({ x, z })),
);

function middleOf(ring: readonly Spot[]): Spot {
  const [xs, zs] = [ring.map(({ x }) => x), ring.map(({ z }) => z)];
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    z: (Math.min(...zs) + Math.max(...zs)) / 2,
  };
}

function readRing(text: string): Spot[] {
  const steps = text.split(' ').map(Number);
  let [x, z] = [0, 0];
  return Array.from({ length: Math.floor(steps.length / 2) }, (_, at) => {
    x += steps[at * 2]!;
    z += steps[at * 2 + 1]!;
    return { x: x / 10, z: z / 10 };
  });
}

function readVolume(line: string): Volume {
  const [, look = '', hex = '', ground = '', variant, storey, from, to, ...rest] = line.split(' ');
  const [outline, ...yards] = rest.join(' ').split(' / ').map(readRing);
  const kind = GROUNDS[ground];
  if (!(look in LOOKS) || kind === undefined || outline === undefined || outline.length < 3) {
    throw new Error(`Not a line of the quarter: ${line.slice(0, 60)}`);
  }
  return {
    look: look as Look,
    paint: Number.parseInt(hex, 16),
    ground: kind,
    variant: Number(variant),
    storeyM: Number(storey) / 10,
    fromM: Number(from) / 10,
    toM: Number(to) / 10,
    rings: [outline, ...yards],
  };
}

export function readQuarter(text: string): readonly QuarterBuilding[] {
  const found: { head: string; volumes: Volume[] }[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('b ')) found.push({ head: line, volumes: [] });
    else if (line.startsWith('v ')) found.at(-1)?.volumes.push(readVolume(line));
    else if (line !== '' && !line.startsWith('#')) {
      throw new Error(`Not a line of the quarter: ${line.slice(0, 60)}`);
    }
  }
  return found.map(({ head, volumes }) => {
    const [first = '', name = '', address = ''] = head.split('|').map((part) => part.trim());
    const [, id = '', floors] = first.split(' ');
    const outline = volumes[0]?.rings[0];
    if (outline === undefined) throw new Error(`A building of nothing: ${head}`);
    return { id, floors: Number(floors), name, address, volumes, centre: middleOf(outline) };
  });
}

/** Even and odd crossings, over all the rings, so that a yard is outside. */
function isInside(rings: readonly (readonly Spot[])[], x: number, z: number): boolean {
  let inside = false;
  for (const ring of rings) {
    ring.forEach((a, at) => {
      const b = ring[(at + 1) % ring.length]!;
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
        inside = !inside;
      }
    });
  }
  return inside;
}

const boxAt = (x0: number, z0: number, x1: number, z1: number): readonly Spot[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 },
];

/** What the survey calls houses and are the cranes of the shipyard: `missionbay/cranes.ts` has them. */
const CRANES = Object.freeze([
  boxAt(2796, 1853, 2822, 1879),
  boxAt(2844, 1853, 2870, 1879),
  boxAt(3059, 1825, 3085, 1851),
]);
/** The old shed of the fireboats beside their new house, pulled down since the model was made. */
const OLD_SHED: readonly Spot[] = Object.freeze(
  [
    [2698, -1283],
    [2727, -1299],
    [2734, -1291],
    [2712, -1276],
    [2702, -1275],
  ].map(([x, z]) => ({ x: x!, z: z! })),
);
/** The rest of the shipyard, where it takes every shed for somebody's home. */
const SHIPYARD = boxAt(2785, 1790, 3200, 2320);

/** Whether what the model has here makes room for the quarter. */
export function clearsAt(buildings: readonly QuarterBuilding[]): (x: number, z: number) => boolean {
  const plots = buildings.flatMap(({ volumes }) =>
    volumes
      .filter(({ fromM }) => fromM === 0)
      .map(({ rings }) => {
        const [xs, zs] = [rings[0]!.map(({ x }) => x), rings[0]!.map(({ z }) => z)];
        return {
          rings,
          minX: Math.min(...xs) - SLACK_M,
          maxX: Math.max(...xs) + SLACK_M,
          minZ: Math.min(...zs) - SLACK_M,
          maxZ: Math.max(...zs) + SLACK_M,
        };
      }),
  );
  const around = [
    [0, 0],
    [SLACK_M, 0],
    [-SLACK_M, 0],
    [0, SLACK_M],
    [0, -SLACK_M],
  ] as const;
  return (x, z) =>
    isInside([CLEARED, OLD_SHED, ...CRANES], x, z) ||
    plots.some(
      ({ rings, minX, maxX, minZ, maxZ }) =>
        x > minX &&
        x < maxX &&
        z > minZ &&
        z < maxZ &&
        around.some(([dx, dz]) => isInside(rings, x + dx, z + dz)),
    );
}

/** The houses round the model that the quarter leaves standing, with nobody living in the shipyard. */
export function besideQuarter(
  houses: readonly Footprint[],
  isGone: (x: number, z: number) => boolean,
): readonly Footprint[] {
  const left = houses.filter(({ rings, centre }) => {
    const spots = rings[0]!.flatMap(({ x, z }) =>
      [0.05, 0.5].map((in_) => [x + (centre.x - x) * in_, z + (centre.z - z) * in_] as const),
    );
    const gone = spots.filter(([x, z]) => isGone(x, z)).length;
    return gone / spots.length < GONE_SHARE;
  });
  return left.map((house) =>
    house.use === 'home' && isInside([SHIPYARD], house.centre.x, house.centre.z)
      ? { ...house, use: 'shed' }
      : house,
  );
}

/** What the streets, the yards and the walkers have to know of the quarter: a block for each. */
export function quarterPlots(buildings: readonly QuarterBuilding[]): readonly Footprint[] {
  return buildings.flatMap(({ volumes, centre }) =>
    volumes
      .filter(({ fromM }) => fromM === 0)
      .map(({ rings, toM }) => ({
        use: 'shop' as const,
        heightM: toM,
        rings,
        centre,
        square: squareName(squareAt(centre.x, centre.z)),
      })),
  );
}

function seedOf(id: string): number {
  let seed = 7;
  for (const letter of id) seed = (seed * 31 + letter.charCodeAt(0)) % 251;
  return seed + 2;
}

/** The lowest and the highest ground along the outline. */
function groundAlong(
  ring: readonly Spot[],
  groundAt: (x: number, z: number) => number,
): { low: number; high: number } {
  let [low, high] = [Infinity, -Infinity];
  ring.forEach((a, at) => {
    const b = ring[(at + 1) % ring.length]!;
    const looks = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / LOOK_M));
    for (let look = 0; look < looks; look += 1) {
      const share = look / looks;
      const ground = groundAt(a.x + (b.x - a.x) * share, a.z + (b.z - a.z) * share);
      [low, high] = [Math.min(low, ground), Math.max(high, ground)];
    }
  });
  return { low, high };
}

/**
 * Where a building stands. On level land that is the highest ground along its outline, because a
 * door must not be under the pavement, and its walls go on down to the rest. On a hill they would
 * end in the air, so there it stands at the bottom, with its street floor going into the hill, and
 * gets as many storeys more as it takes for the last one to look over the top of it. A hall on a pier
 * stands on its deck, high over the water, and goes on down as piles.
 */
export function standOn(
  building: QuarterBuilding,
  groundAt: (x: number, z: number) => number,
): { building: QuarterBuilding; footM: number } {
  const base = building.volumes[0]!;
  const { low, high } = groundAlong(base.rings[0]!, groundAt);
  const onPier = base.look === 'S' && base.variant === PIER;
  if (onPier || high - low <= SINK_M - 1) return { building, footM: high };
  const short = high - low + base.storeyM - base.toM;
  const moreM = Math.max(0, Math.ceil(short / base.storeyM)) * base.storeyM;
  const volumes = building.volumes.map((volume) => ({
    ...volume,
    fromM: volume.fromM === 0 ? 0 : volume.fromM + moreM,
    toM: volume.toM + moreM,
  }));
  return { building: { ...building, volumes }, footM: low };
}

/** The same outline this far inside itself, or null where a side is too short to be mitred. */
export function insetRing(ring: Ring, byM: number): Ring | null {
  const count = ring.length;
  const inner: Corner[] = [];
  for (let at = 0; at < count; at += 1) {
    const [before, here, after] = [ring[(at + count - 1) % count]!, ring[at]!, ring[(at + 1) % count]!]; // prettier-ignore
    const [ax, ay] = [here[0] - before[0], here[1] - before[1]];
    const [bx, by] = [after[0] - here[0], after[1] - here[1]];
    const [a, b] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
    if (a < SHORT_M || b < SHORT_M) return null;
    // To the left of each side is inside, going counterclockwise.
    const [nx, ny] = [-ay / a - by / b, ax / a + bx / b];
    const share = (2 * byM) / Math.max(0.5, nx * nx + ny * ny);
    inner.push([here[0] + nx * share, here[1] + ny * share, here[2]]);
  }
  return inner;
}

const raisedTo = (ring: Ring, up: number): Ring =>
  ring.map(([along, across]): Corner => [along, across, up]);

const TRIM = Object.freeze({ membrane: 0xb9b8b2, dark: 0x6f7274, stack: 0xc4c8c9 });

/** Fume hoods end on the roof: a row of pipes along the machines, taller than their screen. */
function stacksOn(ring: Ring, topM: number, model: Model, skin: Skin): void {
  const sides = ring.map((from, at) => {
    const to = ring[(at + 1) % ring.length]!;
    return { from, to, run: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const long = sides.reduce((best, side) => (side.run > best.run ? side : best), sides[0]!);
  const pipes = Math.min(5, Math.floor(long.run / 5));
  const [ux, uy] = [(long.to[0] - long.from[0]) / long.run, (long.to[1] - long.from[1]) / long.run];
  for (let pipe = 0; pipe < pipes; pipe += 1) {
    const along = long.run * 0.3 + pipe * 2.1;
    const x = long.from[0] + ux * along - uy * 2.4;
    const y = long.from[1] + uy * along + ux * 2.4;
    model.bar([x, y, topM - 0.4], [x, y, topM + 2.6], 0.8, skin);
  }
}

function volumeGeometry(
  volume: Volume,
  origin: Spot,
  seed: number,
  isLab: boolean,
  isFar: boolean,
): BufferGeometry {
  const { look, fromM, toM, storeyM, ground, variant } = volume;
  const highM = toM - fromM;
  const model = new Model(highM, 0, seed);
  const kind = LOOKS[look];
  const wall: Skin = {
    kind,
    paint: paint(volume.paint),
    topM: highM,
    pitchM: storeyM,
    dress: ground + 8 * variant,
  };
  const trim: Skin = { kind: SF_LAB_SURFACE.trim, paint: paint(volume.paint) };
  const isScreen = look === 'V';
  const roof: Skin = {
    kind: SF_LAB_SURFACE.roof,
    paint: paint(isScreen ? TRIM.dark : TRIM.membrane),
    dress: isScreen ? 1 : 0,
  };
  // The file goes round the other way, because its second axis points south.
  const rings = volume.rings.map((ring): Ring =>
    [...ring].reverse().map(({ x, z }) => [x - origin.x, origin.z - z, 0]),
  );
  const footM = fromM === 0 ? -SINK_M : 0;
  const lidM = isScreen || look === 'S' ? highM : highM - PARAPET_M;
  for (const ring of rings) model.walls([raisedTo(ring, footM), raisedTo(ring, highM)], wall);
  const isOpen = lidM < highM;
  model.lid(raisedTo(rings[0]!, isFar ? highM : lidM), roof, false, rings.slice(1));
  if (!isFar && isOpen) {
    for (const ring of rings) {
      const outer = raisedTo(ring, highM);
      const inner = insetRing(outer, COPING_M);
      if (inner !== null) model.walls([outer, inner], trim);
      const face = [...(inner ?? outer)].reverse();
      model.walls([raisedTo(face, lidM), raisedTo(face, highM)], trim);
    }
  }
  if (!isFar && isScreen && isLab) {
    stacksOn(rings[0]!, highM, model, { kind: SF_LAB_SURFACE.trim, paint: paint(TRIM.stack) });
  }
  return model.geometry().translate(0, fromM, 0);
}

/** One building, from its own ground up, measured from `origin`. */
export function quarterGeometry(
  { id, volumes }: QuarterBuilding,
  origin: Spot,
  isFar = false,
): BufferGeometry {
  const isLab = volumes.some(({ look }) => look === 'R' || look === 'G' || look === 'T');
  const parts = volumes.map((volume) => volumeGeometry(volume, origin, seedOf(id), isLab, isFar));
  return mergeGeometries(parts);
}

/**
 * Stands them up as one mesh for each square of the city, unscaled in the world, with the copy for
 * the distance in `userData.far`, where `sf-chunks.ts` looks for it.
 *
 * @param parent With its world matrix up to date.
 * @param groundAt Engine metres in, height out.
 */
export function raiseQuarter(
  parent: Object3D,
  buildings: readonly QuarterBuilding[],
  groundAt: (x: number, z: number) => number,
): Mesh<BufferGeometry>[] {
  const squares = new Map<string, QuarterBuilding[]>();
  for (const building of buildings) {
    const square = squareName(squareAt(building.centre.x, building.centre.z));
    squares.set(square, [...(squares.get(square) ?? []), building]);
  }
  return [...squares].map(([square, group]) => {
    const origin = group[0]!.centre;
    const [near, far] = [false, true].map((isFar) =>
      mergeGeometries(
        group.map((building) => {
          const { building: stood, footM } = standOn(building, groundAt);
          return quarterGeometry(stood, origin, isFar).translate(0, footM, 0);
        }),
      ),
    ) as [BufferGeometry, BufferGeometry];
    const mesh = new Mesh(near);
    mesh.name = `Landmark:quarter_${square}`;
    mesh.userData['far'] = far;
    mesh.userData['square'] = square;
    new Matrix4()
      .copy(parent.matrixWorld)
      .invert()
      .multiply(new Matrix4().makeTranslation(origin.x, 0, origin.z))
      .decompose(mesh.position, mesh.quaternion, mesh.scale);
    parent.add(mesh);
    mesh.updateMatrixWorld(true);
    return mesh;
  });
}
