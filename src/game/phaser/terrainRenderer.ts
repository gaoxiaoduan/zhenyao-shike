import type { GameObjects, Scene } from 'phaser'
import hamletUrl from '../../assets/game/qingshi-hamlet.png'
import landmarkAtlasUrl from '../../assets/game/qingshi-landmarks.png'
import {
  LINGQUAN_GUIDE_RADIUS_PADDING,
  type DemonLairPhase,
  type DemonLairState,
  type LingquanEventState,
  type LingquanPhase,
  type QingShiRidgeTerrainLayout,
} from '../domain/qingshiEventsAndTerrain'

export interface TerrainGraphics {
  clear(): this
  fillStyle(color: number, alpha?: number): this
  lineStyle(lineWidth: number, color: number, alpha?: number): this
  fillRect(x: number, y: number, width: number, height: number): this
  fillEllipse(x: number, y: number, width: number, height: number): this
  strokeRect(x: number, y: number, width: number, height: number): this
  beginPath(): this
  moveTo(x: number, y: number): this
  lineTo(x: number, y: number): this
  strokePath(): this
}

const HAMLET_TEXTURE = 'qingshi-hamlet'
const LANDMARK_TEXTURE = 'qingshi-landmarks'
export const LANDMARK_ATLAS_CELL_SIZE = 128

/** Frames are grouped by landmark so each event state has a stable silhouette. */
export function resolveLingquanLandmarkFrame(phase: LingquanPhase): number {
  if (phase === 'available' || phase === 'guiding') {
    return 1
  }
  if (phase === 'completed' || phase === 'expired') {
    return 2
  }
  return 0
}

export function resolveDemonLairLandmarkFrame(phase: DemonLairPhase): number | null {
  if (phase === 'travel') {
    return 3
  }
  if (phase === 'battle') {
    return 4
  }
  if (phase === 'destroyed' || phase === 'completed') {
    return 5
  }
  return null
}

export function preloadTerrainArt(scene: Scene) {
  scene.load.image(HAMLET_TEXTURE, hamletUrl)
  scene.load.spritesheet(LANDMARK_TEXTURE, landmarkAtlasUrl, {
    frameWidth: LANDMARK_ATLAS_CELL_SIZE,
    frameHeight: LANDMARK_ATLAS_CELL_SIZE,
  })
}

export function createTerrainLandmarkRenderer(
  scene: Scene,
  graphics: GameObjects.Graphics,
  nodes: QingShiRidgeTerrainLayout['spiritNodes'],
  lair: DemonLairState,
) {
  const wells = nodes.map(({ x, y }, index) => ({
    id: `spirit-node-${index}`,
    body: scene.add.image(x, y - 17, LANDMARK_TEXTURE, 0).setDisplaySize(84, 84).setDepth(3),
    label: scene.add.text(x, y + 20, '灵脉石坛', {
      color: '#dfefe6',
      fontFamily: '"Noto Sans SC", sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      stroke: '#07130d',
      strokeThickness: 4,
    }).setOrigin(0.5, 0).setDepth(5).setVisible(false),
  }))
  const nest = scene.add.image(lair.x, lair.y - 24, LANDMARK_TEXTURE, 3)
    .setDisplaySize(124, 124).setDepth(3).setVisible(false)

  return (
    fountain: LingquanEventState,
    lairState: DemonLairState,
    discovered: ReadonlySet<string>,
  ) => {
    for (const [index, node] of nodes.entries()) {
      const well = wells[index]!
      const frame = resolveLingquanLandmarkFrame(fountain.nodeIndex === index ? fountain.phase : 'dormant')
      if (Number(well.body.frame.name) !== frame) well.body.setFrame(frame)
      const active = frame === 1
      const name = active ? '灵泉涌现 · 引导' : frame === 2 && fountain.phase === 'completed' ? '灵泉已引导' : '灵脉石坛'
      well.label.setText(name).setVisible(active || discovered.has(well.id))
      graphics.fillStyle(0x03100d, 0.44).fillEllipse(node.x, node.y + 10, 60, 29)
      if (!active) continue

      const radius = node.radius + LINGQUAN_GUIDE_RADIUS_PADDING
      graphics.fillStyle(0x43d6bd, 0.09).fillCircle(node.x, node.y, radius)
      graphics.lineStyle(3, 0x0c4c49, 0.92).strokeCircle(node.x, node.y, radius)
      graphics.lineStyle(1.5, 0x86e7d2, 0.82).strokeCircle(node.x, node.y, radius)
      for (let cardinal = 0; cardinal < 4; cardinal += 1) {
        const angle = cardinal * Math.PI / 2
        const x = node.x + Math.cos(angle) * radius
        const y = node.y + Math.sin(angle) * radius
        graphics.fillStyle(0xb8f9df, 0.95).fillRect(x - 2, y - 2, 4, 4)
      }
      if (fountain.guideProgressMs > 0) {
        const startAngle = -Math.PI / 2
        const endAngle = startAngle + Math.PI * 2 * fountain.guideProgressMs / fountain.guideDurationMs
        graphics.lineStyle(4, 0xe4ffe8, 0.95).beginPath()
          .arc(node.x, node.y, radius - 7, startAngle, endAngle).strokePath()
      }
    }

    const frame = resolveDemonLairLandmarkFrame(lairState.phase)
    nest.setVisible(frame !== null)
    if (frame === null) return
    if (Number(nest.frame.name) !== frame) nest.setFrame(frame)

    const { x, y } = lairState
    graphics.fillStyle(0x211318, 0.65).fillEllipse(x, y + 12, 92, 34)
    if (lairState.phase === 'battle') {
      const barY = y - 83
      const health = Math.max(0, lairState.health / lairState.maxHealth)
      graphics.fillStyle(0x201713, 0.98).fillRect(x - 34, barY, 68, 6)
      graphics.fillStyle(0xf98959, 1).fillRect(x - 33, barY + 1, 66 * health, 4)
    }
  }
}

