export type GameEndOutcome = 'completed' | 'user_ended' | 'config_import'

export interface GameTelemetry {
  startGame(): void
  /**
   * @param turnCount 结束时已进行的回合数，用于区分「玩不下去」和「才刚开局就退了」。
   */
  finishGame(outcome: GameEndOutcome, turnCount?: number): void
  /**
   * 漏斗事件：与「一局」的生命周期无关，任何时点都能上报。
   * 用作变现实验的分子/分母，失败静默忽略。
   */
  trackEvent(name: TelemetryEventName, data?: TelemetryEventData): void
}

/**
 * 事件名即漏斗。数组顺序就是玩家实际经过的顺序 ——
 * 相邻两项之比就是这一步的转化率，所以新增事件请顺着这个顺序插。
 */
export const TELEMETRY_EVENTS = [
  'intro_view',
  // 应用内浏览器提示：开显现降级环境的占比，复制/忽略两个动作看提示是否被读。
  'embedded_notice',
  'mode_selected',
  'config_opened',
  'pack_loaded',
  'game_started',
  'game_completed',
  // game_ended = 开局但没玩完。它和 game_completed 必须分开计数：
  // 之前只发 completed，导致无法区分「主动放弃」和「webview 挂后台被杀」，
  // 这两种情况的修法完全相反。
  'game_ended',
  'poster_generated',
  'share_clicked',
  // 单人试玩：刻意与 game_started/game_completed 分开，
  // 免得把真实开局的漏斗分子分母搅浑。
  'solo_demo',
  'sponsor_impression',
  'sponsor_click',
] as const

export type TelemetryEventName = (typeof TELEMETRY_EVENTS)[number]

export type TelemetryEventData = Readonly<Record<string, string>>

export interface TelemetryEvent {
  readonly name: TelemetryEventName
  readonly data: TelemetryEventData
}

export interface TelemetryAdapter {
  track(name: TelemetryEventName, data: TelemetryEventData): void | Promise<void>
}

declare global {
  interface Window {
    __GAME_TELEMETRY_TEST_ADAPTER__?: TelemetryAdapter
  }
}

interface GameTelemetryOptions {
  readonly adapter: TelemetryAdapter
  /** 可注入的时钟，仅测试用。 */
  readonly now?: () => number
}

interface UmamiTracker {
  track(name: TelemetryEventName, data: TelemetryEventData): void | Promise<void>
}

export interface UmamiScriptLoadOptions {
  readonly src: string
  readonly attributes: Readonly<Record<string, string>>
  readonly onLoad: () => void
  readonly onError: () => void
}

interface UmamiAdapterOptions {
  readonly websiteId: string
  readonly scriptUrl: string
  readonly domain?: string
  readonly loadScript?: (options: UmamiScriptLoadOptions) => void
  readonly getTracker?: () => UmamiTracker | undefined
}

const MAX_BUFFERED_EVENTS = 20

// 分桶而不是发原始值：既能把「游戏到底多长」变成可判断的分布，
// 又不会因为精度过高而变成行为追踪。
function bucketDuration(elapsedMs: number): string {
  if (elapsedMs < 10 * 60_000) return 'lt_10m'
  if (elapsedMs < 20 * 60_000) return '10_20m'
  if (elapsedMs < 40 * 60_000) return '20_40m'
  return '40m_plus'
}

function bucketTurns(turns: number): string {
  if (turns <= 10) return '1_10'
  if (turns <= 20) return '11_20'
  if (turns <= 40) return '21_40'
  return '41_plus'
}

function loadBrowserScript(options: UmamiScriptLoadOptions): void {
  const script = document.createElement('script')
  script.src = options.src
  script.defer = true
  Object.entries(options.attributes).forEach(([name, value]) => script.setAttribute(name, value))
  script.addEventListener('load', options.onLoad, { once: true })
  script.addEventListener('error', options.onError, { once: true })
  document.head.appendChild(script)
}

