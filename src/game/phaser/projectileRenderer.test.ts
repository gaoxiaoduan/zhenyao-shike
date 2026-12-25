import { describe, expect, it } from 'vitest'
import { renderEnemyProjectiles, type ProjectileGraphics } from './projectileRenderer'

function createRecordingGraphics() {
  const calls: string[] = []
  const graphics = {
    calls,
    fillStyle(color: number, alpha?: number) { calls.push(`fillStyle:${color}:${alpha ?? 1}`); return this },
    lineStyle(width: number, color: number, alpha?: number) { calls.push(`lineStyle:${width}:${color}:${alpha ?? 1}`); return this },
    fillCircle(x: number, y: number, radius: number) { calls.push(`fillCircle:${x}:${y}:${radius}`); return this },
    strokeCircle(x: number, y: number, radius: number) { calls.push(`strokeCircle:${x}:${y}:${radius}`); return this },
    fillRect() { return this },
    strokeRect() { return this },
    fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) { calls.push(`fillTriangle:${x1}:${y1}:${x2}:${y2}:${x3}:${y3}`); return this },
    lineBetween(x1: number, y1: number, x2: number, y2: number) { calls.push(`lineBetween:${x1}:${y1}:${x2}:${y2}`); return this },
  } satisfies ProjectileGraphics & { calls: string[] }
  return graphics
}

describe('enemy projectile renderer', () => {
  it('draws a directional trail and a readable core for mist projectiles', () => {
    const graphics = createRecordingGraphics()

    renderEnemyProjectiles(graphics, [{
      x: 100,
      y: 80,
      velocityX: -92,
      velocityY: 0,
      radius: 8,
    }], false)

    expect(graphics.calls).toContain('lineBetween:118:80:100:80')
    expect(graphics.calls).toContain('fillCircle:100:80:8')
    expect(graphics.calls).toContain('fillCircle:102.24:80:3.36')
    expect(graphics.calls.filter((call) => call.startsWith('fillTriangle:')).length).toBe(1)
    expect(graphics.calls).toContain('strokeCircle:100:80:10')
  })

  it('normalizes diagonal velocity before placing the projectile highlight', () => {
    const graphics = createRecordingGraphics()

    renderEnemyProjectiles(graphics, [{
      x: 40,
      y: 40,
      velocityX: 3,
      velocityY: 4,
      radius: 6,
    }], false)
    expect(graphics.calls.some((call) => call.startsWith('fillCircle:38.992:38.656:'))).toBe(true)
    expect(graphics.calls).toContain('strokeCircle:40:40:8')
  })

  it('keeps the projectile threat readable while removing motion trails in reduced-motion mode', () => {
    const graphics = createRecordingGraphics()

    renderEnemyProjectiles(graphics, [{
      x: 100,
      y: 80,
      velocityX: -92,
      velocityY: 0,
      radius: 8,
    }], true)

    expect(graphics.calls.filter((call) => call.startsWith('lineBetween:'))).toHaveLength(0)
    expect(graphics.calls).toContain('fillCircle:100:80:8')
    expect(graphics.calls.filter((call) => call.startsWith('fillTriangle:'))).toHaveLength(1)
    expect(graphics.calls).toContain('strokeCircle:100:80:10')
  })
})
