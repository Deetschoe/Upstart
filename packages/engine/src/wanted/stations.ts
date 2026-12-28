/**
 * Where the police let people out, in the model's own metres: the pavement in front of the real
 * stations. The ones west and south of the city's middle stand outside what has been built.
 */

export interface Station {
  readonly name: string;
  readonly x: number;
  readonly z: number;
}

export const STATIONS: readonly Station[] = Object.freeze([
  { name: 'Hall of Justice', x: 1369, z: 411 },
  { name: 'Mission Station', x: -222, z: 1779 },
  { name: 'Central Station', x: 829, z: -2179 },
  { name: 'Northern Station', x: -1139, z: -166 },
  { name: 'Southern Station', x: 2603, z: 726 },
  { name: 'Tenderloin Station', x: 546, z: -557 },
  { name: 'Park Station', x: -3160, z: 1191 },
]);

export function nearestStation(x: number, z: number): Station {
  let best = STATIONS[0]!;
  let bestM = Infinity;
  for (const station of STATIONS) {
    const awayM = Math.hypot(station.x - x, station.z - z);
    if (awayM >= bestM) continue;
    bestM = awayM;
    best = station;
  }
  return best;
}
