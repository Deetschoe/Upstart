/**
 * Works out where each street of San Francisco runs, how wide it is, and where its kerbs turn.
 *
 * Which lines are streets is not guessed. The model was exported from OpenStreetMap, so the map
 * itself says so (`sf-ways.ts`), and what is left to work out is how much of that fits between the
 * model's houses. This is the only place that decides it: `sf-roads.ts` draws the answer, and
 * `scripts/traffic/bake-lanes.mjs` puts cars on it and nowhere else.
 *
 * Everything here is in metres on the map, `x` east and `y` north. `sf-roads.ts` puts it on the
 * ground.
 */
import type { Way, WayKind } from './sf-ways.js';

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a street runs into others. */
export interface Mouth {
  /** From the junction's middle to where the kerbs of the street that crosses begin. */
  readonly reachM: number;
  /** Whether the kerb on each side turns the corner here. Where it does not, it carries on. */
  readonly turnsLeft: boolean;
  readonly turnsRight: boolean;
  /** How far to run past the middle, so that no gap opens between two streets at an angle. */
  readonly overrunM: number;
}

/** One street from a junction to the next, or a footpath from end to end. */
export interface Street {
  readonly points: readonly MapPoint[];
  readonly halfM: number;
  /** Width of the pavement on each side. 0 for a footpath, which is one. */
  readonly pavementM: number;
  readonly footpath: boolean;
  /** A footpath that is stairs. */
  readonly stairs?: boolean;
  /** Its traffic all goes from the first point to the last. */
  readonly oneWay: boolean;
  /** The junctions at its ends, or null for what traffic keeps off: footpaths and back ways. */
  readonly traffic: { readonly from: number; readonly to: number } | null;
  readonly start: Mouth | null;
  readonly end: Mouth | null;
}

/** A kerb turning from one street into the next. `corner` is where the two would have met. */
export interface KerbCorner {
  readonly corner: MapPoint;
  readonly from: MapPoint;
  readonly to: MapPoint;
}

/** What is left of a street to drive on, kerb to kerb, with cars parked along both sides. */
export function drivenWidthM({ halfM }: Pick<Street, 'halfM'>): number {
  return Math.max(Math.min(halfM * 2, UNPARKED_M), (halfM - PARKING_M) * 2);
}

export interface StreetPlan {
  readonly streets: readonly Street[];
  readonly corners: readonly KerbCorner[];
}

/** How far back along each kerb a corner starts to turn. The shader starts its kerb there. */
export const CORNER_M = 2.6;

const SAMPLE_M = 4;
/** Two streets this close to parallel, and no further apart, are halves of one or share a gap. */
const BESIDE_SINE = 0.2;
const BESIDE_MIN_M = 1;
const BESIDE_MAX_M = 17;

/** Room for a car each way, and the most the shader paints as one carriageway. */
const MIN_HALF_M = 2.6;
const MAX_HALF_M = 8.5;
const HALF_STREET_M = 6.4;
/** A lane each side to park in, and what every other lane adds to half the width. */
const PARKING_M = 2.3;
const HALF_LANE_M = 1.55;
/** Up to this wide there is no parking, or cars get by between those that are. */
const UNPARKED_M = 8;
const HALF_RAMP_LANE_M = 1.9;
const HALF_SERVICE_M = 2.8;
const MIN_HALF_SERVICE_M = 1.7;
const HALF_PATH_M = 1.2;
const HALF_STAIRS_M = 1.5;
const HALF_MALL_M = 3;
/** A road that was given to those on foot is as wide as it was, up to this. */
const MOST_HALF_MALL_M = 5.5;
const PAVEMENT_M = 4;
const MIN_PAVEMENT_M = 1;
/** With houses this near the kerb the pavement goes all the way to them. */
const MAX_PAVEMENT_M = 6.6;
/** Beyond that they have front gardens, and it is only as wide as a pavement is. */
const OPEN_PAVEMENT_M = 4.4;

/** Less room than this from the middle of a street to a wall, and a car would scrape it. */
const BLOCKED_M = MIN_HALF_M;
/** Less than this and nobody fits. */
const BLOCKED_ON_FOOT_M = 0.7;
/** What is left of a street between a house and a dead end is only worth laying if it is this long. */
const STUMP_M = 45;
/** Streets joined to no others are scraps, like a bridge that ends in the sea, unless they add up to this. */
const ISLAND_M = 400;
/**
 * The map draws some streets nearer one row of houses than the other. With less room than this in
 * the middle a street moves over to where there is more, this far at most.
 */
