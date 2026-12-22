import { describe, expect, it } from 'vitest'
import {
  createUmamiAdapter,
  MemoryTelemetryAdapter,
  createGameTelemetry,
} from '../services/gameTelemetry'

describe('createGameTelemetry', () => {
  it('emits game_started when startGame is called', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()

    expect(adapter.events).toEqual([{ name: 'game_started', data: {} }])
  })

  it('emits game_completed when finishGame is called with completed outcome', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('completed')

    expect(adapter.events.map(e => e.name)).toEqual(['game_started', 'game_completed'])
  })

  it('records an abandoned game as game_ended with the outcome that caused it', () => {
    const adapter = new MemoryTelemetryAdapter()
    let clock = 0
    const telemetry = createGameTelemetry({ adapter, now: () => clock })

    telemetry.startGame()
    clock = 4 * 60_000
    telemetry.finishGame('user_ended', 4)

    expect(adapter.events.map(e => e.name)).toEqual(['game_started', 'game_ended'])
    expect(adapter.events[1].data).toEqual({
      outcome: 'user_ended',
      duration_bucket: 'lt_10m',
      turn_count_bucket: '1_10',
    })
  })

  it('keeps config_import distinguishable from a completion', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('config_import', 2)

    expect(adapter.events.map(e => e.name)).toEqual(['game_started', 'game_ended'])
    expect(adapter.events[1].data.outcome).toBe('config_import')
  })

  it('tracks external_link_click events with target metadata', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.trackEvent('external_link_click', { target: 'novel' })

    expect(adapter.events).toEqual([{ name: 'external_link_click', data: { target: 'novel' } }])
  })

  it.each([
    [0, 'lt_10m'],
    [599_999, 'lt_10m'],
    [600_000, '10_20m'],
    [1_199_999, '10_20m'],
    [1_200_000, '20_40m'],
    [2_400_000, '40m_plus'],
  ])('buckets a %i ms game as %s without sending the raw duration', (elapsedMs, bucket) => {
    const adapter = new MemoryTelemetryAdapter()
    let clock = 0
    const telemetry = createGameTelemetry({ adapter, now: () => clock })

    telemetry.startGame()
    clock = elapsedMs
    telemetry.finishGame('completed', 5)

    expect(adapter.events[1].data.duration_bucket).toBe(bucket)
    expect(adapter.events[1].data).not.toHaveProperty('duration_ms')
  })

  it.each([
    [0, '1_10'],
    [10, '1_10'],
    [11, '11_20'],
    [20, '11_20'],
    [21, '21_40'],
    [41, '41_plus'],
  ])('buckets %i turns as %s without sending the raw count', (turns, bucket) => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('completed', turns)

    expect(adapter.events[1].data.turn_count_bucket).toBe(bucket)
    expect(adapter.events[1].data).not.toHaveProperty('turn_count')
  })

  it('omits the turn bucket when no turn count is supplied', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('completed')

    expect(adapter.events[1].data).toEqual({ duration_bucket: 'lt_10m' })
  })

  it('ignores duplicate startGame calls while a game is active', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.startGame()
    telemetry.startGame()

    expect(adapter.events.map(e => e.name)).toEqual(['game_started'])
  })

  it('records a resumed session separately from a new start', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.resumeGame({ mode: 'party', player_count_bucket: '3_4' })
    telemetry.finishGame('completed', 12)

    expect(adapter.events.map(e => e.name)).toEqual(['game_resumed', 'game_completed'])
    expect(adapter.events[0].data).toEqual({ mode: 'party', player_count_bucket: '3_4' })
    expect(adapter.events[1].data).toMatchObject({
      resumed: '1',
      turn_count_bucket: '11_20',
    })
  })

  it('records a declined resume as game_abandoned without activating a game', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.abandonResume({ mode: 'classic' })
    telemetry.finishGame('completed')

    expect(adapter.events).toEqual([{ name: 'game_abandoned', data: { mode: 'classic' } }])
  })

  it('does not let resumeGame double-count while a game is already active', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.resumeGame()
    telemetry.abandonResume()

    expect(adapter.events.map(e => e.name)).toEqual(['game_started'])
  })

  it('ignores finishGame when no game is active', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.finishGame('completed')

    expect(adapter.events).toEqual([])
  })

  it('allows a new game after the previous one finished', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('completed')
    telemetry.startGame()
    telemetry.finishGame('completed')

    expect(adapter.events.map(e => e.name)).toEqual([
      'game_started',
      'game_completed',
      'game_started',
      'game_completed',
    ])
  })

  it('allows a new game after a non-completed finish', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('user_ended')
    telemetry.startGame()
    telemetry.finishGame('completed')

    expect(adapter.events.map(e => e.name)).toEqual([
      'game_started',
      'game_ended',
      'game_started',
      'game_completed',
    ])
  })

  it('never sends free-form payloads on lifecycle events', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.startGame()
    telemetry.finishGame('completed', 12)

    // 只有分桶字段，没有时长、回合数、玩家名等原始值。
    expect(Object.keys(adapter.events[1].data).sort()).toEqual([
      'duration_bucket',
      'turn_count_bucket',
    ])
    expect(adapter.events[0].data).toEqual({})
  })

  it('swallows both synchronous throws and asynchronous rejections from the adapter', async () => {
    let callCount = 0
    const telemetry = createGameTelemetry({
      adapter: {
        track: () => {
          callCount += 1
          if (callCount === 1) throw new Error('sync transport failure')
          return Promise.reject(new Error('async transport failure'))
        },
      },
    })

    expect(() => telemetry.startGame()).not.toThrow()
    expect(() => telemetry.finishGame('completed')).not.toThrow()
    await Promise.resolve()

    expect(callCount).toBe(2)
  })
})

