import { LANE_M } from './plan.js';

/** Metres to the right of the middle of a road where a lane runs, the first on the left. */
export const laneAt = (lane: number, lanes: number): number => (lane - (lanes - 1) / 2) * LANE_M;