const ROOMY_M = 6;
const MOST_ASIDE_M = 6;
const ASIDE_STEP_M = 0.5;
const ASIDE_PASSES = 4;
/** How closely that is done. */
const BEND_EVERY_M = 10;
/** Two dead ends this near and facing each other are one street, with a parapet or steps between. */
const PARAPET_M = 14;
const FACING_COSINE = 0.9;
/** An underpass no longer than this is drawn over the top, the land having no hole in it. */
const UNDERPASS_M = 120;

/** Below this sine two streets at a junction are one carrying on, not a corner. */
const CORNER_SINE = 0.4;
const MAX_REACH_M = 18;
/** How finely a path is walked for where it meets a carriageway, and what is too short to lay. */
const PATH_STEP_M = 0.5;
const PATH_MIN_M = 6;
/** Paths this near a street's own pavement, for most of their length, are that pavement again. */
const KERBSIDE_M = 2.5;
const KERBSIDE_SHARE = 0.6;
/** How far a back way runs in over the edge of the street it leaves. */
const APRON_M = 0.4;
/** Shorter than this, a back way is the mouth of a drive. */
const ALLEY_MIN_M = 14;
const ALLEY_GAP_M = 2;

/** Points in square cells, to ask for what is near one. */
class Grid<T extends MapPoint> {
  private readonly cells = new Map<number, T[]>();

  constructor(private readonly cellM: number) {}

  private key(cx: number, cy: number): number {
    return (cx + 32768) * 65536 + cy + 32768;
  }

  add(item: T): void {
    const key = this.key(Math.floor(item.x / this.cellM), Math.floor(item.y / this.cellM));
    const cell = this.cells.get(key);
    if (cell === undefined) {
      this.cells.set(key, [item]);
    } else {
      cell.push(item);
    }
  }

  /** Everything within reach, and some that is not. Calls back rather than yielding: this runs a million times over while the city loads. */
  near(x: number, y: number, reachM: number, found: (item: T) => void): void {
    const toX = Math.floor((x + reachM) / this.cellM);
    const toY = Math.floor((y + reachM) / this.cellM);
    for (let cx = Math.floor((x - reachM) / this.cellM); cx <= toX; cx += 1) {
      for (let cy = Math.floor((y - reachM) / this.cellM); cy <= toY; cy += 1) {
        const cell = this.cells.get(this.key(cx, cy));
        if (cell !== undefined) {
          for (const item of cell) {
            found(item);
          }
        }
      }
    }
  }
}

interface Edge {
  /** For a one-way street, from `a` to `b`. */
  readonly a: number;
  readonly b: number;
  readonly kind: WayKind;
  readonly oneWay: boolean;
  readonly lanes: number;
}

/** Streets joined where the map joins them, and where they cross in a city that is all one level. */
class Network {
  readonly nodes: MapPoint[] = [];
  readonly edges: Edge[] = [];
  /** Edges at each node. */
  readonly at: number[][] = [];
  private readonly ids = new Map<string, number>();
  private readonly seen = new Set<number>();

  constructor(ways: Iterable<Way>) {
    for (const [way, line] of crossed([...ways])) {
      const points = shortened(line, BEND_EVERY_M);
      let before = -1;
      for (const point of points) {
        const here = this.node(point);
        if (before >= 0) {
          this.join(before, here, way);
        }
        before = here;
      }
    }
  }

  private node({ x, y }: MapPoint): number {
    const key = `${String(Math.round(x * 50))},${String(Math.round(y * 50))}`;
    const known = this.ids.get(key);
    if (known !== undefined) {
      return known;
    }
    const id = this.nodes.length;
    this.ids.set(key, id);
    this.nodes.push({ x, y });
    this.at.push([]);
    return id;
  }

  private join(
    a: number,
    b: number,
    { kind, oneWay, lanes }: Pick<Way, 'kind' | 'oneWay' | 'lanes'>,
  ): void {
    const pair = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
    if (a === b || this.seen.has(pair)) {
      return;
    }
    this.seen.add(pair);
    const id = this.edges.length;
    this.edges.push({ a, b, kind, oneWay, lanes });
    this.at[a]!.push(id);
    this.at[b]!.push(id);
  }

