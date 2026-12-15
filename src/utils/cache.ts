import { scopedStorage } from '../services/scopedStorage'
import { requestSync } from '../services/syncRuntime'
import { recordProgressChange } from '../services/progressReplica'
import type {
  BoardConfig,
  PunishmentConfig,
  TrapAction,
  VictoryConfig,
  GameState,
} from '@flying-chess/game-core/types'
import {
  DEFAULT_GAME_MODE,
  GAME_MODES,
  RULESET_VERSION_BY_MODE,
  type GameMode,
} from '../config/modes'
import { normalizeVictoryConfig } from '@flying-chess/game-core/victory-settlement'
import {
  normalizeConfigSnapshot,
  validateBoardConfig,
  validatePunishmentConfig,
  validateTrapConfig,
} from '@flying-chess/game-core/config'
import {
  DEFAULT_PARTY_EVENT_DECK,
  validatePartyEventDeck,
  type PartyEventCard,
} from '@flying-chess/game-core/party-events'
import {
  createLocalProgress,
  validateLocalProgress,
  type LocalProgress,
} from '../services/localProgress'
import {
  DEFAULT_PARTY_STUDIO_CONFIG,
  validatePartyStudioConfig,
  type PartyStudioConfig,
} from '../services/partyStudio'

// 缓存键名
export const GAME_CONFIG_STORAGE_KEY = 'ludo_game_config'
export const PLAYER_SETTINGS_STORAGE_KEY = 'ludo_player_settings'
export const CONFIG_BACKUP_STORAGE_KEY = 'flying-chess-config-backup'
export const GAME_MODE_STORAGE_KEY = 'flying-chess-game-mode'
export const VICTORY_CONFIG_STORAGE_KEY = 'flying-chess-victory-config'
export const PARTY_EVENT_DECK_STORAGE_KEY = 'flying-chess-party-event-deck'
export const LOCAL_PROGRESS_STORAGE_KEY = 'flying-chess-local-progress-v1'
export const PARTY_STUDIO_STORAGE_KEY = 'flying-chess-party-studio-v1'
export const LOCAL_GAME_SESSION_SNAPSHOT_KEY = 'flying-chess-local-session-snapshot'
export const LOCAL_GAME_SESSION_ARCHIVE_KEY = 'flying-chess-local-session-archive'
export const LOCALE_STORAGE_KEY = 'flying-chess-locale'
export const LOCAL_GAME_STORAGE_KEYS = [
  GAME_CONFIG_STORAGE_KEY,
  PLAYER_SETTINGS_STORAGE_KEY,
  CONFIG_BACKUP_STORAGE_KEY,
  GAME_MODE_STORAGE_KEY,
  VICTORY_CONFIG_STORAGE_KEY,
  PARTY_EVENT_DECK_STORAGE_KEY,
  LOCAL_PROGRESS_STORAGE_KEY,
  PARTY_STUDIO_STORAGE_KEY,
  LOCAL_GAME_SESSION_SNAPSHOT_KEY,
  LOCAL_GAME_SESSION_ARCHIVE_KEY,
  LOCALE_STORAGE_KEY,
  'hasShownGuide',
  'autoGuideEnabled',
] as const

// ================= 单机进度快照缓存 =================

export interface LocalGameSnapshot {
  gameState: GameState
  turnCount: number
  trapConfig: TrapAction[]
  activeMode: GameMode | null
  partyEventState?: unknown
  partySession?: unknown
  timestamp: number
}

export interface ArchivedLocalGameSnapshot extends LocalGameSnapshot {
  archivedAt: number
}

type LocalGameSnapshotStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function parseLocalGameSnapshot(raw: string | null): LocalGameSnapshot | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.timestamp === 'number' &&
      parsed.gameState &&
      Array.isArray(parsed.gameState.players) &&
      parsed.gameState.players.length > 0 &&
      Array.isArray(parsed.gameState.board) &&
      parsed.gameState.board.length > 0
    ) {
      return parsed as LocalGameSnapshot
    }
  } catch {
    // Malformed payloads are treated as missing below.
  }
  return null
}

