import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

test('keeps the fixed-seed opening battlefield free of opaque black render blocks', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?e2e-time=30')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()
  await page.locator('.onboarding-guide').getByRole('button', { name: '跳过教学' }).click()

  const battlefield = page.getByTestId('battlefield-canvas')
  await expect.poll(
    async () => {
      await page.keyboard.press('1')
      await page.keyboard.press('Space')
      const checkpoint = await battlefield.getAttribute('data-presentation-checkpoint')
      return checkpoint === 'surge-02-00'
    },
    { timeout: 10_000, intervals: [100] },
  ).toBe(true)
  await expect(battlefield).toHaveAttribute('data-presentation-player-pose', /.+/)
  await expect(battlefield).toHaveAttribute('data-performance-budget-within', 'true')
  await expect(battlefield).toHaveAttribute('data-performance-enemies', /^\d+$/)
  await expect(battlefield).toHaveAttribute('data-performance-projectiles', /^\d+$/)
  await expect(battlefield).toHaveAttribute('data-performance-enemy-projectiles', /^\d+$/)

  const canvas = page.locator('canvas').first()
  const screenshotPath = testInfo.outputPath('surge-02-00.png')
  const screenshot = await page.screenshot({ path: screenshotPath })
  const canvasBox = await canvas.boundingBox()
  const pixels = await page.evaluate(async ({ encoded, box }) => {
    if (!box) {
      return { opaqueBlackRatio: 1 }
    }

    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('无法读取截图像素'))
    })
    const sample = document.createElement('canvas')
    sample.width = image.width
    sample.height = image.height
    const context = sample.getContext('2d')
    if (!context) {
      return { opaqueBlackRatio: 1 }
    }
    context.drawImage(image, 0, 0)
    const x = Math.max(0, Math.floor(box.x + 160))
    const y = Math.max(0, Math.floor(box.y + 72))
    const width = Math.min(image.width - x, Math.floor(box.width - 320))
    const height = Math.min(image.height - y, Math.floor(box.height - 144))
    const data = context.getImageData(x, y, width, height).data
    let opaqueBlackPixels = 0
    let sampledPixels = 0
    for (let index = 0; index < data.length; index += 4) {
      sampledPixels += 1
      if (data[index] < 4 && data[index + 1] < 4 && data[index + 2] < 4 && data[index + 3] > 250) {
        opaqueBlackPixels += 1
      }
    }
    return { opaqueBlackRatio: sampledPixels === 0 ? 1 : opaqueBlackPixels / sampledPixels }
  }, {
    encoded: screenshot.toString('base64'),
    box: canvasBox,
  })

  expect(pixels.opaqueBlackRatio).toBeLessThan(0.01)
})

test('captures the fixed-seed presentation checkpoint states', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  const evidenceRoot = process.env.PRESENTATION_EVIDENCE_DIR
  const evidenceDir = evidenceRoot ? path.resolve(evidenceRoot, testInfo.project.name) : testInfo.outputDir
  mkdirSync(evidenceDir, { recursive: true })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?e2e-time=30')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()
  await page.locator('.onboarding-guide').getByRole('button', { name: '跳过教学' }).click()

  const battlefield = page.getByTestId('battlefield-canvas')
  const checkpoints = [
    ['00-30', 'opening-00-30'],
    ['02-00', 'surge-02-00'],
    ['04-00', 'event-04-00'],
    ['08-30', 'density-08-30'],
    ['boss', 'boss-10-00'],
  ] as const
  const snapshots: Record<string, string> = {}
  for (const [id, checkpoint] of checkpoints) {
    await expect.poll(
      async () => {
        await page.keyboard.press('1')
        await page.keyboard.press('Space')
        return battlefield.getAttribute('data-presentation-checkpoint')
      },
      { timeout: 20_000, intervals: [100] },
    ).toBe(checkpoint)
    snapshots[id] = await page.getByLabel('战斗信息').innerText()
    await expect(battlefield).toHaveAttribute('data-presentation-player-pose', /.+/)
    if (id === 'boss') {
      await expect(battlefield).toHaveAttribute('data-presentation-boss-halo', /.+/)
      await expect(page.getByRole('complementary', { name: '战场事件' })).toHaveCount(0)
    }
    await page.screenshot({ path: path.join(evidenceDir, `qingshi-ridge-${id}.png`) })
  }

  writeFileSync(
    path.join(evidenceDir, 'qingshi-ridge-presentation.json'),
    `${JSON.stringify(snapshots, null, 2)}\n`,
    'utf8',
  )
  expect(snapshots['boss']).toContain('啸月狼王')
})

