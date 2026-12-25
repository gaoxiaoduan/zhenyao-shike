import { devices, expect, test } from '@playwright/test'

test.use({ ...devices['iPhone 13'] })

test('starts the battlefield in portrait and resumes after returning to landscape', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()

  const initialArtifactDialog = page.getByRole('dialog', { name: '选择初始法器' })
  await expect(initialArtifactDialog).toBeVisible()
  await initialArtifactDialog.getByRole('button').first().click()
  await expect(page.getByRole('heading', { name: '请旋转设备' })).toBeVisible()

  await page.setViewportSize({ width: 844, height: 390 })
  await expect(page.getByRole('heading', { name: '横屏已恢复' })).toBeVisible()
  await page.getByRole('button', { name: '继续历练' }).click()
  await expect(page.getByLabel('青石岭战场')).toBeVisible()

  const canvas = page.getByTestId('battlefield-canvas').locator('canvas')
  await expect(canvas).toHaveJSProperty('width', 1266)
  await expect(canvas).toHaveJSProperty('height', 585)

  const radar = page.getByRole('complementary', { name: '战场雷达' })
  await expect(radar.getByRole('heading', { name: '战场雷达' })).toBeVisible()
  await expect(radar.locator('.battle-radar__pin--player')).toBeVisible()
  const radarBox = await radar.boundingBox()
  const toolbarBox = await page.locator('.battlefield__toolbar').boundingBox()
  expect(radarBox).not.toBeNull()
  expect(toolbarBox).not.toBeNull()
  expect(radarBox!.y).toBeGreaterThanOrEqual(toolbarBox!.y + toolbarBox!.height + 4)
})

test('updates the mobile canvas when render quality changes during a run', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/')
  await page.getByRole('button', { name: '开始青石岭历练' }).click()
  await page.getByRole('dialog', { name: '选择初始法器' }).getByRole('button').first().click()
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  await page.getByRole('button', { name: '设置与键位' }).click()

  const canvas = page.getByTestId('battlefield-canvas').locator('canvas')
  const quality = page.getByLabel('渲染清晰度')
  await quality.selectOption('smooth')
  await expect(canvas).toHaveJSProperty('width', 844)
  await expect(canvas).toHaveJSProperty('height', 390)
  await quality.selectOption('sharp')
  await expect(canvas).toHaveJSProperty('width', 1266)
  await expect(canvas).toHaveJSProperty('height', 585)

  await page.getByRole('button', { name: '完成' }).click()
  await page.getByRole('button', { name: '继续历练' }).click()
  await expect(page.getByRole('complementary', { name: '战场雷达' })).toBeVisible()
})
