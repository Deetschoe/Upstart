/**
 * What the parks of the north and the west have on their lawns, in the game's metres. Outlines and
 * paths are OpenStreetMap's; how high and how rough things are is from descriptions of the places.
 */

type Spot = readonly [x: number, z: number];
type Line = readonly Spot[];
/** Where, and which way it looks. */
type Turned = readonly [x: number, z: number, yawRad: number];

interface Slab {
  readonly from: Spot;
  readonly to: Spot;
  readonly highM: number;
  readonly steep: number;
  readonly back: number;
}

/** Corona Heights: a crag of red chert on a bare hilltop, with fences to keep people off its cliff. */
export const CORONA = Object.freeze({
  x: -1776,
  z: 1549,
  // prettier-ignore
  crag: [
    [-1788, 1541], [-1783, 1538.8], [-1776, 1538.9], [-1770.5, 1540.8], [-1767.4, 1544.5], [-1766.2, 1550],
    [-1768.2, 1555.6], [-1773, 1559.5], [-1780, 1558], [-1786, 1552.5], [-1789, 1546],
  ] satisfies Line,
  /**
   * Its beds stand on edge, one behind the other: the ends of the crest of each, how high it is, and
   * how fast it falls away to the north-east, which is the broken side, and to the south-west.
   */
  // prettier-ignore
  slabs: [
    { from: [-1784, 1544.5], to: [-1775.5, 1554.5], highM: 4.4, steep: 2.6, back: 0.95 },
    { from: [-1779.5, 1541], to: [-1770.5, 1553.5], highM: 6.4, steep: 3.2, back: 0.8 },
    { from: [-1774, 1540.8], to: [-1768.4, 1549.5], highM: 4.1, steep: 2.8, back: 1.1 },
    { from: [-1786.6, 1546.5], to: [-1779.5, 1556], highM: 2.3, steep: 2.4, back: 1.2 },
  ] satisfies readonly Slab[],
  /** Where more of it breaks through the grass: middle, and how far its rocks lie. */
  // prettier-ignore
  outcrops: [
    [-1753, 1545, 5], [-1756, 1532, 4], [-1776, 1529, 5], [-1796, 1553, 3.5], [-1742, 1552, 4],
    [-1612, 1520, 7], [-1590, 1513, 7], [-1572, 1507, 6],
  ] satisfies readonly (readonly [number, number, number])[],
  // prettier-ignore
  fences: [
    [[-1873, 1564.5], [-1847, 1555], [-1839.5, 1569.5], [-1814, 1564.5], [-1808.5, 1566], [-1799.5, 1570.5], [-1791, 1582.5], [-1786.5, 1586]],
    [[-1728.5, 1572.5], [-1720.5, 1556.5], [-1714, 1551.5], [-1709.5, 1544.5], [-1697, 1537.5], [-1668, 1530.5]],
  ] satisfies readonly Line[],
});

/** The Main Post of the Presidio: Pershing Square, and the red chairs on the parade ground. */
export const POST = Object.freeze({
  x: -3490,
  z: -2270,
  pole: [-3504.9, -2173] satisfies Spot,
  poleHighM: 22,
  // prettier-ignore
  cannons: [[-3511.5, -2167.5, 2.36], [-3512.5, -2177, 2.36]] satisfies readonly Turned[],
  /** Middles of the rings that people have pulled their chairs into, and how many are in each. */
  // prettier-ignore
  chairs: [
    [-3476, -2392, 4], [-3466, -2368, 3], [-3462, -2404, 2], [-3451, -2428, 4], [-3438, -2404, 3],
    [-3488, -2364, 2], [-3426, -2446, 3], [-3440, -2450, 2],
  ] satisfies readonly (readonly [number, number, number])[],
});

/** The battlements of Sutro Heights, over the sea. */
export const PARAPET = Object.freeze({
  x: -8180,
  z: 108,
  // Broken where the steps come up.
  // prettier-ignore
  walls: [
    [[-8186.4, 90.4], [-8187.6, 91.8], [-8198, 93.8], [-8201.6, 97.4]],
    [[-8202.7, 101], [-8202.4, 108.4], [-8199.3, 116.1], [-8196, 120.5], [-8191.9, 124.1], [-8187.4, 126.6], [-8182.1, 128.3], [-8173.8, 128.5], [-8168.5, 127.2], [-8163.4, 124.8], [-8164.4, 120.4]],
    [[-8163.2, 113.7], [-8161.2, 117.8], [-8153.7, 113.5]],
  ] satisfies readonly Line[],
  // prettier-ignore
  benches: [[-8181, 125.8, 0], [-8188.5, 122.6, -0.6], [-8198.6, 106, -1.4]] satisfies readonly Turned[],
});

/** Stern Grove: the stage in the trees, and the terraces of stone that Lawrence Halprin gave it. */
export const GROVE = Object.freeze({
  x: -5300,
  z: 4756,
  /** The middle of its floor. Local +z looks up at the meadow. */
  stage: { x: -5306, z: 4779.7, yawRad: 2.82, w: 24, d: 11.5, floorY: 32.8 },
  /** What stands behind it, in the same axes: middle, width and depth. */
  back: { x: -2, z: -10.2, w: 17, d: 8, highM: 4.6 },
  /** The house of the open data that all of it takes the place of. */
  // prettier-ignore
  house: [[-5325, 4778], [-5297, 4778], [-5294, 4798], [-5325, 4800]] satisfies Line,
  // prettier-ignore
  walls: [
    [[-5327, 4735.6], [-5316, 4739.6]], [[-5313.6, 4740.6], [-5300, 4746.2], [-5287, 4751.2]], [[-5284.6, 4752.2], [-5271, 4757.2]],
    [[-5321, 4732.6], [-5310, 4737.2], [-5301, 4741.8]], [[-5298.4, 4742.6], [-5286, 4746.6], [-5276.4, 4748.2]],
    [[-5316, 4726.2], [-5304, 4730.6], [-5299.6, 4732.6]], [[-5290.4, 4733.8], [-5281, 4736], [-5276, 4737.2]],
    [[-5315, 4721.4], [-5300, 4726.4], [-5297, 4727.6]], [[-5289, 4729], [-5278, 4731.4], [-5268, 4731.8]],
  ] satisfies readonly Line[],
  // prettier-ignore
  tables: [
    [-5322, 4749, 0.4], [-5314, 4752, 0.1], [-5305, 4756, 0.5], [-5293, 4760, 0.2], [-5284, 4763, 0.6], [-5324, 4756, -0.2],
  ] satisfies readonly Turned[],
});
