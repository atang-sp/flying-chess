import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearAllLocalGameData,
  GAME_MODE_STORAGE_KEY,
  VICTORY_CONFIG_STORAGE_KEY,
  PARTY_EVENT_DECK_STORAGE_KEY,
  LOCAL_PROGRESS_STORAGE_KEY,
  PLAYER_SETTINGS_STORAGE_KEY,
  GAME_CONFIG_STORAGE_KEY,
  loadConfig,
  loadGameMode,
  loadPlayerSettings,
  loadPartyEventDeck,
  loadLocalProgress,
  loadVictoryConfig,
  LOCAL_GAME_STORAGE_KEYS,
  saveGameMode,
  saveVictoryConfig,
  savePartyEventDeck,
  saveLocalProgress,
  saveConfig,
  saveLocalGameSnapshot,
  loadLocalGameSnapshot,
  clearLocalGameSnapshot,
  archiveLocalGameSnapshot,
  loadArchivedLocalGameSnapshot,
  clearArchivedLocalGameSnapshot,
  LOCAL_GAME_SESSION_SNAPSHOT_KEY,
  LOCAL_GAME_SESSION_ARCHIVE_KEY,
} from '../utils/cache'
import { normalizeConfigSnapshot } from '@flying-chess/game-core/config'
import { DEFAULT_PARTY_EVENT_DECK } from '@flying-chess/game-core/party-events'
import { recordLocalProgress } from '../services/localProgress'
import type { BoardCell } from '@flying-chess/game-core/types'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('本地游戏数据清理', () => {
  it('损坏的惩罚和机关缓存回退默认值，同时保留合法的 100 格棋盘', () => {
    const defaults = normalizeConfigSnapshot(undefined)
    const customBoard = { ...defaults.boardConfig, totalCells: 100 }
    const values = new Map<string, string>([
      [
        GAME_CONFIG_STORAGE_KEY,
        JSON.stringify({
          boardConfig: customBoard,
          punishmentConfig: { ...defaults.punishmentConfig, tools: {} },
          trapConfig: [
            {
              name: '损坏机关',
              description: '未知类型不应被静默当作普通机关',
              trapVariant: 'unknown',
            },
          ],
          savedAt: Date.now(),
        }),
      ],
    ])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    })

    const loaded = loadConfig()

    expect(loaded?.boardConfig).toEqual(customBoard)
    expect(loaded?.punishmentConfig).toEqual(defaults.punishmentConfig)
    expect(loaded?.trapConfig).toEqual(defaults.traps)
  })

  it('拒绝保存无效配置并保留原有缓存', () => {
    const defaults = normalizeConfigSnapshot(undefined)
    const values = new Map<string, string>([[GAME_CONFIG_STORAGE_KEY, 'existing-config']])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    })

    const saved = saveConfig({
      boardConfig: defaults.boardConfig,
      punishmentConfig: { ...defaults.punishmentConfig, tools: {} },
      trapConfig: defaults.traps,
    })

    expect(saved).toBe(false)
    expect(values.get(GAME_CONFIG_STORAGE_KEY)).toBe('existing-config')
  })

  it('损坏的玩家设置不会作为可信数组进入启动流程', () => {
    const values = new Map<string, string>([
      [PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify({ playerCount: 2, playerNames: null })],
    ])
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
    }

    expect(loadPlayerSettings(storage)).toBeNull()
  })

  it('清除配置、玩家、备份和引导偏好使用的实际键名', () => {
    const values = new Map<string, string>(LOCAL_GAME_STORAGE_KEYS.map(key => [key, 'saved']))
    const storage = {
      removeItem(key: string) {
        values.delete(key)
      },
    }

    clearAllLocalGameData(storage)

    expect([...values.keys()]).toEqual([])
  })

  it('老用户默认经典局并按规则集版本记住最后一次合法玩法选择', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
    }

    expect(loadGameMode(storage)).toBe('classic')

    saveGameMode('party', storage)
    expect(JSON.parse(values.get(GAME_MODE_STORAGE_KEY) ?? '')).toEqual({
      mode: 'party',
      rulesetVersion: 'party_v3',
    })
    expect(loadGameMode(storage)).toBe('party')

    values.set(GAME_MODE_STORAGE_KEY, 'party')
    expect(loadGameMode(storage)).toBe('classic')

    values.set(GAME_MODE_STORAGE_KEY, JSON.stringify({ mode: 'party', rulesetVersion: 'party_v1' }))
    expect(loadGameMode(storage)).toBe('classic')

    values.set(GAME_MODE_STORAGE_KEY, JSON.stringify({ mode: 'party', rulesetVersion: 'party_v2' }))
    expect(loadGameMode(storage)).toBe('classic')

    values.set(GAME_MODE_STORAGE_KEY, 'classic')
    expect(loadGameMode(storage)).toBe('classic')

    values.set(GAME_MODE_STORAGE_KEY, 'unknown')
    expect(loadGameMode(storage)).toBe('classic')
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(GAME_MODE_STORAGE_KEY)
  })

  it('为老用户提供默认终局奖惩并持久化合法自定义', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
    }

    expect(loadVictoryConfig(storage)).toEqual({
      actionText: '用手掌打屁股',
      baseCount: 5,
      countUnit: '下',
      loserGradientEnabled: false,
      gradientStep: 5,
    })

    saveVictoryConfig(
      {
        actionText: '完成指定挑战',
        baseCount: 2,
        countUnit: '轮',
        loserGradientEnabled: true,
        gradientStep: 1,
      },
      storage
    )

    expect(loadVictoryConfig(storage)).toEqual({
      actionText: '完成指定挑战',
      baseCount: 2,
      countUnit: '轮',
      loserGradientEnabled: true,
      gradientStep: 1,
    })
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(VICTORY_CONFIG_STORAGE_KEY)
  })

  it('事件卡包只持久化通过校验的内容并对损坏缓存回退默认池', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
    }

    expect(loadPartyEventDeck(storage)).toEqual(DEFAULT_PARTY_EVENT_DECK)
    const custom = [{ ...DEFAULT_PARTY_EVENT_DECK[0], title: '自定义全员加码' }]
    expect(savePartyEventDeck(custom, storage)).toBe(true)
    expect(loadPartyEventDeck(storage)).toEqual(custom)

    values.set(PARTY_EVENT_DECK_STORAGE_KEY, '{broken')
    expect(loadPartyEventDeck(storage)).toEqual(DEFAULT_PARTY_EVENT_DECK)
    expect(savePartyEventDeck([], storage)).toBe(false)
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(PARTY_EVENT_DECK_STORAGE_KEY)
  })

  it('跨局进度和耻辱墙仅保存在本地并随清除入口一起移除', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
    }
    const progress = recordLocalProgress(loadLocalProgress(storage), {
      kind: 'punishment_completed',
      playerName: '小红',
      count: 5,
    })

    expect(saveLocalProgress(progress, storage)).toBe(true)
    expect(loadLocalProgress(storage)).toEqual(progress)
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(LOCAL_PROGRESS_STORAGE_KEY)
  })

  it('支持保存、读取与清除单机对局快照 (Auto-save)', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
      removeItem(key: string) {
        values.delete(key)
      },
    } as unknown as Storage

    expect(loadLocalGameSnapshot(storage)).toBeNull()

    const defaults = normalizeConfigSnapshot(undefined)
    const mockSnapshot = {
      gameState: {
        players: [
          {
            id: 1,
            name: 'Player 1',
            position: 5,
            color: '#ff0000',
            isMoving: false,
            hasTakenOff: true,
            isWinner: false,
          },
        ],
        currentPlayerIndex: 0,
        diceValue: 3,
        gameStatus: 'waiting' as const,
        winner: null,
        board: [
          { id: 1, position: 1, type: 'normal', color: '#ff0000', description: '' },
        ] as unknown as BoardCell[],
        punishmentConfig: defaults.punishmentConfig,
        boardConfig: defaults.boardConfig,
        pendingEffect: null,
      },
      turnCount: 4,
      trapConfig: [],
      activeMode: 'classic' as const,
    }

    expect(saveLocalGameSnapshot(mockSnapshot, storage)).toBe(true)
    const loaded = loadLocalGameSnapshot(storage)
    expect(loaded).not.toBeNull()
    expect(loaded?.turnCount).toBe(4)
    expect(loaded?.gameState.players[0].position).toBe(5)
    expect(loaded?.activeMode).toBe('classic')
    expect(typeof loaded?.timestamp).toBe('number')

    // 过期快照自动失效并清除
    expect(loadLocalGameSnapshot(storage, 0)).toBeNull()
    expect(values.has(LOCAL_GAME_SESSION_SNAPSHOT_KEY)).toBe(false)

    // 重新保存后清除
    expect(saveLocalGameSnapshot(mockSnapshot, storage)).toBe(true)
    clearLocalGameSnapshot(storage)
    expect(loadLocalGameSnapshot(storage)).toBeNull()
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(LOCAL_GAME_SESSION_SNAPSHOT_KEY)
  })

  it('放弃恢复后把快照归档 7 天，并可单独读取与清除', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem(key: string) {
        return values.get(key) ?? null
      },
      setItem(key: string, value: string) {
        values.set(key, value)
      },
      removeItem(key: string) {
        values.delete(key)
      },
    } as unknown as Storage
    const defaults = normalizeConfigSnapshot(undefined)
    const mockSnapshot = {
      gameState: {
        players: [
          {
            id: 1,
            name: 'Player 1',
            position: 7,
            color: '#ff0000',
            isMoving: false,
            hasTakenOff: true,
            isWinner: false,
          },
        ],
        currentPlayerIndex: 0,
        diceValue: null,
        gameStatus: 'waiting' as const,
        winner: null,
        board: [
          { id: 1, position: 1, type: 'normal', color: '#ff0000', description: '' },
        ] as unknown as BoardCell[],
        punishmentConfig: defaults.punishmentConfig,
        boardConfig: defaults.boardConfig,
        pendingEffect: null,
      },
      turnCount: 6,
      trapConfig: [],
      activeMode: 'party' as const,
    }

    expect(saveLocalGameSnapshot(mockSnapshot, storage)).toBe(true)
    const snapshot = loadLocalGameSnapshot(storage)
    if (!snapshot) throw new Error('expected saved snapshot')

    expect(archiveLocalGameSnapshot(snapshot, storage)).toBe(true)
    clearLocalGameSnapshot(storage)
    expect(loadLocalGameSnapshot(storage)).toBeNull()

    const archived = loadArchivedLocalGameSnapshot(storage)
    expect(archived?.gameState.players[0].position).toBe(7)
    expect(archived?.activeMode).toBe('party')
    expect(typeof archived?.timestamp).toBe('number')
    expect(typeof archived?.archivedAt).toBe('number')

    expect(loadArchivedLocalGameSnapshot(storage, 0)).toBeNull()
    expect(values.has(LOCAL_GAME_SESSION_ARCHIVE_KEY)).toBe(false)

    expect(archiveLocalGameSnapshot(snapshot, storage)).toBe(true)
    clearArchivedLocalGameSnapshot(storage)
    expect(loadArchivedLocalGameSnapshot(storage)).toBeNull()
    expect(LOCAL_GAME_STORAGE_KEYS).toContain(LOCAL_GAME_SESSION_ARCHIVE_KEY)
  })
})
