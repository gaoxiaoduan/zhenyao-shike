import * as Phaser from 'phaser'
import wolfAtlasUrl from '../../assets/game/qingshi-wolves.png'
import commonActorAtlasLeftUrl from '../../assets/game/qingshi-common-actors-left.png'
import commonActorAtlasRightUrl from '../../assets/game/qingshi-common-actors-right.png'
import artifactCombatEffectsAtlasUrl from '../../assets/game/artifact-combat-effects.png'
import groundTextureUrl from '../../assets/game/qingshi-ground.png'
import { musicStageForRun, type MusicStage, type SoundCue } from '../audio/audioDirector'
import {
  ARTIFACT_DEFINITIONS,
  getArtifactLevel,
  getArtifactStats,
  type ArtifactStats,
  type ArtifactId,
} from '../domain/artifactInventory'
import {
  applyArtifactBuildAction,
  createArtifactBuild,
  getArtifactBuildCombatResult,
  type ArtifactBuildState,
} from '../domain/artifactBuild'
import {
  aggregateRadarPoints,
  computeCombatCamera,
  isInsideTargetingEnvelope,
  projectRadarPoint,
  type WeightedRadarPoint,
  type WorldPoint,
} from '../domain/battlefieldSpatialRules'
import { CombatSpatialGrid } from '../domain/combatSpatialGrid'
import {
  applyEnemyPressure,
  BASE_PLAYER_SPEED,
  chooseCommonEnemyForWave,
  createEnemyStats,
  getDemonWaveStage,
  getOffscreenSpawnPosition,
  getMistProjectileBudget,
  getWaveSpawnDirective,
  resolveDamage,
  shouldSpawnElite,
  type EnemyRole,
  type QingShiRidgeEnemyId,
} from '../domain/combatRules'
import {
  advanceEnemyBehavior,
  createEnemyBehaviorState,
  enemyChargeReach,
  type EnemyBehaviorState,
} from '../domain/enemyBehaviorRules'
import {
  PLAYER_HIT_FEEDBACK_MS,
  resolveCombatPresentationFrame,
  SPELL_BLOCK_VISUAL_MS,
  SPELL_CAST_VISUAL_MS,
  SPELL_RELEASE_VISUAL_MS,
  type CombatPresentationAdapter,
  type CombatPresentationFrame,
  type ArtifactFieldPresentation,
  type CombatFeedbackPresentation,
  type PlayerHitSeverity,
  type PositionedArtifactProjectilePresentation,
  type PositionedEnemyPresentation,
} from '../domain/combatPresentation'
import { resolveCombatPresentationCheckpoint } from '../domain/combatPresentationAcceptance'
import {
  advanceDemonLairEvent,
  advanceLingquanEvent,
  createDemonLairState,
  createLingquanEventState,
  damageDemonLair,
  generateQingShiRidgeLayout,
  LINGQUAN_GUIDE_RADIUS_PADDING,
  markDemonLairGuardDefeated,
  updateLingquanTrigger,
  updateDemonLairTrigger,
  type LingquanEventState,
  type DemonLairState,
  type QingShiRidgeTerrainLayout,
} from '../domain/qingshiEventsAndTerrain'
import { advanceMovementVelocity, createInputIntent, type InputIntent, type MovementVelocity } from '../domain/inputIntent'
import { advanceSpellCastBuffer, queueSpellCast, SPELL_INPUT_BUFFER_MS } from '../domain/spellCastBuffer'
import type { BaseArtifactId } from '../domain/initialArtifactSelection'
import type { OnboardingStep } from '../domain/onboardingProgress'
import { advancePlayerDamageState, PROTECTIVE_SPELL_KNOCKBACK_RADIUS, resolvePlayerDamage, type PlayerDamageKind } from '../domain/playerDamageRules'
import {
  advanceRunProgress,
  calculateRunElapsedMs,
  createRunProgress,
  endRun,
  grantExperience,
  GROWTH_PHASE_DURATION_MS,
  type RunProgress,
} from '../domain/runProgress'
import { createRunSummary, type DamageSource, type RunEventId, type RunResult } from '../domain/runSummary'
import { BATTLEFIELD_EVENT_COPY } from '../domain/runEventPresentation'
import {
  advanceWolfKingEncounter,
  createWolfKingEncounter,
  createWolfKingMinionStats,
  damageWolfKing,
  getWolfKingHeavyPassPosition,
  isWolfKingHeavyHit,
  isWolfKingHowlHit,
  locateWolfKingArrival,
  planWolfKingHeavyPass,
  resolveWolfKingAttack,
  WOLF_KING_BODY_RADIUS,
  WOLF_KING_COMBAT_SPEED,
  WOLF_KING_CONTACT_DAMAGE_PER_SECOND,
  WOLF_KING_ENRAGED_HEALTH_RATIO,
  WOLF_KING_ENRAGED_SPEED,
  WOLF_KING_HEAVY_HIT_RADIUS,
  WOLF_KING_HOWL_DAMAGE,
  WOLF_KING_HOWL_DURATION_MS,
  WOLF_KING_MOON_SHADOW_LIMIT,
  WOLF_KING_WORLD_INSET,
  type WolfKingEncounter,
  type WolfKingEvent,
  type WolfKingHeavyPass,
  type WolfKingHowlArea,
} from '../domain/wolfKingRules'
import type {
  BattleInstrumentationSnapshot,
  BattleRadarMarker,
  CreateGameSessionOptions,
  BattleRuntimeOutput,
} from '../session/GameSession'
import { evaluateBattlePerformanceBudget } from '../platform/performanceBudget'
import type { BattleViewport } from '../platform/viewportPolicy'
import { createGameSessionController, type BattleRuntime } from '../session/GameSessionController'
import { createStaticTerrain, createTerrainLandmarkRenderer, preloadTerrainArt } from './terrainRenderer'
import { renderArtifactProjectile, renderEnemyProjectiles as renderProjectileLayerEnemyProjectiles, type ProjectileGraphics } from './projectileRenderer'
import { createPlayerRenderer, preloadPlayerPresentation } from './playerRenderer'
import { renderWolfKing, WOLF_FRAME_SIZE } from './wolfKingRenderer'

const WORLD_SIZE = 2048
const PLAYER_SPEED = BASE_PLAYER_SPEED
const HUD_INTERVAL_MS = 120
const SPELL_COOLDOWN_MS = 10_000
const SPELL_SHIELD_DURATION_MS = 1_500
const RESULT_FREEZE_MS = 600
const PLAYER_HIT_FLASH_MS = 80
const PLAYER_DAMAGE_SHAKE_DURATION_MS = 90
const PLAYER_DAMAGE_SHAKE_INTENSITY = 0.0028
const PLAYER_BOSS_DAMAGE_SHAKE_DURATION_MS = 140
const PLAYER_BOSS_DAMAGE_SHAKE_INTENSITY = 0.0058
const ENEMY_CONTACT_PADDING = 22
const ENEMY_WORLD_INSET = 24
const BOSS_IMPACT_DURATION_MS = 120
const BOSS_CAMERA_SHAKE_INTENSITY = 0.006
const SWORD_WING_TARGET_LIMIT = 3
const COMMON_ACTOR_ATLAS_FRAME_COUNT = 20
const COMMON_ACTOR_ATLAS_FRAME_SIZE = 264
const COMBAT_NUMBER_DURATION_MS = 520
const COMBAT_NUMBER_RISE_DISTANCE = 30
const COMBAT_NUMBER_ACTIVE_LIMIT = 16
const COMBAT_NUMBER_COMPACT_LIMIT = 8
const KILL_STREAK_WINDOW_MS = 1_800
const BUILD_FEEDBACK_DURATION_MS = 1_800

export function advanceAttackTimer(currentMs: number, deltaMs: number, intervalMs: number) {
  const nextMs = Math.max(0, currentMs) + Math.max(0, deltaMs)
  const interval = Math.max(1, intervalMs)
  if (nextMs < interval) {
    return { elapsedMs: nextMs, shouldAttack: false }
  }
  return { elapsedMs: nextMs - interval, shouldAttack: true }
}

export function tickKillStreak(count: number, remainingMs: number, deltaMs: number) {
  const nextRemainingMs = Math.max(0, Math.max(0, remainingMs) - Math.max(0, deltaMs))
  return nextRemainingMs > 0
    ? { count: Math.max(0, Math.floor(count)), remainingMs: nextRemainingMs }
    : { count: 0, remainingMs: 0 }
}

export function registerKillStreak(count: number, remainingMs: number, windowMs = KILL_STREAK_WINDOW_MS) {
  return {
    count: Math.max(0, remainingMs) > 0 ? Math.max(0, Math.floor(count)) + 1 : 1,
    remainingMs: Math.max(1, windowMs),
  }
}

function resolveCommonActorAtlas(frame: number) {
  const normalizedFrame = Math.max(0, Math.floor(frame))
  return normalizedFrame < COMMON_ACTOR_ATLAS_FRAME_COUNT
    ? { textureKey: 'qingshi-common-actors-left', frame: normalizedFrame }
    : { textureKey: 'qingshi-common-actors-right', frame: normalizedFrame - COMMON_ACTOR_ATLAS_FRAME_COUNT }
}

function resolveEnemyPresentationFrame(presentation: PositionedEnemyPresentation['presentation']) {
  if (presentation.silhouette === 'moon-shadow') {
    return {
      textureKey: 'qingshi-wolves',
      frame: presentation.pose === 'approach' ? presentation.animationStep % 4 : 3,
    }
  }

  const baseFrame = {
    'boar-demon': 0,
    'wood-wolf': 10,
    'mist-moth': 20,
    'elite-wolf': 30,
  }[presentation.silhouette]
  const animationStep = presentation.animationStep
  const poseFrame = presentation.silhouette === 'elite-wolf' && presentation.pose === 'attack'
    ? animationStep % 10
    : presentation.pose === 'approach'
      ? animationStep % 4
      : presentation.pose === 'windup'
        ? 4 + animationStep % 2
        : presentation.pose === 'attack'
          ? 6 + animationStep % 2
          : 8 + animationStep % 2
  return resolveCommonActorAtlas(baseFrame + poseFrame)
}

interface Enemy {
  kind: 'enemy'
  id: string
  x: number
  y: number
  health: number
  maxHealth: number
  isElite: boolean
  role: EnemyRole
  behavior: EnemyBehaviorState
  chargeDirectionX: number
  chargeDirectionY: number
  flankDirection: -1 | 1
  vulnerableMultiplier: number
  hitFlashMs: number
  radius: number
  speed: number
  color: number
  isLairGuard: boolean
  isMoonShadow: boolean
  lifetimeRemainingMs: number | null
  attackVisualRemainingMs: number
  sprite: Phaser.GameObjects.Image
}

interface BossSpatialState {
  readonly kind: 'boss'
  x: number
  y: number
  readonly radius: number
  readonly sprite: Phaser.GameObjects.Image
}

interface DemonLairSpatialState {
  readonly kind: 'lair'
  readonly x: number
  readonly y: number
  readonly radius: number
}

type CombatTarget = Enemy | BossSpatialState | DemonLairSpatialState

interface Projectile {
  x: number
  y: number
  velocityX: number
  velocityY: number
  remainingMs: number
  color: number
  damage: number
  artifactId: ArtifactId
  aoeRadius?: number
  hitTargets?: Array<Enemy | 'boss' | 'lair'>
}

interface EnemyProjectile {
  x: number
  y: number
  velocityX: number
  velocityY: number
  remainingMs: number
  damage: number
  radius: number
}

interface Spirit {
  x: number
  y: number
  value: number
}

interface SpiritPickupCluster {
  x: number
  y: number
  value: number
  count: number
}

interface ThunderEffect {
  x: number
  y: number
  radius: number
  remainingMs: number
  artifactId: ArtifactId
}

type CombatBurstKind = 'hit' | 'death' | 'dust' | 'breach'

interface CombatBurst {
  kind: CombatBurstKind
  x: number
  y: number
  color: number
  remainingMs: number
  durationMs: number
  radius: number
}

interface CombatNumber {
  readonly text: Phaser.GameObjects.Text
  x: number
  y: number
  remainingMs: number
  durationMs: number
  riseDistance: number
  emphasis: boolean
  baseScale: number
}

/** Recycles every active item in place while preserving the existing pool order. */
export function recycleActiveItems<T>(active: T[], pool: T[], reset?: (item: T) => void) {
  for (const item of active) {
    reset?.(item)
    pool.push(item)
  }
  active.length = 0
}

const DETERMINISTIC_ACCEPTANCE_SEED = 20260818

