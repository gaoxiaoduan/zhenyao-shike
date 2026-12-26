import { describe, expect, it, vi } from 'vitest'
import {
  applyUpgradeChoice,
  ARTIFACT_DEFINITIONS,
  createArtifactInventory,
  getArtifactStats,
  type ArtifactInventory,
  type ArtifactStats,
  type UpgradeDraftChoice,
} from '../domain/artifactInventory'
import {
  applyArtifactBuildAction,
  createArtifactBuild,
  type ArtifactBuildState,
} from '../domain/artifactBuild'
import { createInputIntent } from '../domain/inputIntent'
import type { DemonLairState } from '../domain/qingshiEventsAndTerrain'
import { createRunProgress, GROWTH_PHASE_DURATION_MS, type RunProgress } from '../domain/runProgress'
import { WOLF_KING_INTRO_DURATION_MS, type WolfKingEncounter } from '../domain/wolfKingRules'
import { computeBattleViewport } from '../platform/viewportPolicy'
import type { BattleRuntimeOutput } from '../session/GameSession'
import { advanceAttackTimer, createBattleRuntimeAdapter, QingShiRidgeScene, recycleActiveItems, registerKillStreak, tickKillStreak } from './createBattleSession'

vi.mock('phaser', () => ({
  Scene: class Scene {},
  Math: {
    Between: (min: number) => min,
    Clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
    Distance: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1) },
  },
}))

function createScene() {
  return {
    selectInitialArtifact: vi.fn(),
    selectUpgrade: vi.fn(),
    selectAscension: vi.fn(),
    skipAscension: vi.fn(),
    deduceUpgrade: vi.fn(),
    tunaHeal: vi.fn(),
    skipOnboarding: vi.fn(),
    setInputIntent: vi.fn(),
    castSpell: vi.fn(),
    resizeViewport: vi.fn(),
    setReducedMotion: vi.fn(),
    setPaused: vi.fn(),
  }
}

function createProjectileScene() {
  const scene = new QingShiRidgeScene(
    () => undefined,
    computeBattleViewport({ width: 1280, height: 720, desktop: true }),
    false,
    7301,
    1,
  )
  Object.assign(scene, {
    cameras: { main: { worldView: { x: 0, y: 0, width: 800, height: 400 } } },
    createEnemySprite: vi.fn(),
    releaseEnemySprite: vi.fn(),
  })
  const state = scene as unknown as {
    player: { x: number; y: number }
    enemies: Array<{ x: number; y: number; health: number; radius: number }>
    projectiles: Array<{ x: number; velocityX: number; velocityY: number }>
    spirits: Array<{ value: number }>
    demonLair: DemonLairState
    spawnEnemy(id: 'qing-shi-ridge-wood-wolf'): void
    findNearestCombatTarget(): unknown
    fireFlyingSword(stats: ArtifactStats): void
    fireThunderTalisman(stats: ArtifactStats): void
    fireWindBlades(stats: ArtifactStats, artifactId: 'liu-guang-jian-yi'): void
    updateProjectiles(stepMs: number): void
  }
  Object.assign(state.player, { x: 128, y: 128 })
  function addWolf(x: number, y: number) {
    state.spawnEnemy('qing-shi-ridge-wood-wolf')
    return Object.assign(state.enemies.at(-1)!, { x, y })
  }
  return { state, addWolf }
}

