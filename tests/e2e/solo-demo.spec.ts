import { expect, test } from '@playwright/test'

test.setTimeout(120_000)

// 单人样本局是为了让凑不齐人的访客也能走完核心循环，
// 所以这里断言的不是"好看"，而是能一路走到结束且不写本地进度。
test('solo demo walks a lone visitor through roll, punishment and finish', async ({ page }) => {
  test.setTimeout(120_000)

  await page.goto('/flying-chess/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  const progressBefore = await page.evaluate(() => localStorage.getItem('ludo-local-progress'))

  await page.getByTestId('solo-demo-cta').click()
  const demo = page.getByTestId('solo-demo')
  await expect(demo).toBeVisible()

  const playReal = demo.getByTestId('solo-demo-play-real')
  const continueButton = demo.getByTestId('solo-demo-continue')
  const dice = demo.locator('.dice')

  let sawPunishment = false

  // 8 格，每次 1–6 步。最坏情况（一直掷出 1）需要 7 次；给到 12 次余量。
  for (let step = 0; step < 12; step += 1) {
    if (await playReal.isVisible()) break

    if (await continueButton.isVisible()) {
      // 抽到了惩罚 —— 核心循环确实触发了。
      sawPunishment = true
      await continueButton.click()
      await page.waitForTimeout(300)
      continue
    }

    // 骰子带持续的浮动/3D 动画，Playwright 的稳定性等待不会满足。
    await dice.click({ force: true })
    // 骰子落定（1.2s）+ 逐格移动（最多 6 × 240ms）。
    await page.waitForTimeout(2900)
  }

  await expect(playReal).toBeVisible()
  // 8 格里有 3 个惩罚格，正常不可能一次都不踩到。
  expect(sawPunishment).toBe(true)

  // 试玩不能污染本地进度与成就。
  const progressAfter = await page.evaluate(() => localStorage.getItem('ludo-local-progress'))
  expect(progressAfter).toBe(progressBefore)
})
