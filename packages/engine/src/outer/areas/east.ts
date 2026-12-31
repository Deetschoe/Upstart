/** The south east: the Excelsior, McLaren Park, Balboa Park, Visitacion Valley and Candlestick. */
import { NOTHING, type Corners, type OuterArea } from './area.js';
import { EAST_LOTS } from './east-lots.js';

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
/** The library on Leland Avenue, with the round room that stands in it. */
const LIBRARY: Corners = [
  [989.1, 7369.6],
  [1003.2, 7374.6],
  [1015.3, 7388.2],
  [1010, 7403.6],
  [992.8, 7406.6],
  [977.8, 7401.4],
  [966.3, 7388],
  [971.6, 7373],
];
/** Open ground that the survey takes for back yards, and would put fences round. */
const FORECOURT: Corners = [
  [969, 7362],
  [1019, 7379],
  [1010, 7405],
  [962, 7389],
];
const HERBS: Corners = [
  [1147, 7265],
  [1171, 7276],
  [1152.5, 7327],
  [1144, 7323],
  [1146.5, 7309],
  [1140, 7292],
];
const PLAZA: Corners = [
  [1121, 7370],
  [1131.5, 7376],
  [1124.5, 7391],
  [1127, 7405],
  [1112, 7399],
];
const DEPOT: Corners = [
  [-2457, 6243],
  [-2400, 6243],
  [-2400, 6325],
  [-2412, 6356],
  [-2454, 6356],
];
/** The meadow on the point, where the trees are the bent ones. */
const MEADOW: Corners = [
  [3434, 7322],
  [3504, 7306],
  [3578, 7294],
  [3496, 7440],
  [3440, 7432],
];
/** What was the stadium and its lots: nobody has planted anything there but signs. */
const LOTS: Corners = [
  [2925, 7215],
  [2985, 7165],
  [3150, 7120],
  [3225, 7170],
  [3230, 7440],
  [3160, 7480],
  [3030, 7440],
  [2950, 7360],
];
const SAND: Corners = [
  [3516, 7325],
  [3574, 7296],
  [3520, 7392],
  [3490, 7436],
  [3474, 7428],
  [3498, 7378],
];
/** What of the Cow Palace and its forecourt is on this side of the line. */
const PALACE: Corners = [
  [-164, 7858],
  [-146, 7838],
  [-58, 7871],
  [-62, 7884],
  [-90, 7884],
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
    LIBRARY,
  ],
  streets: [BOWL, TRACKS, PALACE],
  treeless: [MEADOW],
  furniture: [BLUE_TOWER, GREEN_TANKS, BOWL, TRACKS, CAR_BARN, SCIENCE_HALL, LIBRARY, LOTS, PALACE],
  ground: [
    { within: PALACE, kind: 'paving', over: 'all' },
    { within: FORECOURT, kind: 'paving', over: 'growth' },
    { within: PLAZA, kind: 'paving', over: 'growth' },
    { within: DEPOT, kind: 'paving', over: 'growth' },
    { within: SAND, kind: 'sand', over: 'growth' },
    { within: HERBS, kind: 'grass' },
    ...EAST_LOTS,
  ],
});