  /** Runs streets on over the short gaps the map leaves, as where one ends above a tunnel. */
  closeGaps(): void {
    const ends = this.at.flatMap((edges, node) => {
      const [edge, ...more] = edges;
      if (edge === undefined || more.length > 0) {
        return [];
      }
      const { x, y } = this.nodes[node]!;
      const back = this.nodes[this.across(edge, node)]!;
      const length = Math.hypot(x - back.x, y - back.y);
      return [{ node, x, y, ux: (x - back.x) / length, uy: (y - back.y) / length, edge }];
    });
    const grid = new Grid<(typeof ends)[number]>(PARAPET_M);
    ends.forEach((end) => {
      grid.add(end);
    });
    for (const end of ends) {
      grid.near(end.x, end.y, PARAPET_M, (other) => {
        const gap = Math.hypot(other.x - end.x, other.y - end.y);
        const mine = ((other.x - end.x) * end.ux + (other.y - end.y) * end.uy) / gap;
        const theirs = ((end.x - other.x) * other.ux + (end.y - other.y) * other.uy) / gap;
        const { kind, lanes, oneWay } = this.edges[end.edge]!;
        if (
          other.node > end.node &&
          gap < PARAPET_M &&
          Math.min(mine, theirs) > FACING_COSINE &&
          !oneWay &&
          !this.edges[other.edge]!.oneWay
        ) {
          this.join(end.node, other.node, { kind, lanes, oneWay });
        }
      });
    }
  }

  across(edge: number, node: number): number {
    const { a, b } = this.edges[edge]!;
    return a === node ? b : a;
  }
}

/** The points of every way, with one more wherever another crosses it on a bridge or under one. */
function* crossed(ways: readonly Way[]): Generator<readonly [Way, readonly MapPoint[]]> {
  interface Piece extends MapPoint {
    readonly way: Way;
    readonly from: MapPoint;
    readonly to: MapPoint;
  }
  const LONGEST_M = 40;
  const grid = new Grid<Piece>(LONGEST_M);
  // By their middles, so nothing in the table may be long.
  const lines = ways.map((way) => [way, shortened(way.points, LONGEST_M)] as const);
  for (const [way, points] of lines) {
    points.slice(1).forEach((to, index) => {
      const from = points[index]!;
      grid.add({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, way, from, to });
    });
  }
  for (const [way, points] of lines) {
    const out: MapPoint[] = [points[0]!];
    points.slice(1).forEach((to, index) => {
      const from = points[index]!;
      const ux = to.x - from.x;
      const uy = to.y - from.y;
      const cuts: { readonly share: number; readonly at: MapPoint }[] = [];
      grid.near((from.x + to.x) / 2, (from.y + to.y) / 2, LONGEST_M, (other) => {
        if (other.way === way || other.way.level === way.level) {
          return;
        }
        const vx = other.to.x - other.from.x;
        const vy = other.to.y - other.from.y;
        const area = ux * vy - uy * vx;
        const dx = other.from.x - from.x;
        const dy = other.from.y - from.y;
        const mine = (dx * vy - dy * vx) / area;
        const theirs = (dx * uy - dy * ux) / area;
        if (mine > 0 && mine < 1 && theirs > 0 && theirs < 1) {
          // Worked out from the same one of the two both times, so that both get the same point.
          const isFirst = way.level < other.way.level;
          cuts.push({
            share: mine,
            at: isFirst
              ? { x: from.x + ux * mine, y: from.y + uy * mine }
              : { x: other.from.x + vx * theirs, y: other.from.y + vy * theirs },
          });
        }
      });
      cuts.sort((one, other) => one.share - other.share);
      out.push(...cuts.map(({ at }) => at), to);
    });
    yield [way, out];
  }
}

function shortened(points: readonly MapPoint[], longestM: number): readonly MapPoint[] {
  return points.flatMap((to, index) => {
    const from = points[index - 1];
    if (from === undefined) {
      return [to];
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / longestM));
    return Array.from({ length: steps }, (_, step) =>
      step === steps - 1 ? to : between(from, to, (step + 1) / steps),
    );
  });
}

function between(from: MapPoint, to: MapPoint, share: number): MapPoint {
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

function lengthOf(points: readonly MapPoint[]): number {
  return points.reduce((total, point, index) => {
    const before = points[index - 1] ?? point;
    return total + Math.hypot(point.x - before.x, point.y - before.y);
  }, 0);
}

interface Sample extends MapPoint {
  readonly ux: number;
  readonly uy: number;
  readonly room: number;
  readonly draft: number;
}

function samplesOf(
  points: readonly MapPoint[],
  draft: number,
  roomM: (x: number, y: number) => number,
): readonly Sample[] {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.max(1, Math.round(length / SAMPLE_M));
    return Array.from({ length: count }, (_, step): Sample => {
      const at = between(from, to, (step + 0.5) / count);
      return {
        ...at,
        ux: (to.x - from.x) / length,
        uy: (to.y - from.y) / length,
        room: roomM(at.x, at.y),
        draft,
      };
    });
  });
}

