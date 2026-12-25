import type { GameObjects } from 'phaser'
import type { BossPresentation, PositionedBossPresentation } from '../domain/combatPresentation'
import {
  WOLF_KING_HEAVY_HIT_RADIUS,
  WOLF_KING_HOWL_DURATION_MS,
  WOLF_KING_HOWL_RADIUS,
  WOLF_KING_HOWL_SAFE_GAP_HALF_ANGLE,
  type WolfKingHeavyPass,
} from '../domain/wolfKingRules'

export const WOLF_FRAME_SIZE = 192
const BODY_SIZE = 144
const HOWL_EDGE = 0xfda4af
const HOWL_GAP = 0xa7f3d0

export function wolfKingFrame(presentation: BossPresentation): number {
  // Each phase has a row of standing, howling, crouching and lunging poses
  // followed eight frames later by its four-frame pursuit cycle.
  const row = presentation.phase === 'enraged' ? 8 : 4
  if (presentation.arrival) return row
  if (presentation.moonMarkOpen) return row
  if (presentation.attackRing) return row + 3
  if (presentation.attack !== 'none') return row + 2
  if (presentation.telegraph === 'howl-sector') return row + 1
  return row + 8 + presentation.animationStep % 4
}

function renderHowl(
  graphics: GameObjects.Graphics,
  { area, remainingMs }: NonNullable<PositionedBossPresentation['howl']>,
  reducedMotion: boolean,
) {
  const { center: { x, y }, safeGapAngle } = area
  const radius = WOLF_KING_HOWL_RADIUS
  const gapStart = safeGapAngle - WOLF_KING_HOWL_SAFE_GAP_HALF_ANGLE
  const gapEnd = safeGapAngle + WOLF_KING_HOWL_SAFE_GAP_HALF_ANGLE
  const dangerEnd = gapStart + Math.PI * 2

  graphics.fillStyle(0x661538, 0.38).slice(x, y, radius, gapEnd, dangerEnd).fillPath()
  graphics.fillStyle(0x245d4d, 0.28).slice(x, y, radius, gapStart, gapEnd).fillPath()
  graphics.lineStyle(5, 0x240d1d, 0.92).beginPath().arc(x, y, radius, gapEnd, dangerEnd).strokePath()
  graphics.lineStyle(2.5, HOWL_EDGE, 0.96).beginPath().arc(x, y, radius, gapEnd, dangerEnd).strokePath()
  graphics.lineStyle(2, HOWL_GAP, 0.95).beginPath().arc(x, y, radius, gapStart, gapEnd).strokePath()
  graphics.lineBetween(x, y, x + Math.cos(gapStart) * radius, y + Math.sin(gapStart) * radius)
  graphics.lineBetween(x, y, x + Math.cos(gapEnd) * radius, y + Math.sin(gapEnd) * radius)

  if (!reducedMotion) {
    const progress = 1 - remainingMs / WOLF_KING_HOWL_DURATION_MS
    const sweepRadius = 28 + (radius - 28) * progress
    graphics.lineStyle(3, HOWL_EDGE, 0.48).beginPath().arc(x, y, sweepRadius, gapEnd, dangerEnd).strokePath()
  }
}

function renderHeavyPass(graphics: GameObjects.Graphics, pass: WolfKingHeavyPass, inMotion: boolean) {
  const { origin, landing, angle } = pass
  const radius = WOLF_KING_HEAVY_HIT_RADIUS
  const edge = pass.kind === 'assault' ? 0xf9a8d4 : 0xffcf78
  const fill = pass.kind === 'assault' ? 0x882455 : 0x854521

  graphics.fillStyle(fill, inMotion ? 0.35 : 0.26).fillCircle(landing.x, landing.y, radius)
  graphics.lineStyle(6, 0x26131a, 0.9).strokeCircle(landing.x, landing.y, radius)
  graphics.lineStyle(2.5, edge, 0.94).strokeCircle(landing.x, landing.y, radius)
  if (inMotion) return

  const directionX = Math.cos(angle)
  const directionY = Math.sin(angle)
  const arrowLength = Math.min(26, Math.hypot(landing.x - origin.x, landing.y - origin.y))
  if (arrowLength < 10) return
  graphics.lineStyle(3, edge, 0.78).lineBetween(origin.x, origin.y, landing.x, landing.y)
  const baseX = landing.x - directionX * arrowLength
  const baseY = landing.y - directionY * arrowLength
  graphics.fillStyle(edge, 0.95).fillTriangle(
    landing.x, landing.y,
    baseX - directionY * 11, baseY + directionX * 11,
    baseX + directionY * 11, baseY - directionX * 11,
  )
}

export function renderWolfKing(
  graphics: GameObjects.Graphics,
  sprite: GameObjects.Image,
  boss: PositionedBossPresentation,
  reducedMotion: boolean,
) {
  const { x, y, radius, presentation } = boss
  const haloRadius = radius + 18

  graphics.fillStyle(0x0b0614, 0.54).fillEllipse(x, y + 34, 102, 32)
  if (boss.howl) renderHowl(graphics, boss.howl, reducedMotion)
  if (boss.heavyPass) renderHeavyPass(graphics, boss.heavyPass, presentation.attackRing)

  graphics.lineStyle(3, presentation.accentColor, presentation.alpha * 0.7)
  if (presentation.halo === 'arrival-pulse') {
    graphics.fillStyle(0x5b326f, 0.2).fillCircle(x, y, 96)
    graphics.strokeCircle(x, y, 96)
    graphics.lineStyle(2, 0xc4b5fd, 0.65).strokeCircle(x, y, 73)
  } else if (presentation.halo === 'breach-open') {
    graphics.lineStyle(3, 0xffe499, 0.95).strokeCircle(x, y, radius + 26)
    graphics.fillStyle(0xffe499, 0.3).fillTriangle(x, y - 28, x - 12, y - 3, x + 12, y - 3)
    graphics.lineBetween(x - 14, y - 12, x + 14, y - 12)
  } else {
    graphics.beginPath().arc(x, y, haloRadius, -2.55, -0.52).strokePath()
    graphics.beginPath().arc(x, y, haloRadius, 0.52, 2.55).strokePath()
    if (presentation.shadowSplit) {
      graphics.lineStyle(3, 0xb04fd7, 0.7)
      graphics.lineBetween(x - 58, y + 36, x - 26, y + 48)
      graphics.lineBetween(x + 26, y + 48, x + 58, y + 36)
    }
  }

  const frame = wolfKingFrame(presentation)
  if (Number(sprite.frame.name) !== frame) sprite.setFrame(frame)
  sprite.setPosition(x + presentation.shake, y - 18)
    .setFlipX(boss.flipX)
    .setAlpha(presentation.alpha)
    .setTint(presentation.tint)
    .setAngle(presentation.angle)
    .setDisplaySize(BODY_SIZE * presentation.scale, BODY_SIZE * presentation.scale)
}