export function createUmamiAdapter({
  websiteId,
  scriptUrl,
  domain = 'atang-sp.github.io',
  loadScript = loadBrowserScript,
  getTracker = () => (window as typeof window & { umami?: UmamiTracker }).umami,
}: UmamiAdapterOptions): TelemetryAdapter {
  const queuedEvents: TelemetryEvent[] = []
  let state: 'loading' | 'ready' | 'failed' = 'loading'
  let tracker: UmamiTracker | undefined

  const discardQueue = (): void => {
    queuedEvents.splice(0, queuedEvents.length)
  }

  const dispatch = (event: TelemetryEvent): void => {
    if (!tracker) return
    try {
      const result = tracker.track(event.name, event.data)
      void Promise.resolve(result).catch(() => undefined)
    } catch {
      // Transport failures are intentionally ignored.
    }
  }

  const fail = (): void => {
    if (state !== 'loading') return
    state = 'failed'
    tracker = undefined
    discardQueue()
  }

  try {
    loadScript({
      src: scriptUrl,
      attributes: {
        'data-website-id': websiteId,
        'data-domains': domain,
        'data-do-not-track': 'true',
        'data-exclude-search': 'true',
        'data-exclude-hash': 'true',
        'data-performance': 'false',
      },
      onLoad: () => {
        if (state !== 'loading') return
        try {
          tracker = getTracker()
        } catch {
          fail()
          return
        }
        if (!tracker) {
          fail()
          return
        }
        state = 'ready'
        queuedEvents.splice(0, queuedEvents.length).forEach(dispatch)
      },
      onError: fail,
    })
  } catch {
    fail()
  }

  return {
    track(name: TelemetryEventName, data: TelemetryEventData): void {
      if (state === 'failed') return
      const event = { name, data }
      if (state === 'ready') {
        dispatch(event)
        return
      }
      if (queuedEvents.length < MAX_BUFFERED_EVENTS) {
        queuedEvents.push(event)
      }
    },
  }
}

export class MemoryTelemetryAdapter implements TelemetryAdapter {
  readonly events: TelemetryEvent[] = []

  track(name: TelemetryEventName, data: TelemetryEventData): void {
    this.events.push({ name, data })
  }
}

export function createGameTelemetry({
  adapter,
  now = () => Date.now(),
}: GameTelemetryOptions): GameTelemetry {
  let activeGame = false
  let startedAt = 0

  const track = (name: TelemetryEventName, data: TelemetryEventData = {}): void => {
    try {
      const result = adapter.track(name, data)
      void Promise.resolve(result).catch(() => undefined)
    } catch {
      // Telemetry must never interrupt game play.
    }
  }

  const safely = (action: () => void): void => {
    try {
      action()
    } catch {
      // All telemetry failures are fail-open for the game.
    }
  }

  return {
    startGame(): void {
      safely(() => {
        if (activeGame) return
        activeGame = true
        startedAt = now()
        track('game_started')
      })
    },
    finishGame(outcome: GameEndOutcome, turnCount?: number): void {
      safely(() => {
        if (!activeGame) return
        activeGame = false

        const data: Record<string, string> = {
          duration_bucket: bucketDuration(Math.max(0, now() - startedAt)),
        }
        if (typeof turnCount === 'number' && Number.isFinite(turnCount)) {
          data.turn_count_bucket = bucketTurns(turnCount)
        }

        if (outcome === 'completed') {
          track('game_completed', data)
        } else {
          track('game_ended', { ...data, outcome })
        }
      })
    },
    trackEvent(name: TelemetryEventName, data: TelemetryEventData = {}): void {
      safely(() => {
        // 这三个的时序由 startGame / finishGame 独占，
        // 避免重复计数把漏斗打歪。
        if (name === 'game_started' || name === 'game_completed' || name === 'game_ended') return
        track(name, data)
      })
    },
  }
}

const disabledAdapter: TelemetryAdapter = {
  track: () => undefined,
}

function createDefaultAdapter(): TelemetryAdapter {
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    return window.__GAME_TELEMETRY_TEST_ADAPTER__ ?? disabledAdapter
  }
  if (!import.meta.env.PROD) return disabledAdapter

  const websiteId = import.meta.env.VITE_UMAMI_WEBSITE_ID?.trim()
  const scriptUrl = import.meta.env.VITE_UMAMI_SCRIPT_URL?.trim()
  if (!websiteId || !scriptUrl) return disabledAdapter

  return createUmamiAdapter({ websiteId, scriptUrl })
}

export const gameTelemetry: GameTelemetry = createGameTelemetry({
  adapter: createDefaultAdapter(),
})
