/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ArtifactId } from '../domain/artifactInventory'
import { WOLF_FRAME_SIZE, wolfKingFrame } from './wolfKingRenderer'
import {
  QING_SHI_RIDGE_PRESENTATION_CHECKPOINTS,
  resolveCombatPresentationCheckpoint,
} from '../domain/combatPresentationAcceptance'
import {
  resolveArtifactVisualSignature,
  resolveBossPresentation,
  resolveEnemyPresentation,
} from '../domain/combatPresentation'

interface PngSize {
  readonly width: number
  readonly height: number
}

function readPngSize(fileName: string): PngSize {
  const bytes = readFileSync(fileURLToPath(new URL('../../assets/game/' + fileName, import.meta.url)))
  if (bytes.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('不是 PNG 文件：' + fileName)
  }
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  }
}

describe('Qing Shi Ridge visual asset contract', () => {
  it('keeps runtime atlas geometry aligned with the frame selectors', () => {
    expect(readPngSize('qingshi-common-actors-left.png')).toEqual({ width: 5_280, height: 264 })
    expect(readPngSize('qingshi-common-actors-right.png')).toEqual({ width: 5_280, height: 264 })
    expect(readPngSize('qingshi-wolves.png')).toEqual({ width: 4 * WOLF_FRAME_SIZE, height: 5 * WOLF_FRAME_SIZE })
    expect(readPngSize('artifact-combat-effects.png')).toEqual({ width: 4_096, height: 128 })
    expect(readPngSize('qingshi-chen-lian.png')).toEqual({ width: 512, height: 384 })
    expect(readPngSize('qingshi-landmarks.png')).toEqual({ width: 384, height: 256 })
    expect(readPngSize('qingshi-ward-seal.png')).toEqual({ width: 16, height: 24 })
  })

  it('reserves the complete implemented combat frame budget', () => {
    const artifactEffects = readPngSize('artifact-combat-effects.png')
    const commonActors = readPngSize('qingshi-common-actors-left.png')
    const heroActors = readPngSize('qingshi-chen-lian.png')
    const landmarks = readPngSize('qingshi-landmarks.png')

    expect(artifactEffects.width / 128).toBe(32)
    expect(commonActors.width / 264).toBe(20)
    expect(heroActors.width / 128).toBe(4)
    expect(heroActors.height / 128).toBe(3)
    expect(landmarks.width / 128).toBe(3)
    expect(landmarks.height / 128).toBe(2)
  })

  it.each(['combat', 'enraged'] as const)('uses distinct %s poses for warnings, attacks and pursuit', (phase) => {
    const row = phase === 'combat' ? 4 : 8
    const input = {
      phase, attack: 'none' as const, introRemainingMs: 0, howlRemainingMs: 0,
      breachRemainingMs: 0, elapsedMs: 0, reducedMotion: false,
    }
    expect(wolfKingFrame(resolveBossPresentation({ ...input, breachRemainingMs: 800 }))).toBe(row)
    expect(wolfKingFrame(resolveBossPresentation({ ...input, howlRemainingMs: 600 }))).toBe(row + 1)
    expect(wolfKingFrame(resolveBossPresentation({ ...input, attack: 'charge-warning', reducedMotion: true }))).toBe(row + 2)
    expect(wolfKingFrame(resolveBossPresentation({ ...input, attack: 'assault' }))).toBe(row + 3)
    for (let step = 0; step < 4; step += 1) {
      expect(wolfKingFrame(resolveBossPresentation({ ...input, elapsedMs: step * 120 }))).toBe(row + 8 + step)
    }
  })

  it('keeps every implemented artifact visually distinct and every checkpoint addressable', () => {
    const artifactIds: ArtifactId[] = [
      'qing-feng-jian-xia',
      'lei-zhuan-fu-ce',
      'si-xiang-zhen-qi',
      'fu-yao-yu-yi',
      'zhu-xie-jian-zhen',
      'liu-guang-jian-yi',
      'jiu-xiao-lei-zhen',
    ]
    const signatures = artifactIds.map(resolveArtifactVisualSignature)

    expect(new Set(signatures.map((signature) => signature.macroShape)).size).toBe(artifactIds.length)
    expect(signatures.slice(4).every((signature) => signature.isHighTier)).toBe(true)
    expect(QING_SHI_RIDGE_PRESENTATION_CHECKPOINTS).toHaveLength(5)
    for (const checkpoint of QING_SHI_RIDGE_PRESENTATION_CHECKPOINTS) {
      expect(resolveCombatPresentationCheckpoint(checkpoint.elapsedMs)?.id).toBe(checkpoint.id)
    }
  })

  it('keeps threat semantics independent from motion intensity', () => {
    const normal = resolveEnemyPresentation({
      id: 'qing-shi-ridge-boar-demon',
      isElite: false,
      isMoonShadow: false,
      action: 'windup',
      actionRemainingMs: 500,
      recoveryIsVulnerable: false,
      hitFlashMs: 0,
      facingX: 1,
      elapsedMs: 240,
      reducedMotion: false,
    })
    const reduced = resolveEnemyPresentation({
      id: 'qing-shi-ridge-boar-demon',
      isElite: false,
      isMoonShadow: false,
      action: 'windup',
      actionRemainingMs: 500,
      recoveryIsVulnerable: false,
      hitFlashMs: 0,
      facingX: 1,
      elapsedMs: 240,
      reducedMotion: true,
    })

    expect(normal.telegraph).toBe('charge-lane')
    expect(reduced.telegraph).toBe('charge-lane')
    expect(reduced.bob).toBe(0)
    expect(reduced.animationStep).toBe(0)
  })
})
