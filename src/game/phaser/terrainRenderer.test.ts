import { describe, expect, it } from 'vitest'
import { generateQingShiRidgeLayout } from '../domain/qingshiEventsAndTerrain'
import {
  renderQingShiRidgeTerrain,
  resolveDemonLairLandmarkFrame,
  resolveLingquanLandmarkFrame,
  type TerrainGraphics,
} from './terrainRenderer'

function createRecordingGraphics() {
  const calls: string[] = []
  const graphics = {
    calls,
    clear() { calls.push('clear'); return this },
    fillStyle(color: number, alpha?: number) { calls.push('fillStyle:' + color + ':' + (alpha ?? 1)); return this },
    lineStyle(lineWidth: number, color: number, alpha?: number) { calls.push('lineStyle:' + lineWidth + ':' + color + ':' + (alpha ?? 1)); return this },
    fillRect(x: number, y: number, width: number, height: number) { calls.push('fillRect:' + x + ':' + y + ':' + width + ':' + height); return this },
    fillEllipse(x: number, y: number, width: number, height: number) { calls.push(`fillEllipse:${x}:${y}:${width}:${height}`); return this },
    strokeRect(x: number, y: number, width: number, height: number) { calls.push('strokeRect:' + x + ':' + y + ':' + width + ':' + height); return this },
    beginPath() { calls.push('beginPath'); return this },
    moveTo(x: number, y: number) { calls.push(`moveTo:${x}:${y}`); return this },
    lineTo(x: number, y: number) { calls.push(`lineTo:${x}:${y}`); return this },
    strokePath() { calls.push('strokePath'); return this },
  } satisfies TerrainGraphics & { calls: string[] }
  return graphics
}

describe('terrain renderer seam', () => {
  it('keeps event landmark frames stable across their semantic phases', () => {
    expect(resolveLingquanLandmarkFrame('dormant')).toBe(0)
    expect(resolveLingquanLandmarkFrame('available')).toBe(1)
    expect(resolveLingquanLandmarkFrame('guiding')).toBe(1)
    expect(resolveLingquanLandmarkFrame('completed')).toBe(2)
    expect(resolveLingquanLandmarkFrame('expired')).toBe(2)
    expect(resolveDemonLairLandmarkFrame('dormant')).toBeNull()
    expect(resolveDemonLairLandmarkFrame('travel')).toBe(3)
    expect(resolveDemonLairLandmarkFrame('battle')).toBe(4)
    expect(resolveDemonLairLandmarkFrame('destroyed')).toBe(5)
    expect(resolveDemonLairLandmarkFrame('completed')).toBe(5)
    expect(resolveDemonLairLandmarkFrame('expired')).toBeNull()
  })

  it('draws the terrain border, connected trail and worn stones', () => {
    const graphics = createRecordingGraphics()
    const layout = generateQingShiRidgeLayout(20260818)

    renderQingShiRidgeTerrain(graphics, layout, 2_048)

    expect(graphics.calls[0]).toBe('clear')
    expect(graphics.calls).toContain('strokeRect:16:16:2016:2016')
    expect(graphics.calls.filter((call) => call.startsWith('moveTo:0:'))).toHaveLength(3)
    expect(graphics.calls.filter((call) => call.startsWith('lineTo:2048:'))).toHaveLength(3)
    expect(graphics.calls.filter((call) => call === 'strokePath')).toHaveLength(3)
    expect(graphics.calls.some((call) => call.startsWith('fillEllipse:'))).toBe(true)
  })

  it('keeps terrain output deterministic for the same layout', () => {
    const first = createRecordingGraphics()
    const second = createRecordingGraphics()
    const layout = generateQingShiRidgeLayout(7_301)

    renderQingShiRidgeTerrain(first, layout, 2_048)
    renderQingShiRidgeTerrain(second, layout, 2_048)

    expect(second.calls).toEqual(first.calls)
  })
})
