import { describe, expect, it } from 'vitest'
import {
  bucketLocalGameOrdinal,
  bucketPlayerCount,
  normalizeChannel,
  nextLocalGameOrdinal,
  peekLocalGameOrdinal,
  telemetryChannel,
} from '../services/telemetryContext'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem(key: string) {
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
    values,
  }
}

describe('telemetry context', () => {
  it.each([
    [0, 'unknown'],
    [1, '1'],
    [2, '2'],
    [3, '3_4'],
    [4, '3_4'],
    [5, '5_6'],
    [6, '5_6'],
    [7, '7_8'],
    [8, '7_8'],
    [9, 'unknown'],
  ])('buckets %i players as %s', (count, bucket) => {
    expect(bucketPlayerCount(count)).toBe(bucket)
  })

  it.each([
    [0, 'unknown'],
    [1, '1'],
    [2, '2_3'],
    [3, '2_3'],
    [4, '4_10'],
    [10, '4_10'],
    [11, '11_plus'],
  ])('buckets local game %i as %s', (ordinal, bucket) => {
    expect(bucketLocalGameOrdinal(ordinal)).toBe(bucket)
  })

  it('keeps only coarse, URL-safe channel names', () => {
    expect(normalizeChannel('  XHS ')).toBe('xhs')
    expect(normalizeChannel('telegram')).toBe('telegram')
    expect(normalizeChannel('wechat?foo=1')).toBe('unknown')
    expect(normalizeChannel('')).toBe('')
  })

  it('reads the first supported channel parameter and remembers it for the session', () => {
    const session = memoryStorage()
    expect(telemetryChannel('?src=xhs&utm_source=weibo', session)).toBe('xhs')
    expect(session.values.get('flying-chess-entry-channel-v1')).toBe('xhs')
    expect(telemetryChannel('', session)).toBe('xhs')
  })

  it('falls back to direct traffic and never stores an invalid channel', () => {
    const session = memoryStorage()
    expect(telemetryChannel('?src=<script>', session)).toBe('unknown')
    expect(session.values.has('flying-chess-entry-channel-v1')).toBe(false)
    expect(telemetryChannel('', session)).toBe('direct')
  })

  it('increments the device-level game ordinal without exposing raw counts', () => {
    const local = memoryStorage()
    expect(peekLocalGameOrdinal(local)).toBe(0)
    expect(nextLocalGameOrdinal(local)).toBe(1)
    expect(nextLocalGameOrdinal(local)).toBe(2)
    expect(peekLocalGameOrdinal(local)).toBe(2)
    expect(local.values.get('flying-chess-started-games-v1')).toBe('2')
  })
})