export function saveLocalGameSnapshot(
  snapshot: Omit<LocalGameSnapshot, 'timestamp'>,
  storage: LocalGameSnapshotStorage = scopedStorage
): boolean {
  try {
    storage.setItem(
      LOCAL_GAME_SESSION_SNAPSHOT_KEY,
      JSON.stringify({
        ...snapshot,
        timestamp: Date.now(),
      })
    )
    return true
  } catch (error) {
    console.warn('保存单机进度快照失败:', error)
    return false
  }
}

// 单机进度快照有效期：24 小时
const SNAPSHOT_TTL = 1000 * 60 * 60 * 24

// 玩家选择“放弃并新开”后仍保留 7 天，首页可继续。
const ARCHIVED_SNAPSHOT_TTL = 1000 * 60 * 60 * 24 * 7

export function loadLocalGameSnapshot(
  storage: LocalGameSnapshotStorage = scopedStorage,
  ttl: number = SNAPSHOT_TTL
): LocalGameSnapshot | null {
  const raw = storage.getItem(LOCAL_GAME_SESSION_SNAPSHOT_KEY)
  if (!raw) return null
  const parsed = parseLocalGameSnapshot(raw)
  if (!parsed || Date.now() - parsed.timestamp >= ttl) {
    // 已过期或数据不完整，清理残留
    storage.removeItem(LOCAL_GAME_SESSION_SNAPSHOT_KEY)
    return null
  }
  return parsed
}

export function clearLocalGameSnapshot(storage: LocalGameSnapshotStorage = scopedStorage): void {
  storage.removeItem(LOCAL_GAME_SESSION_SNAPSHOT_KEY)
}

export function archiveLocalGameSnapshot(
  snapshot: LocalGameSnapshot,
  storage: LocalGameSnapshotStorage = scopedStorage
): boolean {
  try {
    storage.setItem(
      LOCAL_GAME_SESSION_ARCHIVE_KEY,
      JSON.stringify({ ...snapshot, archivedAt: Date.now() } satisfies ArchivedLocalGameSnapshot)
    )
    return true
  } catch (error) {
    console.warn('归档单机进度快照失败:', error)
    return false
  }
}

export function loadArchivedLocalGameSnapshot(
  storage: LocalGameSnapshotStorage = scopedStorage,
  ttl: number = ARCHIVED_SNAPSHOT_TTL
): ArchivedLocalGameSnapshot | null {
  const raw = storage.getItem(LOCAL_GAME_SESSION_ARCHIVE_KEY)
  if (!raw) return null
  const parsed = parseLocalGameSnapshot(raw)
  if (
    !parsed ||
    typeof (parsed as ArchivedLocalGameSnapshot).archivedAt !== 'number' ||
    Date.now() - (parsed as ArchivedLocalGameSnapshot).archivedAt >= ttl
  ) {
    storage.removeItem(LOCAL_GAME_SESSION_ARCHIVE_KEY)
    return null
  }
  return parsed as ArchivedLocalGameSnapshot
}

export function clearArchivedLocalGameSnapshot(
  storage: LocalGameSnapshotStorage = scopedStorage
): void {
  storage.removeItem(LOCAL_GAME_SESSION_ARCHIVE_KEY)
}

// ============================================

// 12 个月有效期（毫秒）
const DEFAULT_TTL = 1000 * 60 * 60 * 24 * 365

export interface CachedConfig {
  boardConfig: BoardConfig
  punishmentConfig: PunishmentConfig
  trapConfig: TrapAction[]
  savedAt: number // 时间戳
}

/**
 * 直接写入配置到 storage，不触发云同步 push（供 pullAndMerge 使用）
 */
export function saveConfigDirectly(
  data: Omit<CachedConfig, 'savedAt'> & { savedAt?: number },
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = scopedStorage
): boolean {
  if (
    !validateBoardConfig(data.boardConfig) ||
    !validatePunishmentConfig(data.punishmentConfig) ||
    !validateTrapConfig(data.trapConfig)
  ) {
    return false
  }
  const normalized = normalizeConfigSnapshot({
    boardConfig: data.boardConfig,
    punishmentConfig: data.punishmentConfig,
    trapConfig: data.trapConfig,
  })
  const payload: CachedConfig = {
    boardConfig: normalized.boardConfig,
    punishmentConfig: normalized.punishmentConfig,
    trapConfig: normalized.traps,
    savedAt: data.savedAt ?? Date.now(),
  }
  try {
    storage.setItem(GAME_CONFIG_STORAGE_KEY, JSON.stringify(payload))
    return true
  } catch (err) {
    console.warn('保存配置到 localStorage 失败:', err)
    return false
  }
}

