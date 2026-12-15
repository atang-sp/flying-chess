import { detectEmbeddedBrowser, isStandaloneApp } from '../utils/environment'
import type { TelemetryEventData } from './gameTelemetry'

const LOCAL_GAME_COUNT_STORAGE_KEY = 'flying-chess-started-games-v1'
const CHANNEL_SESSION_KEY = 'flying-chess-entry-channel-v1'
const CHANNEL_PATTERN = /^[a-z0-9_-]{1,24}$/
const CHANNEL_PARAM_NAMES = ['src', 'channel', 'utm_source'] as const

type ReadWriteStorage = Pick<Storage, 'getItem' | 'setItem'>

function browserStorage(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

function currentUserAgent(): string {
  return typeof navigator === 'undefined' ? '' : (navigator.userAgent ?? '')
}

export function bucketPlayerCount(count: number): string {
  if (!Number.isFinite(count) || count < 1) return 'unknown'
  if (count === 1) return '1'
  if (count === 2) return '2'
  if (count <= 4) return '3_4'
  if (count <= 6) return '5_6'
  if (count <= 8) return '7_8'
  return 'unknown'
}

export function bucketLocalGameOrdinal(ordinal: number): string {
  if (!Number.isFinite(ordinal) || ordinal < 1) return 'unknown'
  if (ordinal === 1) return '1'
  if (ordinal <= 3) return '2_3'
  if (ordinal <= 10) return '4_10'
  return '11_plus'
}

export function normalizeChannel(raw: string): string {
  const value = raw.trim().toLowerCase()
  if (!value) return ''
  return CHANNEL_PATTERN.test(value) ? value : 'unknown'
}

export function telemetryChannel(
  search: string = typeof window === 'undefined' ? '' : window.location.search,
  session: ReadWriteStorage | null = browserStorage('session')
): string {
  let fromUrl = ''
  try {
    const params = new URLSearchParams(search)
    for (const name of CHANNEL_PARAM_NAMES) {
      const value = params.get(name)
      if (value === null) continue
      fromUrl = normalizeChannel(value)
      break
    }
  } catch {
    fromUrl = ''
  }

  if (fromUrl) {
    if (fromUrl !== 'unknown') {
      try {
        session?.setItem(CHANNEL_SESSION_KEY, fromUrl)
      } catch {
        // Ignore storage failures; attribution must never block play.
      }
    }
    return fromUrl
  }

  try {
    const stored = session?.getItem(CHANNEL_SESSION_KEY)
    if (stored) {
      const normalized = normalizeChannel(stored)
      if (normalized) return normalized
    }
  } catch {
    // Fall through to direct traffic.
  }
  return 'direct'
}

export function telemetryWebviewKind(
  userAgent: string = currentUserAgent(),
  standalone: boolean = isStandaloneApp()
): string {
  if (standalone) return 'pwa'
  return detectEmbeddedBrowser(userAgent) ?? 'browser'
}

export function peekLocalGameOrdinal(
  storage: ReadWriteStorage | null = browserStorage('local')
): number {
  try {
    const value = Number(storage?.getItem(LOCAL_GAME_COUNT_STORAGE_KEY) ?? '0')
    return Number.isSafeInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

export function nextLocalGameOrdinal(
  storage: ReadWriteStorage | null = browserStorage('local')
): number {
  const ordinal = peekLocalGameOrdinal(storage) + 1
  try {
    storage?.setItem(LOCAL_GAME_COUNT_STORAGE_KEY, String(ordinal))
  } catch {
    // Counting is best effort; the event still carries the current bucket.
  }
  return ordinal
}

export function buildLocalGameStartData(mode: string, playerCount: number): TelemetryEventData {
  return {
    mode,
    player_count_bucket: bucketPlayerCount(playerCount),
    webview: telemetryWebviewKind(),
    channel: telemetryChannel(),
    local_game_bucket: bucketLocalGameOrdinal(nextLocalGameOrdinal()),
  }
}

export function buildLocalGameResumeData(
  mode: string | null | undefined,
  playerCount: number
): TelemetryEventData {
  return {
    mode: mode ?? 'unknown',
    player_count_bucket: bucketPlayerCount(playerCount),
    webview: telemetryWebviewKind(),
    channel: telemetryChannel(),
    local_game_bucket: bucketLocalGameOrdinal(peekLocalGameOrdinal()),
  }
}
