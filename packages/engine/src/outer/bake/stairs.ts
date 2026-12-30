/**
 * Puts steps on the stairs.
 *
 * Where the hill is too steep for a street the city goes on as stairs. The ribbon for one is there
 * already and is what feet are measured by; this lays treads and risers over it, never more than
 * one step off the ground, between two low walls of concrete with a rail on each.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

import { heightAt, type Survey } from '../../world/sf-land.js';
import { FLAG_CM } from '../../world/sf-roads.js';
import type { MapPoint, Street } from '../../world/sf-streets.js';

/** As high as a step is, and the least it takes to be worth a wall and a rail. */
const RISE_M = 0.165;
const LEAST_RISE_M = 0.9;
/** The ground is asked this often on the way, which is as deep as the shallowest tread. */
const EVERY_M = 0.22;
/** Over the ribbon, so that none of it comes through a tread. */
const LIFT_M = 0.12;
const WALL_M = 0.22;
const WALL_HIGH_M = 0.28;
const WALL_DEEP_M = 0.5;
/** Along a wall, one straight piece. */
const WALL_EVERY_M = 2.2;
const RAIL_HIGH_M = 0.95;
const RAIL_M = 0.05;

const CM = 100;
/** What `sf-roads.ts` writes for a point in the middle of a path with no junction near it. */
const MARK = [100 * CM, 240 * CM, 240 * CM] as const;

interface Station extends MapPoint {
  readonly leftX: number;
  readonly leftY: number;
}

/** @returns The steps in the model's units, or null if none of these streets is stairs. */
export function buildStairs(
  streets: readonly Street[],
  survey: Survey,
  horizontalScale: number,
): BufferGeometry | null {
  const mesh = new Faces(horizontalScale);
  const high = (x: number, y: number): number =>
    heightAt(survey, x / horizontalScale, y / horizontalScale);
  for (const street of streets) {
    if (street.stairs === true) lay(street);
  }
  return mesh.build();

  function lay({ points, halfM }: Street): void {
    const line = stationsOf(points);
    const across = ({ x, y, leftX, leftY }: Station, away: number): MapPoint => ({
      x: x + leftX * away,
      y: y + leftY * away,
    });
    // The highest of its width, or a stair along a slope would have the hill lie on it.
    const heights = line.map((at) =>
      Math.max(
        ...[-halfM, 0, halfM].map((away) => {
          const { x, y } = across(at, away);
          return high(x, y);
        }),
      ),
    );
    if (Math.max(...heights) - Math.min(...heights) < LEAST_RISE_M) return;

    const foot = Math.min(...heights);
    const stepAt = (n: number): number => Math.ceil((heights[n]! - foot) / RISE_M - 1e-6);
    const level = (step: number): number => foot + step * RISE_M + LIFT_M;
    const wide = halfM - WALL_M / 2;
    let since = 0;
    for (let n = 1; n < line.length; n += 1) {
      const isLast = n === line.length - 1;
      if (stepAt(n) === stepAt(since) && !isLast) continue;
      const [from, to] = [line[since]!, line[n]!];
      const [here, next] = [level(stepAt(since)), level(stepAt(n))];
      const [a, b, c, d] = [
        across(from, -wide),
        across(to, -wide),
        across(to, wide),
        across(from, wide),
      ];
      mesh.quad([a, here], [b, here], [c, here], [d, here], halfM);
      if (next > here) mesh.quad([c, here], [b, here], [b, next], [c, next], halfM);
      else if (next < here) mesh.quad([b, next], [c, next], [c, here], [b, here], halfM);
      since = n;
    }

    const every = Math.max(1, Math.round(WALL_EVERY_M / EVERY_M));
    const posts = line.map((_, n) => n).filter((n) => n % every === 0 || n === line.length - 1);
    for (const side of [1, -1]) {
      posts.slice(1).forEach((n, index) => {
        const [from, to] = [posts[index]!, n];
        const [a, b] = [across(line[from]!, side * halfM), across(line[to]!, side * halfM)];
        const [low, top] = [heights[from]! + LIFT_M + WALL_HIGH_M, heights[to]! + LIFT_M + WALL_HIGH_M]; // prettier-ignore
        mesh.bar(a, low, b, top, WALL_M, WALL_HIGH_M + LIFT_M + WALL_DEEP_M, halfM);
        const over = RAIL_HIGH_M - WALL_HIGH_M;
        mesh.bar(a, low + over, b, top + over, RAIL_M, RAIL_M, halfM);
        mesh.post(b, top - 0.02, over, RAIL_M, halfM);
      });
    }
  }
}