function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
}

/** How far it is from the middle of a street to its kerb, if nothing is in the way. */
function wantedHalfM({ kind, lanes }: Edge): number {
  switch (kind) {
    case 'link':
      return Math.min(MAX_HALF_M, Math.max(1, lanes) * HALF_RAMP_LANE_M + 0.9);
    case 'freeway':
      return Math.min(MAX_HALF_M, Math.max(2, lanes) * HALF_RAMP_LANE_M);
    default:
      return Math.min(MAX_HALF_M, Math.max(HALF_STREET_M, lanes * HALF_LANE_M + PARKING_M));
  }
}

interface Draft {
  readonly chain: Chain;
  readonly points: readonly MapPoint[];
  readonly samples: readonly Sample[];
  readonly halfM: number;
  readonly pavementM: number;
}

/**
 * Sorts out the streets, and works out where their kerbs run and turn.
 *
 * @param roomM How far a point is from the nearest house: 0 inside one, less off the edge of the
 *   land.
 */
export function planStreets(
  ways: readonly Way[],
  roomM: (x: number, y: number) => number,
): StreetPlan {
  const isDriven = ({ kind }: Way): boolean =>
    kind !== 'service' && kind !== 'mall' && kind !== 'path' && kind !== 'steps';
  const isLaid = ({ level, points }: Way): boolean => level >= 0 || lengthOf(points) < UNDERPASS_M;
  const network = new Network(ways.filter((way) => isDriven(way) && isLaid(way)));

  network.closeGaps();
  centre(network, roomM);
  const chains = withoutIslands(network, withoutStumps(network, openChains(network, roomM)));
  const grid = new Grid<Sample>(8);
  const surveyed = chains.map((chain, id) => {
    const points = chain.nodes.map((node) => network.nodes[node]!);
    const samples = samplesOf(points, id, roomM);
    samples.forEach((sample) => {
      grid.add(sample);
    });
    return { chain, points, samples };
  });
  const drafts = surveyed.map((survey, id): Draft => {
    const room = quantile(
      survey.samples.map((sample) => sample.room),
      0.35,
    );
    const tight = Math.min(...survey.samples.map((sample) => sample.room));
    const wanted = Math.max(...survey.chain.edges.map((edge) => wantedHalfM(network.edges[edge]!)));
    const halfM = Math.max(
      MIN_HALF_M,
      Math.min(
        wanted,
        room - PAVEMENT_M,
        tight - MIN_PAVEMENT_M,
        gapBeside(survey.samples, id, grid) / 2,
      ),
    );
    return { ...survey, halfM, pavementM: pavementFor(room, halfM) };
  });

  const turns: Turn[] = [];
  const mouths = new Map<string, Mouth>();
  const arms = new Map<number, Arm[]>();
  drafts.forEach(({ chain: { nodes }, points, halfM }, id) => {
    for (const end of ['start', 'end'] as const) {
      const out = end === 'start' ? points : [...points].reverse();
      const node = end === 'start' ? nodes[0]! : nodes[nodes.length - 1]!;
      const from = out[0]!;
      const to = out[1]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const arm: Arm = {
        key: `${String(id)}:${end}`,
        atEnd: end === 'end',
        x: (to.x - from.x) / length,
        y: (to.y - from.y) / length,
        halfM,
        longM: lengthOf(points),
      };
      const list = arms.get(node);
      if (list === undefined) {
        arms.set(node, [arm]);
      } else {
        list.push(arm);
      }
    }
  });
  for (const [node, list] of arms) {
    if (list.length > 1) {
      findTurns(network.nodes[node]!, list, turns);
    }
  }
  const tight = tightTurns(turns);
  for (const list of arms.values()) {
    if (list.length > 1) {
      joinArms(list, tight, mouths);
    }
  }

  const streets = drafts.map(({ chain, points, halfM, pavementM }, id): Street => ({
    points,
    halfM,
    pavementM,
    footpath: false,
    oneWay: network.edges[chain.edges[0]!]!.oneWay,
    traffic: { from: chain.nodes[0]!, to: chain.nodes[chain.nodes.length - 1]! },
    start: mouths.get(`${String(id)}:start`) ?? null,
    end: mouths.get(`${String(id)}:end`) ?? null,
  }));

  /** How far inside the nearest street's outer edge a point is, or less than 0. */
  const insideM = (x: number, y: number, withPavement: boolean): number => {
    let most = -Infinity;
    grid.near(x, y, MAX_HALF_M + MAX_PAVEMENT_M + SAMPLE_M, (sample) => {
      const dx = x - sample.x;
      const dy = y - sample.y;
      if (Math.abs(dx * sample.ux + dy * sample.uy) <= SAMPLE_M / 2 + PATH_STEP_M) {
        const { halfM, pavementM } = drafts[sample.draft]!;
        const reach = halfM + (withPavement ? pavementM : 0);
        most = Math.max(most, reach - Math.abs(dx * sample.uy - dy * sample.ux));
      }
    });
    return most;
  };
  const lay = (way: Way): readonly Street[] => {
    const onFoot = way.kind !== 'service';
    const samples = samplesOf(way.points, -1, roomM);
    const along = samples.filter(({ x, y }) => insideM(x, y, true) > -KERBSIDE_M).length;
    // Stairs are never a pavement drawn twice. Where they set out along a street, they go on from it.
    const isStairs = way.kind === 'steps';
    if (samples.length === 0 || (onFoot && !isStairs && along > samples.length * KERBSIDE_SHARE)) {
      return [];
    }
    const isClear = (x: number, y: number): boolean =>
      onFoot
        ? roomM(x, y) > BLOCKED_ON_FOOT_M && insideM(x, y, true) < 0
        : roomM(x, y) > MIN_HALF_SERVICE_M && insideM(x, y, false) < APRON_M;
    return clearRuns(way.points, isClear).map((points): Street => {
      const rooms = samplesOf(points, -1, roomM).map((sample) => sample.room);
      const tight = Math.min(...rooms);
      const wanted = Math.max(HALF_SERVICE_M, way.lanes * HALF_RAMP_LANE_M);
      const mallM = Math.min(MOST_HALF_MALL_M, Math.max(HALF_MALL_M, way.lanes * HALF_RAMP_LANE_M + 0.8)); // prettier-ignore
      const halfM = onFoot
        ? Math.min(
            way.kind === 'mall' ? mallM : isStairs ? HALF_STAIRS_M : HALF_PATH_M,
            Math.max(0.8, tight),
          )
        : Math.max(MIN_HALF_SERVICE_M, Math.min(wanted, tight - 0.6));
      const room = quantile(rooms, 0.35);
      return {
        points,
        halfM,
        // An alley is paved from wall to wall, and a way across open ground has no pavement.
        pavementM: onFoot || room > halfM + MAX_PAVEMENT_M ? 0 : pavementFor(room, halfM),
        footpath: onFoot,
        ...(isStairs ? { stairs: true } : {}),
        oneWay: way.oneWay,
        traffic: null,
        start: null,
        end: null,
      };
    });
  };
  const rest = ways.filter((way) => !isDriven(way) && way.level === 0).flatMap(lay);
  const isKerb = ({ x, y }: MapPoint): boolean => insideM(x, y, false) > -APRON_M * 2;
  const alleys = connected(
    rest.filter(({ footpath }) => !footpath),
    isKerb,
  );
  const corners = turns
    .filter((turn) => !tight.has(turn))
    .map(({ corner, from, to }): KerbCorner => ({ corner, from, to }));
  return { corners, streets: [...streets, ...alleys, ...rest.filter(({ footpath }) => footpath)] };
}