export function createStaticTerrain(scene: Scene, layout: QingShiRidgeTerrainLayout, worldSize: number) {
  const terrain = scene.add.graphics()
  renderQingShiRidgeTerrain(terrain, layout, worldSize)
  const texture = 'qingshi-terrain-overlay'
  terrain.generateTexture(texture, worldSize, worldSize)
  terrain.destroy()
  scene.add.image(0, 0, texture).setOrigin(0).setDepth(-2)
  const { x, y, width, height } = layout.village
  scene.add.image(x + width / 2, y + height / 2, HAMLET_TEXTURE)
    .setDisplaySize(246, 164).setDepth(-1)
}

const RIDGE_TRAIL = [
  [0, 0.91], [0.16, 0.82], [0.31, 0.67], [0.46, 0.55],
  [0.55, 0.47], [0.69, 0.39], [0.84, 0.22], [1, 0.16],
] as const

function renderRidgeTrail(graphics: TerrainGraphics, worldSize: number) {
  const points = RIDGE_TRAIL.map(([x, y]) => ({ x: x * worldSize, y: y * worldSize }))
  const [first, ...bends] = points
  if (!first) return

  for (const [width, color, alpha] of [
    [58, 0x302d21, 0.34],
    [36, 0x746249, 0.22],
    [14, 0x998460, 0.18],
  ] as const) {
    graphics.lineStyle(width, color, alpha).beginPath().moveTo(first.x, first.y)
    for (const point of bends) graphics.lineTo(point.x, point.y)
    graphics.strokePath()
  }

  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]!
    const end = points[index]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const length = Math.hypot(dx, dy)
    for (let distance = 18; distance < length; distance += 26) {
      const cross = Math.sin(distance + index) * 14
      const x = start.x + (dx * distance - dy * cross) / length
      const y = start.y + (dy * distance + dx * cross) / length
      const width = 5 + Math.abs(Math.cos(distance * 0.3)) * 9
      graphics.fillStyle(0x221f17, 0.44).fillEllipse(x, y + 1, width + 3, 5)
      graphics.fillStyle(0x9c8b68, 0.32).fillEllipse(x, y, width, 3.5)
    }
  }
}

export function renderQingShiRidgeTerrain(
  graphics: TerrainGraphics,
  layout: QingShiRidgeTerrainLayout,
  worldSize: number,
) {
  graphics.clear()
  graphics.fillStyle(0x07130d, 0.24).fillRect(0, 0, worldSize, worldSize)
  graphics.lineStyle(2, 0x496454, 0.55).strokeRect(16, 16, worldSize - 32, worldSize - 32)
  renderRidgeTrail(graphics, worldSize)

  const village = layout.village
  graphics.fillStyle(0x342a21, 0.29).fillEllipse(
    village.x + village.width / 2,
    village.y + village.height * 0.62,
    village.width * 0.9,
    village.height * 0.65,
  )

  for (const grove of layout.groves) {
    graphics.fillStyle(0x102f21, 0.24).fillEllipse(grove.x, grove.y, grove.radius * 2, grove.radius * 1.4)
    graphics.fillStyle(0x47704d, 0.18).fillEllipse(grove.x - 12, grove.y - 15, grove.radius * 1.4, grove.radius * 0.84)
  }
}
