import {
  devices,
  expect,
  test,
  type BrowserContextOptions,
  type Page,
  type ViewportSize,
} from '@playwright/test'
import jsQR from 'jsqr'
import packageJson from '../../package.json' with { type: 'json' }

function projectContextOptions(
  projectName: string,
  viewport: ViewportSize | null | undefined
): BrowserContextOptions {
  const device = projectName === 'mobile-chrome' ? devices['Pixel 5'] : devices['Desktop Chrome']
  return {
    userAgent: device.userAgent,
    viewport: viewport ?? device.viewport,
    screen: device.screen,
    deviceScaleFactor: device.deviceScaleFactor,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
  }
}

async function decodeInvitationQrCode(page: Page): Promise<string> {
  const pixels = await page.getByRole('img', { name: '加入本房间的二维码' }).evaluate(image => {
    const qrImage = image as HTMLImageElement
    const canvas = document.createElement('canvas')
    canvas.width = qrImage.naturalWidth
    canvas.height = qrImage.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('expected canvas context')
    context.drawImage(qrImage, 0, 0)
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
    return {
      data: Array.from(imageData.data),
      width: imageData.width,
      height: imageData.height,
    }
  })
  const decoded = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)
  if (!decoded) throw new Error('expected invitation QR code to decode')
  return decoded.data
}