function stationsOf(points: readonly MapPoint[]): readonly Station[] {
  const stations: Station[] = [];
  points.slice(1).forEach((to, index) => {
    const from = points[index]!;
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    if (long === 0) return;
    const [ux, uy] = [(to.x - from.x) / long, (to.y - from.y) / long];
    const steps = Math.max(1, Math.round(long / EVERY_M));
    for (let step = stations.length === 0 ? 0 : 1; step <= steps; step += 1) {
      const share = step / steps;
      stations.push({
        x: from.x + ux * long * share,
        y: from.y + uy * long * share,
        leftX: -uy,
        leftY: ux,
      });
    }
  });
  return stations;
}

type Point = readonly [at: MapPoint, high: number];

/** Gathers flat faces, marked as `sf-roads.ts` marks a footpath. */
class Faces {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly marks: number[] = [];
  private readonly indices: number[] = [];

  constructor(private readonly horizontalScale: number) {}

  /** Four corners, anticlockwise as they are seen. */
  quad(a: Point, b: Point, c: Point, d: Point, halfM: number): void {
    const [p, q, r, s] = [a, b, c, d].map(([{ x, y }, z]) => new Vector3(x, y, z));
    const normal = r!.clone().sub(p!).cross(s!.clone().sub(q!)).normalize();
    const first = this.positions.length / 3;
    for (const { x, y, z } of [p!, q!, r!, s!]) {
      this.positions.push(x / this.horizontalScale, y / this.horizontalScale, z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.marks.push(...MARK, Math.round(halfM * CM) % FLAG_CM);
    }
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** A straight bar by its top edge, open underneath and at its ends. */
  bar(
    a: MapPoint,
    fromM: number,
    b: MapPoint,
    toM: number,
    wideM: number,
    deepM: number,
    halfM: number,
  ): void {
    // prettier-ignore
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [ox, oy] = [(-(b.y - a.y) / long) * (wideM / 2), ((b.x - a.x) / long) * (wideM / 2)];
    const at = ({ x, y }: MapPoint, side: number): MapPoint => ({ x: x + ox * side, y: y + oy * side }); // prettier-ignore
    const [al, ar, bl, br] = [at(a, 1), at(a, -1), at(b, 1), at(b, -1)];
    this.quad([ar, fromM], [br, toM], [bl, toM], [al, fromM], halfM);
    this.quad([ar, fromM - deepM], [br, toM - deepM], [br, toM], [ar, fromM], halfM);
    this.quad([bl, toM - deepM], [al, fromM - deepM], [al, fromM], [bl, toM], halfM);
  }

  post({ x, y }: MapPoint, from: number, high: number, wideM: number, halfM: number): void {
    const half = wideM / 2;
    const ring = [
      { x: x - half, y: y - half },
      { x: x + half, y: y - half },
      { x: x + half, y: y + half },
      { x: x - half, y: y + half },
    ];
    ring.forEach((a, n) => {
      const b = ring[(n + 1) % 4]!;
      this.quad([a, from], [b, from], [b, from + high], [a, from + high], halfM);
    });
  }

  build(): BufferGeometry | null {
    if (this.indices.length === 0) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('facade', new BufferAttribute(new Uint16Array(this.marks), 4));
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.indices), 1));
    return geometry;
  }
}
