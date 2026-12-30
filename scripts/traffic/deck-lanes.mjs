/** Puts the freeways on columns into the graph of the streets, over the ground and joined at their feet. */

/** So near the ground a road begins or ends there, metres. */
const FOOT_M = 0.9;
/** A street that leads to a foot passes it within this. */
const REACH_M = 5;
const LANE_M = 3.5;

/** Where on a line of spots something is nearest: `[metres away, segment, share of it]`. */
function nearestOn(line, { x, z }) {
  let best = [Infinity, 0, 0];
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [a, b] = [line[i], line[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(
      1,
      Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    const away = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (away < best[0]) best = [away, i, t];
  }
  return best;
}

/**
 * Adds a piece for every stretch of a deck between two places where cars come on or leave.
 * `spots` with a height of their own keep it, see `withHeights` in `bake-lanes.mjs`.
 */
export function addDecks(spots, pieces, roads, heightAt) {
  const add = (spot) => spots.push(spot) - 1;
  const cuts = new Map(roads.map((road) => [road, []]));

  const footAt = (road, end) => {
    const { x, y, z, hx, hz } = end;
    const isStart = end === road.stations[0];
    let best = null;
    for (const piece of pieces) {
      if (piece.isDeck) continue;
      const line = piece.path.map((id) => spots[id]);
      const [away, i] = nearestOn(line, end);
      if (away > (best?.away ?? REACH_M)) continue;
      const [a, b] = [line[i], line[i + 1]];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const along = ((b.x - a.x) * hx + (b.z - a.z) * hz) / long;
      if (piece.oneWay ? along > 0.7 : Math.abs(along) > 0.7)
        best = { away, piece, i, isBack: along < 0 };
    }
    const id = add({ x, z, y, isFoot: true });
    if (best === null) {
      console.warn(`${road.name} has no street at its foot, ${x.toFixed(0)} ${z.toFixed(0)}`);
      return id;
    }
    // What goes on from there lies inside the foot of the ramp.
    const { piece, i, isBack } = best;
    piece.path = isStart !== isBack ? [...piece.path.slice(0, i + 1), id] : [id, ...piece.path.slice(i + 1)]; // prettier-ignore
    return id;
  };

  for (const road of roads) {
    const [first, last] = [road.stations[0], road.stations.at(-1)];
    for (const end of [first, last]) {
      let id = null;
      if (end.y - heightAt(end.x, end.z) < FOOT_M) id = footAt(road, end);
      else {
        let best = null;
        for (const other of roads) {
          if (other === road) continue;
          const [away, i, t] = nearestOn(other.stations, end);
          const [a, b] = [other.stations[i], other.stations[i + 1]];
          const y = a.y + (b.y - a.y) * t;
          if (away > a.half + 3 || Math.abs(y - end.y) > 1 || away > (best?.away ?? Infinity))
            continue;
          best = { away, other, s: a.s + (b.s - a.s) * t, at: { x: a.x + (b.x - a.x) * t, y, z: a.z + (b.z - a.z) * t } }; // prettier-ignore
        }
        id = add(best?.at ?? { x: end.x, y: end.y, z: end.z });
        if (best !== null) cuts.get(best.other).push({ s: best.s, id });
      }
      cuts.get(road).push({ s: end.s, id });
    }
  }

  // Over the bay and back, which takes a car no time at all here (`layers/freeway-layer.ts`).
  const endOf = (name, at) => {
    const road = roads.find((one) => one.name === name);
    return cuts.get(road).find(({ s }) => s === road.stations.at(at).s).id;
  };
  pieces.push({
    width: LANE_M,
    oneWay: true,
    isDeck: true,
    side: 'deck',
    mouthsM: 0,
    path: [endOf('E80', -1), endOf('W80', 0)],
  });

  for (const [road, at] of cuts) {
    at.sort((a, b) => a.s - b.s);
    at.slice(1).forEach((to, i) => {
      const from = at[i];
      if (to.s - from.s < 1) return;
      const between = road.stations.filter(({ s }) => s > from.s + 1 && s < to.s - 1);
      pieces.push({
        width: Math.max(...between.map(({ lanes }) => lanes), 1) * LANE_M,
        oneWay: true,
        isDeck: true,
        side: 'deck',
        mouthsM: 0,
        path: [from.id, ...between.map(({ x, y, z }) => add({ x, y, z })), to.id],
      });
    });
  }
}
