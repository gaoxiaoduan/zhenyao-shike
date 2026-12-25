import type { ArtifactId } from '../domain/artifactInventory'
import type {
  PositionedArtifactProjectilePresentation,
  PositionedEnemyProjectilePresentation,
} from '../domain/combatPresentation'

export interface ProjectileGraphics {
  fillStyle(color: number, alpha?: number): this
  lineStyle(lineWidth: number, color: number, alpha?: number): this
  fillCircle(x: number, y: number, radius: number): this
  strokeCircle(x: number, y: number, radius: number): this
  fillRect(x: number, y: number, width: number, height: number): this
  strokeRect(x: number, y: number, width: number, height: number): this
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this
  lineBetween(x1: number, y1: number, x2: number, y2: number): this
}

export interface ProjectileSprite {
  setTexture(key: string, frame?: string | number): this
  setPosition(x: number, y?: number): this
  setDisplaySize(width: number, height: number): this
  setRotation(radians: number): this
  setAlpha(alpha: number): this
  setDepth(depth: number): this
  setVisible(value: boolean): this
}

const ARTIFACT_COMBAT_ICON_INDEX: Readonly<Record<ArtifactId, number>> = {
  'qing-feng-jian-xia': 0,
  'lei-zhuan-fu-ce': 1,
  'si-xiang-zhen-qi': 2,
  'fu-yao-yu-yi': 3,
  'zhu-xie-jian-zhen': 4,
  'liu-guang-jian-yi': 5,
  'jiu-xiao-lei-zhen': 6,
}

export function renderEnemyProjectiles(
  graphics: ProjectileGraphics,
  projectiles: readonly PositionedEnemyProjectilePresentation[],
  reducedMotion: boolean,
) {
  for (const projectile of projectiles) {
    const velocityLength = Math.hypot(projectile.velocityX, projectile.velocityY) || 1
    const directionX = projectile.velocityX / velocityLength
    const directionY = projectile.velocityY / velocityLength
    const trailLength = reducedMotion ? 0 : Math.max(18, Math.min(42, velocityLength * 0.18))
    const tailX = projectile.x - directionX * trailLength
    const tailY = projectile.y - directionY * trailLength

    if (!reducedMotion) {
      graphics.lineStyle(4, 0x8b5cf6, 0.22).lineBetween(tailX, tailY, projectile.x, projectile.y)
      graphics.lineStyle(2, 0xe9d5ff, 0.76).lineBetween(tailX, tailY, projectile.x, projectile.y)
    }
    graphics.fillStyle(0xc084fc, 0.82).fillCircle(projectile.x, projectile.y, projectile.radius)
    graphics.fillStyle(0xf5d0fe, 0.94).fillCircle(
      projectile.x - directionX * projectile.radius * 0.28,
      projectile.y - directionY * projectile.radius * 0.28,
      Math.max(2, projectile.radius * 0.42),
    )
    const normalX = -directionY
    const normalY = directionX
    const tipX = projectile.x + directionX * (projectile.radius + 4)
    const tipY = projectile.y + directionY * (projectile.radius + 4)
    const baseX = projectile.x + directionX
    const baseY = projectile.y + directionY
    graphics.fillStyle(0xf5d0fe, 0.86).fillTriangle(
      tipX,
      tipY,
      baseX + normalX * projectile.radius * 0.72,
      baseY + normalY * projectile.radius * 0.72,
      baseX - normalX * projectile.radius * 0.72,
      baseY - normalY * projectile.radius * 0.72,
    )
    graphics.lineStyle(2, 0xf5d0fe, 0.9).strokeCircle(projectile.x, projectile.y, projectile.radius + 2)
  }
}

export function renderArtifactProjectile(
  graphics: ProjectileGraphics,
  projectile: PositionedArtifactProjectilePresentation,
  index: number,
  getSprite: (
    index: number,
    x: number,
    y: number,
    frame: number,
  ) => ProjectileSprite,
) {
  const { presentation } = projectile
  const { signature } = presentation
  const combatFrame = ARTIFACT_COMBAT_ICON_INDEX[projectile.artifactId] * 4 + presentation.animationStep % 4
  const velocityLength = Math.hypot(projectile.velocityX, projectile.velocityY) || 1
  const directionX = projectile.velocityX / velocityLength
  const directionY = projectile.velocityY / velocityLength
  const normalX = -directionY
  const normalY = directionX
  const trailLength = presentation.hasTrail ? 1 : 0
  const tailX = projectile.x - projectile.velocityX * 0.035 * trailLength
  const tailY = projectile.y - projectile.velocityY * 0.035 * trailLength
  const accent = signature.accentColor
  const icon = getSprite(index, projectile.x, projectile.y, combatFrame)
  icon
    .setTexture('artifact-combat-effects', combatFrame)
    .setPosition(projectile.x, projectile.y)
    .setDisplaySize(presentation.displayWidth, presentation.displayHeight)
    .setRotation(Math.atan2(directionY, directionX) + Math.PI / 2)
    .setAlpha(presentation.hasTrail ? 1 : 0.9)
    .setDepth(5)
    .setVisible(true)

  if (presentation.hasTrail) {
    graphics.lineStyle(signature.trailWidth, accent, 0.9).lineBetween(tailX, tailY, projectile.x, projectile.y)
  }
  if (signature.macroShape === 'flying-sword' || signature.macroShape === 'floating-sword-rain') {
    const tipX = projectile.x + directionX * 10
    const tipY = projectile.y + directionY * 10
    graphics.fillStyle(0xfffbeb, 0.96)
    graphics.fillTriangle(
      tipX,
      tipY,
      projectile.x - directionX * 8 + normalX * 5,
      projectile.y - directionY * 8 + normalY * 5,
      projectile.x - directionX * 8 - normalX * 5,
      projectile.y - directionY * 8 - normalY * 5,
    )
    if (signature.macroShape === 'floating-sword-rain') {
      graphics.lineStyle(2, 0xf0abfc, 0.7)
      graphics.lineBetween(
        projectile.x + normalX * 8,
        projectile.y + normalY * 8,
        projectile.x - normalX * 8,
        projectile.y - normalY * 8,
      )
    }
    return
  }
  if (signature.macroShape === 'talisman-bolt' || signature.macroShape === 'nine-heavens-thunder-array') {
    graphics.fillStyle(0xfffbeb, 0.9).fillRect(projectile.x - 5, projectile.y - 7, 10, 14)
    graphics.lineStyle(1, 0x92400e, 0.9).strokeRect(projectile.x - 5, projectile.y - 7, 10, 14)
    graphics.lineStyle(2, accent, 0.9)
    graphics.lineBetween(projectile.x, projectile.y, projectile.x + normalX * 16 + directionX * 8, projectile.y + normalY * 16 + directionY * 8)
    graphics.lineBetween(projectile.x, projectile.y, projectile.x - normalX * 16 + directionX * 8, projectile.y - normalY * 16 + directionY * 8)
    return
  }

  graphics.lineStyle(signature.trailWidth, 0xe0f2fe, 0.75)
  graphics.lineBetween(
    projectile.x - directionX * 5 + normalX * 12,
    projectile.y - directionY * 5 + normalY * 12,
    projectile.x + directionX * 6 - normalX * 4,
    projectile.y + directionY * 6 - normalY * 4,
  )
  if (signature.macroShape === 'light-sword-wing') {
    graphics.lineBetween(
      projectile.x - directionX * 5 - normalX * 12,
      projectile.y - directionY * 5 - normalY * 12,
      projectile.x + directionX * 6 + normalX * 4,
      projectile.y + directionY * 6 + normalY * 4,
    )
  }
}