/**
 * 保存配置到 localStorage 并异步推送到云端
 */
export function saveConfig(data: Omit<CachedConfig, 'savedAt'>): boolean {
  const success = saveConfigDirectly(data)
  if (success) {
    requestSync('settings')
  }
  return success
}

/**
 * 读取配置
 * @param ttl 过期时间，默认 12 个月
 * @returns 配置或 null
 */
export function loadConfig(ttl: number = DEFAULT_TTL): CachedConfig | null {
  const raw = scopedStorage.getItem(GAME_CONFIG_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof (parsed as Record<string, unknown>).savedAt !== 'number' ||
      !Number.isFinite((parsed as Record<string, unknown>).savedAt)
    ) {
      return null
    }
    const cached = parsed as CachedConfig
    if (Date.now() - cached.savedAt > ttl) {
      // 过期，清理
      scopedStorage.removeItem(GAME_CONFIG_STORAGE_KEY)
      return null
    }
    const normalized = normalizeConfigSnapshot(cached)
    const defaults = normalizeConfigSnapshot(undefined)
    return {
      boardConfig: validateBoardConfig(normalized.boardConfig)
        ? normalized.boardConfig
        : defaults.boardConfig,
      punishmentConfig: validatePunishmentConfig(normalized.punishmentConfig)
        ? normalized.punishmentConfig
        : defaults.punishmentConfig,
      trapConfig: validateTrapConfig(cached.trapConfig) ? normalized.traps : defaults.traps,
      savedAt: cached.savedAt,
    }
  } catch (err) {
    console.warn('读取缓存配置失败:', err)
    return null
  }
}

/**
 * 清除本地缓存配置
 */
export function clearConfig() {
  scopedStorage.removeItem(GAME_CONFIG_STORAGE_KEY)
}

export function clearAllLocalGameData(storage: Pick<Storage, 'removeItem'> = scopedStorage): void {
  LOCAL_GAME_STORAGE_KEYS.forEach(key => storage.removeItem(key))
  storage.removeItem('flying_chess_progress_replica_v2')
  storage.removeItem('flying_chess_pending_sync')
  storage.removeItem('local_settings_updated_at')
}

// ================= 玩家设置缓存 =================

export interface PlayerSettings {
  playerCount: number
  playerNames: string[]
}

type PlayerSettingsStorageReader = Pick<Storage, 'getItem'>

