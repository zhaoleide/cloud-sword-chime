/**
 * Fixed-cell spatial hash grid (cellSize = 2.5u) for O(1) neighbor queries,
 * crowd soft separation, sword sweeps, chain lightning, and fire lotus spreads.
 */
export class SpatialGrid {
  readonly cellSize: number;
  private readonly invCell: number;
  private readonly buckets = new Map<number, number[]>();
  private readonly pool: number[][] = [];
  private readonly usedKeys: number[] = [];

  constructor(cellSize = 2.5) {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
  }

  private hash(cx: number, cz: number): number {
    // Pack signed coordinates safely in [-512, 511] into a positive 20-bit key
    return ((cx + 512) << 10) | (cz + 512);
  }

  clear(): void {
    for (let i = 0; i < this.usedKeys.length; i++) {
      const key = this.usedKeys[i];
      const arr = this.buckets.get(key);
      if (arr) {
        arr.length = 0;
        this.pool.push(arr);
      }
      this.buckets.delete(key);
    }
    this.usedKeys.length = 0;
  }

  insert(index: number, x: number, z: number): void {
    const cx = Math.floor(x * this.invCell);
    const cz = Math.floor(z * this.invCell);
    const key = this.hash(cx, cz);
    let arr = this.buckets.get(key);
    if (!arr) {
      arr = this.pool.pop() ?? [];
      this.buckets.set(key, arr);
      this.usedKeys.push(key);
    }
    arr.push(index);
  }

  queryRadius(x: number, z: number, radius: number, out: number[]): number[] {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCell);
    const maxX = Math.floor((x + radius) * this.invCell);
    const minZ = Math.floor((z - radius) * this.invCell);
    const maxZ = Math.floor((z + radius) * this.invCell);

    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const arr = this.buckets.get(this.hash(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          out.push(arr[i]);
        }
      }
    }
    return out;
  }
}
