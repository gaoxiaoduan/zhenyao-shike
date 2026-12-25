import type { QualityMode } from '../settings/gameSettings'

export const BATTLE_DESIGN_HEIGHT = 720
export const BATTLE_BASE_ASPECT_RATIO = 16 / 9
export const BATTLE_MAX_ASPECT_RATIO = 21 / 9
export const MIN_DESKTOP_WIDTH = 960
export const MIN_DESKTOP_HEIGHT = 540
const MOBILE_MAX_RENDER_WIDTH = 1280
const MOBILE_MAX_RENDER_HEIGHT = 720

export interface BattleViewportInput {
  readonly width: number
  readonly height: number
  readonly desktop: boolean
  readonly compact?: boolean
  readonly quality?: QualityMode
  readonly devicePixelRatio?: number
}

export interface BattleViewport {
  readonly aspectRatio: number
  readonly internalWidth: number
  readonly internalHeight: number
  readonly renderWidth: number
  readonly renderHeight: number
  readonly compact?: boolean
  readonly requiresOrientation: boolean
  readonly requiresLargerWindow: boolean
  readonly hasInformationWings: boolean
}

export function computeBattleViewport(input: BattleViewportInput): BattleViewport {
  const windowAspect = input.height > 0 ? input.width / input.height : BATTLE_BASE_ASPECT_RATIO
  const aspectRatio = Math.min(
    BATTLE_MAX_ASPECT_RATIO,
    Math.max(BATTLE_BASE_ASPECT_RATIO, windowAspect),
  )

  const internalWidth = Math.round(BATTLE_DESIGN_HEIGHT * aspectRatio)
  const resolution = computeRenderScale(input)
  const renderSize = input.desktop
    ? {
        renderWidth: Math.floor(internalWidth * resolution),
        renderHeight: Math.floor(BATTLE_DESIGN_HEIGHT * resolution),
      }
    : computeMobileRenderSize(
        windowAspect > aspectRatio ? input.height * aspectRatio : input.width,
        windowAspect < aspectRatio ? input.width / aspectRatio : input.height,
        resolution,
      )

  return {
    aspectRatio,
    internalWidth,
    internalHeight: BATTLE_DESIGN_HEIGHT,
    ...renderSize,
    compact: Boolean(input.compact || !input.desktop),
    requiresOrientation: !input.desktop && input.height > input.width,
    requiresLargerWindow:
      input.desktop
      && !input.compact
      && (input.width < MIN_DESKTOP_WIDTH || input.height < MIN_DESKTOP_HEIGHT),
    hasInformationWings: windowAspect > BATTLE_MAX_ASPECT_RATIO,
  }
}

function computeRenderScale(input: BattleViewportInput): number {
  if (input.quality === 'smooth') {
    return 1
  }

  const cap = input.desktop ? 2 : 1.5
  if (input.quality === 'sharp') {
    return cap
  }

  return Math.min(cap, Math.max(1, input.devicePixelRatio ?? 1))
}

function computeMobileRenderSize(stageWidth: number, stageHeight: number, resolution: number) {
  const scale = Math.min(
    resolution,
    MOBILE_MAX_RENDER_WIDTH / stageWidth,
    MOBILE_MAX_RENDER_HEIGHT / stageHeight,
  )
  return {
    renderWidth: Math.max(1, Math.round(stageWidth * scale)),
    renderHeight: Math.max(1, Math.round(stageHeight * scale)),
  }
}
