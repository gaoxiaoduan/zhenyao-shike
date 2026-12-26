import type { GameObjects, Scene } from 'phaser'
import heroAtlasUrl from '../../assets/game/qingshi-chen-lian.png'
import talismanUrl from '../../assets/game/qingshi-ward-seal.png'
import type { PlayerVisualPose, PositionedPlayerPresentation, SpellPresentation } from '../domain/combatPresentation'
import { PROTECTIVE_SPELL_KNOCKBACK_RADIUS } from '../domain/playerDamageRules'

const PLAYER_ATLAS = 'qingshi-chen-lian'
const TALISMAN_TEXTURE = 'qingshi-ward-seal'
export const PLAYER_ATLAS_CELL_SIZE = 128

const PLAYER_FRAMES: Readonly<Record<PlayerVisualPose, readonly number[]>> = {
  idle: [0, 1],
  walk: [2, 5, 4, 3],
  cast: [6, 7, 8],
  hit: [9],
  downed: [10, 11],
}

export function preloadPlayerPresentation(scene: Scene) {
  scene.load.spritesheet(PLAYER_ATLAS, heroAtlasUrl, {
    frameWidth: PLAYER_ATLAS_CELL_SIZE,
    frameHeight: PLAYER_ATLAS_CELL_SIZE,
  })
  scene.load.image(TALISMAN_TEXTURE, talismanUrl)
}

export function createPlayerRenderer(scene: Scene, graphics: GameObjects.Graphics) {
  const body = scene.add.image(0, 0, PLAYER_ATLAS, 0).setDisplaySize(88, 88).setDepth(5)
  const talismans = Array.from({ length: 4 }, () =>
    scene.add.image(0, 0, TALISMAN_TEXTURE).setDisplaySize(11, 17).setVisible(false),
  )

  function presentWard(spell: SpellPresentation, x: number, floorY: number, reducedMotion: boolean) {
    if (spell.phase === 'inactive') {
      for (const talisman of talismans) talisman.setVisible(false)
      return
    }

    const { accentColor } = spell.signature
    const { phase, progress } = spell
    const releasing = phase === 'release'
    const blocked = phase === 'block'
    const casting = phase === 'cast'
    const alpha = releasing ? 0.7 * (1 - progress) : 0.86
    const scale = reducedMotion ? 1 : releasing ? 1 - progress * 0.54 : 1
    const width = 98 * scale
    const height = 54 * scale

    graphics.fillStyle(0x74dec8, 0.08 * alpha).fillEllipse(x, floorY, width, height)
    graphics.lineStyle(4, 0x143d3a, alpha * 0.8).strokeEllipse(x, floorY, width, height)
    graphics.lineStyle(1.5, accentColor, alpha * 0.8).strokeEllipse(x, floorY, width, height)

    if (casting) {
      const { x: castX, y: castY } = spell.castOrigin
      const sweep = Math.min(1, progress * 1.65)
      const radius = reducedMotion ? PROTECTIVE_SPELL_KNOCKBACK_RADIUS
        : 44 + (PROTECTIVE_SPELL_KNOCKBACK_RADIUS - 44) * (1 - (1 - sweep) ** 2)
      const sweepAlpha = (reducedMotion ? 0.28 : 0.55) * (1 - progress)
      graphics.lineStyle(2, accentColor, sweepAlpha)
      for (let quadrant = 0; quadrant < 4; quadrant += 1) {
        const angle = quadrant * Math.PI / 2
        graphics.beginPath().arc(castX, castY, radius, angle + 0.14, angle + 1.07).strokePath()
      }
    }

    if (blocked) {
      const expansion = reducedMotion ? 16 : 8 + 25 * progress
      const rippleAlpha = 0.84 * (1 - progress)
      graphics.lineStyle(3, 0xe4fff3, rippleAlpha).strokeEllipse(x, floorY, width + expansion, height + expansion * 0.68)
      graphics.lineStyle(1.5, accentColor, rippleAlpha * 0.5).strokeEllipse(x, floorY, width + expansion * 0.62, height + expansion * 0.4)
    }

    for (const [index, talisman] of talismans.entries()) {
      const angle = Math.PI / 4 + index * Math.PI / 2 + spell.rotation
      const lane = Math.sin(angle)
      const signX = x + Math.cos(angle) * width * 0.5
      const signY = floorY + lane * height * 0.5
      const rise = !reducedMotion && releasing ? 20 * progress : 0
      talisman.setPosition(signX, signY - 12 - rise)
        .setDepth(lane > 0 ? 6 : 3)
        .setAngle(Math.cos(angle) * 13)
        .setAlpha(alpha)
        .setVisible(true)
      graphics.fillStyle(0xd2feeb, alpha).fillRect(signX - 1, signY - 1, 2, 2)
    }
  }

  return (player: PositionedPlayerPresentation, spell: SpellPresentation, reducedMotion: boolean) => {
    const { x, y, health, maxHealth, presentation } = player
    const { pose, animationStep, flipX, hitFlash, hitSparkProgress, hitSeverity } = presentation
    const floorY = y + 23
    const shadowWidth = pose === 'downed' && animationStep === 1 ? 64 : 36
    graphics.fillStyle(0x03100d, 0.38).fillEllipse(x, floorY + 1, shadowWidth + 11, 17)
    graphics.fillStyle(0x040e0a, 0.54).fillEllipse(x, floorY, shadowWidth, 10)

    body.setFrame(PLAYER_FRAMES[pose][animationStep])
      .setPosition(x, y)
      .setFlipX(flipX)
    if (hitFlash) body.setTint(hitSeverity === 'boss-heavy' ? 0xff9a9a : 0xffdbaa)
    else body.clearTint()

    presentWard(spell, x, floorY, reducedMotion)

    if (hitSparkProgress !== null) {
      const bossImpact = hitSeverity === 'boss-heavy'
      const radius = reducedMotion
        ? bossImpact ? 36 : 31
        : (bossImpact ? 30 : 26) + hitSparkProgress * (bossImpact ? 18 : 13)
      const sparkColor = bossImpact ? 0xff8f9f : 0xffce91
      const sparkCount = bossImpact ? 7 : 5
      graphics.lineStyle(bossImpact ? 3 : 2, sparkColor, 0.9 * (1 - hitSparkProgress))
      for (let index = 0; index < sparkCount; index += 1) {
        const angle = index * (Math.PI * 2 / sparkCount) + (bossImpact ? 0.1 : 0.3)
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)
        const reach = bossImpact ? 13 : 9
        graphics.lineBetween(x + dx * radius, y + dy * radius, x + dx * (radius + reach), y + dy * (radius + reach))
      }
      if (bossImpact) {
        const ringRadius = radius * 0.72
        graphics.lineStyle(2, 0xffd4de, 0.72 * (1 - hitSparkProgress))
        graphics.strokeCircle(x, y, ringRadius)
      }
    }

    if (health > 0 && health < maxHealth) {
      graphics.fillStyle(0x0d1613, 0.95).fillRect(x - 20, y - 39, 40, 4)
      graphics.fillStyle(health <= maxHealth * 0.3 ? 0xfb846e : 0xeabe80, 1)
        .fillRect(x - 19, y - 38, 38 * health / maxHealth, 2)
    }
  }
}