/** Back ways that can be driven into. The rest are cut off by the houses they pass between. */
function connected(
  alleys: readonly Street[],
  isKerb: (point: MapPoint) => boolean,
): readonly Street[] {
  const endsOf = ({ points }: Street): readonly MapPoint[] => [
    points[0]!,
    points[points.length - 1]!,
  ];
  const reached = new Set(
    alleys.filter((alley) => {
      const [first, last] = endsOf(alley).map(isKerb);
      // From one street to another it is worth having however short it is.
      const isLong = lengthOf(alley.points) >= ALLEY_MIN_M;
      return isLong ? first! || last! : first! && last!;
    }),
  );
  const near = new Grid<MapPoint>(ALLEY_MIN_M);
  const mark = ({ points }: Street): void => {
    shortened(points, ALLEY_GAP_M).forEach((point) => {
      near.add(point);
    });
  };
  reached.forEach(mark);
  for (let before = -1; before < reached.size;) {
    before = reached.size;
    for (const alley of alleys) {
      const isNear = ({ x, y }: MapPoint): boolean => {
        let found = false;
        near.near(x, y, ALLEY_GAP_M, (other) => {
          found ||= Math.hypot(other.x - x, other.y - y) < ALLEY_GAP_M;
        });
        return found;
      };
      if (!reached.has(alley) && endsOf(alley).some(isNear)) {
        reached.add(alley);
        mark(alley);
      }
    }
  }
  return alleys.filter((alley) => reached.has(alley));
}

