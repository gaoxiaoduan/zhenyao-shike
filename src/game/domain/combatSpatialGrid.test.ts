import { describe, expect, it } from 'vitest'
import { CombatSpatialGrid } from './combatSpatialGrid'

interface Point {
  id: string
  x: number
  y: number
  radius: number
}

const ids = (points: readonly Point[]) => points.map((point) => point.id)

describe('CombatSpatialGrid', () => {
  it('returns exact circle hits in the original input order', () => {
    const grid = new CombatSpatialGrid<Point>(100)
    const far = { id: 'far', x: 101, y: 0, radius: 0 }
    const edge = { id: 'edge', x: 100, y: 0, radius: 0 }
    const first = { id: 'first', x: 0, y: 0, radius: 0 }
    const second = { id: 'second', x: 40, y: 30, radius: 0 }

    grid.rebuild([far, edge, first, second])

    expect(ids(grid.queryCircle(0, 0, 50))).toEqual(['first', 'second'])
    expect(ids(grid.queryCircle(0, 0, 100))).toEqual(['edge', 'first', 'second'])
  })

  it('finds the first matching hit without changing spawn order or allocating a list', () => {
    const grid = new CombatSpatialGrid<Point>(64)
    const first = { id: 'first', x: 63, y: 20, radius: 20 }
    const second = { id: 'second', x: 87, y: 20, radius: 8 }
    grid.rebuild([first, second])

    expect(grid.findCircleHit(95, 20, 8)).toBe(second)
    first.x += 4
    grid.relocate(first)
    expect(grid.findCircleHit(95, 20, 8)).toBe(first)
    expect(grid.findCircleHit(95, 20, 8, (point) => point.id === 'second')).toBe(second)
  })

  it('finds objects across cell boundaries and at negative coordinates', () => {
    const grid = new CombatSpatialGrid<Point>(10)
    const negative = { id: 'negative', x: -10.1, y: -10.1, radius: 0 }
    const boundary = { id: 'boundary', x: 10, y: 0, radius: 0 }
    const nearby = { id: 'nearby', x: -0.1, y: 0, radius: 0 }
    const outside = { id: 'outside', x: 10.1, y: 10.1, radius: 0 }

    grid.rebuild([negative, boundary, nearby, outside])

    expect(ids(grid.queryCircle(0, 0, 10))).toEqual(['boundary', 'nearby'])
    expect(ids(grid.queryCircle(-10, -10, 1))).toEqual(['negative'])
  })

  it('keeps overlapping hitboxes in spawn order after knockback and removal', () => {
    const grid = new CombatSpatialGrid<Point>(64)
    const first = { id: 'first', x: 63, y: 20, radius: 20 }
    const second = { id: 'second', x: 87, y: 20, radius: 8 }
    grid.rebuild([first, second])
    expect(grid.queryCircle(95, 20, 8)).toEqual([second])

    first.x += 4
    grid.relocate(first)
    expect(grid.queryCircle(95, 20, 8)).toEqual([first, second])
    grid.remove(first)
    expect(grid.queryCircle(95, 20, 8)).toEqual([second])
  })

  it('returns the same object only once when rebuild input repeats it', () => {
    const grid = new CombatSpatialGrid<Point>(64)
    const repeated = { id: 'repeated', x: 12, y: 18, radius: 0 }
    const other = { id: 'other', x: 14, y: 18, radius: 0 }

    grid.rebuild([repeated, repeated, other, repeated])

    expect(grid.queryCircle(12, 18, 10)).toEqual([repeated, other])
  })

  it('rebuild clears objects from the previous index', () => {
    const grid = new CombatSpatialGrid<Point>(32)
    const oldPoint = { id: 'old', x: 0, y: 0, radius: 0 }
    const newPoint = { id: 'new', x: 0, y: 0, radius: 0 }

    grid.rebuild([oldPoint])
    expect(ids(grid.queryCircle(0, 0, 1))).toEqual(['old'])

    grid.rebuild([newPoint])
    expect(ids(grid.queryCircle(0, 0, 1))).toEqual(['new'])
  })

  it('returns an empty result for empty, invalid, or negative-radius queries', () => {
    const grid = new CombatSpatialGrid<Point>(32)
    grid.rebuild([{ id: 'point', x: 0, y: 0, radius: 0 }])

    expect(grid.queryCircle(0, 0, -1)).toEqual([])
    expect(grid.queryCircle(Number.NaN, 0, 1)).toEqual([])

    grid.rebuild([])
    expect(grid.queryCircle(0, 0, 10)).toEqual([])
  })

  it('rejects a non-positive cell size', () => {
    expect(() => new CombatSpatialGrid(0)).toThrow(RangeError)
    expect(() => new CombatSpatialGrid(Number.NaN)).toThrow(RangeError)
  })
})
