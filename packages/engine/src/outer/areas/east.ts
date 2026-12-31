/** The south east: the Excelsior, McLaren Park, Balboa Park, Visitacion Valley and Candlestick. */
import { NOTHING, type Corners, type OuterArea } from './area.js';

const BLUE_TOWER: Corners = [
  [-443.4, 6217],
  [-433.5, 6212.9],
  [-429.4, 6203],
  [-433.5, 6193.1],
  [-443.4, 6189],
  [-453.3, 6193.1],
  [-457.4, 6203],
  [-453.3, 6212.9],
];
const GREEN_TANKS: Corners = [
  [-36, 6722],
  [40, 6716],
  [44, 6766],
  [16, 6810],
  [-32, 6810],
];
/** The stage and the hill in front of it. */
const BOWL: Corners = [
  [246.1, 6466.4],
  [250.9, 6491.7],
  [230.8, 6497.3],
  [203.4, 6562.2],
  [173.4, 6544.5],
  [152.9, 6516.3],
  [145.2, 6482.3],
  [151.7, 6448.1],
  [171.2, 6419.2],
  [223.8, 6466.1],
];
/** The yard, as far as the shed. */
const TRACKS: Corners = [
  [-2456, 6245],
  [-2404, 6245],
  [-2404, 6335],
  [-2420, 6354],
  [-2453, 6354],
];
const CAR_BARN: Corners = [
  [-2396, 6500],
  [-2412, 6489],
  [-2420, 6497],
  [-2449, 6550],
  [-2434, 6560],
];
const SCIENCE_HALL: Corners = [
  [-2841, 5900],
  [-2841, 5946],
  [-2829, 5996],
  [-2785, 5996],
  [-2785, 5839],
  [-2829, 5839],
];

export const EAST: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  // Four houses of Mission Street.
  houses: [
    [
      [-1521.3, 6295.3],
      [-1552.5, 6347.2],
      [-1529.3, 6361.1],
      [-1498.2, 6309.2],
    ],
    BLUE_TOWER,
    GREEN_TANKS,
    BOWL,
    CAR_BARN,
    SCIENCE_HALL,
  ],
  streets: [BOWL, TRACKS],
  furniture: [BLUE_TOWER, GREEN_TANKS, BOWL, TRACKS, CAR_BARN, SCIENCE_HALL],
});