function pavementFor(room: number, halfM: number): number {
  const over = room - halfM;
  return Math.max(MIN_PAVEMENT_M, over > MAX_PAVEMENT_M ? OPEN_PAVEMENT_M : over);
}

/** How far off the next street alongside is, which for the halves of a divided one is the other. */
function gapBeside(samples: readonly Sample[], draft: number, grid: Grid<Sample>): number {
  const gaps = samples.map(({ x, y, ux, uy }) => {
    let gap = Infinity;
    grid.near(x, y, BESIDE_MAX_M, (other) => {
      const dx = other.x - x;
      const dy = other.y - y;
      const away = Math.abs(ux * dy - uy * dx);
      if (
        other.draft !== draft &&
        away > BESIDE_MIN_M &&
        away < BESIDE_MAX_M &&
        Math.abs(dx * ux + dy * uy) < SAMPLE_M &&
        Math.abs(ux * other.uy - uy * other.ux) < BESIDE_SINE
      ) {
        gap = Math.min(gap, away);
      }
    });
    return gap;
  });
  return quantile(gaps, 0.5);
}

/** The parts of a line where `isClear`. */
function clearRuns(
  points: readonly MapPoint[],
  isClear: (x: number, y: number) => boolean,
): readonly (readonly MapPoint[])[] {
  const runs: MapPoint[][] = [];
  let run: MapPoint[] = [];
  /** The last clear step, which is where a run ends if the next one is not. */
  let last: MapPoint | null = null;
  const finish = (): void => {
    if (last !== null && run[run.length - 1] !== last) {
      run.push(last);
    }
    if (lengthOf(run) >= PATH_MIN_M) {
      runs.push(run);
    }
    run = [];
    last = null;
  };
  points.forEach((to, index) => {
    const from = points[Math.max(0, index - 1)]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / PATH_STEP_M));
    for (let step = 1; step <= steps; step += 1) {
      const point = step === steps ? to : between(from, to, step / steps);
      if (!isClear(point.x, point.y)) {
        finish();
        continue;
      }
      if (last === null || step === steps) {
        run.push(point);
      }
      last = point;
    }
  });
  finish();
  return runs;
}

/** A street as it leaves a junction. */
interface Arm extends MapPoint {
  readonly key: string;
  readonly atEnd: boolean;
  readonly halfM: number;
  /** To the junction at its other end. */
  readonly longM: number;
}

/** A corner between two arms, on the left of the first and on the right of the second. */
interface Turn extends KerbCorner {
  readonly right: Arm;
  readonly left: Arm;
  /** How far out along the first and along the second their kerbs meet. */
  readonly rightM: number;
  readonly leftM: number;
}

/** How far out along two arms, the second anticlockwise from the first, their kerbs meet. */
function reachOf(arm: Arm, next: Arm): readonly [number, number] | null {
  const sine = arm.x * next.y - arm.y * next.x;
  const cosine = arm.x * next.x + arm.y * next.y;
  return sine < CORNER_SINE
    ? null
    : [
        Math.max(0, (next.halfM + arm.halfM * cosine) / sine),
        Math.max(0, (arm.halfM + next.halfM * cosine) / sine),
      ];
}

/** Sorts the arms anticlockwise, and adds the corners between them. */
function findTurns(middle: MapPoint, arms: Arm[], turns: Turn[]): void {
  arms.sort((one, other) => Math.atan2(one.y, one.x) - Math.atan2(other.y, other.x));
  arms.forEach((arm, index) => {
    const next = arms[(index + 1) % arms.length]!;
    const [mine, theirs] = reachOf(arm, next) ?? [Infinity, Infinity];
    if (mine < MAX_REACH_M && theirs < MAX_REACH_M) {
      const corner = {
        x: middle.x + arm.x * mine - arm.y * arm.halfM,
        y: middle.y + arm.y * mine + arm.x * arm.halfM,
      };
      turns.push({
        corner,
        from: { x: corner.x + arm.x * CORNER_M, y: corner.y + arm.y * CORNER_M },
        to: { x: corner.x + next.x * CORNER_M, y: corner.y + next.y * CORNER_M },
        right: arm,
        left: next,
        rightM: mine,
        leftM: theirs,
      });
    }
  });
}

/**
 * The corners that have no room to turn. Between the halves of a divided street is a strip
 * a step wide, and a curve cut off either side of its end leaves a fin standing in the crossing.
 */
