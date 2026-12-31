/** What lies before the two stations of the trains that have a house in place of steps, see `bart/`. */
import { NOTHING, type Corners, type OuterArea } from './area.js';

/** Glen Park: the corner of Bosworth and Diamond, up to the front of the real station. */
const GLEN: Corners = [[-1315, 5058], [-1280, 5067], [-1311, 5098], [-1323, 5094]]; // prettier-ignore

/** Balboa Park: beside the long house over the tracks, and out to Geneva Avenue. */
const BALBOA: Corners = [
  [-2478, 6341], [-2456, 6345], [-2463, 6388], [-2469, 6402], [-2454, 6423], [-2477, 6415],
  [-2482, 6400], [-2485, 6380],
]; // prettier-ignore

export const STATION_YARDS: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  furniture: [GLEN, BALBOA],
  level: [
    { within: [[-2483, 6364], [-2469, 6366], [-2472, 6382], [-2485, 6380]], y: 67.3, fadeM: 10 }, // prettier-ignore
  ],
  ground: [
    { within: GLEN, kind: 'paving', over: 'growth' },
    { within: BALBOA, kind: 'paving', over: 'growth' },
  ],
});