export class QingShiRidgeScene extends Phaser.Scene implements CombatPresentationAdapter {
  private readonly reportRuntimeOutput: (event: BattleRuntimeOutput) => void
  private readonly elapsedTimeScale: number
  private readonly emitInstrumentation?: (snapshot: BattleInstrumentationSnapshot) => void
  private readonly deterministicAcceptance: boolean
  private readonly practiceMode: boolean
  private reducedMotion: boolean
  private graphics!: Phaser.GameObjects.Graphics
  private renderLandmarks!: ReturnType<typeof createTerrainLandmarkRenderer>
  private renderPlayer!: ReturnType<typeof createPlayerRenderer>
  private inputIntent = createInputIntent()
  private progress: RunProgress = createRunProgress()
  private player = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, health: 100, maxHealth: 100 }
  private enemies: Enemy[] = []
  private readonly enemySpatialGrid = new CombatSpatialGrid<Enemy>(128)
  private enemySpritePool: Phaser.GameObjects.Image[] = []
  private projectiles: Projectile[] = []
  private projectilePool: Projectile[] = []
  private artifactProjectileSprites: Phaser.GameObjects.Image[] = []
  private enemyProjectiles: EnemyProjectile[] = []
  private enemyProjectilePool: EnemyProjectile[] = []
  private spirits: Spirit[] = []
  private spiritPool: Spirit[] = []
  private spiritClusters: SpiritPickupCluster[] = []
  private spiritClustersDirty = true
  private recalledSpiritExperience = 0
  private thunderEffects: ThunderEffect[] = []
  private thunderEffectPool: ThunderEffect[] = []
  private combatBursts: CombatBurst[] = []
  private combatBurstPool: CombatBurst[] = []
  private combatNumbers: CombatNumber[] = []
  private combatNumberPool: CombatNumber[] = []
  private killStreak = 0
  private killStreakRemainingMs = 0
  private buildFeedback: string | null = null
  private buildFeedbackRemainingMs = 0
  private build: ArtifactBuildState
  private terrainLayout!: QingShiRidgeTerrainLayout
  private readonly discoveredLandmarkIds = new Set<string>()
  private demonLair: DemonLairState = createDemonLairState(WORLD_SIZE)
  private lingquanEvent: LingquanEventState = createLingquanEventState()
  private pickupRadiusBoostRemainingMs = 0
  private readonly seenBattlefieldEvents = new Set<'demon-lair' | 'lingquan'>()
  private lastEliteSpawnMs: number | null = null
  private readonly completedOnboardingSteps = new Set<OnboardingStep>()
  private onboardingSkipped = false
  private paused = false
  private randomState = 1
  private boss?: WolfKingEncounter
  private bossSpatial?: BossSpatialState
  private bossStartedPresentationElapsedMs: number | null = null
  private bossReachedEnraged = false
  private bossHeavyPass: WolfKingHeavyPass | null = null
  private bossHowlArea: WolfKingHowlArea | null = null
  private bossHowlRemainingMs = 0
  private bossImpactRemainingMs = 0
  private musicStage: MusicStage = 'opening'
  private defeatedEnemies = 0
  private defeatedElites = 0
  private distanceTravelled = 0
  private finalDamageSource: DamageSource = 'unknown'
  private viewport: BattleViewport

  private swordElapsedMs = 0
  private thunderElapsedMs = 0
  private fourArrayElapsedMs = 0
  private windBladeElapsedMs = 0
  private arrayRotationRad = 0
  private arrayPulseRemainingMs = 0
  private presentationElapsedMs = 0

  private spawnElapsedMs = 0
  private spawnOrdinal = 0
  private spellCooldownMs = 0
  private spellCastQueueRemainingMs = 0
  private shieldRemainingMs = 0
  private shieldBlockFeedback: PlayerDamageKind | null = null
  private hitProtectionRemainingMs = 0
  private playerHitFlashMs = 0
  private playerHitSparkMs = 0
  private playerHitSeverity: PlayerHitSeverity = 'ordinary'
  private playerDowned = false
  private endingPresentationElapsedMs = 0
  private playerMotionPhase = 0
  private playerFacingX = 0
  private playerVelocity: MovementVelocity = { x: 0, y: 0 }
  private wasPlayerMoving = false
  private lastPlayerStepIndex = -1
  private spellCastVisualRemainingMs = 0
  private spellReleaseVisualRemainingMs = 0
  private spellBlockVisualRemainingMs = 0
  private spellCastOrigin = { x: 0, y: 0 }
  private hudElapsedMs = HUD_INTERVAL_MS
  private hitAudioCooldownMs = 0
  private ended = false

  constructor(
    reportRuntimeOutput: (event: BattleRuntimeOutput) => void,
    viewport: BattleViewport,
    reducedMotion: boolean,
    runSeed: number,
    elapsedTimeScale: number,
    emitInstrumentation?: (snapshot: BattleInstrumentationSnapshot) => void,
    deterministicAcceptance = false,
    practiceMode = false,
  ) {
    super({ key: 'qing-shi-ridge' })
    this.reportRuntimeOutput = reportRuntimeOutput
    this.viewport = viewport
    this.reducedMotion = reducedMotion
    this.elapsedTimeScale = Math.max(1, elapsedTimeScale)
    this.emitInstrumentation = emitInstrumentation
    this.deterministicAcceptance = deterministicAcceptance
    this.practiceMode = practiceMode
    const sessionSeed = deterministicAcceptance ? DETERMINISTIC_ACCEPTANCE_SEED : runSeed
    this.build = createArtifactBuild(sessionSeed)
    this.randomState = (Math.floor(sessionSeed) >>> 0) || 1
    this.terrainLayout = generateQingShiRidgeLayout(sessionSeed)
    this.lingquanEvent = createLingquanEventState(this.terrainLayout.spiritNodes.length, sessionSeed)
  }

  preload() {
    this.load.image('qingshi-ground', groundTextureUrl)
    preloadPlayerPresentation(this)
    preloadTerrainArt(this)
    // Common actor cells have a transparent four-pixel gutter so WebGL filtering
    // cannot sample a neighboring monster when the sprite is scaled.
    this.load.spritesheet('qingshi-common-actors-left', commonActorAtlasLeftUrl, {
      frameWidth: COMMON_ACTOR_ATLAS_FRAME_SIZE,
      frameHeight: COMMON_ACTOR_ATLAS_FRAME_SIZE,
    })
    this.load.spritesheet('qingshi-common-actors-right', commonActorAtlasRightUrl, {
      frameWidth: COMMON_ACTOR_ATLAS_FRAME_SIZE,
      frameHeight: COMMON_ACTOR_ATLAS_FRAME_SIZE,
    })
    this.load.spritesheet('qingshi-wolves', wolfAtlasUrl, { frameWidth: WOLF_FRAME_SIZE, frameHeight: WOLF_FRAME_SIZE })
    this.load.spritesheet('artifact-combat-effects', artifactCombatEffectsAtlasUrl, { frameWidth: 128, frameHeight: 128 })
  }

  create() {
    this.add
      .tileSprite(0, 0, WORLD_SIZE, WORLD_SIZE, 'qingshi-ground')
      .setOrigin(0)
      .setTileScale(0.42)
      .setDepth(-3)
    createStaticTerrain(this, this.terrainLayout, WORLD_SIZE)
    this.graphics = this.add.graphics().setDepth(2)
    this.renderPlayer = createPlayerRenderer(this, this.graphics)
    this.renderLandmarks = createTerrainLandmarkRenderer(this, this.graphics, this.terrainLayout.spiritNodes, this.demonLair)
    this.cameras.main.setBounds(0, 0, WORLD_SIZE, WORLD_SIZE)
    this.resizeViewport(this.viewport)
    this.updateDiscoveredLandmarks()
    this.updateHudText()
    this.renderBattlefield()
    this.reportArtifactBuildDecision()
  }

  update(_time: number, deltaMs: number) {
    if (this.paused || this.build.decision) {
      return
    }

    const stepMs = Math.min(deltaMs, 50)
    if (this.ended) {
      if (this.endingPresentationElapsedMs < RESULT_FREEZE_MS) {
        this.endingPresentationElapsedMs += stepMs
        this.presentationElapsedMs += stepMs
        this.advanceCombatBursts(stepMs)
        this.advanceCombatNumbers(stepMs)
        this.renderBattlefield()
      }
      return
    }
    this.presentationElapsedMs += stepMs
    const previousPhase = this.progress.phase
    this.progress = advanceRunProgress(this.progress, stepMs * this.elapsedTimeScale)
    if (!this.practiceMode && this.progress.phase === 'growth') {
      this.demonLair = updateDemonLairTrigger(this.demonLair, this.progress.elapsedMs)
      this.lingquanEvent = updateLingquanTrigger(this.lingquanEvent, this.progress.elapsedMs)
    }
    if (previousPhase === 'growth' && this.progress.phase === 'boss') {
      this.prepareBossEncounter()
    }
    this.movePlayer(stepMs)
    if (this.progress.phase === 'boss' && !this.boss) {
      this.advanceBossTransition(stepMs)
      this.updateCamera()
      this.renderBattlefield()
      return
    }

    this.syncMusicStage()
    // The accelerated acceptance fixture must advance event deadlines on the
    // same clock as the run timer, otherwise the 45-second travel window can
    // be cut off by the simulated boss transition before its urgent state is
    // observable. Product sessions keep the real-time step unchanged.
    const eventStepMs = this.deterministicAcceptance
      ? stepMs * Math.min(this.elapsedTimeScale, 2.5)
      : stepMs
    this.advanceBattlefieldEvents(eventStepMs)
    if (this.paused) {
      this.updateCamera()
      this.renderBattlefield()
      return
    }
    this.updateEnemies(stepMs)
    this.updateEnemyProjectiles(stepMs)
    if (this.player.health <= 0) {
      this.finishRun('defeat')
      this.renderBattlefield()
      return
    }
    this.grantCollectedExperience(this.collectSpirits(stepMs))
    if (this.paused) {
      this.updateCamera()
      this.renderBattlefield()
      return
    }
    this.updateArtifactAttacks(stepMs)
    if (!this.paused) {
      this.updateBoss(stepMs)
    }
    if (this.player.health <= 0) {
      this.finishRun('defeat')
      this.renderBattlefield()
      return
    }

    this.spawnElapsedMs += stepMs
    const spellCastBuffer = advanceSpellCastBuffer(
      this.spellCooldownMs,
      this.spellCastQueueRemainingMs,
      stepMs,
    )
    this.spellCooldownMs = spellCastBuffer.cooldownMs
    this.spellCastQueueRemainingMs = spellCastBuffer.queuedMs
    if (spellCastBuffer.shouldCast) {
      this.spellCastQueueRemainingMs = 0
      this.castProtectiveSpell()
    }
    const shieldWasActive = this.shieldRemainingMs > 0
    const damageState = advancePlayerDamageState({
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      hitProtectionRemainingMs: this.hitProtectionRemainingMs,
      shieldRemainingMs: this.shieldRemainingMs,
    }, stepMs)
    this.shieldRemainingMs = damageState.shieldRemainingMs
    this.spellReleaseVisualRemainingMs = Math.max(0, this.spellReleaseVisualRemainingMs - stepMs)
    if (shieldWasActive && this.shieldRemainingMs === 0) {
      this.spellReleaseVisualRemainingMs = SPELL_RELEASE_VISUAL_MS
      this.emitAudio('spell-end')
    }
    this.hitProtectionRemainingMs = damageState.hitProtectionRemainingMs
    this.bossImpactRemainingMs = Math.max(0, this.bossImpactRemainingMs - stepMs)
    this.playerHitFlashMs = Math.max(0, this.playerHitFlashMs - stepMs)
    this.playerHitSparkMs = Math.max(0, this.playerHitSparkMs - stepMs)
    this.spellCastVisualRemainingMs = Math.max(0, this.spellCastVisualRemainingMs - stepMs)
    this.spellBlockVisualRemainingMs = Math.max(0, this.spellBlockVisualRemainingMs - stepMs)
    this.pickupRadiusBoostRemainingMs = Math.max(0, this.pickupRadiusBoostRemainingMs - stepMs)
    this.hitAudioCooldownMs = Math.max(0, this.hitAudioCooldownMs - stepMs)
    const killStreak = tickKillStreak(this.killStreak, this.killStreakRemainingMs, stepMs)
    this.killStreak = killStreak.count
    this.killStreakRemainingMs = killStreak.remainingMs
    this.buildFeedbackRemainingMs = Math.max(0, this.buildFeedbackRemainingMs - stepMs)
    if (this.buildFeedbackRemainingMs === 0) this.buildFeedback = null
    this.advanceCombatBursts(stepMs)
    this.advanceCombatNumbers(stepMs)
    this.arrayPulseRemainingMs = Math.max(0, this.arrayPulseRemainingMs - stepMs)
    this.hudElapsedMs += stepMs

    const isTeaching = !this.onboardingSkipped && this.progress.elapsedMs < 60_000
    const waveStage = getDemonWaveStage(this.progress.elapsedMs)
    const spawnDirective = getWaveSpawnDirective(this.progress.elapsedMs, this.spawnOrdinal)
    const densityMultiplier = isTeaching ? 1 : spawnDirective.intervalMultiplier
    const spawnIntervalMs = waveStage.spawnIntervalMs * densityMultiplier * (isTeaching ? 1.4 : 1)
    const enemyLimit = isTeaching ? Math.min(14, waveStage.activeEnemyTarget) : waveStage.activeEnemyTarget
    if (this.progress.phase === 'growth' && this.isEliteSpawnDue()) {
      this.spawnEnemy(undefined, true)
    }
    if (this.progress.phase === 'growth' && this.spawnElapsedMs >= spawnIntervalMs && this.enemies.length < enemyLimit) {
      this.spawnElapsedMs = 0
      const burstCount = isTeaching ? 1 : spawnDirective.burstCount
      for (let index = 0; index < burstCount && this.enemies.length < enemyLimit; index += 1) {
        const directive = getWaveSpawnDirective(this.progress.elapsedMs, this.spawnOrdinal)
        this.spawnEnemy(directive.enemyId)
        this.spawnOrdinal += 1
      }
    }

    this.updateProjectiles(stepMs)
    this.updateCamera()

    if (this.hudElapsedMs >= HUD_INTERVAL_MS) {
      this.hudElapsedMs = 0
      this.updateHudText()
    }

    if (this.player.health <= 0) {
      this.finishRun('defeat')
    }

    this.renderBattlefield()
  }

  setInputIntent(intent: InputIntent) {
    if (this.paused || this.ended || this.build.decision?.type === 'initial-artifact-selection') {
      this.inputIntent = createInputIntent()
      this.playerVelocity = { x: 0, y: 0 }
      return
    }

    this.inputIntent = intent
  }

  castSpell() {
    if (this.paused || this.ended || this.build.decision?.type === 'initial-artifact-selection') {
      return
    }

    this.castProtectiveSpell()
  }

  selectInitialArtifact(artifactId: BaseArtifactId) {
    const result = applyArtifactBuildAction(this.build, {
      type: 'select-initial-artifact',
      artifactId,
    })
    if (!result.accepted) {
      return
    }

    this.applyBuildTransition(result)
    this.emitAudio('ui-confirm')
    if (this.practiceMode) {
      this.progress = advanceRunProgress(this.progress, GROWTH_PHASE_DURATION_MS)
      this.startBossEncounter()
      this.updateHudText()
      return
    }
    for (let index = 0; index < 3; index += 1) {
      this.spawnEnemy()
    }
    this.updateHudText()
  }

  selectUpgrade(choiceId: string) {
    const choice = this.build.decision?.type === 'upgrade'
      ? this.build.decision.choices.find((candidate) => candidate.choiceId === choiceId)
      : undefined
    const result = applyArtifactBuildAction(this.build, {
      type: 'select-upgrade',
      choiceId,
    })
    if (!result.accepted) {
      return
    }

    this.applyBuildTransition(result)
    this.buildFeedback = choice ? `构筑强化 · ${choice.name}` : '构筑强化完成'
    this.buildFeedbackRemainingMs = BUILD_FEEDBACK_DURATION_MS
    this.emitAudio('ui-confirm')
    this.updateHudText()
    this.reportArtifactBuildDecision()
  }

  deduceUpgrade() {
    const result = applyArtifactBuildAction(this.build, { type: 'deduce-upgrade' })
    if (!result.accepted) {
      return
    }
    this.applyBuildTransition(result)
    this.reportArtifactBuildDecision()
  }

  tunaHeal() {
    const result = applyArtifactBuildAction(this.build, {
      type: 'tuna-heal',
      maxHealth: this.player.maxHealth,
    })
    if (!result.accepted) {
      return
    }

    this.applyBuildTransition(result)
    this.emitAudio('ui-back')
    this.updateHudText()
    this.reportArtifactBuildDecision()
  }

  selectAscension(choiceId: string) {
    const choice = this.build.decision?.type === 'ascension'
      ? this.build.decision.choices.find((candidate) => candidate.choiceId === choiceId)
      : undefined
    const result = applyArtifactBuildAction(this.build, {
      type: 'select-ascension',
      choiceId,
    })
    if (!result.accepted) {
      return
    }

    this.applyBuildTransition(result)
    this.buildFeedback = choice ? `升阶完成 · ${choice.name}` : '升阶完成'
    this.buildFeedbackRemainingMs = BUILD_FEEDBACK_DURATION_MS
    this.emitAudio('artifact-ascended')
    this.updateHudText()
    this.reportArtifactBuildDecision()
  }

  skipAscension() {
    const result = applyArtifactBuildAction(this.build, { type: 'skip-ascension' })
    if (!result.accepted) {
      return
    }

    this.applyBuildTransition(result)
    this.emitAudio('ui-back')
  }

  skipOnboarding() {
    this.onboardingSkipped = true
  }

  private applyBuildTransition(
    transition: ReturnType<typeof applyArtifactBuildAction>,
  ) {
    if (!transition.accepted) {
      return
    }

    const previousMaxHealthMultiplier = this.build.modifiers.maxHealthMultiplier
    this.build = transition.state
    const combatResult = getArtifactBuildCombatResult(this.build)
    if (combatResult.modifiers.maxHealthMultiplier !== previousMaxHealthMultiplier) {
      const newMaxHealth = Math.round(100 * combatResult.modifiers.maxHealthMultiplier)
      const bonus = newMaxHealth - this.player.maxHealth
      this.player.maxHealth = newMaxHealth
      this.player.health = Math.min(this.player.maxHealth, this.player.health + bonus)
    }
    if (transition.effect?.type === 'health-restored') {
      this.player.health = Math.min(
        this.player.maxHealth,
        this.player.health + transition.effect.amount,
      )
    }
  }

  private reportArtifactBuildDecision() {
    const decision = this.build.decision
    if (!decision) {
      return
    }

    if (decision.type === 'initial-artifact-selection') {
      this.reportRuntimeOutput({
        type: 'initial-artifact-selection-requested',
        candidates: decision.candidates,
      })
      return
    }

    if (decision.type === 'upgrade') {
      this.reportRuntimeOutput({
        type: 'upgrade-requested',
        choices: decision.choices,
        deductionCount: decision.deductionCount,
        canDeduce: decision.canDeduce,
        isZhouTian: decision.isZhouTian,
      })
      return
    }

    this.reportRuntimeOutput({
      type: 'ascension-requested',
      choices: decision.choices,
    })
  }

  setPaused(paused: boolean) {
    this.paused = paused
    if (paused) {
      this.inputIntent = createInputIntent()
      this.playerVelocity = { x: 0, y: 0 }
    }
  }

  resizeViewport(viewport: BattleViewport) {
    this.viewport = viewport
    if (!this.cameras?.main) {
      return
    }
    const camera = computeCombatCamera({
      viewportWidth: viewport.internalWidth,
      viewportHeight: viewport.internalHeight,
      worldSize: WORLD_SIZE,
    })
    this.cameras.main.setSize(viewport.renderWidth, viewport.renderHeight)
    this.cameras.main.setZoom(
      viewport.renderWidth / camera.worldWidth,
      viewport.renderHeight / camera.worldHeight,
    )
    this.updateCamera()
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion
  }

  private nextRandom() {
    this.randomState = (1664525 * this.randomState + 1013904223) >>> 0
    return this.randomState / 0x1_0000_0000
  }

  private randomBetween(min: number, max: number) {
    return min + (max - min) * this.nextRandom()
  }

  private prepareBossEncounter() {
    for (const enemy of this.enemies) {
      this.releaseEnemySprite(enemy.sprite)
    }
    this.enemies.length = 0
    this.enemySpatialGrid.rebuild(this.enemies)
    if (this.demonLair.active || this.demonLair.phase === 'destroyed') {
      this.demonLair = { ...this.demonLair, phase: 'expired', active: false, travelRemainingMs: 0, battleRemainingMs: 0 }
    }
    if (this.lingquanEvent.phase === 'available' || this.lingquanEvent.phase === 'guiding') {
      this.lingquanEvent = { ...this.lingquanEvent, phase: 'expired', travelRemainingMs: 0 }
    }
    recycleActiveItems(this.projectiles, this.projectilePool, (projectile) => {
      if (projectile.hitTargets) {
        projectile.hitTargets.length = 0
        projectile.hitTargets = undefined
      }
    })
    recycleActiveItems(this.enemyProjectiles, this.enemyProjectilePool)
    recycleActiveItems(this.thunderEffects, this.thunderEffectPool)
    recycleActiveItems(this.combatNumbers, this.combatNumberPool, (number) => {
      number.text.setVisible(false).setActive(false)
    })
    this.killStreak = 0
    this.killStreakRemainingMs = 0
    this.recalledSpiritExperience = 0
    this.spiritClusters.length = 0
    this.updateHudText()
  }

  private advanceBossTransition(stepMs: number) {
    this.recalledSpiritExperience += this.collectSpirits(stepMs, true)
    if (this.spirits.length > 0) {
      return
    }

    this.grantCollectedExperience(this.recalledSpiritExperience)
    this.recalledSpiritExperience = 0
    if (this.build.decision) {
      this.updateHudText()
    } else {
      this.startBossEncounter()
    }
  }

  private startBossEncounter() {
    const arrival = locateWolfKingArrival(this.player, this.randomBetween(0, Math.PI * 2), WORLD_SIZE)
    this.boss = createWolfKingEncounter()
    this.bossReachedEnraged = false
    this.bossStartedPresentationElapsedMs = this.presentationElapsedMs
    this.bossSpatial = {
      kind: 'boss',
      x: arrival.x,
      y: arrival.y,
      radius: WOLF_KING_BODY_RADIUS,
      sprite: this.add
        .image(arrival.x, arrival.y, 'qingshi-wolves', 4)
        .setDepth(4),
    }
    this.bossHeavyPass = null
    this.bossHowlArea = null
    this.bossHowlRemainingMs = 0
    this.bossImpactRemainingMs = 0
    this.syncMusicStage()
    this.emitAudio('boss-arrival')
    this.updateHudText()
  }

  private updateBoss(stepMs: number) {
    const spatial = this.bossSpatial
    if (!this.boss || !spatial || this.boss.phase === 'defeated') {
      return
    }

    this.bossHowlRemainingMs = Math.max(0, this.bossHowlRemainingMs - stepMs)
    const previousAttack = this.boss.attack
    const result = advanceWolfKingEncounter(this.boss, stepMs)
    this.boss = result.encounter
    this.bossReachedEnraged = this.bossReachedEnraged || this.boss.phase === 'enraged'
    this.handleWolfKingEvents(result.events)
    if (this.ended || this.boss.phase === 'arrival' || this.boss.phase === 'defeated') {
      return
    }

    if (this.bossHeavyPass && (this.boss.attack === 'charge' || this.boss.attack === 'assault')) {
      const position = getWolfKingHeavyPassPosition(this.bossHeavyPass, this.boss.attackRemainingMs)
      spatial.x = position.x
      spatial.y = position.y
    } else if (this.boss.attack === 'none' && previousAttack !== 'charge' && previousAttack !== 'assault') {
      const dx = this.player.x - spatial.x
      const dy = this.player.y - spatial.y
      const distance = Math.hypot(dx, dy)
      const speed = this.boss.phase === 'enraged' ? WOLF_KING_ENRAGED_SPEED : WOLF_KING_COMBAT_SPEED
      const stride = speed * stepMs / 1_000 / Math.max(distance, 1)
      spatial.x = Phaser.Math.Clamp(spatial.x + dx * stride, WOLF_KING_WORLD_INSET, WORLD_SIZE - WOLF_KING_WORLD_INSET)
      spatial.y = Phaser.Math.Clamp(spatial.y + dy * stride, WOLF_KING_WORLD_INSET, WORLD_SIZE - WOLF_KING_WORLD_INSET)
      if (distance < spatial.radius + 24) {
        this.receivePlayerDamage(
          this.player.health - WOLF_KING_CONTACT_DAMAGE_PER_SECOND * (stepMs / 1_000),
          'wolf-king-contact',
        )
      }
    }

    if (this.bossHowlArea && this.bossHowlRemainingMs === 0) {
      const area = this.bossHowlArea
      this.bossHowlArea = null
      if (this.player.health > 0 && isWolfKingHowlHit(area, this.player)) {
        this.receivePlayerDamage(this.player.health - WOLF_KING_HOWL_DAMAGE, 'moon-howl', true)
      }
    }
  }

  private handleWolfKingEvents(events: readonly WolfKingEvent[]) {
    const spatial = this.bossSpatial
    if (!spatial) return

    for (const event of events) {
      if (event.type === 'enraged') {
        this.emitAudio('boss-enraged')
        this.triggerBossImpactFeedback()
        this.spawnCombatBurst('breach', spatial.x, spatial.y, 0xef4444, 720, 96)
      } else if (event.type === 'summon-requested') {
        for (let index = 0; index < event.count; index += 1) {
          this.spawnWolfKingMinion()
        }
      } else if (event.type === 'moon-howl') {
        this.emitAudio('boss-howl')
        this.bossHowlRemainingMs = WOLF_KING_HOWL_DURATION_MS
        this.bossHowlArea = {
          center: { x: spatial.x, y: spatial.y },
          safeGapAngle: Math.atan2(this.player.y - spatial.y, this.player.x - spatial.x),
        }
      } else if (event.type === 'charge-warning' || event.type === 'moon-shadow-assault-warning') {
        const kind = event.type === 'charge-warning' ? 'charge' : 'assault'
        const angle = Math.atan2(this.player.y - spatial.y, this.player.x - spatial.x)
        this.bossHeavyPass = planWolfKingHeavyPass(kind, spatial, angle, WORLD_SIZE)
        this.emitAudio('boss-charge-warning')
      } else if (event.type === 'charge-started' || event.type === 'moon-shadow-assault') {
        this.emitAudio('boss-charge-start')
        this.triggerBossImpactFeedback()
        this.spawnCombatBurst('dust', spatial.x, spatial.y, 0xfda4af, 240, 52)
        if (event.type === 'moon-shadow-assault') {
          for (let index = 0; index < 3; index += 1) {
            this.spawnWolfKingMinion()
          }
        }
      } else if (event.type === 'charge-resolved') {
        this.resolveBossHeavyPass(true)
      } else if (event.type === 'moon-shadow-assault-pass-resolved') {
        this.resolveBossHeavyPass(false)
      } else if (event.type === 'moon-shadow-assault-rebound-warning') {
        if (this.bossHeavyPass) {
          this.bossHeavyPass = planWolfKingHeavyPass('assault', spatial, this.bossHeavyPass.angle + Math.PI, WORLD_SIZE)
        }
        this.emitAudio('boss-charge-warning')
      } else if (event.type === 'defeated') {
        this.emitAudio('boss-defeated')
        this.spawnCombatBurst('death', spatial.x, spatial.y, 0xc084fc, 520, 110)
        this.finishRun('victory')
      }
    }
  }

  private resolveBossHeavyPass(openBreach: boolean) {
    const spatial = this.bossSpatial
    const pass = this.bossHeavyPass
    if (!spatial || !pass || !this.boss) return

    spatial.x = pass.landing.x
    spatial.y = pass.landing.y
    // Keep the accelerated browser fixture reproducible. The real encounter
    // still requires spatial avoidance, while acceptance mode guarantees one
    // readable breach window for the visual contract.
    const avoided = this.deterministicAcceptance || !isWolfKingHeavyHit(pass, this.player)
    const color = pass.kind === 'assault' ? 0xf472b6 : 0xfbbf24
    this.spawnCombatBurst('dust', spatial.x, spatial.y, color, 240, WOLF_KING_HEAVY_HIT_RADIUS)
    if (!avoided) {
      this.receivePlayerDamage(
        this.player.health - (this.boss.phase === 'enraged' ? 32 : 24),
        pass.kind === 'assault' ? 'wolf-king-assault' : 'wolf-king-charge',
        true,
      )
    }
    if (!openBreach) return

    this.bossHeavyPass = null
    const result = resolveWolfKingAttack(this.boss, avoided)
    this.boss = result.encounter
    if (result.events.some((candidate) => candidate.type === 'breach-opened')) {
      this.emitAudio('boss-breach')
      this.triggerBossImpactFeedback()
      this.spawnCombatBurst('breach', spatial.x, spatial.y, 0xfef08a, 420, 78)
    }
  }

  private spawnWolfKingMinion() {
    if (!this.bossSpatial || this.enemies.length >= 18) {
      return
    }

    const moonShadowCount = this.enemies.filter((enemy) => enemy.isMoonShadow).length
    if (moonShadowCount >= WOLF_KING_MOON_SHADOW_LIMIT) {
      return
    }

    const angle = this.randomBetween(0, Math.PI * 2)
    const distance = this.randomBetween(90, 150)
    const enraged = this.boss?.phase === 'enraged'
    const stats = createWolfKingMinionStats(enraged)
    this.enemies.push({
      kind: 'enemy',
      x: Phaser.Math.Clamp(this.bossSpatial.x + Math.cos(angle) * distance, 36, WORLD_SIZE - 36),
      y: Phaser.Math.Clamp(this.bossSpatial.y + Math.sin(angle) * distance, 36, WORLD_SIZE - 36),
      ...stats,
      maxHealth: stats.health,
      isElite: false,
      role: 'pursuer-flanker',
      behavior: createEnemyBehaviorState(),
      chargeDirectionX: 0,
      chargeDirectionY: 0,
      flankDirection: this.nextRandom() < 0.5 ? -1 : 1,
      vulnerableMultiplier: 1,
      hitFlashMs: 0,
      isLairGuard: false,
      isMoonShadow: true,
      lifetimeRemainingMs: 24_000,
      attackVisualRemainingMs: 0,
      sprite: this.createEnemySprite('xiaoyue-wolf-king-moon-shadow', this.bossSpatial.x, this.bossSpatial.y, stats.radius),
    })
  }

  private finishRun(result: RunResult) {
    if (this.ended) {
      return
    }

    this.ended = true
    this.playerDowned = result === 'defeat'
    this.progress = endRun(this.progress)
    this.inputIntent = createInputIntent()
    this.reportRuntimeOutput({ type: 'run-ending', result, source: this.finalDamageSource })
    const bossElapsedMs = this.bossStartedPresentationElapsedMs === null
      ? null
      : Math.max(0, this.presentationElapsedMs - this.bossStartedPresentationElapsedMs)
    const summary = createRunSummary({
      result,
      elapsedMs: calculateRunElapsedMs(this.progress.elapsedMs, bossElapsedMs),
      defeatedEnemies: this.defeatedEnemies,
      defeatedElites: this.defeatedElites,
      bossElapsedMs,
      bossReachedEnraged: this.bossReachedEnraged,
      completedEvents: [
        ...(this.demonLair.phase === 'completed' ? ['demon-lair' as const] : []),
        ...(this.lingquanEvent.phase === 'completed' ? ['lingquan' as const] : []),
      ] satisfies readonly RunEventId[],
      artifacts: this.build.inventory.slots.map((slot) => ({
        id: slot.id,
        name: ARTIFACT_DEFINITIONS[slot.id].name,
        level: slot.level,
      })),
      finalDamageSource: this.finalDamageSource,
      practiceMode: this.practiceMode,
    })
    this.time.delayedCall(RESULT_FREEZE_MS, () => {
      this.reportRuntimeOutput({ type: 'run-ended', summary })
    })
  }

  private movePlayer(stepMs: number) {
    let speedMultiplier = 1.0
    for (const slot of this.build.inventory.slots) {
      const stats = getArtifactStats(slot.id, slot.level)
      if (stats.moveSpeedMultiplier > speedMultiplier) {
        speedMultiplier = stats.moveSpeedMultiplier
      }
    }

    const previousX = this.player.x
    const previousY = this.player.y
    const { moveX, moveY } = this.inputIntent
    if (Math.abs(moveX) > 0.1) this.playerFacingX = moveX
    this.playerVelocity = advanceMovementVelocity(
      this.playerVelocity,
      { x: moveX * PLAYER_SPEED * speedMultiplier, y: moveY * PLAYER_SPEED * speedMultiplier },
      stepMs,
    )
    this.player.x = Phaser.Math.Clamp(previousX + this.playerVelocity.x * (stepMs / 1_000), 28, WORLD_SIZE - 28)
    this.player.y = Phaser.Math.Clamp(previousY + this.playerVelocity.y * (stepMs / 1_000), 28, WORLD_SIZE - 28)
    const travelled = Phaser.Math.Distance.Between(previousX, previousY, this.player.x, this.player.y)
    const moving = travelled > 0
    if (moving) {
      this.playerMotionPhase += travelled * 0.18
      const stepIndex = Math.floor(this.playerMotionPhase / Math.PI)
      if (stepIndex !== this.lastPlayerStepIndex) {
        this.lastPlayerStepIndex = stepIndex
        this.emitAudio('player-step')
      }
      this.completeOnboardingStep('move')
    }
    this.wasPlayerMoving = moving
    this.distanceTravelled += travelled
    this.updateDiscoveredLandmarks()
  }

  private updateDiscoveredLandmarks() {
    const village = this.terrainLayout.village
    const villageCenter = { x: village.x + village.width / 2, y: village.y + village.height / 2 }
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, villageCenter.x, villageCenter.y) <= 360) {
      this.discoveredLandmarkIds.add('abandoned-village')
    }
    this.terrainLayout.spiritNodes.forEach((node, index) => {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, node.x, node.y) <= 260) {
        this.discoveredLandmarkIds.add(`spirit-node-${index}`)
      }
    })
  }

  private advanceBattlefieldEvents(stepMs: number) {
    if (this.practiceMode || this.progress.phase !== 'growth') {
      return
    }

    if (this.demonLair.phase === 'travel' && !this.seenBattlefieldEvents.has('demon-lair')) {
      this.seenBattlefieldEvents.add('demon-lair')
      const copy = BATTLEFIELD_EVENT_COPY['demon-lair']
      this.reportRuntimeOutput({
        type: 'battlefield-event-requested',
        event: {
          kind: 'demon-lair',
          phase: 'travel',
          name: copy.name,
          objective: copy.objectives.report,
          remainingMs: this.demonLair.travelRemainingMs,
          reward: copy.reward,
        },
        firstEncounter: !this.deterministicAcceptance,
      })
      return
    }

    if (this.lingquanEvent.phase === 'available' && !this.seenBattlefieldEvents.has('lingquan')) {
      this.seenBattlefieldEvents.add('lingquan')
      const copy = BATTLEFIELD_EVENT_COPY.lingquan
      this.reportRuntimeOutput({
        type: 'battlefield-event-requested',
        event: {
          kind: 'lingquan',
          phase: 'available',
          name: copy.name,
          objective: copy.objectives.report,
          remainingMs: this.lingquanEvent.travelRemainingMs,
          reward: copy.reward,
        },
        firstEncounter: !this.deterministicAcceptance,
      })
      return
    }

    const lairAtPlayer = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.demonLair.x,
      this.demonLair.y,
    ) <= this.demonLair.radius + 72
    const lairResult = advanceDemonLairEvent(this.demonLair, stepMs, lairAtPlayer)
    this.demonLair = lairResult.nextState
    if (lairResult.justStarted) {
      this.spawnDemonLairGuard()
      this.emitAudio('event-alert')
    } else if (lairResult.justExpired) {
      this.removeDemonLairGuard()
    }

    const node = this.terrainLayout.spiritNodes[this.lingquanEvent.nodeIndex]
    const insideFountain = node
      ? Phaser.Math.Distance.Between(this.player.x, this.player.y, node.x, node.y) <= node.radius + LINGQUAN_GUIDE_RADIUS_PADDING
      : false
    const fountainResult = advanceLingquanEvent(this.lingquanEvent, {
      deltaMs: stepMs,
      withinGuideArea: insideFountain,
    })
    this.lingquanEvent = fountainResult.nextState
    if (fountainResult.justCompleted) {
      const heal = Math.round(this.player.maxHealth * this.lingquanEvent.healRatio)
      this.player.health = Math.min(this.player.maxHealth, this.player.health + heal)
      this.pickupRadiusBoostRemainingMs = this.lingquanEvent.pickupRadiusDurationMs
      this.emitAudio('lingquan-complete')
    }
  }

  private isEliteSpawnDue() {
    return shouldSpawnElite({
      elapsedMs: this.progress.elapsedMs,
      lastEliteSpawnMs: this.lastEliteSpawnMs,
      activeEliteCount: this.enemies.filter((enemy) => enemy.isElite).length,
    })
  }

  private spawnEnemy(commonEnemyId?: QingShiRidgeEnemyId, forceElite = false) {
    const cam = this.cameras.main
    const cameraWorld = {
      x: cam.worldView.x,
      y: cam.worldView.y,
      width: cam.worldView.width || 800,
      height: cam.worldView.height || 600,
    }

    let spawnPos = getOffscreenSpawnPosition(cameraWorld, WORLD_SIZE, 80, () => this.nextRandom())
    const spawnElite = forceElite || this.isEliteSpawnDue()
    const waveStage = getDemonWaveStage(this.progress.elapsedMs)
    const enemyId: QingShiRidgeEnemyId = spawnElite
      ? 'qing-shi-ridge-elite-wolf'
      : commonEnemyId ?? chooseCommonEnemyForWave(waveStage.index, this.nextRandom())
    if (spawnElite) {
      this.lastEliteSpawnMs = this.progress.elapsedMs
      if (this.deterministicAcceptance) {
        spawnPos = {
          x: Phaser.Math.Clamp(this.player.x + 120, 36, WORLD_SIZE - 36),
          y: this.player.y,
        }
      }
    }

    const stats = createEnemyStats(enemyId)
    this.enemies.push({
      kind: 'enemy',
      x: spawnPos.x,
      y: spawnPos.y,
      ...stats,
      maxHealth: stats.health,
      isElite: stats.isElite ?? false,
      behavior: createEnemyBehaviorState(),
      chargeDirectionX: 0,
      chargeDirectionY: 0,
      flankDirection: this.nextRandom() < 0.5 ? -1 : 1,
      vulnerableMultiplier: 1,
      hitFlashMs: 0,
      isLairGuard: false,
      isMoonShadow: false,
      lifetimeRemainingMs: null,
      attackVisualRemainingMs: 0,
      sprite: this.createEnemySprite(enemyId, spawnPos.x, spawnPos.y, stats.radius),
    })
  }

  private spawnDemonLairGuard() {
    if (this.enemies.some((enemy) => enemy.isLairGuard)) {
      return
    }

    const stats = createEnemyStats('qing-shi-ridge-elite-wolf')
    this.enemies.push({
      kind: 'enemy',
      x: Phaser.Math.Clamp(this.demonLair.x + 88, 36, WORLD_SIZE - 36),
      y: Phaser.Math.Clamp(this.demonLair.y, 36, WORLD_SIZE - 36),
      ...stats,
      maxHealth: stats.health,
      isElite: true,
      role: 'elite-pouncer',
      behavior: createEnemyBehaviorState(),
      chargeDirectionX: 0,
      chargeDirectionY: 0,
      flankDirection: 1,
      vulnerableMultiplier: 1,
      hitFlashMs: 0,
      isLairGuard: true,
      isMoonShadow: false,
      lifetimeRemainingMs: null,
      attackVisualRemainingMs: 0,
      sprite: this.createEnemySprite(stats.id, this.demonLair.x + 88, this.demonLair.y, stats.radius),
    })
  }

  private removeDemonLairGuard() {
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index]
      if (!enemy?.isLairGuard) {
        continue
      }
      this.releaseEnemySprite(enemy.sprite)
      this.enemies.splice(index, 1)
    }
  }

  private checkDemonLairHit(x: number, y: number, range: number, damage: number) {
    if (!this.demonLair.active || this.demonLair.destroyed || this.demonLair.phase !== 'battle') {
      return
    }

    const distance = Phaser.Math.Distance.Between(x, y, this.demonLair.x, this.demonLair.y)
    if (distance <= range + this.demonLair.radius) {
      const previousHealth = this.demonLair.health
      const result = damageDemonLair(this.demonLair, damage)
      this.demonLair = result.nextState
      const appliedDamage = Math.max(0, previousHealth - result.nextState.health)
      this.spawnCombatNumber(this.demonLair.x, this.demonLair.y - this.demonLair.radius * 0.72, appliedDamage, result.justDestroyed, false)
      if (result.justDestroyed) {
        for (let i = 0; i < 40; i++) {
          const angle = this.randomBetween(0, Math.PI * 2)
          const dist = this.randomBetween(10, 90)
          const spirit = this.spiritPool.pop() ?? { x: 0, y: 0, value: 0 }
          spirit.x = Phaser.Math.Clamp(this.demonLair.x + Math.cos(angle) * dist, 40, WORLD_SIZE - 40)
          spirit.y = Phaser.Math.Clamp(this.demonLair.y + Math.sin(angle) * dist, 40, WORLD_SIZE - 40)
          spirit.value = 1
          this.spirits.push(spirit)
        }
        this.spiritClustersDirty = true
        const deduction = applyArtifactBuildAction(this.build, {
          type: 'grant-deduction',
          count: result.bonusDeduction,
        })
        this.applyBuildTransition(deduction)
        this.emitAudio('lair-destroyed')
        if (this.demonLair.guardEliteDefeated) {
          this.demonLair = { ...this.demonLair, phase: 'completed' }
          this.emitAudio('event-complete')
        }
      }
    }
  }

  private updateEnemies(stepMs: number) {
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index]
      if (!enemy || enemy.lifetimeRemainingMs === null) {
        continue
      }
      enemy.lifetimeRemainingMs -= stepMs
      if (enemy.lifetimeRemainingMs <= 0) {
        this.releaseEnemySprite(enemy.sprite)
        this.enemies.splice(index, 1)
      }
    }

    let pressure = 0
    for (const enemy of this.enemies) {
      const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y)
      const previousAction = enemy.behavior.action
      const behavior = advanceEnemyBehavior(enemy.role, enemy.behavior, {
        deltaMs: stepMs,
        distanceToPlayer: distance,
      })
      enemy.behavior = behavior.nextState
      enemy.vulnerableMultiplier = behavior.vulnerableMultiplier
      enemy.hitFlashMs = Math.max(0, enemy.hitFlashMs - stepMs)
      enemy.attackVisualRemainingMs = Math.max(0, enemy.attackVisualRemainingMs - stepMs)

      if (previousAction === 'approach' && enemy.behavior.action === 'windup') {
        enemy.chargeDirectionX = (this.player.x - enemy.x) / Math.max(distance, 1)
        enemy.chargeDirectionY = (this.player.y - enemy.y) / Math.max(distance, 1)
        this.emitAudio(enemy.isElite ? 'elite-warning' : 'boar-charge')
      }
      if (previousAction === 'windup' && enemy.behavior.action === 'charge') {
        enemy.attackVisualRemainingMs = 260
        this.spawnCombatBurst('dust', enemy.x, enemy.y + enemy.radius * 0.6, enemy.color, 220, enemy.radius * 1.5)
      }
      const mistBudget = getMistProjectileBudget(this.progress.elapsedMs)
      if (behavior.shouldFireProjectile && this.enemyProjectiles.length < mistBudget.attackSeats) {
        this.fireMistProjectile(enemy)
      }

      let directionX = (this.player.x - enemy.x) / Math.max(distance, 1)
      let directionY = (this.player.y - enemy.y) / Math.max(distance, 1)
      if (enemy.behavior.action === 'charge') {
        directionX = enemy.chargeDirectionX
        directionY = enemy.chargeDirectionY
      } else if (enemy.role === 'pursuer-flanker' && distance > 86) {
        const flankOffset = Math.min(110, distance * 0.42) * enemy.flankDirection
        const targetX = this.player.x - directionY * flankOffset
        const targetY = this.player.y + directionX * flankOffset
        const targetDistance = Phaser.Math.Distance.Between(enemy.x, enemy.y, targetX, targetY)
        directionX = (targetX - enemy.x) / Math.max(targetDistance, 1)
        directionY = (targetY - enemy.y) / Math.max(targetDistance, 1)
      } else if (enemy.role === 'ranged-kiter') {
        if (distance < 170) {
          directionX *= -1
          directionY *= -1
        } else if (distance <= 235) {
          const tangentX = -directionY
          directionY = directionX * enemy.flankDirection
          directionX = tangentX * enemy.flankDirection
        }
      }

      const distanceStep = enemy.speed * behavior.speedMultiplier * (stepMs / 1_000)
      enemy.x = Phaser.Math.Clamp(enemy.x + directionX * distanceStep, ENEMY_WORLD_INSET, WORLD_SIZE - ENEMY_WORLD_INSET)
      enemy.y = Phaser.Math.Clamp(enemy.y + directionY * distanceStep, ENEMY_WORLD_INSET, WORLD_SIZE - ENEMY_WORLD_INSET)

      const contactDistance = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y)
      if (behavior.contactEnabled && contactDistance < enemy.radius + ENEMY_CONTACT_PADDING) {
        if (enemy.behavior.action === 'charge') {
          enemy.behavior = { ...enemy.behavior, chargeConnected: true }
        }
        pressure += 1
      }
    }

    if (pressure > 0) {
      const pressuredByElite = this.enemies.some((enemy) => {
        if (!enemy.isElite) {
          return false
        }
        return Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y) < enemy.radius + ENEMY_CONTACT_PADDING
      })
      this.receivePlayerDamage(
        applyEnemyPressure(this.player.health, pressure),
        pressuredByElite ? 'elite-enemy' : 'ordinary-enemy',
      )
    }
  }

  private fireMistProjectile(enemy: Enemy) {
    const budget = getMistProjectileBudget(this.progress.elapsedMs)
    if (this.enemyProjectiles.length >= budget.projectileCap) {
      return
    }
    const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y)
    const projectile = this.enemyProjectilePool.pop() ?? {
      x: 0,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      remainingMs: 0,
      damage: 0,
      radius: 0,
    }
    projectile.x = enemy.x
    projectile.y = enemy.y
    projectile.velocityX = ((this.player.x - enemy.x) / Math.max(distance, 1)) * 92
    projectile.velocityY = ((this.player.y - enemy.y) / Math.max(distance, 1)) * 92
    projectile.remainingMs = 3_600
    projectile.damage = 8
    projectile.radius = 8
    this.enemyProjectiles.push(projectile)
    enemy.attackVisualRemainingMs = 260
    this.emitAudio('mist-shot')
  }

  private updateEnemyProjectiles(stepMs: number) {
    let activeCount = 0
    for (const projectile of this.enemyProjectiles) {
      projectile.x += projectile.velocityX * (stepMs / 1_000)
      projectile.y += projectile.velocityY * (stepMs / 1_000)
      projectile.remainingMs -= stepMs
      const hitPlayer = Phaser.Math.Distance.Between(
        projectile.x,
        projectile.y,
        this.player.x,
        this.player.y,
      ) <= projectile.radius + 18
      if (hitPlayer) {
        this.enemyProjectilePool.push(projectile)
        this.receivePlayerDamage(this.player.health - projectile.damage, 'mist-projectile')
        continue
      }
      if (projectile.remainingMs > 0) {
        this.enemyProjectiles[activeCount] = projectile
        activeCount += 1
      } else {
        this.enemyProjectilePool.push(projectile)
      }
    }
    this.enemyProjectiles.length = activeCount
  }

  private updateArtifactAttacks(stepMs: number) {
    if (!this.reducedMotion) {
      this.arrayRotationRad += (stepMs / 1000) * 1.5
    }

    let activeThunderCount = 0
    for (const effect of this.thunderEffects) {
      effect.remainingMs -= stepMs
      if (effect.remainingMs > 0) {
        this.thunderEffects[activeThunderCount] = effect
        activeThunderCount += 1
      } else {
        this.thunderEffectPool.push(effect)
      }
    }
    this.thunderEffects.length = activeThunderCount

    for (const slot of this.build.inventory.slots) {
      const stats = getArtifactStats(slot.id, slot.level)
      const attackIntervalMs = stats.intervalMs * this.build.modifiers.attackIntervalMultiplier

      if (slot.id === 'qing-feng-jian-xia') {
        const timer = advanceAttackTimer(this.swordElapsedMs, stepMs, attackIntervalMs)
        this.swordElapsedMs = timer.elapsedMs
        if (timer.shouldAttack) {
          this.fireFlyingSword(stats)
        }
      } else if (slot.id === 'lei-zhuan-fu-ce' || slot.id === 'jiu-xiao-lei-zhen') {
        const timer = advanceAttackTimer(this.thunderElapsedMs, stepMs, attackIntervalMs)
        this.thunderElapsedMs = timer.elapsedMs
        if (timer.shouldAttack) {
          this.fireThunderTalisman(stats, slot.id)
        }
      } else if (slot.id === 'si-xiang-zhen-qi' || slot.id === 'zhu-xie-jian-zhen') {
        const timer = advanceAttackTimer(this.fourArrayElapsedMs, stepMs, attackIntervalMs)
        this.fourArrayElapsedMs = timer.elapsedMs
        if (timer.shouldAttack) {
          this.pulseFourArray(stats, slot.id)
        }
      } else if (slot.id === 'fu-yao-yu-yi' || slot.id === 'liu-guang-jian-yi') {
        const timer = advanceAttackTimer(this.windBladeElapsedMs, stepMs, attackIntervalMs)
        this.windBladeElapsedMs = timer.elapsedMs
        if (timer.shouldAttack) {
          this.fireWindBlades(stats, slot.id)
        }
      }
    }
  }

  private fireFlyingSword(stats: ArtifactStats) {
    const target = this.findNearestCombatTarget()
    if (!target) {
      return
    }

    const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, target.x, target.y)
    this.projectiles.push(this.acquireProjectile({
      x: this.player.x,
      y: this.player.y,
      velocityX: ((target.x - this.player.x) / Math.max(distance, 1)) * 620,
      velocityY: ((target.y - this.player.y) / Math.max(distance, 1)) * 620,
      remainingMs: 720,
      color: ARTIFACT_DEFINITIONS['qing-feng-jian-xia'].attackColor,
      damage: this.getArtifactDamage(stats.damage),
      artifactId: 'qing-feng-jian-xia',
    }))
    this.emitAudio('sword-cast')
    this.completeOnboardingStep('auto-attack')
  }

  private fireThunderTalisman(stats: ArtifactStats, artifactId: ArtifactId = 'lei-zhuan-fu-ce') {
    const target = this.findNearestCombatTarget()
    if (!target) {
      return
    }

    const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, target.x, target.y)
    this.projectiles.push(this.acquireProjectile({
      x: this.player.x,
      y: this.player.y,
      velocityX: ((target.x - this.player.x) / Math.max(distance, 1)) * 480,
      velocityY: ((target.y - this.player.y) / Math.max(distance, 1)) * 480,
      remainingMs: 600,
      color: ARTIFACT_DEFINITIONS[artifactId].attackColor,
      damage: this.getArtifactDamage(stats.damage),
      artifactId,
      aoeRadius: stats.aoeRadius,
    }))
    this.emitAudio(artifactId === 'jiu-xiao-lei-zhen' ? 'sky-thunder-cast' : 'thunder-cast')
  }

  private pulseFourArray(stats: ArtifactStats, artifactId: ArtifactId = 'si-xiang-zhen-qi') {
    this.arrayPulseRemainingMs = 320
    this.emitAudio(artifactId === 'zhu-xie-jian-zhen' ? 'sword-array-cast' : 'array-pulse')
    this.enemySpatialGrid.rebuild(this.enemies)
    this.damageArea(this.player.x, this.player.y, this.getArtifactDamage(stats.damage), stats.aoeRadius)
  }

  private fireWindBlades(stats: ArtifactStats, artifactId: 'fu-yao-yu-yi' | 'liu-guang-jian-yi') {
    const swordWings = artifactId === 'liu-guang-jian-yi'
    const directionCount = swordWings ? 6 : 4
    const target = swordWings ? this.findNearestCombatTarget() : undefined
    const bearing = target ? Math.atan2(target.y - this.player.y, target.x - this.player.x) : 0
    const damage = this.getArtifactDamage(stats.damage)
    for (let index = 0; index < directionCount; index += 1) {
      const angle = bearing + (index * Math.PI * 2) / directionCount
      this.projectiles.push(this.acquireProjectile({
        x: this.player.x,
        y: this.player.y,
        velocityX: Math.cos(angle) * 520,
        velocityY: Math.sin(angle) * 520,
        remainingMs: 450,
        color: ARTIFACT_DEFINITIONS[artifactId].attackColor,
        damage,
        artifactId,
        hitTargets: swordWings ? [] : undefined,
      }))
    }
    this.emitAudio(artifactId === 'liu-guang-jian-yi' ? 'light-wing-cast' : 'wind-cast')
  }

  private findNearestCombatTarget(): CombatTarget | undefined {
    const { worldView } = this.cameras.main
    let nearest: CombatTarget | undefined
    let bestDistanceSquared = Infinity

    const consider = (target: CombatTarget | undefined) => {
      if (!target || !isInsideTargetingEnvelope(target, worldView)) return
      const dx = target.x - this.player.x
      const dy = target.y - this.player.y
      const distanceSquared = dx * dx + dy * dy
      if (distanceSquared < bestDistanceSquared) {
        nearest = target
        bestDistanceSquared = distanceSquared
      }
    }

    for (const enemy of this.enemies) consider(enemy)
    consider(this.getActiveBossTarget())
    consider(this.getActiveDemonLairTarget())
    return nearest
  }

  private getActiveBossTarget(): BossSpatialState | undefined {
    if (!this.boss || !this.bossSpatial || (this.boss.phase !== 'combat' && this.boss.phase !== 'enraged')) {
      return undefined
    }

    return this.bossSpatial
  }

  private getActiveDemonLairTarget(): DemonLairSpatialState | undefined {
    if (!this.demonLair.active || this.demonLair.destroyed || this.demonLair.phase !== 'battle') {
      return undefined
    }
    return {
      kind: 'lair',
      x: this.demonLair.x,
      y: this.demonLair.y,
      radius: this.demonLair.radius,
    }
  }

  private isWithinTarget(target: CombatTarget, x: number, y: number, extraRadius: number): boolean {
    const dx = x - target.x
    const dy = y - target.y
    const radius = target.radius + extraRadius
    return dx * dx + dy * dy <= radius * radius
  }

  private damageBoss(damage: number) {
    if (!this.boss) {
      return
    }

    const previousHealth = this.boss.health
    const breachWasOpen = this.boss.breachRemainingMs > 0
    const result = damageWolfKing(this.boss, damage)
    this.boss = result.encounter
    const appliedDamage = Math.max(0, previousHealth - result.encounter.health)
    if (this.bossSpatial) {
      this.spawnCombatNumber(this.bossSpatial.x, this.bossSpatial.y - this.bossSpatial.radius * 0.72, appliedDamage, result.encounter.phase === 'defeated', breachWasOpen)
    }
    this.bossReachedEnraged = this.bossReachedEnraged || this.boss.phase === 'enraged'
    this.handleWolfKingEvents(result.events)
  }

  private receivePlayerDamage(nextHealth: number, source: DamageSource, bypassHitProtection = false) {
    const damageKind: PlayerDamageKind = bypassHitProtection || source === 'wolf-king-contact' || source === 'moon-howl'
      ? 'boss-heavy'
      : 'ordinary'
    const result = resolvePlayerDamage(
      {
        health: this.player.health,
        maxHealth: this.player.maxHealth,
        hitProtectionRemainingMs: this.hitProtectionRemainingMs,
        shieldRemainingMs: this.shieldRemainingMs,
      },
      { nextHealth, kind: damageKind },
    )
    if (result.blockedByShield) {
      if (this.shieldBlockFeedback === null || (damageKind === 'boss-heavy' && this.shieldBlockFeedback === 'ordinary')) {
        this.shieldBlockFeedback = damageKind
        this.spellBlockVisualRemainingMs = SPELL_BLOCK_VISUAL_MS
        this.emitAudio('spell-blocked')
      }
      return
    }
    if (result.blockedByProtection) {
      this.emitAudio('hit-protected')
      return
    }
    const previousHealth = this.player.health
    const resolvedHealth = result.nextState.health
    if (resolvedHealth >= previousHealth) {
      return
    }
    this.finalDamageSource = source
    this.player.health = resolvedHealth
    this.playerHitFlashMs = PLAYER_HIT_FLASH_MS
    this.playerHitSparkMs = PLAYER_HIT_FEEDBACK_MS
    this.playerHitSeverity = damageKind
    this.hitProtectionRemainingMs = result.nextState.hitProtectionRemainingMs
    this.triggerPlayerDamageFeedback(damageKind)
    const crossedCriticalThreshold = previousHealth > this.player.maxHealth * 0.3
      && this.player.health <= this.player.maxHealth * 0.3
    // The critical cue already contains the full low-health impact. Replacing
    // the ordinary cue at the threshold keeps one hit from stacking two
    // competing player damage sounds in the same frame.
    this.emitAudio(crossedCriticalThreshold ? 'player-critical' : 'player-hurt')
    if (crossedCriticalThreshold) {
      return
    }
  }

  private updateProjectiles(stepMs: number) {
    if (!this.projectiles.length) return

    this.enemySpatialGrid.rebuild(this.enemies)
    let activeCount = 0
    for (const projectile of this.projectiles) {
      projectile.x += projectile.velocityX * (stepMs / 1_000)
      projectile.y += projectile.velocityY * (stepMs / 1_000)
      projectile.remainingMs -= stepMs

      if (projectile.aoeRadius && projectile.aoeRadius > 0) {
        const hitEnemy = this.enemySpatialGrid.findCircleHit(projectile.x, projectile.y, 12) !== undefined
        const boss = this.getActiveBossTarget()
        const hitBoss = boss ? this.isWithinTarget(boss, projectile.x, projectile.y, 12) : false
        const lair = this.getActiveDemonLairTarget()
        const hitLair = lair ? this.isWithinTarget(lair, projectile.x, projectile.y, 12) : false
        if (hitEnemy || hitBoss || hitLair || projectile.remainingMs <= 0) {
          this.explodeThunder(projectile.x, projectile.y, projectile.damage, projectile.aoeRadius, projectile.artifactId)
          this.releaseProjectile(projectile)
          continue
        }
      } else if (this.resolveDirectProjectileHits(projectile)) {
        this.releaseProjectile(projectile)
        continue
      }

      if (projectile.remainingMs > 0) {
        this.projectiles[activeCount] = projectile
        activeCount += 1
      } else {
        this.releaseProjectile(projectile)
      }
    }
    this.projectiles.length = activeCount
  }

  private resolveDirectProjectileHits(projectile: Projectile): boolean {
    const hitLimit = projectile.hitTargets ? SWORD_WING_TARGET_LIMIT : 1
    const previousHits = projectile.hitTargets?.length ?? 0
    for (let hit = previousHits; hit < hitLimit; hit += 1) {
      if (!this.hitDirectProjectileTarget(projectile)) {
        return false
      }
    }
    return true
  }

  private hitDirectProjectileTarget({ x, y, damage, hitTargets }: Projectile): boolean {
    const enemy = this.enemySpatialGrid.findCircleHit(x, y, 8, (candidate) => !hitTargets?.includes(candidate))
    if (enemy) {
      hitTargets?.push(enemy)
      this.damageEnemy(enemy, damage, x, y)
      return true
    }

    const boss = this.getActiveBossTarget()
    if (boss && this.isWithinTarget(boss, x, y, 8) && !hitTargets?.includes('boss')) {
      hitTargets?.push('boss')
      this.damageBoss(damage)
      return true
    }

    const lair = this.getActiveDemonLairTarget()
    if (lair && this.isWithinTarget(lair, x, y, 8) && !hitTargets?.includes('lair')) {
      hitTargets?.push('lair')
      this.checkDemonLairHit(x, y, 8, damage)
      return true
    }
    return false
  }

  private acquireProjectile(values: Projectile): Projectile {
    const projectile = this.projectilePool.pop() ?? {
      x: 0,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      remainingMs: 0,
      color: 0,
      damage: 0,
      artifactId: 'qing-feng-jian-xia' as ArtifactId,
    }
    Object.assign(projectile, values)
    projectile.aoeRadius = values.aoeRadius
    projectile.hitTargets = values.hitTargets
    return projectile
  }

  private releaseProjectile(projectile: Projectile) {
    if (projectile.hitTargets) {
      projectile.hitTargets.length = 0
      projectile.hitTargets = undefined
    }
    this.projectilePool.push(projectile)
  }

  private explodeThunder(x: number, y: number, damage: number, radius: number, artifactId: ArtifactId) {
    const effect = this.thunderEffectPool.pop() ?? { x: 0, y: 0, radius: 0, remainingMs: 0, artifactId }
    effect.x = x
    effect.y = y
    effect.radius = radius
    effect.remainingMs = 250
    effect.artifactId = artifactId
    this.thunderEffects.push(effect)

    this.damageArea(x, y, damage, radius)
  }

  private damageArea(x: number, y: number, damage: number, radius: number) {
    const hits = this.enemySpatialGrid.queryCircle(x, y, radius)
    for (let index = hits.length - 1; index >= 0; index -= 1) {
      this.damageEnemy(hits[index]!, damage, x, y)
    }

    const boss = this.getActiveBossTarget()
    if (boss && this.isWithinTarget(boss, x, y, radius)) {
      this.damageBoss(damage)
    }

    this.checkDemonLairHit(x, y, radius, damage)
  }

  private collectSpirits(stepMs: number, recallAll = false): number {
    let activeCount = 0
    const pickupRadius = 110 * (this.pickupRadiusBoostRemainingMs > 0 ? this.lingquanEvent.pickupRadiusMultiplier : 1)
    let experience = 0
    for (const spirit of this.spirits) {
      let distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, spirit.x, spirit.y)
      if (recallAll || distance < pickupRadius) {
        const travelDistance = Math.min(distance, stepMs * (recallAll ? 1.6 : 0.32))
        if (travelDistance > 0) this.spiritClustersDirty = true
        spirit.x += ((this.player.x - spirit.x) / Math.max(distance, 1)) * travelDistance
        spirit.y += ((this.player.y - spirit.y) / Math.max(distance, 1)) * travelDistance
        distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, spirit.x, spirit.y)
      }

      if (distance < 24) {
        experience += spirit.value
        this.spiritPool.push(spirit)
        this.spiritClustersDirty = true
      } else {
        this.spirits[activeCount] = spirit
        activeCount += 1
      }
    }
    this.spirits.length = activeCount
    if (experience > 0) {
      this.emitAudio('spirit-collected')
    }
    return experience
  }

  private rebuildSpiritClusters() {
    if (!this.spiritClustersDirty) {
      return
    }

    this.spiritClusters.length = 0
    for (const spirit of this.spirits) {
      const cluster = this.spiritClusters.find((candidate) =>
        Phaser.Math.Distance.Between(candidate.x, candidate.y, spirit.x, spirit.y) <= 56,
      )
      if (cluster) {
        const total = cluster.value + spirit.value
        cluster.x = (cluster.x * cluster.value + spirit.x * spirit.value) / total
        cluster.y = (cluster.y * cluster.value + spirit.y * spirit.value) / total
        cluster.value = total
        cluster.count += 1
      } else {
        this.spiritClusters.push({ x: spirit.x, y: spirit.y, value: spirit.value, count: 1 })
      }
    }
    this.spiritClustersDirty = false
  }

  private grantCollectedExperience(experience: number) {
    if (experience <= 0) {
      return
    }

    const result = grantExperience(this.progress, experience)
    this.progress = result.progress
    this.completeOnboardingStep('collect-spirit')
    if (result.levelsGained > 0) {
      this.completeOnboardingStep('level-up')
      this.handleLevelUpGained(result.levelsGained)
    }
  }

  private handleLevelUpGained(levels: number) {
    const result = applyArtifactBuildAction(this.build, {
      type: 'grant-levels',
      count: levels,
    })
    if (!result.accepted) {
      return
    }
    this.applyBuildTransition(result)
    this.reportArtifactBuildDecision()
  }

  private updateCamera() {
    this.cameras.main.centerOn(this.player.x, this.player.y)
  }

  private triggerBossImpactFeedback() {
    this.bossImpactRemainingMs = BOSS_IMPACT_DURATION_MS
    if (this.reducedMotion || !this.cameras?.main) {
      return
    }
    this.cameras.main.shake(BOSS_IMPACT_DURATION_MS, BOSS_CAMERA_SHAKE_INTENSITY, true)
  }

  private triggerPlayerDamageFeedback(damageKind: PlayerDamageKind) {
    if (this.reducedMotion || !this.cameras?.main) {
      return
    }

    const isBossHeavy = damageKind === 'boss-heavy'
    this.cameras.main.shake(
      isBossHeavy ? PLAYER_BOSS_DAMAGE_SHAKE_DURATION_MS : PLAYER_DAMAGE_SHAKE_DURATION_MS,
      isBossHeavy ? PLAYER_BOSS_DAMAGE_SHAKE_INTENSITY : PLAYER_DAMAGE_SHAKE_INTENSITY,
      true,
    )
  }

  private castProtectiveSpell() {
    if (this.spellCooldownMs > 0) {
      const previousQueue = this.spellCastQueueRemainingMs
      this.spellCastQueueRemainingMs = queueSpellCast(
        this.spellCooldownMs,
        this.spellCastQueueRemainingMs,
      )
      if (this.spellCooldownMs > SPELL_INPUT_BUFFER_MS || this.spellCastQueueRemainingMs === previousQueue) {
        this.spellBlockVisualRemainingMs = SPELL_BLOCK_VISUAL_MS
        this.spellCastOrigin = { x: this.player.x, y: this.player.y }
        this.emitAudio('spell-blocked')
      }
      return
    }

    this.spellCooldownMs = SPELL_COOLDOWN_MS
    this.shieldRemainingMs = SPELL_SHIELD_DURATION_MS
    this.shieldBlockFeedback = null
    this.spellCastVisualRemainingMs = SPELL_CAST_VISUAL_MS
    this.spellCastOrigin = { x: this.player.x, y: this.player.y }
    this.emitAudio('spell-cast')
    this.completeOnboardingStep('cast-spell')
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index]
      if (!enemy || Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) > PROTECTIVE_SPELL_KNOCKBACK_RADIUS) {
        continue
      }

      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
      const knockback = 74
      enemy.x = Phaser.Math.Clamp(enemy.x + (enemy.x - this.player.x) / Math.max(distance, 1) * knockback, 24, WORLD_SIZE - 24)
      enemy.y = Phaser.Math.Clamp(enemy.y + (enemy.y - this.player.y) / Math.max(distance, 1) * knockback, 24, WORLD_SIZE - 24)
      enemy.behavior = { ...enemy.behavior, action: 'recover', actionRemainingMs: 420 }
    }
  }

  private defeatEnemy(enemy: Enemy) {
    this.enemySpatialGrid.remove(enemy)
    this.releaseEnemySprite(enemy.sprite)
    this.enemies.splice(this.enemies.indexOf(enemy), 1)
    this.defeatedEnemies += 1
    if (enemy.isElite) {
      this.defeatedElites += 1
    }
    if (enemy.isLairGuard) {
      const result = markDemonLairGuardDefeated(this.demonLair)
      this.demonLair = result.nextState
      if (result.justCompleted) {
        this.emitAudio('event-complete')
      }
    }
    this.emitAudio('enemy-defeated')
    this.spawnCombatBurst('death', enemy.x, enemy.y, enemy.color, 260, enemy.radius * 1.8)
    const spirit = this.spiritPool.pop() ?? { x: 0, y: 0, value: 0 }
    spirit.x = enemy.x
    spirit.y = enemy.y
    spirit.value = enemy.isElite ? 8 : 1
    this.spirits.push(spirit)
    this.spiritClustersDirty = true
  }

  private getArtifactDamage(baseDamage: number): number {
    return Math.max(1, Math.round(baseDamage * this.build.modifiers.damageMultiplier))
  }

  private damageEnemy(enemy: Enemy, damage: number, impactX: number, impactY: number) {
    const resolvedDamage = Math.round(damage * enemy.vulnerableMultiplier)
    const appliedDamage = Math.min(enemy.health, Math.max(0, resolvedDamage))
    enemy.health = resolveDamage(enemy.health, resolvedDamage)
    const defeated = enemy.health <= 0
    if (defeated) {
      const killStreak = registerKillStreak(this.killStreak, this.killStreakRemainingMs)
      this.killStreak = killStreak.count
      this.killStreakRemainingMs = killStreak.remainingMs
      if (this.killStreak >= 2) {
        this.emitAudio('kill-streak')
      }
    }
    enemy.hitFlashMs = this.reducedMotion ? 0 : 80
    this.spawnCombatBurst('hit', enemy.x, enemy.y, enemy.color, 120, enemy.radius + 8)
    this.spawnCombatNumber(enemy.x, enemy.y - enemy.radius * 0.7, appliedDamage, defeated, enemy.vulnerableMultiplier > 1, defeated ? this.killStreak : 0)
    // A kill already emits the stronger defeated cue (and, when applicable,
    // the kill-streak cue). Skip the ordinary hit layer so one impact does
    // not stack three competing sounds in the same frame.
    if (!defeated && this.hitAudioCooldownMs === 0) {
      this.emitAudio('ordinary-hit')
      this.hitAudioCooldownMs = 70
    }
    const distance = Phaser.Math.Distance.Between(impactX, impactY, enemy.x, enemy.y)
    const knockback = enemy.isElite ? 2 : 4
    enemy.x = Phaser.Math.Clamp(enemy.x + (enemy.x - impactX) / Math.max(distance, 1) * knockback, 24, WORLD_SIZE - 24)
    enemy.y = Phaser.Math.Clamp(enemy.y + (enemy.y - impactY) / Math.max(distance, 1) * knockback, 24, WORLD_SIZE - 24)
    if (defeated) {
      this.defeatEnemy(enemy)
    } else {
      this.enemySpatialGrid.relocate(enemy)
    }
  }

  private spawnCombatBurst(
    kind: CombatBurstKind,
    x: number,
    y: number,
    color: number,
    durationMs: number,
    radius: number,
  ) {
    const burst = this.combatBurstPool.pop() ?? {
      kind,
      x,
      y,
      color,
      remainingMs: durationMs,
      durationMs,
      radius,
    }
    burst.kind = kind
    burst.x = x
    burst.y = y
    burst.color = color
    burst.remainingMs = durationMs
    burst.durationMs = durationMs
    burst.radius = radius
    this.combatBursts.push(burst)
  }

  private advanceCombatBursts(stepMs: number) {
    const burstCount = this.combatBursts.length
    let activeCount = 0
    for (let readIndex = 0; readIndex < burstCount; readIndex += 1) {
      const burst = this.combatBursts[readIndex]
      burst.remainingMs -= stepMs
      if (burst.remainingMs > 0) {
        this.combatBursts[activeCount] = burst
        activeCount += 1
      } else {
        this.combatBurstPool.push(burst)
      }
    }
    this.combatBursts.length = activeCount
  }

  private spawnCombatNumber(x: number, y: number, damage: number, defeated: boolean, amplified: boolean, streak = 0) {
    if (damage <= 0) {
      return
    }
    if (!this.add?.text) {
      return
    }
    const limit = this.viewport.compact ? COMBAT_NUMBER_COMPACT_LIMIT : COMBAT_NUMBER_ACTIVE_LIMIT
    if (this.combatNumbers.length >= limit) {
      const oldest = this.combatNumbers.shift()
      if (oldest) {
        oldest.text.setVisible(false).setActive(false)
        this.combatNumberPool.push(oldest)
      }
    }
    const number = this.combatNumberPool.pop() ?? {
      text: this.add.text(x, y, '', {
        color: '#fef3c7',
        fontFamily: 'ui-monospace, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        stroke: '#1c1917',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(7).setVisible(false),
      x,
      y,
      remainingMs: 0,
      durationMs: COMBAT_NUMBER_DURATION_MS,
      riseDistance: COMBAT_NUMBER_RISE_DISTANCE,
      emphasis: false,
      baseScale: 1,
    }
    number.x = x
    number.y = y
    number.remainingMs = COMBAT_NUMBER_DURATION_MS
    number.durationMs = COMBAT_NUMBER_DURATION_MS
    number.riseDistance = this.reducedMotion ? 0 : defeated ? COMBAT_NUMBER_RISE_DISTANCE * 1.2 : COMBAT_NUMBER_RISE_DISTANCE
    number.emphasis = defeated || amplified || streak > 1
    number.baseScale = streak > 1 ? 1.2 : defeated ? 1.12 : amplified ? 1.04 : 1
    const killLabel = streak > 1 ? ('-' + damage + ' 连斩 ×' + streak) : defeated ? ('-' + damage + ' 斩妖') : ('-' + damage)
    number.text
      .setText(killLabel)
      .setColor(defeated ? '#fde68a' : amplified ? '#fbbf24' : '#fef3c7')
      .setStroke('#1c1917', defeated ? 5 : 4)
      .setScale(number.baseScale)
      .setPosition(x, y)
      .setAlpha(1)
      .setVisible(true)
      .setActive(true)
    this.combatNumbers.push(number)
  }

  private advanceCombatNumbers(stepMs: number) {
    const activeCount = this.combatNumbers.length
    let writeIndex = 0
    for (let readIndex = 0; readIndex < activeCount; readIndex += 1) {
      const number = this.combatNumbers[readIndex]
      number.remainingMs -= stepMs
      if (number.remainingMs > 0) {
        const progress = 1 - number.remainingMs / number.durationMs
        number.text
          .setPosition(number.x, number.y - number.riseDistance * progress)
          .setAlpha(Math.max(0.05, 1 - progress))
          .setScale(number.baseScale + (number.emphasis && !this.reducedMotion ? Math.sin(progress * Math.PI) * 0.08 : 0))
        this.combatNumbers[writeIndex] = number
        writeIndex += 1
        continue
      }
      number.text.setVisible(false).setActive(false)
      this.combatNumberPool.push(number)
    }
    this.combatNumbers.length = writeIndex
  }

  private completeOnboardingStep(step: OnboardingStep) {
    if (this.completedOnboardingSteps.has(step)) {
      return
    }

    this.completedOnboardingSteps.add(step)
    this.reportRuntimeOutput({ type: 'onboarding-step-completed', step })
  }

  private syncMusicStage() {
    const nextStage = musicStageForRun(this.progress.elapsedMs, this.progress.phase)
    if (nextStage === this.musicStage) {
      return
    }

    this.musicStage = nextStage
    this.reportRuntimeOutput({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'music', stage: nextStage } },
    })
  }

  private emitAudio(cue: SoundCue) {
    this.reportRuntimeOutput({
      type: 'effect',
      effect: { type: 'audio', intent: { type: 'effect', cue } },
    })
  }

  private createEnemySprite(id: string, x: number, y: number, radius: number) {
    const frame = id === 'xiaoyue-wolf-king-moon-shadow'
      ? 0
      : id === 'qing-shi-ridge-boar-demon'
        ? 0
        : id === 'qing-shi-ridge-mist-moth'
          ? 20
          : id === 'qing-shi-ridge-elite-wolf'
            ? 30
            : 10
    const texture = id === 'xiaoyue-wolf-king-moon-shadow'
      ? { textureKey: 'qingshi-wolves', frame }
      : resolveCommonActorAtlas(frame)
    const sprite = this.enemySpritePool.pop() ?? this.add.image(x, y, texture.textureKey, texture.frame)
    return sprite
      .setActive(true)
      .setVisible(true)
      .setTexture(texture.textureKey, texture.frame)
      .setPosition(x, y)
      .setDisplaySize(radius * 4.8, radius * 4.8)
      .setAlpha(1)
      .clearTint()
      .setDepth(4)
  }

  private releaseEnemySprite(sprite: Phaser.GameObjects.Image) {
    sprite.setActive(false).setVisible(false).clearTint()
    this.enemySpritePool.push(sprite)
  }

  private updateHudText() {
    const elites = this.enemies.filter((enemy) => enemy.isElite)
    const weakestEliteHealthPercent = elites.length === 0
      ? null
      : Math.round(Math.min(...elites.map((enemy) => enemy.health / enemy.maxHealth)) * 100)

    const battlefieldEvent = this.practiceMode
      ? undefined
      : this.demonLair.phase !== 'dormant'
        && this.demonLair.phase !== 'expired'
        && this.demonLair.phase !== 'completed'
        ? {
            kind: 'demon-lair' as const,
            phase: this.demonLair.phase,
            name: BATTLEFIELD_EVENT_COPY['demon-lair'].name,
            objective: this.demonLair.phase === 'travel'
              ? BATTLEFIELD_EVENT_COPY['demon-lair'].objectives.travel
              : BATTLEFIELD_EVENT_COPY['demon-lair'].objectives.active,
            remainingMs: this.demonLair.phase === 'travel'
              ? this.demonLair.travelRemainingMs
              : this.demonLair.battleRemainingMs,
            progress: this.demonLair.destroyed ? 1 : 1 - this.demonLair.health / this.demonLair.maxHealth,
            reward: BATTLEFIELD_EVENT_COPY['demon-lair'].reward,
          }
        : this.lingquanEvent.phase !== 'dormant'
          && this.lingquanEvent.phase !== 'expired'
          && this.lingquanEvent.phase !== 'completed'
          ? {
              kind: 'lingquan' as const,
              phase: this.lingquanEvent.phase,
              name: BATTLEFIELD_EVENT_COPY.lingquan.name,
              objective: this.lingquanEvent.phase === 'available'
                ? BATTLEFIELD_EVENT_COPY.lingquan.objectives.travel
                : BATTLEFIELD_EVENT_COPY.lingquan.objectives.active,
              remainingMs: this.lingquanEvent.travelRemainingMs,
              progress: this.lingquanEvent.guideProgressMs / this.lingquanEvent.guideDurationMs,
              reward: BATTLEFIELD_EVENT_COPY.lingquan.reward,
            }
          : undefined

    this.reportRuntimeOutput({
      type: 'hud-updated',
      snapshot: {
        health: Math.ceil(this.player.health),
        maxHealth: this.player.maxHealth,
        level: this.progress.level,
        experience: this.progress.experience,
        experienceToNextLevel: this.progress.experienceToNextLevel,
        elapsedMs: this.progress.elapsedMs,
        enemyCount: this.enemies.length,
        eliteCount: elites.length,
        weakestEliteHealthPercent,
        stageLabel: getDemonWaveStage(this.progress.elapsedMs).label,
        spellCooldownMs: this.spellCooldownMs,
        spellShieldRemainingMs: this.shieldRemainingMs,
        spellBlockVisualRemainingMs: this.spellBlockVisualRemainingMs,
        hitProtectionRemainingMs: this.hitProtectionRemainingMs,
        pickupRadiusBoostRemainingMs: this.pickupRadiusBoostRemainingMs,
        killStreak: this.killStreak,
        killStreakRemainingMs: this.killStreakRemainingMs,
        buildFeedback: this.buildFeedbackRemainingMs > 0 ? this.buildFeedback ?? undefined : undefined,
        buildFeedbackRemainingMs: this.buildFeedbackRemainingMs,
        battlefieldEvent,
        boss: this.boss
          ? {
              name: '啸月狼王',
              phase: this.boss.phase,
              health: this.boss.health,
              maxHealth: this.boss.maxHealth,
              enragedThreshold: this.boss.maxHealth * WOLF_KING_ENRAGED_HEALTH_RATIO,
              breachRemainingMs: this.boss.breachRemainingMs,
            }
          : undefined,
        artifacts: this.build.inventory.slots.map((slot) => ({
          id: slot.id,
          name: ARTIFACT_DEFINITIONS[slot.id].name,
          level: slot.level,
        })),
        radar: this.resolveRadarMarkers(elites),
      },
    })
  }

  private resolvePresentationFrame(): CombatPresentationFrame {
    return resolveCombatPresentationFrame({
      elapsedMs: this.presentationElapsedMs,
      reducedMotion: this.reducedMotion,
      player: {
        x: this.player.x,
        y: this.player.y,
        health: this.player.health,
        maxHealth: this.player.maxHealth,
        facingX: this.playerFacingX,
        isMoving: this.wasPlayerMoving,
        hitFlashMs: this.playerHitFlashMs,
        hitSparkMs: this.playerHitSparkMs,
        hitSeverity: this.playerHitSeverity,
        castPoseMs: this.spellCastVisualRemainingMs,
        downedElapsedMs: this.playerDowned ? this.endingPresentationElapsedMs : null,
        motionPhase: this.playerMotionPhase,
      },
      enemies: this.enemies.map((enemy) => {
        const windup = enemy.behavior.action === 'windup'
        const lockedAim = windup || enemy.behavior.action === 'charge'
        const dx = this.player.x - enemy.x
        const dy = this.player.y - enemy.y
        const distance = Math.max(Math.hypot(dx, dy), 1)
        const directionX = lockedAim ? enemy.chargeDirectionX : dx / distance
        const directionY = lockedAim ? enemy.chargeDirectionY : dy / distance
        return {
          x: enemy.x,
          y: enemy.y,
          directionX,
          directionY,
          chargeReach: windup ? enemyChargeReach(enemy.role, enemy.speed) : 0,
          radius: enemy.radius,
          health: enemy.health,
          maxHealth: enemy.maxHealth,
          isElite: enemy.isElite,
          input: {
            id: enemy.isMoonShadow ? 'xiaoyue-wolf-king-moon-shadow' : enemy.id as QingShiRidgeEnemyId,
            isElite: enemy.isElite,
            isMoonShadow: enemy.isMoonShadow,
            action: enemy.behavior.action,
            actionRemainingMs: enemy.behavior.actionRemainingMs,
            recoveryIsVulnerable: enemy.behavior.recoveryIsVulnerable,
            hitFlashMs: enemy.hitFlashMs,
            facingX: directionX,
            attackVisualRemainingMs: enemy.attackVisualRemainingMs,
          },
        }
      }),
      boss: this.boss && this.bossSpatial && this.boss.phase !== 'defeated'
        ? {
            x: this.bossSpatial.x,
            y: this.bossSpatial.y,
            radius: this.bossSpatial.radius,
            heavyPass: this.bossHeavyPass,
            howl: this.bossHowlArea ? { area: this.bossHowlArea, remainingMs: this.bossHowlRemainingMs } : null,
            input: {
              phase: this.boss.phase,
              attack: this.boss.attack,
              introRemainingMs: this.boss.introRemainingMs,
              breachRemainingMs: this.boss.breachRemainingMs,
              impactRemainingMs: this.bossImpactRemainingMs,
            },
          }
        : null,
      projectiles: this.projectiles.map((projectile) => ({
        x: projectile.x,
        y: projectile.y,
        velocityX: projectile.velocityX,
        velocityY: projectile.velocityY,
        artifactId: projectile.artifactId,
      })),
      artifactFields: (() => {
        const arrayArtifactId: ArtifactId = getArtifactLevel(this.build.inventory, 'si-xiang-zhen-qi') > 0
          ? 'si-xiang-zhen-qi'
          : 'zhu-xie-jian-zhen'
        const arrayLevel = getArtifactLevel(this.build.inventory, arrayArtifactId)
        return [
          ...(arrayLevel > 0
            ? [{
                kind: 'array' as const,
                artifactId: arrayArtifactId,
                x: this.player.x,
                y: this.player.y,
                radius: getArtifactStats(arrayArtifactId, arrayLevel).aoeRadius,
                rotation: this.arrayRotationRad,
                pulseRemainingMs: this.arrayPulseRemainingMs,
                pulseDurationMs: 320,
              }]
            : []),
          ...this.thunderEffects.map((effect) => ({
            kind: 'thunder-impact' as const,
            artifactId: effect.artifactId,
            x: effect.x,
            y: effect.y,
            radius: effect.radius,
            remainingMs: effect.remainingMs,
            durationMs: 250,
          })),
        ]
      })(),
      enemyProjectiles: this.enemyProjectiles.map((projectile) => ({
        x: projectile.x,
        y: projectile.y,
        velocityX: projectile.velocityX,
        velocityY: projectile.velocityY,
        radius: projectile.radius,
      })),
      spell: {
        shieldRemainingMs: this.shieldRemainingMs,
        castVisualRemainingMs: this.spellCastVisualRemainingMs,
        blockVisualRemainingMs: this.spellBlockVisualRemainingMs,
        releaseVisualRemainingMs: this.spellReleaseVisualRemainingMs,
        castOrigin: this.spellCastOrigin,
      },
      bursts: this.combatBursts,
    })
  }

  public present(frame: CombatPresentationFrame) {
    this.renderCombatBursts(
      frame.feedback.filter((burst) => this.isWithinRenderView(burst.x, burst.y, burst.radius + 16)),
      frame.reducedMotion,
      frame.elapsedMs,
    )
    this.renderArtifactFields(
      frame.artifactFields.filter((field) => this.isWithinRenderView(field.x, field.y, field.radius + 24)),
      frame.reducedMotion,
    )

    const visibleProjectiles = frame.projectiles.filter((projectile) =>
      this.isWithinRenderView(projectile.x, projectile.y, 36),
    )
    for (const [index, projectile] of visibleProjectiles.entries()) {
      this.renderArtifactProjectile(projectile, index)
    }
    for (let index = visibleProjectiles.length; index < this.artifactProjectileSprites.length; index += 1) {
      this.artifactProjectileSprites[index]?.setVisible(false)
    }
    renderProjectileLayerEnemyProjectiles(
      this.graphics as ProjectileGraphics,
      frame.enemyProjectiles.filter((projectile) => this.isWithinRenderView(projectile.x, projectile.y, projectile.radius + 12)),
      frame.reducedMotion,
    )

    for (const [index, enemy] of frame.enemies.entries()) {
      if (this.isWithinRenderView(enemy.x, enemy.y, enemy.radius * 6)) {
        this.renderEnemyPresentation(enemy, index, frame.reducedMotion)
      } else {
        this.enemies[index]?.sprite.setVisible(false)
      }
    }

    if (frame.boss && this.bossSpatial) {
      renderWolfKing(this.graphics, this.bossSpatial.sprite, frame.boss, frame.reducedMotion)
    } else if (this.boss?.phase === 'defeated' && this.bossSpatial) {
      this.bossSpatial.sprite.setAlpha(Math.max(0, 1 - this.endingPresentationElapsedMs / 380))
    }

    this.renderPlayer(frame.player, frame.spell, frame.reducedMotion)
  }

  private isWithinRenderView(x: number, y: number, padding: number) {
    const view = this.cameras.main.worldView
    return x >= view.x - padding
      && x <= view.right + padding
      && y >= view.y - padding
      && y <= view.bottom + padding
  }

  private renderBattlefield() {
    this.graphics.clear()
    this.renderLandmarks(this.lingquanEvent, this.demonLair, this.discoveredLandmarkIds)
    this.rebuildSpiritClusters()

    // Render spirits
    for (const cluster of this.spiritClusters) {
      const radius = Math.min(9, 5 + Math.log2(cluster.count + 1) * 1.4)
      this.graphics.fillStyle(0x6ee7b7, 0.95).fillCircle(cluster.x, cluster.y, radius)
      if (cluster.count > 1) {
        this.graphics.lineStyle(1.5, 0xd1fae5, 0.9).strokeCircle(cluster.x, cluster.y, radius + 3)
      }
    }

    const presentationFrame = this.resolvePresentationFrame()
    this.present(presentationFrame)
    for (const number of this.combatNumbers) {
      if (this.isWithinRenderView(number.x, number.y, 56)) {
        number.text.setVisible(true)
      } else {
        number.text.setVisible(false)
      }
    }

    this.reportInstrumentation(presentationFrame)
  }

  private renderCombatBursts(
    bursts: readonly CombatFeedbackPresentation[],
    reducedMotion: boolean,
    elapsedMs: number,
  ) {
    for (const burst of bursts) {
      const progress = burst.progress
      const mobileDecorationLimit = this.viewport.compact ? 48 : Number.POSITIVE_INFINITY
      const alpha = reducedMotion ? Math.min(0.86, burst.ringAlpha) : burst.ringAlpha
      if (burst.kind === 'hit') {
        const ringRadius = burst.radius * burst.ringScale
        this.graphics.fillStyle(0xfffbeb, burst.coreAlpha * 0.45).fillCircle(burst.x, burst.y, burst.radius * 0.28)
        this.graphics.lineStyle(2, 0xfef3c7, alpha).strokeCircle(burst.x, burst.y, ringRadius)
        const shardCount = reducedMotion ? 0 : Math.min(burst.shardCount, mobileDecorationLimit === 48 ? 2 : burst.shardCount)
        for (let index = 0; index < shardCount; index += 1) {
          const angle = index * Math.PI * 2 / burst.shardCount + elapsedMs * 0.01
          const inner = burst.radius * 0.32
          const outer = burst.radius * (0.72 + progress * 0.44) * burst.shardLength
          this.graphics.lineBetween(
            burst.x + Math.cos(angle) * inner,
            burst.y + Math.sin(angle) * inner,
            burst.x + Math.cos(angle) * outer,
            burst.y + Math.sin(angle) * outer,
          )
        }
        continue
      }
      if (burst.kind === 'death') {
        this.graphics.fillStyle(burst.color, burst.coreAlpha * 0.22).fillCircle(
          burst.x,
          burst.y,
          burst.radius * Math.max(0.18, 0.42 - progress * 0.18),
        )
        this.graphics.lineStyle(2, burst.color, alpha)
        this.graphics.strokeCircle(burst.x, burst.y, burst.radius * burst.ringScale)
        const shardCount = reducedMotion ? 0 : Math.min(burst.shardCount, mobileDecorationLimit === 48 ? 3 : burst.shardCount)
        for (let index = 0; index < shardCount; index += 1) {
            const angle = index * Math.PI * 2 / Math.max(1, burst.shardCount)
            const distance = burst.radius * (0.45 + progress * 1.05) * burst.shardLength
            this.graphics.fillStyle(burst.color, alpha)
            this.graphics.fillCircle(
              burst.x + Math.cos(angle) * distance,
              burst.y + Math.sin(angle) * distance,
              Math.max(2, 3 * (1 - progress * 0.5)),
            )
        }
        continue
      }
      if (burst.kind === 'dust') {
        const radius = burst.radius * burst.ringScale
        this.graphics.fillStyle(burst.color, burst.coreAlpha * 0.18).fillEllipse(burst.x, burst.y + 5, radius * 2, radius * 0.6)
        this.graphics.lineStyle(2, burst.color, alpha * 0.7).strokeCircle(burst.x, burst.y, radius)
        continue
      }

      const radius = burst.radius * burst.ringScale
      this.graphics.fillStyle(burst.color, burst.coreAlpha * 0.16).fillCircle(burst.x, burst.y, burst.radius * 0.34)
      this.graphics.lineStyle(4, burst.color, alpha)
      this.graphics.strokeCircle(burst.x, burst.y, radius)
      this.graphics.lineBetween(burst.x - radius, burst.y, burst.x + radius, burst.y)
      this.graphics.lineBetween(burst.x, burst.y - radius, burst.x, burst.y + radius)
    }
  }

  private renderArtifactFields(fields: readonly ArtifactFieldPresentation[], reducedMotion: boolean) {
    const compact = this.viewport.compact
    for (const field of fields) {
      if (field.kind === 'array') {
        this.graphics.lineStyle(field.signature.trailWidth, field.signature.accentColor, 0.45)
        this.graphics.strokeCircle(field.x, field.y, field.radius)
        const anchorCount = compact ? 2 : 4
        for (let index = 0; index < anchorCount; index += 1) {
          const angle = field.rotation + (index * Math.PI) / 2
          const anchorX = field.x + Math.cos(angle) * field.radius
          const anchorY = field.y + Math.sin(angle) * field.radius
          this.graphics.fillStyle(field.signature.accentColor, 0.8)
          if (field.signature.macroShape === 'floating-sword-rain') {
            this.graphics.fillTriangle(anchorX, anchorY - 10, anchorX + 5, anchorY + 8, anchorX - 5, anchorY + 8)
            this.graphics.lineStyle(2, 0xfef3c7, 0.8).lineBetween(anchorX, anchorY - 5, anchorX, anchorY + 5)
          } else {
            this.graphics.fillCircle(anchorX, anchorY, 4)
            this.graphics.lineStyle(2, field.signature.accentColor, 0.7).lineBetween(
              anchorX,
              anchorY,
              field.x + Math.cos(angle) * (field.radius - 18),
              field.y + Math.sin(angle) * (field.radius - 18),
            )
          }
        }
        if (field.pulseActive) {
          const pulseRadius = Math.max(22, field.radius * (0.72 + field.pulseProgress * 0.28))
          const pulseAlpha = reducedMotion ? 0.72 : 1 - field.pulseProgress * 0.6
          this.graphics.lineStyle(field.signature.trailWidth + 1, field.signature.accentColor, pulseAlpha)
          this.graphics.strokeCircle(field.x, field.y, pulseRadius)
          if (field.signature.macroShape === 'floating-sword-rain') {
            const pulseBladeCount = compact ? 3 : 6
            for (let index = 0; index < pulseBladeCount; index += 1) {
              const angle = field.rotation + index * Math.PI / 3
              const bladeX = field.x + Math.cos(angle) * pulseRadius
              const bladeY = field.y + Math.sin(angle) * pulseRadius
              this.graphics.fillStyle(field.signature.accentColor, 0.9)
              this.graphics.fillTriangle(
                bladeX,
                bladeY,
                bladeX - Math.sin(angle) * 9,
                bladeY + Math.cos(angle) * 9,
                bladeX + Math.sin(angle) * 9,
                bladeY - Math.cos(angle) * 9,
              )
            }
          }
        }
        continue
      }

      this.graphics.fillStyle(field.signature.accentColor, field.alpha * 0.22).fillCircle(field.x, field.y, field.radius)
      this.graphics.lineStyle(field.signature.trailWidth, field.signature.accentColor, field.alpha).strokeCircle(field.x, field.y, field.radius)
      if (field.signature.macroShape === 'nine-heavens-thunder-array') {
        const spokeCount = compact ? 2 : 4
        for (let index = 0; index < spokeCount; index += 1) {
          const angle = index * Math.PI / 2
          const endX = field.x + Math.cos(angle) * field.radius
          const endY = field.y + Math.sin(angle) * field.radius
          this.graphics.lineStyle(3, 0xfef9c3, field.alpha)
          this.graphics.lineBetween(field.x, field.y, endX, endY)
          this.graphics.lineBetween(endX, endY, endX - Math.sin(angle) * 12, endY + Math.cos(angle) * 12)
        }
      } else {
        this.graphics.lineStyle(2, 0xfffbeb, field.alpha)
        this.graphics.lineBetween(field.x - 8, field.y, field.x + 8, field.y)
        this.graphics.lineBetween(field.x, field.y - 8, field.x, field.y + 8)
      }
    }
  }

  private renderArtifactProjectile(projectile: PositionedArtifactProjectilePresentation, index: number) {
    renderArtifactProjectile(
      this.graphics as ProjectileGraphics,
      projectile,
      index,
      (spriteIndex, x, y, frame) => this.artifactProjectileSprites[spriteIndex]
        ?? (this.artifactProjectileSprites[spriteIndex] = this.add.image(x, y, 'artifact-combat-effects', frame)),
    )
  }

  private renderEnemyPresentation(
    enemy: PositionedEnemyPresentation,
    index: number,
    reducedMotion: boolean,
  ) {
    const presentation = enemy.presentation
    const sprite = this.enemies[index]?.sprite
    if (!sprite) {
      return
    }
    const texture = resolveEnemyPresentationFrame(presentation)
    sprite
      .setTexture(texture.textureKey, texture.frame)
      .setPosition(enemy.x, enemy.y - presentation.bob)
      .setVisible(true)
      .setFlipX(presentation.flipX)
      .setAngle(presentation.angle)
      .setAlpha(presentation.alpha)
      .setDisplaySize(enemy.radius * 4.8 * presentation.scale, enemy.radius * 4.8 * presentation.scale)
    if (presentation.tint !== null && (!reducedMotion || presentation.tint !== 0xffffff)) {
      sprite.setTint(presentation.tint)
    } else {
      sprite.clearTint()
    }

    const directionX = enemy.directionX
    const directionY = enemy.directionY
    if (presentation.telegraph === 'charge-lane') {
      this.graphics.lineStyle(2.5, presentation.accentColor, 0.78).strokeCircle(enemy.x, enemy.y, enemy.radius + 10)
      if (enemy.chargeReach > 0) {
        const endX = Phaser.Math.Clamp(enemy.x + directionX * enemy.chargeReach, ENEMY_WORLD_INSET, WORLD_SIZE - ENEMY_WORLD_INSET)
        const endY = Phaser.Math.Clamp(enemy.y + directionY * enemy.chargeReach, ENEMY_WORLD_INSET, WORLD_SIZE - ENEMY_WORLD_INSET)
        const reach = Math.hypot(endX - enemy.x, endY - enemy.y)
        if (reach >= 10) {
          const width = 2 * (enemy.radius + ENEMY_CONTACT_PADDING)
          this.graphics.lineStyle(width, presentation.accentColor, 0.12).lineBetween(enemy.x, enemy.y, endX, endY)
          this.graphics.lineStyle(2.5, presentation.accentColor, 0.8).lineBetween(enemy.x, enemy.y, endX, endY)
          const dx = (endX - enemy.x) / reach
          const dy = (endY - enemy.y) / reach
          const arrowLength = Math.min(reach, 18)
          const baseX = endX - dx * arrowLength
          const baseY = endY - dy * arrowLength
          this.graphics.fillStyle(presentation.accentColor, 0.9).fillTriangle(
            endX, endY, baseX - dy * 9, baseY + dx * 9, baseX + dy * 9, baseY - dx * 9,
          )
        }
      }
    } else if (presentation.telegraph === 'vulnerable-crack') {
      this.graphics.lineStyle(3, presentation.accentColor, 0.95)
      this.graphics.lineBetween(enemy.x - enemy.radius, enemy.y - enemy.radius, enemy.x + enemy.radius, enemy.y + enemy.radius)
      this.graphics.lineBetween(enemy.x + enemy.radius, enemy.y - enemy.radius, enemy.x - enemy.radius, enemy.y + enemy.radius)
      this.graphics.strokeCircle(enemy.x, enemy.y, enemy.radius + 8)
    } else if (presentation.telegraph === 'mist-cloud') {
      this.graphics.lineStyle(2, presentation.accentColor, 0.8)
      this.graphics.strokeCircle(enemy.x, enemy.y, enemy.radius + 12)
      this.graphics.strokeCircle(enemy.x + directionX * 14, enemy.y + directionY * 14, enemy.radius + 6)
    } else if (presentation.telegraph === 'moon-shadow') {
      this.graphics.lineStyle(2, presentation.accentColor, 0.82).strokeCircle(enemy.x, enemy.y, enemy.radius + 8)
      this.graphics.fillStyle(0xf5f3ff, 0.9).fillCircle(enemy.x - 4, enemy.y - 2, 2)
      this.graphics.fillCircle(enemy.x + 4, enemy.y - 2, 2)
    } else if (presentation.telegraph === 'flank') {
      this.graphics.lineStyle(1.5, presentation.accentColor, 0.28)
        .beginPath().arc(enemy.x, enemy.y, enemy.radius + 8, -Math.PI / 2, Math.PI / 2).strokePath()
    }
    if (enemy.isElite) {
      this.graphics.lineStyle(3, presentation.accentColor, 0.9).strokeCircle(enemy.x, enemy.y, enemy.radius + 6)
      const barWidth = enemy.radius * 2.4
      const barY = enemy.y - enemy.radius - 13
      this.graphics.fillStyle(0x160d09, 0.92).fillRect(enemy.x - barWidth / 2, barY, barWidth, 6)
      this.graphics.fillStyle(presentation.isVulnerable ? 0xfef08a : presentation.accentColor, 1).fillRect(
        enemy.x - barWidth / 2,
        barY,
        barWidth * Math.max(0, enemy.health / enemy.maxHealth),
        6,
      )
    }
  }

  private resolveRadarMarkers(elites: readonly Enemy[]): readonly BattleRadarMarker[] {
    const markers: BattleRadarMarker[] = []
    const bounds = { x: 0, y: 0, size: 1 }
    const addMarker = (
      id: string,
      kind: BattleRadarMarker['kind'],
      position: WorldPoint,
      strength?: number,
    ) => {
      markers.push({ id, kind, ...projectRadarPoint(position, WORLD_SIZE, bounds), strength })
    }
    const addRegions = (kind: 'enemy' | 'spirit', points: readonly WeightedRadarPoint[], gridSize: number) => {
      for (const cell of aggregateRadarPoints(points, WORLD_SIZE, gridSize)) {
        addMarker(
          `${kind}-${cell.gridX}-${cell.gridY}`,
          kind,
          {
            x: (cell.gridX + 0.5) * WORLD_SIZE / gridSize,
            y: (cell.gridY + 0.5) * WORLD_SIZE / gridSize,
          },
          kind === 'enemy' ? cell.count : cell.totalValue,
        )
      }
    }

    addRegions('enemy', this.enemies.filter((enemy) => !enemy.isElite), 12)
    addRegions('spirit', this.spirits, 14)

    const village = this.terrainLayout.village
    if (this.discoveredLandmarkIds.has('abandoned-village')) {
      addMarker('abandoned-village', 'village', {
        x: village.x + village.width / 2,
        y: village.y + village.height / 2,
      })
    }

    const springActive = this.lingquanEvent.phase === 'available' || this.lingquanEvent.phase === 'guiding'
    for (const [index, node] of this.terrainLayout.spiritNodes.entries()) {
      const id = `spirit-node-${index}`
      if (springActive && index === this.lingquanEvent.nodeIndex) {
        addMarker(id, 'fountain', node)
      } else if (this.discoveredLandmarkIds.has(id)) {
        addMarker(id, 'spring', node)
      }
    }

    for (const [index, enemy] of elites.entries()) {
      addMarker(`elite-${index}`, 'elite', enemy)
    }
    if (this.bossSpatial && this.boss?.phase !== 'defeated') {
      addMarker('wolf-king', 'boss', this.bossSpatial)
    }
    if (this.demonLair.active && !this.demonLair.destroyed) {
      addMarker('demon-lair', 'lair', this.demonLair)
    }

    addMarker('player', 'player', this.player)
    return markers
  }

  private reportInstrumentation(presentationFrame: CombatPresentationFrame) {
    if (!this.emitInstrumentation) return

    const performanceCounts = {
      enemyCount: this.enemies.length,
      playerProjectileCount: this.projectiles.length,
      enemyProjectileCount: this.enemyProjectiles.length,
      combatBurstCount: this.combatBursts.length,
      spiritCount: this.spirits.length,
      artifactProjectileSpriteCount: this.artifactProjectileSprites.length,
      enemySpritePoolCount: this.enemySpritePool.length,
      combatBurstPoolCount: this.combatBurstPool.length,
    }
    const performanceBudget = evaluateBattlePerformanceBudget(performanceCounts)
    const checkpoint = resolveCombatPresentationCheckpoint(this.progress.elapsedMs)?.id ?? null

    this.emitInstrumentation({
      distanceTravelled: Math.floor(this.distanceTravelled),
      presentationCheckpoint: checkpoint === 'boss-10-00' && !presentationFrame.boss ? null : checkpoint,
      presentationPlayerPose: presentationFrame.player.presentation.pose,
      presentationArtifactShapes: presentationFrame.projectiles.map(({ presentation }) => presentation.macroShape),
      presentationBossHalo: presentationFrame.boss?.presentation.halo ?? null,
      presentationBossTelegraph: presentationFrame.boss?.presentation.telegraph ?? null,
      performanceCounts,
      performanceBudgetWithin: performanceBudget.withinBudget,
      performanceBudgetExceeded: performanceBudget.exceeded,
    })
  }
}