function tightTurns(turns: readonly Turn[]): ReadonlySet<Turn> {
  /** By the arm and by which side of its street, seen along it, the corner is on. */
  const reaches = new Map<string, number>();
  const sideOf = ({ key, atEnd }: Arm, isLeft: boolean): string =>
    `${key}:${isLeft === atEnd ? 'right' : 'left'}`;
  const acrossFrom = (arm: Arm, isLeft: boolean): string =>
    sideOf({ ...arm, key: arm.key.replace(/start|end/, arm.atEnd ? 'start' : 'end') }, isLeft);
  for (const { right, left, rightM, leftM } of turns) {
    reaches.set(sideOf(right, true), rightM);
    reaches.set(sideOf(left, false), leftM);
  }
  const hasRoom = (arm: Arm, isLeft: boolean, reachM: number): boolean => {
    const other = reaches.get(acrossFrom(arm, isLeft));
    return other === undefined || arm.longM - reachM - other >= 2 * CORNER_M;
  };
  return new Set(
    turns.filter(
      ({ right, left, rightM, leftM }) =>
        !hasRoom(right, true, rightM) || !hasRoom(left, false, leftM),
    ),
  );
}

/** Says of each arm how far out its junction reaches, and on which side its kerb turns away. */
function joinArms(
  arms: readonly Arm[],
  tight: ReadonlySet<Turn>,
  mouths: Map<string, Mouth>,
): void {
  /** How far out along each arm the kerb on its left and right meets the neighbour's. */
  const reach = arms.map(() => ({ left: -1, right: -1, isLeftTight: false, isRightTight: false }));
  arms.forEach((arm, index) => {
    const nextIndex = (index + 1) % arms.length;
    const next = arms[nextIndex]!;
    const met = reachOf(arm, next);
    if (met === null) {
      return;
    }
    const isTight = [...tight].some(({ right, left }) => right === arm && left === next);
    const [mine, theirs] = [reach[index]!, reach[nextIndex]!];
    mine.left = Math.min(MAX_REACH_M, met[0]);
    mine.isLeftTight = isTight;
    theirs.right = Math.min(MAX_REACH_M, met[1]);
    theirs.isRightTight = isTight;
  });
  arms.forEach((arm, index) => {
    const { left, right, isLeftTight, isRightTight } = reach[index]!;
    const others = arms.filter((other) => other !== arm).map((other) => other.halfM);
    const turnsLeft = left >= 0 && !isLeftTight;
    const turnsRight = right >= 0 && !isRightTight;
    mouths.set(arm.key, {
      reachM: Math.max(0, left, right),
      // Seen along the street and not out from the junction, so its far end is turned about.
      turnsLeft: arm.atEnd ? turnsRight : turnsLeft,
      turnsRight: arm.atEnd ? turnsLeft : turnsRight,
      overrunM: Math.min(arm.halfM, ...others) * 0.5,
    });
  });
}

interface Chain {
  readonly nodes: readonly number[];
  readonly edges: readonly number[];
}

/** Moves streets that run too near the houses on one side away from them. Junctions stay put. */
function centre(network: Network, roomM: (x: number, y: number) => number): void {
  for (const { nodes } of chainsOf(network, () => true)) {
    const points = nodes.map((node) => network.nodes[node]!);
    const lefts = points.map((_, index): MapPoint => {
      const from = points[Math.max(0, index - 1)]!;
      const to = points[Math.min(points.length - 1, index + 1)]!;
      const length = Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y));
      return { x: (from.y - to.y) / length, y: (to.x - from.x) / length };
    });
    const isEnd = (index: number): boolean => index === 0 || index === points.length - 1;
    const wanted = points.map((point, index) => {
      const left = lefts[index]!;
      let best = 0;
      let most = roomM(point.x, point.y);
      for (let away = ASIDE_STEP_M; away <= MOST_ASIDE_M && most < ROOMY_M; away += ASIDE_STEP_M) {
        for (const aside of [away, -away]) {
          const room = roomM(point.x + left.x * aside, point.y + left.y * aside);
          // Worth it only if it gains nearly as much as it moves: beyond a house is a back garden.
          if (room > most + ASIDE_STEP_M / 2 && Math.abs(aside - best) <= MOST_ASIDE_M / 2) {
            best = aside;
            most = room;
          }
        }
      }
      return isEnd(index) ? 0 : best;
    });
    if (wanted.every((aside) => aside === 0)) {
      continue;
    }
    let asides = wanted;
    for (let pass = 0; pass < ASIDE_PASSES; pass += 1) {
      const last = asides;
      asides = last.map((aside, index) =>
        isEnd(index) ? 0 : (last[index - 1]! + aside * 2 + last[index + 1]!) / 4,
      );
    }
    points.forEach((point, index) => {
      if (!isEnd(index)) {
        const left = lefts[index]!;
        const aside = asides[index]!;
        network.nodes[nodes[index]!] = {
          x: point.x + left.x * aside,
          y: point.y + left.y * aside,
        };
      }
    });
  }
}