describe('Phaser battle runtime adapter', () => {
  it('keeps a short kill streak window and resets it after the window expires', () => {
    expect(registerKillStreak(0, 0)).toEqual({ count: 1, remainingMs: 1800 })
    expect(registerKillStreak(1, 900)).toEqual({ count: 2, remainingMs: 1800 })
    expect(tickKillStreak(2, 1_800, 1_799)).toEqual({ count: 2, remainingMs: 1 })
    expect(tickKillStreak(2, 1_800, 1_800)).toEqual({ count: 0, remainingMs: 0 })
  })
  it('shows a pooled damage number for an enemy hit and recycles it after the feedback window', () => {
    const scene = new QingShiRidgeScene(() => undefined, computeBattleViewport({ width: 1280, height: 720, desktop: true }), false, 7301, 1)
    const text = { setText: vi.fn().mockReturnThis(), setColor: vi.fn().mockReturnThis(), setStroke: vi.fn().mockReturnThis(), setScale: vi.fn().mockReturnThis(), setPosition: vi.fn().mockReturnThis(), setAlpha: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis(), setActive: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis() }
    Object.assign(scene as unknown as { add: { text: () => typeof text }; combatNumbers: unknown[]; advanceCombatNumbers: (ms: number) => void }, { add: { text: () => text }, combatNumbers: [] })
    const state = scene as unknown as { spawnCombatNumber: (x: number, y: number, damage: number, defeated: boolean, amplified: boolean) => void; advanceCombatNumbers: (ms: number) => void; combatNumberPool: unknown[]; combatNumbers: Array<{ remainingMs: number }> }
    state.spawnCombatNumber(20, 30, 12, false, false)
    expect(state.combatNumbers).toHaveLength(1)
    state.advanceCombatNumbers(520)
    expect(state.combatNumbers).toHaveLength(0)
    expect(state.combatNumberPool).toHaveLength(1)
  })
  it('recycles active pooled items without retaining stale active entries', () => {
    const active = [{ id: 'a' }, { id: 'b' }]
    const pool = [{ id: 'seed' }]
    const reset = vi.fn((item: { id: string }) => { item.id = 'recycled' })

    recycleActiveItems(active, pool, reset)

    expect(active).toEqual([])
    expect(pool).toEqual([{ id: 'seed' }, { id: 'recycled' }, { id: 'recycled' }])
    expect(reset).toHaveBeenCalledTimes(2)
  })

  it('preserves attack timer remainder after a frame crosses the interval', () => {
    expect(advanceAttackTimer(280, 50, 300)).toEqual({ elapsedMs: 30, shouldAttack: true })
    expect(advanceAttackTimer(120, 50, 300)).toEqual({ elapsedMs: 170, shouldAttack: false })
    expect(advanceAttackTimer(-40, 350, 300)).toEqual({ elapsedMs: 50, shouldAttack: true })
  })

  it('maps every session runtime command without exposing the scene', () => {
    const scene = createScene()
    const game = {
      scale: { setGameSize: vi.fn() },
      destroy: vi.fn(),
    }
    const runtime = createBattleRuntimeAdapter(scene, game)
    const viewport = computeBattleViewport({
      width: 1280,
      height: 720,
      desktop: true,
      compact: true,
      devicePixelRatio: 2,
    })

    runtime.selectInitialArtifact('qing-feng-jian-xia')
    runtime.selectUpgrade('upgrade-choice')
    runtime.selectAscension('ascension-choice')
    runtime.skipAscension()
    runtime.deduceUpgrade()
    runtime.tunaHeal()
    runtime.skipOnboarding()
    runtime.setInputIntent(createInputIntent({ moveX: 1 }))
    runtime.castSpell()
    runtime.resize(viewport)
    runtime.setReducedMotion(true)
    runtime.setPaused(true)
    runtime.destroy()

    expect(scene.selectInitialArtifact).toHaveBeenCalledWith('qing-feng-jian-xia')
    expect(scene.selectUpgrade).toHaveBeenCalledWith('upgrade-choice')
    expect(scene.selectAscension).toHaveBeenCalledWith('ascension-choice')
    expect(scene.skipAscension).toHaveBeenCalledOnce()
    expect(scene.deduceUpgrade).toHaveBeenCalledOnce()
    expect(scene.tunaHeal).toHaveBeenCalledOnce()
    expect(scene.skipOnboarding).toHaveBeenCalledOnce()
    expect(scene.setInputIntent).toHaveBeenCalledWith(createInputIntent({ moveX: 1 }))
    expect(scene.castSpell).toHaveBeenCalledOnce()
    expect(game.scale.setGameSize).toHaveBeenCalledWith(2560, 1440)
    expect(scene.resizeViewport).toHaveBeenCalledWith(viewport)
    expect(scene.setReducedMotion).toHaveBeenCalledWith(true)
    expect(scene.setPaused).toHaveBeenCalledWith(true)
    expect(game.destroy).toHaveBeenCalledWith(true)
  })

  it('gives immediate feedback when a spell cast is blocked by cooldown', () => {
    const outputs: BattleRuntimeOutput[] = []
    const scene = new QingShiRidgeScene(
      (output) => outputs.push(output),
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )

    Object.assign(scene as unknown as { build: { decision: null }; spellCooldownMs: number }, {
      build: { decision: null },
      spellCooldownMs: 1_000,
    })
    scene.castSpell()

    const state = scene as unknown as {
      spellBlockVisualRemainingMs: number
      spellCastOrigin: { x: number; y: number }
      player: { x: number; y: number }
    }

    expect(outputs).toContainEqual({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'effect', cue: 'spell-blocked' } },
    })
    expect(state.spellBlockVisualRemainingMs).toBe(240)
    expect(state.spellCastOrigin).toEqual({ x: state.player.x, y: state.player.y })
  })

  it('uses a stronger camera shake for real boss damage and skips it for reduced motion', () => {
    const scene = new QingShiRidgeScene(
      () => undefined,
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    const shake = vi.fn()
    Object.assign(scene, {
      cameras: { main: { shake } },
    })
    const state = scene as unknown as {
      player: { health: number; maxHealth: number }
      hitProtectionRemainingMs: number
      shieldRemainingMs: number
      reducedMotion: boolean
      receivePlayerDamage(nextHealth: number, source: 'mist-projectile' | 'wolf-king-charge', bypassHitProtection?: boolean): void
    }
    state.player.health = 100
    state.player.maxHealth = 100
    state.hitProtectionRemainingMs = 0
    state.shieldRemainingMs = 0

    state.receivePlayerDamage(90, 'mist-projectile')
    state.receivePlayerDamage(58, 'wolf-king-charge', true)

    expect(shake).toHaveBeenNthCalledWith(1, 90, 0.0028, true)
    expect(shake).toHaveBeenNthCalledWith(2, 140, 0.0058, true)

    state.reducedMotion = true
    state.receivePlayerDamage(45, 'wolf-king-charge', true)
    expect(shake).toHaveBeenCalledTimes(2)
  })

  it('uses only the critical cue when a hit crosses the low-health threshold', () => {
    const outputs: BattleRuntimeOutput[] = []
    const scene = new QingShiRidgeScene(
      (output) => outputs.push(output),
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    const state = scene as unknown as {
      player: { health: number; maxHealth: number }
      hitProtectionRemainingMs: number
      shieldRemainingMs: number
      receivePlayerDamage(nextHealth: number, source: 'mist-projectile'): void
    }
    state.player.health = 100
    state.player.maxHealth = 100
    state.hitProtectionRemainingMs = 0
    state.shieldRemainingMs = 0

    state.receivePlayerDamage(30, 'mist-projectile')

    expect(outputs).toContainEqual({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'effect', cue: 'player-critical' } },
    })
    expect(outputs).not.toContainEqual({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'effect', cue: 'player-hurt' } },
    })
  })

  it('keeps the same camera coverage when mobile render quality changes', () => {
    const phone = { width: 843, height: 389, desktop: false, devicePixelRatio: 3 }
    const autoViewport = computeBattleViewport({ ...phone, quality: 'auto' })
    const smoothViewport = computeBattleViewport({ ...phone, quality: 'smooth' })
    const scene = new QingShiRidgeScene(() => undefined, autoViewport, false, 7301, 1)
    const camera = {
      setSize: vi.fn(),
      setZoom: vi.fn<(x: number, y: number) => void>(),
      centerOn: vi.fn(),
    }
    Object.assign(scene, { cameras: { main: camera } })

    scene.resizeViewport(autoViewport)
    scene.resizeViewport(smoothViewport)

    expect(camera.setSize).toHaveBeenNthCalledWith(1, 1265, 584)
    expect(camera.setSize).toHaveBeenNthCalledWith(2, 843, 389)
    const [autoZoomX, autoZoomY] = camera.setZoom.mock.calls[0]!
    const [smoothZoomX, smoothZoomY] = camera.setZoom.mock.calls[1]!
    expect(1265 / autoZoomX).toBeCloseTo(843 / smoothZoomX, 8)
    expect(584 / autoZoomY).toBeCloseTo(389 / smoothZoomY, 8)
  })

  it('publishes an ascension request when the final upgrade creates a recipe', () => {
    const outputs: Array<{ type: string }> = []
    const scene = new QingShiRidgeScene(
      (output) => outputs.push(output),
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    let inventory: ArtifactInventory = createArtifactInventory('qing-feng-jian-xia')
    for (let level = 1; level < 4; level += 1) {
      inventory = applyUpgradeChoice(inventory, 'qing-feng-jian-xia')
    }
    inventory = applyUpgradeChoice(inventory, 'si-xiang-zhen-qi')
    for (let level = 1; level < 5; level += 1) {
      inventory = applyUpgradeChoice(inventory, 'si-xiang-zhen-qi')
    }

    const qingFeng = ARTIFACT_DEFINITIONS['qing-feng-jian-xia']
    const choice: UpgradeDraftChoice = {
      type: 'upgrade',
      choiceId: 'upgrade-qing-feng-jian-xia',
      artifactId: 'qing-feng-jian-xia',
      name: qingFeng.name,
      description: qingFeng.description,
      currentLevel: 4,
      targetLevel: 5,
      statsDescription: '伤害提升',
      attackColor: qingFeng.attackColor,
    }
    let build = createArtifactBuild(7301)
    build = applyArtifactBuildAction(build, {
      type: 'select-initial-artifact',
      artifactId: 'qing-feng-jian-xia',
    }).state
    build = {
      ...build,
      inventory,
      pendingLevelUps: 1,
      decision: {
        type: 'upgrade',
        choices: [choice],
        deductionCount: 0,
        canDeduce: false,
        isZhouTian: false,
      },
    }
    const state = scene as unknown as { build: ArtifactBuildState }
    state.build = build

    scene.selectUpgrade(choice.choiceId)

    expect(outputs).toContainEqual(expect.objectContaining({ type: 'ascension-requested' }))
  })

  it('recalls all spirits and resolves each upgrade and ascension before the wolf king arrives', () => {
    const outputs: BattleRuntimeOutput[] = []
    const scene = new QingShiRidgeScene(
      (output) => outputs.push(output),
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    const state = scene as unknown as {
      build: ArtifactBuildState
      progress: RunProgress
      player: { x: number; y: number }
      spirits: Array<{ x: number; y: number; value: number }>
      boss?: WolfKingEncounter
      bossStartedPresentationElapsedMs: number | null
      presentationElapsedMs: number
    }
    const image = { setDisplaySize: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis() }
    Object.assign(scene, {
      add: { image: vi.fn().mockReturnValue(image) },
      movePlayer: vi.fn(),
      updateCamera: vi.fn(),
      updateHudText: vi.fn(),
      renderBattlefield: vi.fn(),
    })
    let inventory = applyUpgradeChoice(createArtifactInventory('qing-feng-jian-xia'), 'si-xiang-zhen-qi')
    for (let level = 1; level < 5; level += 1) {
      inventory = applyUpgradeChoice(inventory, 'qing-feng-jian-xia')
      inventory = applyUpgradeChoice(inventory, 'si-xiang-zhen-qi')
    }
    state.build = { ...state.build, inventory, decision: null }
    state.progress = { ...createRunProgress(), elapsedMs: GROWTH_PHASE_DURATION_MS - 50 }
    state.spirits = [
      { ...state.player, value: 20 },
      { ...state.player, value: 20 },
      { x: state.player.x + 250, y: state.player.y, value: 15 },
    ]

    scene.update(0, 50)

    expect(state.spirits).toHaveLength(1)
    expect(state.build.decision).toBeNull()
    expect(state.boss).toBeUndefined()

    scene.update(0, 50)
    scene.update(0, 50)

    expect(state.spirits).toHaveLength(0)
    expect(state.progress.level).toBe(3)
    expect(state.build.pendingLevelUps).toBe(2)
    const pausedAt = state.presentationElapsedMs
    for (let index = 0; index < 2; index += 1) {
      scene.update(0, 50)
      const decision = state.build.decision
      if (decision?.type !== 'upgrade') throw new Error('Expected a pending upgrade from the recalled spirits')
      scene.selectUpgrade(decision.choices[0]!.choiceId)
    }
    scene.update(0, 50)
    const ascension = state.build.decision
    if (ascension?.type !== 'ascension') throw new Error('Expected the final upgrade to offer an ascension')
    expect(state.bossStartedPresentationElapsedMs).toBeNull()
    expect(state.presentationElapsedMs).toBe(pausedAt)
    expect(outputs).not.toContainEqual({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'music', stage: 'boss' } },
    })

    scene.selectAscension(ascension.choices[0]!.choiceId)
    scene.update(0, 50)

    expect(state.boss?.phase).toBe('arrival')
    expect(state.boss?.introRemainingMs).toBe(WOLF_KING_INTRO_DURATION_MS)
    expect(state.bossStartedPresentationElapsedMs).toBe(state.presentationElapsedMs)
    expect(outputs).toContainEqual({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'music', stage: 'boss' } },
    })
  })

  it('targets the buffered camera corner off center and resolves equal distances in spawn order', () => {
    const { state, addWolf } = createProjectileScene()
    const corner = addWolf(840, 420)
    addWolf(128, 421)
    expect(state.findNearestCombatTarget()).toBe(corner)

    const first = addWolf(160, 128)
    addWolf(96, 128)
    expect(state.findNearestCombatTarget()).toBe(first)
  })

  it('aims the sword wings at the nearest threat and strikes up to three distinct targets per blade', () => {
    const { state, addWolf } = createProjectileScene()
    const stats = getArtifactStats('liu-guang-jian-yi', 1)
    const first = addWolf(138, 148)
    const second = addWolf(138, 148)
    first.health = stats.damage * 2
    second.health = stats.damage * 2
    state.fireWindBlades(stats, 'liu-guang-jian-yi')

    expect(state.projectiles).toHaveLength(6)
    const blade = state.projectiles[0]!
    expect(blade.velocityY).toBeCloseTo(2 * blade.velocityX)
    expect(state.projectiles[3]!.velocityX).toBeCloseTo(-blade.velocityX)
    state.projectiles.length = 1
    state.updateProjectiles(50)
    state.updateProjectiles(16)

    expect([first.health, second.health]).toEqual([stats.damage, stats.damage])
    expect(state.projectiles).toHaveLength(1)

    const third = addWolf(148, 168)
    const fourth = addWolf(148, 168)
    const fourthHealth = fourth.health
    state.updateProjectiles(16)

    expect(third.health).toBe(0)
    expect(fourth.health).toBe(fourthHealth)
    expect(state.enemies).toEqual([first, second, fourth])
    expect(state.projectiles).toHaveLength(0)
  })

  it('applies deaths and cross-cell knockback before later swords in the same frame', () => {
    const { state, addWolf } = createProjectileScene()
    const stats = getArtifactStats('qing-feng-jian-xia', 1)
    addWolf(127, 128).health = stats.damage
    const survivor = addWolf(127, 128)
    const initialHealth = survivor.health
    state.fireFlyingSword(stats)
    const sword = state.projectiles[0]!
    // The third sword only reaches the wolf after the second pushes it across x=128.
    sword.x = 112
    state.projectiles.push({ ...sword }, { ...sword, x: 152 })

    state.updateProjectiles(0)

    expect(state.enemies).toEqual([survivor])
    expect(survivor.health).toBe(initialHealth - 2 * stats.damage)
    expect(state.spirits.map((spirit) => spirit.value)).toEqual([1])
    expect(state.projectiles).toHaveLength(0)
  })

  it('waits for thunder contact and damages every target up to the blast edge, including the lair', () => {
    const { state, addWolf } = createProjectileScene()
    const stats = getArtifactStats('lei-zhuan-fu-ce', 2)
    const target = addWolf(202, 128)
    const impactX = target.x - target.radius - 12
    const edgeX = impactX + stats.aoeRadius + target.radius
    addWolf(edgeX, 128)
    const outside = addWolf(edgeX + 1, 128)
    const initialHealth = outside.health
    state.demonLair = {
      ...state.demonLair,
      active: true,
      phase: 'battle',
      x: impactX + stats.aoeRadius + state.demonLair.radius,
      y: 128,
    }
    state.fireThunderTalisman(stats)
    const talisman = state.projectiles[0]!
    talisman.x = impactX - 1
    state.updateProjectiles(0)

    expect(state.projectiles).toHaveLength(1)
    expect(target.health).toBe(initialHealth)
    talisman.x = impactX
    state.updateProjectiles(0)

    expect(state.enemies).toEqual([outside])
    expect(outside.health).toBe(initialHealth)
    expect(state.spirits.map((spirit) => spirit.value)).toEqual([1, 1])
    expect(state.demonLair.health).toBe(state.demonLair.maxHealth - stats.damage)
    expect(state.projectiles).toHaveLength(0)
  })

  it('merges nearby spirit visuals while preserving each pickup value', () => {
    const scene = new QingShiRidgeScene(
      () => undefined,
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    const state = scene as unknown as {
      spirits: Array<{ x: number; y: number; value: number }>
      spiritClusters: Array<{ x: number; y: number; value: number; count: number }>
      rebuildSpiritClusters(): void
    }
    state.spirits = [
      { x: 100, y: 100, value: 1 },
      { x: 112, y: 108, value: 1 },
      { x: 126, y: 104, value: 6 },
      { x: 310, y: 310, value: 1 },
    ]

    state.rebuildSpiritClusters()

    expect(state.spirits).toHaveLength(4)
    expect(state.spiritClusters).toHaveLength(2)
    expect(state.spiritClusters).toContainEqual(expect.objectContaining({ count: 3, value: 8 }))
    expect(state.spiritClusters).toContainEqual(expect.objectContaining({ count: 1, value: 1 }))
  })

  it('compacts expired combat bursts in place so the frame loop avoids an array allocation', () => {
    const scene = new QingShiRidgeScene(
      () => undefined,
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7301,
      1,
    )
    const activeBurst = {
      kind: 'hit' as const,
      x: 100,
      y: 100,
      color: 0xffffff,
      remainingMs: 200,
      durationMs: 240,
      radius: 16,
    }
    const expiredBurst = { ...activeBurst, remainingMs: 40 }
    const state = scene as unknown as {
      combatBursts: typeof activeBurst[]
      combatBurstPool: typeof activeBurst[]
      advanceCombatBursts(stepMs: number): void
    }
    state.combatBursts = [activeBurst, expiredBurst]
    state.combatBurstPool = []
    const burstsBefore = state.combatBursts

    state.advanceCombatBursts(50)

    expect(state.combatBursts).toBe(burstsBefore)
    expect(state.combatBursts).toEqual([activeBurst])
    expect(state.combatBurstPool).toEqual([expiredBurst])
  })

  it('keeps active bursts correct when an expired burst precedes them', () => {
    const scene = new QingShiRidgeScene(
      () => undefined,
      computeBattleViewport({ width: 1280, height: 720, desktop: true }),
      false,
      7302,
      1,
    )
    const activeBurst = {
      kind: 'hit' as const,
      x: 100,
      y: 100,
      color: 0xffffff,
      remainingMs: 200,
      durationMs: 240,
      radius: 16,
    }
    const expiredBurst = { ...activeBurst, remainingMs: 40 }
    const state = scene as unknown as {
      combatBursts: typeof activeBurst[]
      combatBurstPool: typeof activeBurst[]
      advanceCombatBursts(stepMs: number): void
    }
    state.combatBursts = [expiredBurst, activeBurst]
    state.combatBurstPool = []

    state.advanceCombatBursts(50)

    expect(state.combatBursts).toEqual([expect.objectContaining({ remainingMs: 150 })])
    expect(state.combatBurstPool).toEqual([expect.objectContaining({ remainingMs: -10 })])
  })

  it('uses one fixed presentation seed for accelerated acceptance runs', () => {
    const viewport = computeBattleViewport({ width: 1280, height: 720, desktop: true })
    const first = new QingShiRidgeScene(
      () => undefined,
      viewport,
      false,
      11,
      30,
      undefined,
      true,
    ) as unknown as {
      terrainLayout: unknown
      build: ArtifactBuildState
      lingquanEvent: unknown
    }
    const second = new QingShiRidgeScene(
      () => undefined,
      viewport,
      false,
      99_999,
      30,
      undefined,
      true,
    ) as unknown as {
      terrainLayout: unknown
      build: ArtifactBuildState
      lingquanEvent: unknown
    }

    expect(first.terrainLayout).toEqual(second.terrainLayout)
    expect(first.build.draftState).toEqual(second.build.draftState)
    expect(first.lingquanEvent).toEqual(second.lingquanEvent)
  })
})
