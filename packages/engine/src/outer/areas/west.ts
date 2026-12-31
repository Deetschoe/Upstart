/** The ground of the places in `west/`: what the open data puts there and what it leaves out. */

import { NOTHING, type OuterArea } from './area.js';

export const WEST: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  // The Student Center is built by hand.
  houses: [[[-5275, 6240], [-5188, 6240], [-5188, 6340], [-5275, 6340]]],
  // Lake Merced: a view from the lot down to the dock, and nothing on its boards.
  furniture: [[[-6990, 5884], [-6900, 5884], [-6900, 5932], [-6990, 5932]]],
  treeless: [
    [[-7016, 5868], [-6900, 5868], [-6900, 5944], [-6990, 5944], [-7016, 5925]],
    // Fort Funston: the wind lets nothing taller than ice plant grow at the edge.
    [[-7640, 6560], [-7440, 6560], [-7340, 6760], [-7300, 6960], [-7160, 7040], [-7160, 7260], [-7215, 7420], [-7200, 7866], [-7640, 7866]],
  ],
  level: [{ within: [[-6942, 5850], [-6900, 5850], [-6900, 5925], [-6942, 5900]], y: 5.23, fadeM: 10 }],
  // The bluffs: bare sandstone from the edge of the plateau down to the beach.
  ground: [
    {
      within: [
        [-7560, 6560], [-7505, 6660], [-7500, 6720], [-7470, 6830], [-7455, 6900], [-7432, 7000], [-7424, 7100],
        [-7402, 7190], [-7385, 7215], [-7330, 7290], [-7290, 7350], [-7262, 7410], [-7235, 7480], [-7225, 7600],
        [-7225, 7760], [-7240, 7866], [-7420, 7866], [-7520, 7400], [-7540, 7150], [-7600, 6900], [-7640, 6600],
      ],
      kind: 'sand',
      over: 'growth',
    },
  ],
}); // prettier-ignore