test('扫码受邀页突出加入动作，并允许两名玩家确认后开局', async ({ browser }, testInfo) => {
  const options = projectContextOptions(testInfo.project.name, testInfo.project.use.viewport)
  const hostContext = await browser.newContext(options)
  const guestContext = await browser.newContext(options)
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()

  try {
    await host.goto('/flying-chess/online.html')
    await expect(host.getByText(/规则集 party_v3/)).toBeVisible()
    await host.getByTestId('nickname').fill('主持人')
    await host.getByTestId('create-room').click()
    const roomCode = (await host.getByTestId('room-code').textContent())?.trim()
    expect(roomCode).toMatch(/^[A-Z2-9]{6}$/)
    const inviteLink = await host.getByTestId('room-invite-link').inputValue()
    expect(inviteLink).toContain(`room=${roomCode}`)
    expect(inviteLink).toContain('src=room_invite')
    await expect(host.getByTestId('copy-room-invite')).toBeVisible()
    const invitationUrl = new URL(await decodeInvitationQrCode(host))
    expect(invitationUrl.searchParams.get('room')).toBe(roomCode)
    expect(invitationUrl.searchParams.get('src')).toBe('room_invite')
    expect(invitationUrl.searchParams.get('v')).toMatch(
      new RegExp(`^${packageJson.version}(?:-dev)?$`)
    )

    await guest.goto('/flying-chess/online.html')
    await guest.evaluate(() => {
      sessionStorage.setItem(
        'flying-chess-online-session-v1',
        JSON.stringify({ roomCode: 'OLD234', playerId: 'old-player', resumeToken: 'old-token' })
      )
    })
    await guest.goto(invitationUrl.toString())
    await expect(guest.getByRole('heading', { name: '加入受邀房间' })).toBeVisible()
    await expect(guest.getByTestId('invite-room-code')).toHaveText(roomCode ?? '')
    await expect(guest.getByTestId('create-room')).toHaveCount(0)
    await guest.getByTestId('nickname').fill('玩家二')
    await guest.getByTestId('join-room').click()

    await expect(host.getByTestId('room-player')).toHaveCount(2)
    await expect(host.getByRole('heading', { name: '棋盘格子配置' })).toBeVisible()
    await host.getByTestId('board-total-cells').fill('30')
    await host.getByTestId('board-config-panel').getByRole('button', { name: '自动分配' }).click()
    await host.getByTestId('board-config-panel').getByRole('button', { name: '重置默认' }).click()
    await expect(host.getByTestId('board-total-cells')).toHaveValue('40')
    await host.getByTestId('board-total-cells').fill('30')
    await host.getByTestId('board-config-panel').getByRole('button', { name: '自动分配' }).click()
    await guest.getByTestId('confirm-settings').click()
    await expect(host.getByTestId('board-total-cells')).toHaveValue('30')
    await host.getByTestId('save-settings').click()
    await expect(guest.getByTestId('scene-setting-label')).toHaveText('默认升温局')
    await expect(guest.getByTestId('board-setting-label')).toHaveText('标准模式棋盘')
    await expect(guest.getByTestId('board-size-setting')).toHaveText('30 格')
    await expect(guest.getByTestId('turn-duration-setting')).toHaveText('60 秒')
    await expect(guest.getByText('决策限时')).toBeVisible()
    await Promise.all([host, guest].map(page => page.getByTestId('confirm-settings').click()))
    await expect(host.getByTestId('start-online-game')).toBeEnabled()
    await host.getByTestId('start-online-game').click()
    await expect(host.getByTestId('host-role')).toHaveText('你是主持人')
    await expect(guest.getByTestId('host-role')).toHaveCount(0)
    await expect(guest.getByTestId('act-label')).toHaveText('热身阶段')
    const heatMeter = guest.getByRole('region', { name: 'Party 全局热度' })
    await expect(heatMeter).toContainText('0 / 100')
    await expect(heatMeter.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    await expect(guest.getByRole('region', { name: '飞行棋赛道' })).toBeVisible()
    await expect(guest.getByTestId('board-cell-30')).toBeVisible()
    await expect(guest.locator('[data-testid^="board-cell-"]')).toHaveCount(30)
    await expect(guest.locator('[data-kind="punishment"]').first()).toBeVisible()
    await expect(guest.getByTestId('deadline-note')).toContainText(/(59|60) 秒/)
    await expect(guest.getByTestId('deadline-note')).toContainText('本次决策剩余')
    await guest.getByTestId('request-pause').click()
    await expect(host.getByText('1 人请求暂停，等待主持人决定。')).toBeVisible()
    await expect(guest.getByTestId('request-pause')).toBeDisabled()
    await host.getByTestId('pause-game').click()
    await expect(guest.getByText('游戏已暂停，倒计时已冻结。')).toBeVisible()
    await expect(guest.getByTestId('resume-game')).toHaveCount(0)
    await host.getByTestId('resume-game').click()
    await guest.getByTestId('predict-high').click()
    await expect(host.getByTestId('roll-dice')).toBeVisible()
  } finally {
    await hostContext.close()
    await guestContext.close()
  }
})

test('应用内浏览器把加入房间放在建房之前', async ({ browser }, testInfo) => {
  const options = projectContextOptions(testInfo.project.name, testInfo.project.use.viewport)
  options.userAgent =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50'
  const context = await browser.newContext(options)
  const page = await context.newPage()

  try {
    await page.goto('/flying-chess/online.html')
    await expect(page.getByRole('heading', { name: '加入房间', exact: true })).toBeVisible()
    const joinBox = await page.getByTestId('join-room').boundingBox()
    const createBox = await page.getByTestId('create-room').boundingBox()
    expect(joinBox?.y ?? 0).toBeLessThan(createBox?.y ?? 0)
    await expect(page.getByTestId('copy-room-invite')).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('两套浏览器通过房间服务器完成建房、加入、刷新重连、掷骰和移动', async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000)
  const options = projectContextOptions(testInfo.project.name, testInfo.project.use.viewport)
  const hostContext = await browser.newContext(options)
  const guestContext = await browser.newContext(options)
  const host = await hostContext.newPage()
  const playerTwo = await guestContext.newPage()
  const playerThree = await guestContext.newPage()

  try {
    await host.goto('/flying-chess/online.html')
    await host.getByTestId('nickname').fill('主持人')
    await host.getByTestId('create-room').click()
    const roomCode = (await host.getByTestId('room-code').textContent())?.trim()
    expect(roomCode).toMatch(/^[A-Z2-9]{6}$/)

    await playerTwo.goto(`/flying-chess/online.html?room=${roomCode}`)
    await playerTwo.getByTestId('nickname').fill('玩家二')
    await playerTwo.getByTestId('color').selectOption('#4ecdc4')
    await playerTwo.getByTestId('join-room').click()

    await playerThree.goto(`/flying-chess/online.html?room=${roomCode}`)
    await playerThree.getByTestId('nickname').fill('玩家三')
    await playerThree.getByTestId('color').selectOption('#45b7d1')
    await playerThree.getByTestId('join-room').click()

    await expect(host.getByTestId('room-player')).toHaveCount(3)
    await Promise.all(
      [host, playerTwo, playerThree].map(page => page.getByTestId('confirm-settings').click())
    )
    await expect(host.getByTestId('start-online-game')).toBeEnabled()
    await host.getByTestId('start-online-game').click()
    await expect(host.getByTestId('skip-action')).toBeVisible()
    await expect(playerTwo.getByTestId('skip-action')).toBeVisible()
    await expect(playerThree.getByTestId('skip-action')).toHaveCount(0)
    await playerTwo.getByTestId('predict-high').click()
    await expect(host.getByTestId('roll-dice')).toBeVisible()
    await expect(playerThree.getByTestId('skip-action')).toHaveText('请求主持人跳过')
    await playerThree.getByTestId('skip-action').click()
    await expect(host.getByText('1 人请求跳过当前核心操作，等待主持人决定。')).toBeVisible()
    await expect(host.getByTestId('roll-dice')).toBeVisible()

    await host.getByTestId('roll-dice').click()
    await expect(host.getByTestId('dice-value')).toHaveText('6')
    await expect(playerTwo.getByTestId('dice-value')).toHaveText('6')
    await expect(playerThree.getByTestId('dice-value')).toHaveText('6')

    await playerTwo.getByTestId('reaction-keep').click()

    await host.getByTestId('move').click()
    await expect(host.getByTestId('player-position').first()).toHaveText('第 1 格')
    await expect(playerTwo.getByTestId('player-position').first()).toHaveText('第 1 格')
    await expect(playerThree.getByTestId('player-position').first()).toHaveText('第 1 格')
    await expect(playerTwo.getByTestId('roll-dice')).toBeVisible()

    await playerTwo.reload()
    await expect(playerTwo.getByText('房间服务已连接')).toBeVisible()
    await expect(playerTwo.getByTestId('roll-dice')).toBeVisible()
    await expect(playerTwo.getByTestId('player-position')).toHaveCount(3)
  } finally {
    await hostContext.close()
    await guestContext.close()
  }
})

test('主持人断线后明确通知接任玩家，并说明双人局保留离线席位的原因', async ({
  browser,
}, testInfo) => {
  const options = projectContextOptions(testInfo.project.name, testInfo.project.use.viewport)
  const hostContext = await browser.newContext(options)
  const guestContext = await browser.newContext(options)
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()

  try {
    await host.goto('/flying-chess/online.html')
    await host.getByTestId('nickname').fill('主持人')
    await host.getByTestId('create-room').click()
    const roomCode = (await host.getByTestId('room-code').textContent())?.trim()
    expect(roomCode).toMatch(/^[A-Z2-9]{6}$/)

    await guest.goto(`/flying-chess/online.html?room=${roomCode}`)
    await guest.getByTestId('nickname').fill('接任玩家')
    await guest.getByTestId('join-room').click()
    await Promise.all([host, guest].map(page => page.getByTestId('confirm-settings').click()))
    await host.getByTestId('start-online-game').click()
    await expect(guest.getByTestId('host-role')).toHaveCount(0)

    await host.close()
    await expect(guest.getByTestId('host-role')).toHaveText('你是主持人')
    await expect(guest.getByRole('status')).toHaveText('原主持人离线或已转交，你已接任主持人。')
    await expect(guest.getByTestId('offline-retention-status')).toHaveText('双人局需保留两位玩家')
  } finally {
    await hostContext.close()
    await guestContext.close()
  }
})
