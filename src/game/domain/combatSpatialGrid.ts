interface CombatCircle {
  readonly x: number
  readonly y: number
  readonly radius: number
}

export type CombatSpatialGridPoint = CombatCircle

/**
 * Index a volley once, then keep knockbacks and deaths visible to later shots.
 * Each target occupies one cell. Its radius is fixed for the volley.
 */
export class CombatSpatialGrid<T extends CombatCircle> {
  private readonly cellSize: number
  private readonly cells = new Map<string, T[]>()
  private readonly entries = new Map<T, { order: number; cell: T[] }>()
  private maxRadius = 0

  constructor(cellSize = 128) {
    if (!Number.isFinite(cellSize) || cellSize <= 0) {
      throw new RangeError('CombatSpatialGrid cellSize must be a positive finite number')
    }
    this.cellSize = cellSize
  }

  rebuild(items: readonly T[]): void {
    this.cells.clear()
    this.entries.clear()
    this.maxRadius = 0

    for (const item of items) {
      if (this.entries.has(item)) continue
      const cell = this.cellFor(item)
      cell.push(item)
      this.entries.set(item, { cell, order: this.entries.size })
      this.maxRadius = Math.max(this.maxRadius, item.radius)
    }
  }

  relocate(item: T): void {
    const entry = this.entries.get(item)
    if (!entry) return
    const cell = this.cellFor(item)
    if (entry.cell === cell) return
    entry.cell.splice(entry.cell.indexOf(item), 1)
    cell.push(item)
    entry.cell = cell
  }

  remove(item: T): void {
    const entry = this.entries.get(item)
    if (!entry) return
    entry.cell.splice(entry.cell.indexOf(item), 1)
    this.entries.delete(item)
  }

  queryCircle(x: number, y: number, radius: number): T[] {
    if (!this.entries.size || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius < 0) {
      return []
    }

    const reach = radius + this.maxRadius
    const minCellX = Math.floor((x - reach) / this.cellSize)
    const maxCellX = Math.floor((x + reach) / this.cellSize)
    const minCellY = Math.floor((y - reach) / this.cellSize)
    const maxCellY = Math.floor((y + reach) / this.cellSize)
    const hits: T[] = []

    for (let cellY = minCellY; cellY <= maxCellY; cellY += 1) {
      for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
        const cell = this.cells.get(`${cellX}:${cellY}`)
        if (!cell) continue
        for (const item of cell) {
          const dx = item.x - x
          const dy = item.y - y
          const range = radius + item.radius
          if (dx * dx + dy * dy <= range * range) hits.push(item)
        }
      }
    }

    if (hits.length > 1) {
      hits.sort((left, right) => this.entries.get(left)!.order - this.entries.get(right)!.order)
    }
    return hits
  }

  /**
   * Return the first matching target without allocating a result array.
   *
   * Projectile frames frequently need to know whether a collision exists,
   * while only the blast path needs the complete hit list. Keep the same
   * spawn order as queryCircle by retaining the lowest entry order.
   */
  findCircleHit(
    x: number,
    y: number,
    radius: number,
    predicate?: (item: T) => boolean,
  ): T | undefined {
    if (!this.entries.size || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius < 0) {
      return undefined
    }

    const reach = radius + this.maxRadius
    const minCellX = Math.floor((x - reach) / this.cellSize)
    const maxCellX = Math.floor((x + reach) / this.cellSize)
    const minCellY = Math.floor((y - reach) / this.cellSize)
    const maxCellY = Math.floor((y + reach) / this.cellSize)
    let firstMatch: T | undefined
    let firstOrder = Infinity

    for (let cellY = minCellY; cellY <= maxCellY; cellY += 1) {
      for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
        const cell = this.cells.get(`${cellX}:${cellY}`)
        if (!cell) continue
        for (const item of cell) {
          const entry = this.entries.get(item)
          if (!entry || entry.order >= firstOrder || predicate && !predicate(item)) continue
          const dx = item.x - x
          const dy = item.y - y
          const hitRadius = radius + item.radius
          if (dx * dx + dy * dy <= hitRadius * hitRadius) {
            firstMatch = item
            firstOrder = entry.order
          }
        }
      }
    }

    return firstMatch
  }

  private cellFor(item: T): T[] {
    const key = `${Math.floor(item.x / this.cellSize)}:${Math.floor(item.y / this.cellSize)}`
    let cell = this.cells.get(key)
    if (!cell) {
      cell = []
      this.cells.set(key, cell)
    }
    return cell
  }
}
