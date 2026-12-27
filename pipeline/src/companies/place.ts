/**
 * Where a point on the globe is in the drawn city, and whether the city is drawn there.
 *
 * The city model is a web-mercator map that was scaled, turned to face +z south and moved, so
 * getting there is one multiplication and one step each way. The numbers are the ones in
 * `docs/CAREER.md`. This is the last place that knows about the globe: what leaves the pipeline
 * is in metres.
 */

const EARTH_RADIUS_M = 6378137;
const HALF_TURN_DEG = 180;

const SCALE = 0.7901985237203235;
const EAST = Object.freeze({ mercatorM: 13627020.152, localM: 489.34501119073946 });
const NORTH = Object.freeze({ mercatorM: 4548809.86, localM: -453.2260088773706 });

export interface LocalPoint {
  /** Metres, +x is east. */
  readonly x: number;
  /** Metres, +z is south. */
  readonly z: number;
}

/** Degrees in, metres on the drawn city out. */
export function toLocal(eastDeg: number, northDeg: number): LocalPoint {
  const mercatorX = (eastDeg * Math.PI * EARTH_RADIUS_M) / HALF_TURN_DEG;
  const mercatorY =
    Math.log(Math.tan(Math.PI / 4 + (northDeg * Math.PI) / (2 * HALF_TURN_DEG))) * EARTH_RADIUS_M;
  return {
    x: (mercatorX + EAST.mercatorM) * SCALE + EAST.localM,
    z: -(mercatorY - NORTH.mercatorM) * SCALE + NORTH.localM,
  };
}