describe('createUmamiAdapter', () => {
  it('buffers at most 20 events until the Umami script loads and then flushes in order', () => {
    const tracked: string[] = []
    let completeLoad: () => void = () => undefined
    const adapter = createUmamiAdapter({
      websiteId: '123e4567-e89b-12d3-a456-426614174000',
      scriptUrl: 'https://cloud.umami.is/script.js',
      loadScript: options => {
        expect(options.attributes).toEqual({
          'data-website-id': '123e4567-e89b-12d3-a456-426614174000',
          'data-domains': 'ludo.spanking.cn.mt',
          'data-do-not-track': 'true',
          'data-exclude-search': 'true',
          'data-exclude-hash': 'true',
          'data-performance': 'false',
        })
        completeLoad = options.onLoad
      },
      getTracker: () => ({
        track: (_name, data) => {
          tracked.push((data as Record<string, string>).sequence)
        },
      }),
    })

    for (let sequence = 0; sequence < 25; sequence += 1) {
      adapter.track('game_started', { sequence: String(sequence) })
    }
    completeLoad()

    expect(tracked).toEqual(Array.from({ length: 20 }, (_, index) => String(index)))
  })

  it('drops queued and future events after the Umami script fails to load', () => {
    const tracked: string[] = []
    let failLoad: () => void = () => undefined
    let completeLoad: () => void = () => undefined
    const adapter = createUmamiAdapter({
      websiteId: '123e4567-e89b-12d3-a456-426614174000',
      scriptUrl: 'https://cloud.umami.is/script.js',
      loadScript: options => {
        failLoad = options.onError
        completeLoad = options.onLoad
      },
      getTracker: () => ({
        track: name => {
          tracked.push(name)
        },
      }),
    })

    adapter.track('game_started', {})
    failLoad()
    adapter.track('game_completed', {})
    completeLoad()

    expect(tracked).toEqual([])
  })

  it('forwards funnel events with their payload', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    telemetry.trackEvent('intro_view')
    telemetry.trackEvent('sponsor_click', { placement: 'floating', provider: 'afdian' })

    expect(adapter.events).toEqual([
      { name: 'intro_view', data: {} },
      { name: 'sponsor_click', data: { placement: 'floating', provider: 'afdian' } },
    ])
  })

  it('leaves game lifecycle counting to startGame and finishGame', () => {
    const adapter = new MemoryTelemetryAdapter()
    const telemetry = createGameTelemetry({ adapter })

    // 直接调 trackEvent 不能污染漏斗分子
    telemetry.trackEvent('game_started')
    telemetry.trackEvent('game_resumed')
    telemetry.trackEvent('game_abandoned')
    telemetry.trackEvent('game_completed')

    expect(adapter.events).toEqual([])

    telemetry.startGame()
    telemetry.finishGame('completed')

    expect(adapter.events.map(event => event.name)).toEqual(['game_started', 'game_completed'])
  })

  it('never throws when a funnel adapter fails', () => {
    const telemetry = createGameTelemetry({
      adapter: {
        track: () => {
          throw new Error('adapter exploded')
        },
      },
    })

    expect(() => telemetry.trackEvent('recruit_poster_shared', { method: 'native' })).not.toThrow()
  })
})