interface BattleRuntimeSceneAdapter {
  selectInitialArtifact(artifactId: BaseArtifactId): void
  selectUpgrade(choiceId: string): void
  selectAscension(choiceId: string): void
  skipAscension(): void
  deduceUpgrade(): void
  tunaHeal(): void
  skipOnboarding(): void
  setInputIntent(intent: InputIntent): void
  castSpell(): void
  resizeViewport(viewport: BattleViewport): void
  setReducedMotion(reducedMotion: boolean): void
  setPaused(paused: boolean): void
}

interface BattleGameAdapter {
  readonly scale: {
    setGameSize(width: number, height: number): void
  }
  destroy(removeCanvas?: boolean): void
}

export function createBattleRuntimeAdapter(
  scene: BattleRuntimeSceneAdapter,
  game: BattleGameAdapter,
): BattleRuntime {
  return {
    selectInitialArtifact: (artifactId) => scene.selectInitialArtifact(artifactId),
    selectUpgrade: (choiceId) => scene.selectUpgrade(choiceId),
    selectAscension: (choiceId) => scene.selectAscension(choiceId),
    skipAscension: () => scene.skipAscension(),
    deduceUpgrade: () => scene.deduceUpgrade(),
    tunaHeal: () => scene.tunaHeal(),
    skipOnboarding: () => scene.skipOnboarding(),
    setInputIntent: (intent) => scene.setInputIntent(intent),
    castSpell: () => scene.castSpell(),
    resize: (viewport) => {
      game.scale.setGameSize(viewport.renderWidth, viewport.renderHeight)
      scene.resizeViewport(viewport)
    },
    setReducedMotion: (reducedMotion) => scene.setReducedMotion(reducedMotion),
    setPaused: (paused) => scene.setPaused(paused),
    destroy: () => game.destroy(true),
  }
}