/** Streets from junction to junction, less whatever of them runs into a house or off the land. */
function openChains(network: Network, roomM: (x: number, y: number) => number): readonly Chain[] {
  const isOpen = network.edges.map(({ a, b }) => {
    const from = network.nodes[a]!;
    const to = network.nodes[b]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
    for (let step = 0; step <= steps; step += 1) {
      const { x, y } = between(from, to, step / steps);
      if (roomM(x, y) < BLOCKED_M) {
        return false;
      }
    }
    return true;
  });
  return chainsOf(network, (edge) => isOpen[edge]!);
}

/** Drops the short ends left where a street was cut by a house, and by dropping others. */
function withoutStumps(network: Network, given: readonly Chain[]): readonly Chain[] {
  const wasCut = network.at.map((edges) => edges.length > 1);
  let chains = given;
  for (;;) {
    const degree = new Uint16Array(network.nodes.length);
    for (const { nodes } of chains) {
      degree[nodes[0]!]! += 1;
      degree[nodes[nodes.length - 1]!]! += 1;
    }
    const kept = chains.filter(({ nodes }) => {
      const isLoose = [nodes[0]!, nodes[nodes.length - 1]!].some(
        (node) => degree[node] === 1 && wasCut[node] === true,
      );
      return !isLoose || lengthOf(nodes.map((node) => network.nodes[node]!)) >= STUMP_M;
    });
    if (kept.length === chains.length) {
      return chains;
    }
    const left = new Set(kept.flatMap(({ edges }) => edges));
    chains = chainsOf(network, (edge) => left.has(edge));
  }
}

function withoutIslands(network: Network, chains: readonly Chain[]): readonly Chain[] {
  const root = Int32Array.from(network.nodes, (_, node) => node);
  const find = (node: number): number => {
    let at = node;
    while (root[at] !== at) {
      root[at] = root[root[at]!]!;
      at = root[at]!;
    }
    return at;
  };
  for (const { nodes } of chains) {
    root[find(nodes[0]!)] = find(nodes[nodes.length - 1]!);
  }
  const lengths = new Float64Array(network.nodes.length);
  for (const { nodes } of chains) {
    lengths[find(nodes[0]!)]! += lengthOf(nodes.map((node) => network.nodes[node]!));
  }
  // A freeway that comes down from its columns goes on beyond the edge of this map.
  return chains.filter(
    ({ nodes, edges }) =>
      network.edges[edges[0]!]!.kind === 'freeway' || lengths[find(nodes[0]!)]! >= ISLAND_M,
  );
}

/** Runs of edges between the nodes where a street ends, meets others or changes direction. */
function chainsOf(network: Network, wanted: (edge: number) => boolean): readonly Chain[] {
  const at = network.at.map((edges) => edges.filter(wanted));
  const taken = new Uint8Array(network.edges.length);
  const chains: Chain[] = [];
  const goesOn = (node: number): boolean => {
    const [one, other, ...more] = at[node]!.map((edge) => network.edges[edge]!);
    if (one === undefined || other === undefined || more.length > 0) {
      return false;
    }
    return one.oneWay && other.oneWay
      ? (one.b === node) !== (other.b === node)
      : one.oneWay === other.oneWay;
  };
  const walk = (start: number, first: number): void => {
    const nodes = [start];
    const edges: number[] = [];
    let node = start;
    let edge: number | undefined = first;
    while (edge !== undefined && taken[edge] === 0) {
      taken[edge] = 1;
      edges.push(edge);
      node = network.across(edge, node);
      nodes.push(node);
      edge = goesOn(node) ? at[node]!.find((other) => taken[other] === 0) : undefined;
    }
    const { a, oneWay } = network.edges[first]!;
    chains.push(
      oneWay && a !== start ? { nodes: nodes.reverse(), edges: edges.reverse() } : { nodes, edges },
    );
  };
  at.forEach((edges, node) => {
    if (!goesOn(node)) {
      for (const edge of edges) {
        if (taken[edge] === 0) {
          walk(node, edge);
        }
      }
    }
  });
  // What is left goes round in a ring.
  network.edges.forEach((edge, id) => {
    if (wanted(id) && taken[id] === 0) {
      walk(edge.a, id);
    }
  });
  return chains;
}