export function savePlayerSettingsDirectly(
  settings: PlayerSettings,
  storage: Pick<Storage, 'setItem'> = scopedStorage
): void {
  try {
    storage.setItem(PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch (err) {
    console.warn('保存玩家设置失败:', err)
  }
}

export function savePlayerSettings(
  settings: PlayerSettings,
  storage: Pick<Storage, 'setItem'> = scopedStorage
): void {
  savePlayerSettingsDirectly(settings, storage)
  requestSync('settings')
}

export function loadPlayerSettings(
  storage: PlayerSettingsStorageReader = scopedStorage
): PlayerSettings | null {
  const raw = storage.getItem(PLAYER_SETTINGS_STORAGE_KEY)
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const candidate = value as Record<string, unknown>
    if (
      !Number.isSafeInteger(candidate.playerCount) ||
      Number(candidate.playerCount) < 1 ||
      !Array.isArray(candidate.playerNames) ||
      candidate.playerNames.length !== candidate.playerCount ||
      candidate.playerNames.some(name => typeof name !== 'string')
    ) {
      return null
    }
    return {
      playerCount: Number(candidate.playerCount),
      playerNames: [...candidate.playerNames],
    }
  } catch (err) {
    console.warn('读取玩家设置失败:', err)
    return null
  }
}

type GameModeStorageReader = Pick<Storage, 'getItem'>
type GameModeStorageWriter = Pick<Storage, 'setItem'>

export function loadGameMode(storage: GameModeStorageReader = scopedStorage): GameMode {
  const raw = storage.getItem(GAME_MODE_STORAGE_KEY)
  if (!raw) return DEFAULT_GAME_MODE

  // classic_v1 从未改变，旧的纯字符串缓存可安全保留；旧 party 缓存没有
  // 规则集版本，必须回退并让玩家重新显式选择，避免静默升级到 party_v3。
  if (raw === 'classic') return 'classic'
  try {
    const stored: unknown = JSON.parse(raw)
    if (!stored || typeof stored !== 'object') return DEFAULT_GAME_MODE
    const candidate = stored as Record<string, unknown>
    if (!GAME_MODES.includes(candidate.mode as GameMode)) return DEFAULT_GAME_MODE
    const mode = candidate.mode as GameMode
    return candidate.rulesetVersion === RULESET_VERSION_BY_MODE[mode] ? mode : DEFAULT_GAME_MODE
  } catch {
    return DEFAULT_GAME_MODE
  }
}

export function saveGameModeDirectly(
  mode: GameMode,
  storage: GameModeStorageWriter = scopedStorage
): void {
  try {
    storage.setItem(
      GAME_MODE_STORAGE_KEY,
      JSON.stringify({ mode, rulesetVersion: RULESET_VERSION_BY_MODE[mode] })
    )
  } catch (error) {
    console.warn('保存本局玩法失败:', error)
  }
}

export function saveGameMode(mode: GameMode, storage: GameModeStorageWriter = scopedStorage): void {
  saveGameModeDirectly(mode, storage)
  requestSync('settings')
}

type VictoryConfigStorageReader = Pick<Storage, 'getItem'>
type VictoryConfigStorageWriter = Pick<Storage, 'setItem'>

export function loadVictoryConfig(
  storage: VictoryConfigStorageReader = scopedStorage
): VictoryConfig {
  const raw = storage.getItem(VICTORY_CONFIG_STORAGE_KEY)
  if (!raw) return normalizeVictoryConfig(undefined)
  try {
    return normalizeVictoryConfig(JSON.parse(raw))
  } catch {
    return normalizeVictoryConfig(undefined)
  }
}

export function saveVictoryConfigDirectly(
  config: VictoryConfig,
  storage: VictoryConfigStorageWriter = scopedStorage
): void {
  try {
    storage.setItem(VICTORY_CONFIG_STORAGE_KEY, JSON.stringify(normalizeVictoryConfig(config)))
  } catch (error) {
    console.warn('保存终局奖惩配置失败:', error)
  }
}

export function saveVictoryConfig(
  config: VictoryConfig,
  storage: VictoryConfigStorageWriter = scopedStorage
): void {
  saveVictoryConfigDirectly(config, storage)
  requestSync('settings')
}

type PartyEventDeckStorageReader = Pick<Storage, 'getItem'>
type PartyEventDeckStorageWriter = Pick<Storage, 'setItem'>

export function loadPartyEventDeck(
  storage: PartyEventDeckStorageReader = scopedStorage
): readonly PartyEventCard[] {
  const raw = storage.getItem(PARTY_EVENT_DECK_STORAGE_KEY)
  if (!raw) return DEFAULT_PARTY_EVENT_DECK
  try {
    const parsed: unknown = JSON.parse(raw)
    return validatePartyEventDeck(parsed).ok
      ? (parsed as readonly PartyEventCard[])
      : DEFAULT_PARTY_EVENT_DECK
  } catch {
    return DEFAULT_PARTY_EVENT_DECK
  }
}

export function savePartyEventDeckDirectly(
  deck: readonly PartyEventCard[],
  storage: PartyEventDeckStorageWriter = scopedStorage
): boolean {
  if (!validatePartyEventDeck(deck).ok) return false
  try {
    storage.setItem(PARTY_EVENT_DECK_STORAGE_KEY, JSON.stringify(deck))
    return true
  } catch (error) {
    console.warn('保存升温局事件卡包失败:', error)
    return false
  }
}

export function savePartyEventDeck(
  deck: readonly PartyEventCard[],
  storage: PartyEventDeckStorageWriter = scopedStorage
): boolean {
  const ok = savePartyEventDeckDirectly(deck, storage)
  if (ok) {
    requestSync('settings')
  }
  return ok
}

type LocalProgressStorageReader = Pick<Storage, 'getItem'>
type LocalProgressStorageWriter = Pick<Storage, 'setItem'>

export function loadLocalProgress(
  storage: LocalProgressStorageReader = scopedStorage
): LocalProgress {
  const raw = storage.getItem(LOCAL_PROGRESS_STORAGE_KEY)
  if (!raw) return createLocalProgress()
  try {
    const parsed: unknown = JSON.parse(raw)
    return validateLocalProgress(parsed) ? parsed : createLocalProgress()
  } catch {
    return createLocalProgress()
  }
}

export function saveLocalProgressDirectly(
  progress: LocalProgress,
  storage: LocalProgressStorageWriter = scopedStorage
): boolean {
  if (!validateLocalProgress(progress)) return false
  try {
    storage.setItem(LOCAL_PROGRESS_STORAGE_KEY, JSON.stringify(progress))
    return true
  } catch (error) {
    console.warn('直接保存本地成就进度失败:', error)
    return false
  }
}

export function saveLocalProgress(
  progress: LocalProgress,
  storage: LocalProgressStorageWriter = scopedStorage
): boolean {
  if (!validateLocalProgress(progress)) return false
  const browserStorage = typeof localStorage !== 'undefined' && storage === scopedStorage
  const oldReplica = browserStorage
    ? scopedStorage.getItem('flying_chess_progress_replica_v2')
    : null
  try {
    // Custom Storage adapters are used by import/tests and must not mutate browser sync state.
    if (typeof localStorage !== 'undefined' && storage === scopedStorage)
      recordProgressChange(loadLocalProgress(), progress)
    const ok = saveLocalProgressDirectly(progress, storage)
    if (!ok && browserStorage) {
      if (oldReplica === null) scopedStorage.removeItem('flying_chess_progress_replica_v2')
      else scopedStorage.setItem('flying_chess_progress_replica_v2', oldReplica)
    }
    if (ok && typeof localStorage !== 'undefined' && storage === scopedStorage)
      requestSync('progress')
    return ok
  } catch (error) {
    console.warn('保存进度失败:', error)
    return false
  }
}

type PartyStudioStorageReader = Pick<Storage, 'getItem'>
type PartyStudioStorageWriter = Pick<Storage, 'setItem'>

export function loadPartyStudioConfig(
  storage: PartyStudioStorageReader = scopedStorage
): PartyStudioConfig {
  const raw = storage.getItem(PARTY_STUDIO_STORAGE_KEY)
  if (!raw) return structuredClone(DEFAULT_PARTY_STUDIO_CONFIG)
  try {
    const parsed: unknown = JSON.parse(raw)
    return validatePartyStudioConfig(parsed).ok
      ? (parsed as PartyStudioConfig)
      : structuredClone(DEFAULT_PARTY_STUDIO_CONFIG)
  } catch {
    return structuredClone(DEFAULT_PARTY_STUDIO_CONFIG)
  }
}

export function savePartyStudioConfigDirectly(
  config: PartyStudioConfig,
  storage: PartyStudioStorageWriter = scopedStorage
): boolean {
  if (!validatePartyStudioConfig(config).ok) return false
  try {
    storage.setItem(PARTY_STUDIO_STORAGE_KEY, JSON.stringify(config))
    return true
  } catch (error) {
    console.warn('保存 Party Studio 场景失败:', error)
    return false
  }
}

export function savePartyStudioConfig(
  config: PartyStudioConfig,
  storage: PartyStudioStorageWriter = scopedStorage
): boolean {
  const ok = savePartyStudioConfigDirectly(config, storage)
  if (ok) {
    requestSync('settings')
  }
  return ok
}

// ================= 语言偏好缓存 =================

/**
 * 直接保存语言偏好到 storage，不触发云同步 push
 */
export function saveLocalePreferenceDirectly(
  lang: string,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
    targetStorage?.setItem(LOCALE_STORAGE_KEY, lang)
  } catch (error) {
    console.warn('保存语言偏好失败:', error)
  }
}

/**
 * Persist the user's manual language choice so it survives page reloads.
 */
export function saveLocalePreference(lang: string, storage?: Pick<Storage, 'setItem'>): void {
  saveLocalePreferenceDirectly(lang, storage)
  requestSync('settings')
}

/**
 * Read the previously saved language preference, or `null` when none was set.
 */
export function loadLocalePreference(storage?: Pick<Storage, 'getItem'>): string | null {
  try {
    const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
    return targetStorage?.getItem(LOCALE_STORAGE_KEY) ?? null
  } catch {
    return null
  }
}