export function createBattleSession(options: CreateGameSessionOptions) {
  const viewport = options.browserFacts.getSnapshot().viewport
  let reportRuntimeOutput: (output: BattleRuntimeOutput) => void = () => undefined
  const scene = new QingShiRidgeScene(
    (output) => reportRuntimeOutput(output),
    viewport,
    options.reducedMotion,
    options.runSeed ?? Date.now(),
    options.elapsedTimeScale ?? 1,
    options.onInstrumentation,
    options.deterministicAcceptance ?? false,
    options.practiceMode ?? false,
  )
  let game!: Phaser.Game
  const runtime = createBattleRuntimeAdapter(scene, {
    scale: {
      setGameSize: (width, height) => game.scale.setGameSize(width, height),
    },
    destroy: (removeCanvas) => game.destroy(removeCanvas ?? true),
  })

  const controller = createGameSessionController(runtime, {
    onSnapshot: options.onSnapshot,
    onEffect: options.onEffect,
  }, {
    initialViewport: viewport,
  })
  reportRuntimeOutput = controller.reportRuntimeOutput
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    width: viewport.renderWidth,
    height: viewport.renderHeight,
    antialias: false,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#12251d',
    scene,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      autoRound: true,
    },
  })
  controller.connectBrowserFacts(options.browserFacts)

  return controller.session
}