test('keeps the compact HUD and semantic presentation contract stable at an accelerated checkpoint', async ({ page }) => {
  test.setTimeout(45_000)
  await page.setViewportSize({ width: 800, height: 500 })
  await page.goto('/?e2e-time=30')
  await page.getByRole('button', { name: '开始小窗历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()

  const skipOnboarding = page.getByRole('button', { name: '跳过教学' })
  if (await skipOnboarding.isVisible().catch(() => false)) {
    await skipOnboarding.click()
  }

  const battlefield = page.getByTestId('battlefield-canvas')
  await expect.poll(
    async () => {
      await page.keyboard.press('1')
      await page.keyboard.press('Space')
      return battlefield.getAttribute('data-presentation-checkpoint')
    },
    { timeout: 20_000, intervals: [100] },
  ).toBe('surge-02-00')

  await expect(page.locator('.battle-hud')).toHaveClass(/battle-hud--compact/)
  await expect(page.locator('.battle-hud__compact-meta')).toBeVisible()
  await expect(page.locator('.battle-hud__wing')).toHaveCount(0)
  await expect(battlefield).toHaveAttribute('data-presentation-player-pose', /^(idle|walk|cast|hit|downed)$/)
  await expect(battlefield).toHaveAttribute('data-performance-budget-within', 'true')
  await expect(battlefield).toHaveAttribute('data-performance-bursts', /^\d+$/)
})

test('exposes the battlefield event urgency contract before its deadline', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?e2e-time=30')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()
  const skipOnboarding = page.getByRole('button', { name: '跳过教学' })
  if (await skipOnboarding.isVisible().catch(() => false)) {
    await skipOnboarding.click()
  }

  const battlefield = page.getByTestId('battlefield-canvas')
  await expect.poll(
    async () => {
      await page.keyboard.press('1')
      await page.keyboard.press('Space')
      const phase = await battlefield.getAttribute('data-battlefield-event-phase')
      const remainingMs = Number(await battlefield.getAttribute('data-battlefield-event-remaining-ms'))
      return phase === 'travel' && remainingMs > 0
    },
    { timeout: 15_000, intervals: [100] },
  ).toBe(true)

  await expect.poll(
    async () => Number(await battlefield.getAttribute('data-battlefield-event-remaining-ms')),
    { timeout: 20_000, intervals: [100] },
  ).toBeLessThanOrEqual(10_000)
  const eventRemainingMs = Number(await battlefield.getAttribute('data-battlefield-event-remaining-ms'))
  expect(eventRemainingMs).toBeGreaterThan(0)
  await expect(page.getByRole('complementary', { name: '战场事件' })).toHaveClass(/battle-hud__event--urgent/)
})

test('exposes the wolf king breach window while the fixed-seed boss fight is active', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/?e2e-time=30')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()
  const skipOnboarding = page.getByRole('button', { name: '跳过教学' })
  if (await skipOnboarding.isVisible().catch(() => false)) {
    await skipOnboarding.click()
  }

  const battlefield = page.getByTestId('battlefield-canvas')
  await page.keyboard.down('w')
  await expect.poll(
    async () => {
      await page.keyboard.press('1')
      await page.keyboard.press('Space')
      const bossPhase = await battlefield.getAttribute('data-boss-phase')
      const checkpoint = await battlefield.getAttribute('data-presentation-checkpoint')
      return bossPhase === 'arrival' || checkpoint === 'boss-10-00'
    },
    { timeout: 40_000, intervals: [100] },
  ).toBe(true)

  await expect.poll(
    async () => Number(await battlefield.getAttribute('data-boss-breach-remaining-ms')),
    { timeout: 30_000, intervals: [10] },
  ).toBeGreaterThan(0)
  await page.keyboard.up('w')
  await expect(page.getByLabel('妖王生命，破绽开启')).toBeVisible()
})
