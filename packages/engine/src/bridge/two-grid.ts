/**
 * Ground in squares of two sizes: small ones where somebody stands or where the water ends, and
 * large ones, a quarter as many, for the slopes behind. Without a crack between the two.
 */

export interface TwoGrid {
  readonly minX: number;
  readonly minZ: number;
  readonly across: number;
  readonly down: number;
  /** A large square. The small ones are half as wide. */
  readonly cellM: number;
  readonly plain: (x: number, z: number) => number;
  /** Whether a square is worth cutting: the heights at its corners, and its middle. */
  readonly wants: (low: number, high: number, x: number, z: number) => boolean;
}

export type Lay = (
  heightAt: (x: number, z: number) => number,
  corner: readonly [x: number, z: number],
  size: number,
) => void;

const QUARTERS = [[0, 0], [1, 0], [0, 1], [1, 1]] as const; // prettier-ignore

/** Lays it, a row at a time. */
export function* twoGrid(grid: TwoGrid, lay: Lay): Generator<void, void> {
  const { minX, minZ, across, down, cellM, plain, wants } = grid;
  const half = cellM / 2;
  const fine: boolean[] = [];
  for (let row = 0; row < down; row += 1) {
    for (let col = 0; col < across; col += 1) {
      const [x, z] = [minX + col * cellM, minZ + row * cellM];
      const all = [plain(x, z), plain(x + cellM, z), plain(x, z + cellM), plain(x + cellM, z + cellM)]; // prettier-ignore
      fine.push(wants(Math.min(...all), Math.max(...all), x + half, z + half));
    }
  }
  const isFine = (col: number, row: number): boolean =>
    col >= 0 && col < across && (fine[row * across + col] ?? false);
  /** Where a small square lies beside a large one, its extra corner is on the large one's edge. */
  const heightAt = (x: number, z: number): number => {
    const [u, v] = [(x - minX) / cellM, (z - minZ) / cellM];
    const [col, row] = [Math.floor(u + 0.01), Math.floor(v + 0.01)];
    const [isBetweenX, isBetweenZ] = [u - col > 0.25, v - row > 0.25];
    if (isBetweenX && !isBetweenZ && !(isFine(col, row) && isFine(col, row - 1))) {
      return (plain(x - half, z) + plain(x + half, z)) / 2;
    }
    if (isBetweenZ && !isBetweenX && !(isFine(col, row) && isFine(col - 1, row))) {
      return (plain(x, z - half) + plain(x, z + half)) / 2;
    }
    return plain(x, z);
  };
  for (let row = 0; row < down; row += 1) {
    for (let col = 0; col < across; col += 1) {
      const [x, z] = [minX + col * cellM, minZ + row * cellM];
      if (!isFine(col, row)) lay(heightAt, [x, z], cellM);
      else for (const [i, k] of QUARTERS) lay(heightAt, [x + i * half, z + k * half], half);
    }
    yield;
  }
}
