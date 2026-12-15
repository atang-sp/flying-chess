<script setup lang="ts">
  /* eslint-disable @typescript-eslint/ban-ts-comment */
  import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useAuth } from './composables/useAuth'
  import { GameService } from './services/gameService'
  import { gameTelemetry } from './services/gameTelemetry'
  import { buildLocalGameResumeData, buildLocalGameStartData } from './services/telemetryContext'
  import {
    applyTurnConsequence,
    consumePendingSkippedTurn,
    createCompatiblePunishmentAction,
    finalizePunishmentCount,
    pickPunishmentVariant,
    resolveRule,
    scaleResolvedPunishmentCount,
  } from '@flying-chess/game-core/rule-resolution'
  import {
    createDeferredPunishment,
    createEncorePunishmentReturn,
    createMutualPunishmentReturn,
    resolveConditionalPunishment,
  } from '@flying-chess/game-core/punishment-variants'
  import { GAME_CONFIG } from './config/gameConfig'
  import {
    ArrowLeft,
    ArrowRight,
    Check,
    Settings,
    Target,
    Dices,
    Upload,
    HelpCircle,
    RotateCcw,
    Volume2,
    VolumeX,
    AlertCircle,
    Pause,
    Home,
    User,
    Languages,
  } from '@lucide/vue'
  import type {
    Player,
    BoardCell,
    PunishmentConfig,
    PunishmentAction,
    PunishmentCombination,
    BoardConfig,
    TrapAction,
    ResolvedPunishmentAction,
    ResolvedPunishmentResult,
    ResolvedRuleResult,
    PartyScenePreset,
    PunishmentConstraints,
    VictoryConfig,
  } from '@flying-chess/game-core/types'
  import IntroPage from './components/IntroPage.vue'
  import PartyReactionOverlay from './components/PartyReactionOverlay.vue'
  import PartyDiceDecision from './components/PartyDiceDecision.vue'
  import PartyPunishmentChoice from './components/PartyPunishmentChoice.vue'
  import PartyPunishmentIntervention from './components/PartyPunishmentIntervention.vue'
  import PartyEventCardOverlay from './components/PartyEventCardOverlay.vue'
  import PartyMiniGame from './components/PartyMiniGame.vue'
  import PartyTieBreak from './components/PartyTieBreak.vue'
  import PartyHeatMeter from './components/PartyHeatMeter.vue'
  import GameBoard from './components/GameBoard.vue'
  import CellInspector from './components/CellInspector.vue'
  import GameRoster from './components/GameRoster.vue'
  import GameTurnDock from './components/GameTurnDock.vue'
  import BoardConfigPanel from './components/BoardConfig.vue'
  import PunishmentConfigPanel from './components/PunishmentConfig.vue'
  import TrapConfigPanel from './components/TrapConfig.vue'
  import PunishmentDisplay from './components/PunishmentDisplay.vue'
  import PunishmentConfirmation from './components/PunishmentConfirmation.vue'
  import EffectDisplay from './components/EffectDisplay.vue'
  import TakeoffPunishmentDisplay from './components/TakeoffPunishmentDisplay.vue'
  import TrapDisplay from './components/TrapDisplay.vue'
  import TrapChoiceDisplay from './components/TrapChoiceDisplay.vue'
  import QADisplay from './components/QADisplay.vue'
  import DareDisplay from './components/DareDisplay.vue'
  import VictoryScreen from './components/VictoryScreen.vue'
  import AchievementNotice from './components/AchievementNotice.vue'
  import { useAchievementSession } from './composables/useAchievementSession'
  import TakeoffReliefDisplay from './components/TakeoffReliefDisplay.vue'
  import BounceDisplay from './components/BounceDisplay.vue'
  import DoublePunishmentReveal from './components/DoublePunishmentReveal.vue'
  import ChainPunishmentRoll from './components/ChainPunishmentRoll.vue'
  import MercyDecision from './components/MercyDecision.vue'
  import SessionPauseOverlay from './components/SessionPauseOverlay.vue'
  import PassDeviceOverlay from './components/PassDeviceOverlay.vue'
  import ConfigExport from './components/ConfigExport.vue'
  import { storageRevision, activeAccount } from './services/syncRuntime'
  import AuthModal from './components/AuthModal.vue'
  import {
    saveConfig,
    loadConfig,
    loadPlayerSettings,
    loadGameMode,
    loadVictoryConfig,
    loadPartyEventDeck,
    loadLocalProgress,
    loadLocalePreference,
    saveLocalProgress,
    saveGameMode,
    saveLocalGameSnapshot,
    loadLocalGameSnapshot,
    clearLocalGameSnapshot,
    archiveLocalGameSnapshot,
    loadArchivedLocalGameSnapshot,
    clearArchivedLocalGameSnapshot,
    type ArchivedLocalGameSnapshot,
    type LocalGameSnapshot,
  } from './utils/cache'
  import { SecureRandom } from './utils/secureRandom'
  import { devLog } from './utils/logger'
  import { hasBlockingOverlay, shouldRecoverMovingState } from './services/gameStateHealth'
  import { audioService } from './services/audioService'
  import { usePlayerState } from './composables/usePlayerState'
  import { usePunishmentConfigNormalizer } from './composables/usePunishmentConfigNormalizer'
  import { useImportFeedbackDialog } from './composables/useImportFeedbackDialog'
  import { usePartyMode } from './composables/usePartyMode'
  import { useMultiDeviceHost } from './composables/useMultiDeviceHost'
  import { useLocalGameSession } from './composables/useLocalGameSession'
  import { useGameOverlays } from './composables/useGameOverlays'
  import { usePassDevicePreference } from './composables/usePassDevice'
  import { RULESET_VERSION_BY_MODE, type GameMode } from './config/modes'
  import {
    applyBoardConfigOverlay,
    createModeConfig,
    createStandardConfigSnapshot,
    validateConfigSnapshot,
    validateTrapConfig,
  } from '@flying-chess/game-core/config'
  import {
    localeContent,
    localeContentRef,
    setActiveLanguage,
    currentLanguageRef,
    SUPPORTED_LANGUAGES,
    isChineseLocale,
  } from './utils/locale'
  import {
    createPartyPunishmentChoices,
    getActConstraints,
    getPartyTimeLimitLeaders,
    isPartyPunishmentChoiceEligible,
    type PartyAct,
    type PartyPrediction,
    type PartyReactionDecision,
    type PartySession,
  } from '@flying-chess/game-core/party-mode'
  import {
    applyPartyPunishmentIntervention,
    getPartyPunishmentInterventionOptions,
    projectSharedScreenInterventionOptions,
    type PartyPunishmentIntervention as PartyPunishmentInterventionDecision,
    type PartyPunishmentInterventionOption,
  } from '@flying-chess/game-core/party-interventions'
  import { driver as createDriver } from 'driver.js'
  import { createAutoGuideScheduler } from './services/autoGuideScheduler'
  import {
    activatePartyEvent,
    applyPartyEventPunishmentRules,
    createPartyEventState,
    getBoundPartnerPlayerIndex,
    processPartyEventSignal,
    type PartyEventCard,
    type PartyEventSignal,
    type PartyEventState,
    type PartyMiniGameKind,
  } from '@flying-chess/game-core/party-events'
  import {
    consumePartyMiniGameModifier,
    type PartyMiniGameOutcome,
  } from '@flying-chess/game-core/party-mini-games'
  import { isPartyPunishmentCompleted } from '@flying-chess/game-core/party-momentum'
  import {
    getUnlockedPartyContent,
    recordLocalProgress,
    type LocalProgressEvent,
  } from './services/localProgress'
  import { applyPartyBoardLayout, type PartyStudioConfig } from './services/partyStudio'
  import {
    createLocalPartyMomentumCompletion,
    type LocalPartyPunishmentMomentumContext,
  } from './services/localPartyMomentum'

  const localGameSession = useLocalGameSession({
    selectedMode: loadGameMode(),
    victoryConfig: loadVictoryConfig(),
  })
  const {
    gameState,
    gameStarted,
    gameFinished,
    sessionPaused,
    selectedMode,
    activeMode,
    victoryConfig,
  } = localGameSession
  const partyMode = usePartyMode()
  const localPartyMomentum = createLocalPartyMomentumCompletion()
  const isPartyGame = computed(() => activeMode.value === 'party' && partyMode.isActive.value)
  const isAnyPlayerMoving = computed(() => gameState.players.some(p => p.isMoving))
  const partySession = computed(() => partyMode.session.value)
  const partyReaction = computed(() => partySession.value?.reaction ?? null)
  const partyHighlight = computed(() => partyMode.highlight.value)
  const { t } = useI18n()
  const partyActLabel = computed(() => {
    switch (partySession.value?.act) {
      case 'heating':
        return t('app_party_state_warming')
      case 'finale':
        return t('app_party_state_finale')
      default:
        return t('app_party_state_warmup')
    }
  })
  const currentPartyTokens = computed(
    () => partySession.value?.tokensRemaining[gameState.currentPlayerIndex] ?? 0
  )
  const currentPartyHeatContribution = computed(
    () => partySession.value?.heatContributionByPlayer[gameState.currentPlayerIndex] ?? 0
  )
  const partyRewardNotice = ref('')
  let partyRewardNoticeTimer: ReturnType<typeof setTimeout> | null = null
  const showLanguageMenu = ref(false)
  const currentLanguage = currentLanguageRef
  const supportedLanguages = SUPPORTED_LANGUAGES
  const handleSwitchLanguage = (lang: string) => {
    setActiveLanguage(lang)
    showLanguageMenu.value = false
    // Sync punishment config and traps to the new locale's defaults so that
    // tool / body-part / position names shown in-game match the selected language.
    // localeContent is already updated by setActiveLanguage() before this runs.
    gameState.punishmentConfig = JSON.parse(JSON.stringify(localeContentRef.value.punishmentConfig))
    trapConfig.value = localeContentRef.value.standardTraps.map(trap => ({ ...trap }))
    if (!gameStarted.value) {
      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
    }
  }
  const canCurrentPlayerReroll = computed(
    () =>
      currentPartyTokens.value > 0 &&
      partySession.value?.interventionUsedThisTurn === undefined &&
      !partySession.value?.diceChangedThisTurn
  )
  const partyDiceDecisionVisible = ref(false)
  const partyPunishmentChoices = ref<readonly PunishmentAction[]>([])
  const partyPunishmentInterventionResolution = ref<ResolvedPunishmentResult | null>(null)
  const partyPunishmentInterventionOptions = ref<readonly PartyPunishmentInterventionOption[]>([])
  interface DeferredPartyPunishment {
    readonly resolution: ResolvedPunishmentResult
    readonly momentum: LocalPartyPunishmentMomentumContext | null
  }
  const deferredPartyPunishments = ref<DeferredPartyPunishment[]>([])
  const displayedPunishmentResumesTurn = ref(false)
  const boundPartyPunishments = ref<ResolvedPunishmentResult[]>([])
  const displayedBoundPunishment = ref(false)
  const punishmentConfirmationInFlight = ref(false)
  const partyEventState = ref<PartyEventState>(createPartyEventState(loadPartyEventDeck()))
  const partyEventQueue = ref<PartyEventCard[]>([])
  const currentPartyEvent = ref<PartyEventCard | null>(null)
  const partyTurnHadPunishment = ref(false)
  const currentPartyMiniGameKind = ref<PartyMiniGameKind | null>(null)
  const currentPartyMiniGameSource = ref<'event' | 'trap' | null>(null)
  const localProgress = ref(loadLocalProgress())
  const achievementSession = useAchievementSession()
  const newSessionAchievements = achievementSession.unlocked
  const pendingAchievementNotices = achievementSession.pending
  const activePartyStudioConfig = ref<PartyStudioConfig | null>(null)
  interface PartyStartConfig {
    count: number
    names: string[]
    mode: 'party'
    scenePreset?: PartyScenePreset | 'default'
    eventDeck?: readonly PartyEventCard[]
    studioConfig?: PartyStudioConfig
    multiDevice?: boolean
  }
  const activePartyStartConfig = ref<PartyStartConfig | null>(null)
  const partyTieCandidates = ref<readonly number[]>([])
  const partyTieBreakRef = ref<{ roll: () => void } | null>(null)
  const classicConfigSnapshot = ref<{
    boardConfig: BoardConfig
    punishmentConfig: PunishmentConfig
    trapConfig: TrapAction[]
  } | null>(null)
  const partyInteractionBlocking = computed(
    () =>
      partyDiceDecisionVisible.value ||
      partyPunishmentChoices.value.length > 0 ||
      partyPunishmentInterventionResolution.value !== null ||
      currentPartyEvent.value !== null ||
      currentPartyMiniGameKind.value !== null ||
      partyTieCandidates.value.length > 0 ||
      partyReaction.value?.status === 'awaiting_prediction' ||
      partyReaction.value?.status === 'awaiting_decision'
  )
  const partyStudioThemeStyle = computed(() => {
    const studio = activePartyStudioConfig.value
    if (!isPartyGame.value || !studio?.enabled) return undefined
    const backgrounds = {
      aurora: 'radial-gradient(circle at 15% 5%, #4c1d95 0%, #0f172a 48%, #020617 100%)',
      ember: 'radial-gradient(circle at 15% 5%, #7f1d1d 0%, #1c1917 48%, #09090b 100%)',
      midnight: 'radial-gradient(circle at 15% 5%, #0c4a6e 0%, #0f172a 48%, #020617 100%)',
    }
    return {
      '--party-studio-accent': studio.theme.accentColor,
      '--party-studio-background': backgrounds[studio.theme.preset],
    }
  })

  const windowWidth = ref(window.innerWidth)

  const isMobileView = computed(() => windowWidth.value <= 768)
  const gameBoardRef = ref<InstanceType<typeof GameBoard> | null>(null)
  const selectedCellPosition = ref<number | null>(1)
  const cellInspectorOpen = ref(false)
  const selectedBoardCell = computed(
    () =>
      gameState.board.find(cell => cell.position === selectedCellPosition.value) ??
      gameState.board[0] ??
      null
  )

  const onWindowResize = () => {
    windowWidth.value = window.innerWidth
  }

  // 设置页 Tab 状态
  const settingsTab = ref<'board' | 'punishment' | 'trap'>('board')
  const tabOrder = ['board', 'punishment', 'trap'] as const

  function nextStep() {
    const idx = tabOrder.indexOf(settingsTab.value)
    if (idx < tabOrder.length - 1) settingsTab.value = tabOrder[idx + 1]
  }

  function prevStep() {
    const idx = tabOrder.indexOf(settingsTab.value)
    if (idx > 0) settingsTab.value = tabOrder[idx - 1]
  }

  // 音效状态
  const audioEnabled = ref(true)

  const turnCount = ref(0)
  const lastEffect = ref<string>('')
  let lastEffectTimer: number | null = null

  const clearLastEffectDelayed = (delayMs = 2000) => {
    if (lastEffectTimer !== null) {
      clearTimeout(lastEffectTimer)
      lastEffectTimer = null
    }
    lastEffectTimer = window.setTimeout(() => {
      lastEffect.value = ''
      lastEffectTimer = null
    }, delayMs)
  }

  const cancelLastEffectTimer = () => {
    if (lastEffectTimer !== null) {
      clearTimeout(lastEffectTimer)
      lastEffectTimer = null
    }
  }

  const currentPunishment = ref<PunishmentAction | null>(null)
  const currentPunishmentTarget = ref<Player | null>(null)
  const pendingRuleResolution = ref<ResolvedRuleResult | null>(null)

  const { enabled: passDeviceEnabled } = usePassDevicePreference()
  const passDeviceVisible = ref(false)
  const passDevicePlayerIndex = ref<number | null>(null)
  const passDeviceMutedForGame = ref(false)
  let lastPassDevicePlayerIndex = -1
  const passDevicePlayer = computed(() => {
    const index = passDevicePlayerIndex.value
    return index === null ? null : (gameState.players[index] ?? null)
  })

  const trackLocalGameStart = (mode: GameMode, playerCount: number) => {
    gameTelemetry.startGame(buildLocalGameStartData(mode, playerCount))
  }

  watch(gameFinished, (finished, wasFinished) => {
    if (finished && !wasFinished) {
      gameTelemetry.finishGame('completed', turnCount.value)
    }
  })

  // ==================== 单机存档防丢 (Auto-save) ====================
  let snapshotSaveTimer: ReturnType<typeof setTimeout> | null = null

  const saveCurrentSnapshot = () => {
    if (
      !gameStarted.value ||
      gameFinished.value ||
      (activeMode.value !== 'party' && activeMode.value !== 'classic')
    ) {
      return
    }
    const savedGameState = JSON.parse(JSON.stringify(gameState))
    if (savedGameState.gameStatus !== 'finished') {
      savedGameState.gameStatus = 'waiting'
    }
    savedGameState.diceValue = null
    savedGameState.pendingEffect = null
    for (const player of savedGameState.players || []) {
      player.isMoving = false
    }

    saveLocalGameSnapshot({
      gameState: savedGameState,
      turnCount: turnCount.value,
      trapConfig: JSON.parse(JSON.stringify(trapConfig.value)),
      activeMode: activeMode.value,
      partyEventState: partyEventState.value
        ? JSON.parse(JSON.stringify(partyEventState.value))
        : undefined,
      partySession: partySession.value ? JSON.parse(JSON.stringify(partySession.value)) : undefined,
    })
  }

  watch(
    () => [gameState, turnCount.value, activeMode.value, partyEventState.value, partySession.value],
    () => {
      // 仅在游戏进行中保存
      if (
        !gameStarted.value ||
        gameFinished.value ||
        (activeMode.value !== 'party' && activeMode.value !== 'classic')
      ) {
        if (gameFinished.value) {
          clearLocalGameSnapshot()
        }
        return
      }
      if (snapshotSaveTimer) clearTimeout(snapshotSaveTimer)
      snapshotSaveTimer = setTimeout(() => {
        saveCurrentSnapshot()
      }, 1500)
    },
    { deep: true }
  )
  // ================================================================

  const pendingResumeSnapshot = ref<LocalGameSnapshot | null>(null)
  const archivedResumeSnapshot = ref<ArchivedLocalGameSnapshot | null>(null)
  const archivedResumeDismissed = ref(false)

  const resumeCard = computed(() => {
    const snapshot = pendingResumeSnapshot.value
    if (!snapshot) return null
    return {
      timestamp: snapshot.timestamp,
      players: snapshot.gameState.players.map(player => ({
        name: player.name,
        color: player.color,
        position: player.position,
      })),
    }
  })

  const archivedResumeSummary = computed(() => {
    const snapshot = archivedResumeSnapshot.value
    if (!snapshot || archivedResumeDismissed.value) return null
    return {
      timestamp: snapshot.timestamp,
      players: snapshot.gameState.players.map(player => ({
        name: player.name,
        position: player.position,
      })),
    }
  })

  const formatSnapshotTime = (timestamp: number): string => {
    try {
      return new Date(timestamp).toLocaleString(currentLanguageRef.value)
    } catch {
      return new Date(timestamp).toLocaleString()
    }
  }

  const loadResumeSnapshots = () => {
    pendingResumeSnapshot.value = loadLocalGameSnapshot()
    archivedResumeDismissed.value = false
    archivedResumeSnapshot.value = loadArchivedLocalGameSnapshot()
  }

  const restoreLocalGameSnapshot = (snapshot: LocalGameSnapshot) => {
    localGameSession.restoreSnapshot(snapshot.gameState)
    activeMode.value = snapshot.activeMode
    if (snapshot.activeMode) {
      selectedMode.value = snapshot.activeMode
    }
    turnCount.value = snapshot.turnCount
    if (snapshot.trapConfig) {
      trapConfig.value = snapshot.trapConfig
    }
    if (snapshot.partyEventState) {
      partyEventState.value = snapshot.partyEventState as PartyEventState
    }
    if (snapshot.partySession) {
      partyMode.session.value = snapshot.partySession as PartySession
    } else if (snapshot.activeMode === 'party') {
      partyMode.start(snapshot.gameState.players.length)
    }
    clearLocalGameSnapshot()
    gameTelemetry.resumeGame(
      buildLocalGameResumeData(snapshot.activeMode, snapshot.gameState.players.length)
    )
  }

  const continuePendingSnapshot = () => {
    const snapshot = pendingResumeSnapshot.value
    if (!snapshot) return
    pendingResumeSnapshot.value = null
    restoreLocalGameSnapshot(snapshot)
  }

  const abandonPendingSnapshot = () => {
    const snapshot = pendingResumeSnapshot.value
    if (!snapshot) return
    pendingResumeSnapshot.value = null
    archiveLocalGameSnapshot(snapshot)
    clearLocalGameSnapshot()
    archivedResumeDismissed.value = false
    archivedResumeSnapshot.value = loadArchivedLocalGameSnapshot()
    gameTelemetry.abandonResume(
      buildLocalGameResumeData(snapshot.activeMode, snapshot.gameState.players.length)
    )
  }

  const resumeArchivedSnapshot = () => {
    const snapshot = loadArchivedLocalGameSnapshot()
    if (!snapshot) {
      archivedResumeSnapshot.value = null
      return
    }
    clearArchivedLocalGameSnapshot()
    archivedResumeSnapshot.value = null
    restoreLocalGameSnapshot(snapshot)
  }

  const dismissArchivedSnapshot = () => {
    archivedResumeDismissed.value = true
  }

  // 惩罚组合确认状态
  const punishmentCombinations = ref<PunishmentCombination[]>([])
  const punishmentStep = ref<'config' | 'confirm'>('config')

  watch([settingsTab, punishmentStep], () => {
    if (!isMobileView.value) return
    void nextTick(() => {
      window.scrollTo({ top: 0, behavior: 'auto' })
    })
  })

  // 新增效果位置状态
  const effectFromPosition = ref<number | undefined>(undefined)
  const effectToPosition = ref<number | undefined>(undefined)

  const gameOverlays = useGameOverlays()
  const {
    showTakeoffPunishmentDisplay,
    currentTakeoffPunishment,
    currentTakeoffDiceValue,
    currentTakeoffExecutorIndex,
    currentTakeoffTarget,
    currentTakeoffTriggeringPlayer,

    showTrapDisplay,
    showTrapChoiceDisplay,
    currentTrapPunishment,
    currentTrapDescription,
    currentTrapChoiceA,
    currentTrapChoiceB,
    currentTrapVariant,
    currentTrapRouletteTarget,

    showQADisplay,
    currentQAQuestion,
    showDareDisplay,
    currentDareInstruction,

    showBounceDisplay,
    bounceFromPosition,
    bounceTargetPosition,
    bounceFinalPosition,
    bounceOverflowSteps,

    showDoublePunishmentReveal,
    isDoublePunishment,
    pendingDoublePunishment,

    isChainPunishment,
    showChainPunishmentRoll,

    showMercyDecision,
    mercyHalvedStrikes,
    mercySource,
    mercyRequested,
    mercyExecutorPlayer,
    mercyTargetPlayer,

    showTakeoffReliefDisplay,
    failedTakeoffCountForMessage,

    showVictoryScreen,

    resetOverlays,
    getBlockingOverlays,
  } = gameOverlays

  // 执行惩罚的玩家状态
  const currentPunishmentExecutor = ref<Player | null>(null)

  // 机关配置状态
  const trapConfig = ref<TrapAction[]>(GameService.trapsToArray(GAME_CONFIG.DEFAULT_TRAPS))

  const { createPlayersFromSettings, createPlayersForReset } = usePlayerState()
  const { normalizePunishmentConfig } = usePunishmentConfigNormalizer()
  const {
    importFeedbackVisible,
    importFeedbackTitle,
    importFeedbackMessage,
    importFeedbackType,
    showImportSuccess,
    showImportError,
    showError,
    closeImportFeedback,
  } = useImportFeedbackDialog()

  let applyingStoredState = 0

  // 持久化：监听配置变化并保存到 localStorage（12 个月过期）
  watch(
    () => [gameState.boardConfig, gameState.punishmentConfig, trapConfig.value],
    () => {
      if (activeMode.value === 'party' || applyingStoredState > 0) return
      const saved = loadConfig()
      if (
        saved &&
        JSON.stringify([saved.boardConfig, saved.punishmentConfig, saved.trapConfig]) ===
          JSON.stringify([gameState.boardConfig, gameState.punishmentConfig, trapConfig.value])
      )
        return
      // 直接从响应式状态读取，避免类型推断问题
      saveConfig({
        boardConfig: gameState.boardConfig,
        punishmentConfig: gameState.punishmentConfig,
        trapConfig: trapConfig.value,
      })
    },
    { deep: true }
  )

  const selectedPartyScene = ref<PartyScenePreset | 'default'>('default')

  const getCurrentPartyActConstraints = (act: PartyAct): PunishmentConstraints => {
    const scene =
      selectedPartyScene.value === 'default'
        ? undefined
        : GAME_CONFIG.PARTY_SCENE_PRESETS[selectedPartyScene.value]
    return {
      ...getActConstraints(act),
      ...(scene?.actConstraintsOverride?.[act] ?? {}),
    }
  }

  const MAX_EFFECT_CHAIN_COUNT = 5
  const effectChainCount = ref(0)
  const MERCY_MULTIPLIER = 1.5

  const currentPunishmentCountSelection = computed(() => {
    const resolution = pendingRuleResolution.value
    const count = resolution?.kind === 'punishment' ? resolution.count : null
    return count?.kind === 'awaiting_external_count' ? count : null
  })
  const currentPunishmentCountMultiplier = computed(() => {
    const resolution = pendingRuleResolution.value
    return resolution?.kind === 'punishment' ? (resolution.countMultiplier ?? 1) : 1
  })
  const currentPunishmentVariant = computed(() => {
    const resolution = pendingRuleResolution.value
    return resolution?.kind === 'punishment' ? resolution.variant : undefined
  })
  const currentPunishmentVariantPhase = computed(() => {
    const resolution = pendingRuleResolution.value
    return resolution?.kind === 'punishment' ? resolution.variantPhase : undefined
  })
  const canRequestBoardMercy = computed(
    () =>
      !isDoublePunishment.value &&
      !mercyRequested.value &&
      currentPunishmentCountSelection.value === null &&
      currentPunishmentVariant.value === undefined
  )
  const canRequestTakeoffMercy = computed(() => !mercyRequested.value)

  const toMutablePunishmentAction = (punishment: ResolvedPunishmentAction): PunishmentAction => ({
    ...punishment,
    tool: { ...punishment.tool },
    bodyPart: { ...punishment.bodyPart },
    position: {
      ...punishment.position,
      compatibleBodyParts: [...punishment.position.compatibleBodyParts],
    },
  })

  const recordProgress = (event: LocalProgressEvent) => {
    const before = loadLocalProgress()
    localProgress.value = recordLocalProgress(before, event)
    saveLocalProgress(localProgress.value)
    achievementSession.record(before, localProgress.value)
  }

  const recordCompletedPunishment = (resolution: ResolvedPunishmentResult) => {
    if (!isPartyPunishmentCompleted(resolution)) return
    recordProgress({
      kind: 'punishment_completed',
      playerName:
        gameState.players[resolution.targetPlayerIndex]?.name ??
        localeContent.defaultPlayerName(resolution.targetPlayerIndex),
      count: resolution.count.value,
      variant: resolution.variant,
    })
  }

  const announcePartyTokenRewards = (
    previousTokens: readonly number[],
    nextTokens: readonly number[],
    participantPlayerIndices: readonly number[]
  ) => {
    const rewarded = participantPlayerIndices.flatMap(playerIndex => {
      const previous = previousTokens[playerIndex] ?? 0
      const next = nextTokens[playerIndex] ?? 0
      if (next <= previous) return []
      const playerName =
        gameState.players[playerIndex]?.name ?? localeContent.defaultPlayerName(playerIndex)
      return [t('app_party_token_reward', { name: playerName, next })]
    })
    if (rewarded.length === 0) return
    partyRewardNotice.value = rewarded.join(isChineseLocale() ? '；' : '; ')
    if (partyRewardNoticeTimer) clearTimeout(partyRewardNoticeTimer)
    partyRewardNoticeTimer = setTimeout(() => {
      partyRewardNotice.value = ''
      partyRewardNoticeTimer = null
    }, 3_500)
  }

  const recordPartyPunishmentMomentum = (resolution: ResolvedPunishmentResult) => {
    if (!isPartyGame.value || !partySession.value || !isPartyPunishmentCompleted(resolution)) {
      localPartyMomentum.cancel()
      return
    }
    const event = localPartyMomentum.complete()
    if (!event) return
    const previousTokens = partySession.value.tokensRemaining
    const nextSession = partyMode.recordMomentum(event)
    announcePartyTokenRewards(
      previousTokens,
      nextSession.tokensRemaining,
      event.participantPlayerIndices
    )
  }

  const presentResolvedPunishment = (
    punishmentResolution: ResolvedPunishmentResult,
    triggeringPlayer: Player,
    diceValue?: number
  ) => {
    const targetPlayer = gameState.players[punishmentResolution.targetPlayerIndex]
    const executorPlayer =
      punishmentResolution.executorIndex === undefined
        ? null
        : (gameState.players[punishmentResolution.executorIndex] ?? null)
    const displayAction = toMutablePunishmentAction(punishmentResolution.action)
    pendingRuleResolution.value = punishmentResolution

    if (!triggeringPlayer.hasTakenOff) {
      currentTakeoffPunishment.value = displayAction
      currentTakeoffDiceValue.value = diceValue ?? gameState.diceValue ?? 1
      currentTakeoffExecutorIndex.value = punishmentResolution.executorIndex ?? -1
      currentTakeoffTarget.value = targetPlayer
      currentTakeoffTriggeringPlayer.value = triggeringPlayer
      mercyRequested.value = false
      showTakeoffPunishmentDisplay.value = true
      audioService.play('punishment')
      return
    }

    currentPunishment.value = displayAction
    currentPunishmentTarget.value = targetPlayer
    currentPunishmentExecutor.value = executorPlayer
    mercyRequested.value = false
    audioService.play('punishment')
    gameState.gameStatus = 'configuring'
  }

  const recordPartyEventSignal = (signal: PartyEventSignal) => {
    if (!isPartyGame.value) return
    const result = processPartyEventSignal(partyEventState.value, signal, cards =>
      cards.length === 1 ? cards[0] : SecureRandom.choice([...cards])
    )
    partyEventState.value = result.state
    if (result.drawnCard) partyEventQueue.value.push(result.drawnCard)
  }

  const queueBoundPunishmentIfNeeded = (resolution: ResolvedPunishmentResult) => {
    if (
      !isPartyGame.value ||
      (resolution.count.kind === 'fixed' && !isPartyPunishmentCompleted(resolution)) ||
      resolution.variant === 'deferred'
    ) {
      return
    }
    const partnerIndex = getBoundPartnerPlayerIndex(
      partyEventState.value,
      resolution.targetPlayerIndex
    )
    if (partnerIndex === undefined) return
    localPartyMomentum.includeParticipants([resolution.targetPlayerIndex, partnerIndex])
    boundPartyPunishments.value.push(
      Object.freeze({
        ...resolution,
        targetPlayerIndex: partnerIndex,
        executorIndex: resolution.targetPlayerIndex,
        variant: undefined,
        variantPhase: undefined,
      })
    )
  }

  const presentNextBoundPunishment = (): boolean => {
    const resolution = boundPartyPunishments.value.shift()
    if (!resolution) return false
    displayedBoundPunishment.value = true
    const boundName =
      gameState.players[resolution.targetPlayerIndex]?.name ??
      localeContent.defaultPlayerName(resolution.targetPlayerIndex)
    lastEffect.value = t('app_party_bound_punishment', { name: boundName })
    presentResolvedPunishment(
      resolution,
      gameState.players[resolution.actorIndex],
      gameState.diceValue ?? undefined
    )
    return true
  }

  const offerPartyPunishmentInterventionOrPresent = (
    punishmentResolution: ResolvedPunishmentResult,
    triggeringPlayer: Player,
    diceValue?: number
  ) => {
    let resolvedPunishment = punishmentResolution
    if (isPartyGame.value) {
      const targetIndex = resolvedPunishment.targetPlayerIndex
      const targetPlayer = gameState.players[targetIndex]
      const amplifiedByModifier =
        (targetPlayer?.pendingMiniGameMultiplier ?? 0) >= 2 ||
        (partyEventState.value.activePunishmentMultiplier?.multiplier ?? 0) >= 2
      const miniGameModified = consumePartyMiniGameModifier(resolvedPunishment, targetPlayer)
      gameState.players[targetIndex] = miniGameModified.player
      resolvedPunishment = applyPartyEventPunishmentRules(
        partyEventState.value,
        miniGameModified.resolution
      )
      localPartyMomentum.begin({
        participantPlayerIndices: [resolvedPunishment.targetPlayerIndex],
        amplified: amplifiedByModifier,
        chain: isChainPunishment.value,
      })
      if (
        resolvedPunishment.variant === 'mutual' &&
        resolvedPunishment.executorIndex !== undefined
      ) {
        localPartyMomentum.includeParticipants([
          resolvedPunishment.targetPlayerIndex,
          resolvedPunishment.executorIndex,
        ])
      }
      partyTurnHadPunishment.value = true
      recordPartyEventSignal({ kind: 'punishment_resolved' })
    } else {
      localPartyMomentum.cancel()
    }
    const partySessionSnapshot = partySession.value
    if (isPartyGame.value && partySessionSnapshot) {
      const interventionOptions = getPartyPunishmentInterventionOptions(
        resolvedPunishment,
        gameState.players,
        partySessionSnapshot.tokensRemaining,
        partySessionSnapshot.interventionUsedThisTurn !== undefined
      )
      if (interventionOptions.length > 0) {
        pendingRuleResolution.value = resolvedPunishment
        partyPunishmentInterventionResolution.value = resolvedPunishment
        partyPunishmentInterventionOptions.value = interventionOptions
        gameState.gameStatus = 'configuring'
        const targetPlayer = gameState.players[resolvedPunishment.targetPlayerIndex]
        const countLabel =
          resolvedPunishment.count.kind === 'fixed'
            ? t('board_cell_detail_strikes_value', { count: resolvedPunishment.count.value })
            : t('ctrl_count_pending')
        interventionOptions.forEach(option => {
          if (!multiDevice.isRemotePlayer(option.playerIndex)) return
          multiDevice.requestAction(option.playerIndex, {
            type: 'punishment_intervention',
            targetName: targetPlayer?.name ?? t('app_current_player'),
            countLabel,
            actions: option.actions,
            transferTargets: option.transferTargetPlayerIndices.map(targetPlayerIndex => ({
              playerIndex: targetPlayerIndex,
              playerName:
                gameState.players[targetPlayerIndex]?.name ??
                localeContent.defaultPlayerName(targetPlayerIndex),
            })),
          })
        })
        return
      }
    }

    queueBoundPunishmentIfNeeded(resolvedPunishment)
    presentResolvedPunishment(resolvedPunishment, triggeringPlayer, diceValue)
  }

  const handleMercyRequest = (source: 'board' | 'takeoff') => {
    const punishment = source === 'board' ? currentPunishment.value : currentTakeoffPunishment.value
    if (!punishment || punishment.strikes == null) return

    const progressTarget =
      source === 'board'
        ? currentPunishmentTarget.value
        : gameState.players[gameState.currentPlayerIndex]
    recordProgress({
      kind: 'mercy_requested',
      playerName:
        progressTarget?.name ?? localeContent.defaultPlayerName(gameState.currentPlayerIndex),
    })

    mercySource.value = source
    mercyHalvedStrikes.value = Math.ceil(punishment.strikes / 2)
    mercyTargetPlayer.value =
      source === 'board'
        ? currentPunishmentTarget.value
        : (gameState.players[gameState.currentPlayerIndex] ?? null)
    if (source === 'board') {
      mercyExecutorPlayer.value = currentPunishmentExecutor.value
    } else {
      const idx = currentTakeoffExecutorIndex.value
      mercyExecutorPlayer.value =
        idx >= 0 && idx < gameState.players.length ? gameState.players[idx] : null
    }
    showMercyDecision.value = true
  }

  const handleMercyResult = (accepted: boolean) => {
    showMercyDecision.value = false
    mercyRequested.value = true

    if (!accepted) return

    const targetPlayer =
      mercySource.value === 'board'
        ? currentPunishmentTarget.value
        : gameState.players[gameState.currentPlayerIndex]
    if (!targetPlayer) return

    const punishmentResolution = pendingRuleResolution.value
    if (
      punishmentResolution?.kind !== 'punishment' ||
      punishmentResolution.count.kind !== 'fixed'
    ) {
      return
    }
    const halvedResolution = scaleResolvedPunishmentCount(punishmentResolution, 0.5)
    pendingRuleResolution.value = halvedResolution
    const halvedAction = toMutablePunishmentAction(halvedResolution.action)

    if (mercySource.value === 'board') {
      currentPunishment.value = halvedAction
    } else {
      currentTakeoffPunishment.value = halvedAction
    }

    targetPlayer.pendingMercyMultiplier = MERCY_MULTIPLIER
  }

  const resetEffectChainCount = () => {
    effectChainCount.value = 0
  }

  const getCellEffectByPosition = (position: number) => {
    const targetCell = gameState.board.find(cell => cell.position === position)
    return targetCell?.effect
  }

  interface LandingEffectPayload {
    currentPlayer: Player
    fromPosition: number
    newPosition: number
    punishment?: PunishmentAction
    cellEffect?: BoardCell['effect']
    diceValue?: number
  }

  const pendingPartyLanding = ref<LandingEffectPayload | null>(null)

  const handleLandingCellEffect = async (
    {
      currentPlayer,
      fromPosition,
      newPosition,
      punishment,
      cellEffect,
      diceValue,
    }: LandingEffectPayload,
    allowPartyChoice = true
  ) => {
    const resolvedCellEffect = cellEffect ?? getCellEffectByPosition(newPosition)
    const resolvedPunishment =
      punishment ||
      (resolvedCellEffect?.type === 'punishment' || resolvedCellEffect?.type === 'chain_punishment'
        ? resolvedCellEffect.punishment
        : undefined)

    // 标记连锁惩罚格
    if (resolvedCellEffect?.type === 'chain_punishment') {
      isChainPunishment.value = true
    } else {
      isChainPunishment.value = false
    }

    const hasLandingTrigger =
      Boolean(resolvedPunishment) ||
      Boolean(resolvedCellEffect && resolvedCellEffect.type !== 'bounce')

    if (hasLandingTrigger) {
      if (effectChainCount.value >= MAX_EFFECT_CHAIN_COUNT) {
        lastEffect.value = t('app_chain_limit_exceeded', { max: MAX_EFFECT_CHAIN_COUNT })
        await continueAfterMove()
        return
      }
      effectChainCount.value++
      if (isPartyGame.value) partyMode.recordChain(effectChainCount.value)
      recordProgress({ kind: 'chain_recorded', length: effectChainCount.value })
    }

    if (resolvedPunishment) {
      const partySessionSnapshot = partySession.value
      const actConstraints =
        isPartyGame.value && partySessionSnapshot
          ? getCurrentPartyActConstraints(partySessionSnapshot.act)
          : undefined
      const actAwarePunishment =
        actConstraints !== undefined
          ? createCompatiblePunishmentAction(gameState.punishmentConfig, undefined, actConstraints)
          : resolvedPunishment
      const partyChoiceSource = currentPlayer.hasTakenOff ? 'board_punishment' : 'takeoff_failure'
      const partyChoiceCellType =
        resolvedCellEffect?.type === 'chain_punishment' ? 'chain_punishment' : 'punishment'
      const canSpendChoiceToken =
        partySessionSnapshot !== null &&
        (partySessionSnapshot.tokensRemaining[gameState.currentPlayerIndex] ?? 0) > 0 &&
        partySessionSnapshot.interventionUsedThisTurn === undefined

      if (
        allowPartyChoice &&
        isPartyGame.value &&
        canSpendChoiceToken &&
        isPartyPunishmentChoiceEligible({
          source: partyChoiceSource,
          cellType: partyChoiceCellType,
          action: actAwarePunishment,
        })
      ) {
        try {
          const choices = createPartyPunishmentChoices(
            gameState.punishmentConfig,
            undefined,
            actConstraints
          )
          partyPunishmentChoices.value = choices
          if (multiDevice.isRemotePlayer(gameState.currentPlayerIndex)) {
            multiDevice.requestAction(gameState.currentPlayerIndex, {
              type: 'punishment_choice',
              choiceA: choices[0].description,
              choiceB: choices[1].description,
            })
          }
          pendingPartyLanding.value = {
            currentPlayer,
            fromPosition,
            newPosition,
            punishment: actAwarePunishment,
            cellEffect,
            diceValue,
          }
          return
        } catch {
          // A very narrow custom configuration may not contain two distinct choices.
        }
      }

      const actorIndex = gameState.currentPlayerIndex
      const punishmentVariant =
        currentPlayer.hasTakenOff && isPartyGame.value && partySessionSnapshot
          ? pickPunishmentVariant(
              partySessionSnapshot.act,
              undefined,
              getUnlockedPartyContent(localProgress.value).punishmentVariants
            )
          : undefined
      const punishmentResolution = !currentPlayer.hasTakenOff
        ? resolveRule({
            source: 'takeoff_failure',
            actorIndex,
            players: gameState.players,
            punishmentConfig: gameState.punishmentConfig,
            punishmentAction: actAwarePunishment,
            diceValue: diceValue ?? gameState.diceValue ?? undefined,
            punishmentVariant,
          })
        : resolveRule({
            source: 'board_punishment',
            actorIndex,
            players: gameState.players,
            punishmentConfig: gameState.punishmentConfig,
            boardAction: actAwarePunishment,
            diceValue: diceValue ?? gameState.diceValue ?? undefined,
            punishmentVariant,
          })
      const targetPlayer = gameState.players[punishmentResolution.targetPlayerIndex]
      if (punishmentResolution.countMultiplier) {
        targetPlayer.pendingMercyMultiplier = undefined
      }

      offerPartyPunishmentInterventionOrPresent(punishmentResolution, currentPlayer, diceValue)
      return
    }

    if (resolvedCellEffect && resolvedCellEffect.type === 'trap') {
      const trapResolution = resolveRule({
        source: 'trap',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        effect: resolvedCellEffect,
      })
      pendingRuleResolution.value = trapResolution
      currentTrapDescription.value = trapResolution.description || t('board_cell_detail_trap')
      currentTrapVariant.value = trapResolution.trapVariant
      currentTrapChoiceA.value = trapResolution.choiceA ?? ''
      currentTrapChoiceB.value = trapResolution.choiceB ?? ''
      currentTrapRouletteTarget.value =
        trapResolution.rouletteTargetIndex !== undefined
          ? (gameState.players[trapResolution.rouletteTargetIndex] ?? null)
          : null

      const miniGameKind =
        trapResolution.trapVariant === 'mini_game_reaction'
          ? 'reaction'
          : trapResolution.trapVariant === 'mini_game_memory'
            ? 'memory'
            : trapResolution.trapVariant === 'mini_game_quiz'
              ? 'quick_quiz'
              : undefined
      if (miniGameKind) {
        currentPartyMiniGameKind.value = miniGameKind
        currentPartyMiniGameSource.value = 'trap'
        gameState.gameStatus = 'configuring'
        return
      }

      const usesChoiceOverlay =
        trapResolution.trapVariant === 'choice' ||
        trapResolution.trapVariant === 'roulette' ||
        trapResolution.trapVariant === 'all_players'
      if (usesChoiceOverlay) {
        showTrapChoiceDisplay.value = true
      } else {
        showTrapDisplay.value = true
      }
      audioService.play('trap')
      return
    }

    if (resolvedCellEffect && resolvedCellEffect.type === 'qa') {
      const qaResolution = resolveRule({
        source: 'qa',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        effect: resolvedCellEffect,
      })
      pendingRuleResolution.value = qaResolution
      currentQAQuestion.value = qaResolution.question
      showQADisplay.value = true
      return
    }

    if (resolvedCellEffect && resolvedCellEffect.type === 'dare') {
      const dareResolution = resolveRule({
        source: 'dare',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        effect: resolvedCellEffect,
      })
      pendingRuleResolution.value = dareResolution
      currentDareInstruction.value = dareResolution.instruction
      showDareDisplay.value = true
      return
    }

    if (resolvedCellEffect && resolvedCellEffect.type === 'bounce') {
      pendingRuleResolution.value = resolveRule({
        source: 'cell_effect',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        effect: resolvedCellEffect,
      })
      bounceFromPosition.value = fromPosition
      bounceTargetPosition.value = fromPosition + (diceValue ?? gameState.diceValue ?? 1)
      bounceFinalPosition.value = newPosition
      bounceOverflowSteps.value = resolvedCellEffect.value
      showBounceDisplay.value = true
      return
    }

    if (
      resolvedCellEffect &&
      resolvedCellEffect.type !== 'punishment' &&
      (resolvedCellEffect.type === 'move' ||
        resolvedCellEffect.type === 'reverse' ||
        resolvedCellEffect.type === 'restart' ||
        resolvedCellEffect.type === 'rest')
    ) {
      if (resolvedCellEffect.type === 'move' && resolvedCellEffect.value > 0) {
        audioService.play('bonus')
      }
      // 到达第1格（飞机场）时，不显示效果确认弹窗
      if (newPosition === 1) {
        pendingRuleResolution.value = null
        await continueAfterMove()
        return
      }

      const effectType = resolvedCellEffect.type as 'move' | 'reverse' | 'restart' | 'rest'
      const finalPosition =
        newPosition +
        (effectType === 'move'
          ? resolvedCellEffect.value
          : effectType === 'reverse'
            ? -resolvedCellEffect.value
            : effectType === 'restart'
              ? -newPosition
              : 0)

      const effectResolution = resolveRule({
        source: 'cell_effect',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        effect: {
          type: effectType,
          value: resolvedCellEffect.value,
          description: getThreeStepMoveDescription(
            fromPosition,
            newPosition,
            finalPosition,
            effectType
          ),
        },
      })
      pendingRuleResolution.value = effectResolution
      gameState.pendingEffect = {
        type: effectType,
        value: resolvedCellEffect.value,
        description: effectResolution.effect.description,
      }
      effectFromPosition.value = fromPosition
      effectToPosition.value = newPosition
      gameState.gameStatus = 'showing_effect'
      return
    }

    pendingRuleResolution.value = null
    await continueAfterMove()
  }

  const resolvePartyPunishmentChoice = async (selectedIndex?: number) => {
    const pendingLanding = pendingPartyLanding.value
    if (!pendingLanding) return
    const selectedPunishment =
      selectedIndex === undefined
        ? pendingLanding.punishment
        : partyPunishmentChoices.value[selectedIndex]

    pendingPartyLanding.value = null
    partyPunishmentChoices.value = []

    if (selectedIndex !== undefined) {
      partyMode.spendToken(gameState.currentPlayerIndex, 'punishment_choice')
    }

    await handleLandingCellEffect({ ...pendingLanding, punishment: selectedPunishment }, false)
  }

  const resolvePartyPunishmentIntervention = async (
    intervention?: PartyPunishmentInterventionDecision
  ) => {
    const originalResolution = partyPunishmentInterventionResolution.value
    if (!originalResolution) return

    partyPunishmentInterventionOptions.value.forEach(option => {
      multiDevice.clearPendingAction(option.playerIndex)
    })
    multiDevice.broadcastStateToAll()
    partyPunishmentInterventionResolution.value = null
    partyPunishmentInterventionOptions.value = []

    if (!intervention) {
      presentResolvedPunishment(
        originalResolution,
        gameState.players[originalResolution.actorIndex],
        gameState.diceValue ?? undefined
      )
      return
    }

    try {
      const outcome = applyPartyPunishmentIntervention(
        originalResolution,
        intervention,
        gameState.players.length
      )
      partyMode.spendToken(outcome.spentByPlayerIndex, outcome.action)
      const playerName =
        gameState.players[outcome.spentByPlayerIndex]?.name ??
        localeContent.defaultPlayerName(outcome.spentByPlayerIndex)

      if (!outcome.resolution) {
        localPartyMomentum.cancel()
        lastEffect.value = t('app_party_immune_used', { name: playerName })
        pendingRuleResolution.value = null
        gameState.gameStatus = 'waiting'
        await continueAfterPunishment()
        return
      }

      if (outcome.action === 'amplify') localPartyMomentum.markAmplified()
      localPartyMomentum.setParticipants([outcome.resolution.targetPlayerIndex])
      if (
        outcome.resolution.variant === 'mutual' &&
        outcome.resolution.executorIndex !== undefined
      ) {
        localPartyMomentum.includeParticipants([
          outcome.resolution.targetPlayerIndex,
          outcome.resolution.executorIndex,
        ])
      }
      const resolvedTarget = gameState.players[outcome.resolution.targetPlayerIndex]
      const targetName =
        resolvedTarget?.name ??
        localeContent.defaultPlayerName(outcome.resolution.targetPlayerIndex)
      lastEffect.value =
        outcome.action === 'transfer'
          ? t('app_party_transfer_used', { name: playerName, target: targetName })
          : t('app_party_amplify_used', { name: playerName })
      queueBoundPunishmentIfNeeded(outcome.resolution)
      presentResolvedPunishment(
        outcome.resolution,
        gameState.players[outcome.resolution.actorIndex],
        gameState.diceValue ?? undefined
      )
    } catch (error) {
      console.error('处理惩罚筹码干预时发生错误:', error)
      presentResolvedPunishment(
        originalResolution,
        gameState.players[originalResolution.actorIndex],
        gameState.diceValue ?? undefined
      )
    }
  }

  const handlePunishmentVariantAction = async (
    action:
      | { type: 'conditional'; conditionMet: boolean; condition: string }
      | { type: 'defer'; selectedCount?: number }
  ) => {
    const currentResolution = pendingRuleResolution.value
    if (currentResolution?.kind !== 'punishment') return

    if (action.type === 'conditional') {
      const resolved = resolveConditionalPunishment(currentResolution, action.conditionMet)
      pendingRuleResolution.value = resolved
      currentPunishment.value = toMutablePunishmentAction(resolved.action)
      lastEffect.value = action.conditionMet
        ? t('app_party_condition_met', { condition: action.condition })
        : t('app_party_condition_failed', { condition: action.condition })
      return
    }

    let fixedResolution = currentResolution
    if (fixedResolution.count.kind === 'awaiting_external_count') {
      if (action.selectedCount === undefined) return
      fixedResolution = finalizePunishmentCount(fixedResolution, action.selectedCount)
    }
    const deferredResolution = createDeferredPunishment(fixedResolution)
    deferredPartyPunishments.value.push({
      resolution: deferredResolution,
      momentum: localPartyMomentum.defer(),
    })
    const targetName =
      gameState.players[deferredResolution.targetPlayerIndex]?.name ??
      localeContent.defaultPlayerName(deferredResolution.targetPlayerIndex)
    lastEffect.value = t('app_party_defer_queued', { name: targetName })
    await skipPunishment()
  }

  const presentNextDeferredPunishment = (): boolean => {
    const queueIndex = deferredPartyPunishments.value.findIndex(
      deferred => deferred.resolution.targetPlayerIndex === gameState.currentPlayerIndex
    )
    if (queueIndex < 0) return false

    const [deferred] = deferredPartyPunishments.value.splice(queueIndex, 1)
    if (!deferred) return false
    const { resolution, momentum } = deferred
    if (momentum) localPartyMomentum.resume(momentum)
    displayedPunishmentResumesTurn.value = true
    const triggeringPlayer = gameState.players[resolution.actorIndex]
    presentResolvedPunishment(resolution, triggeringPlayer, gameState.diceValue ?? undefined)
    const currentTargetName =
      gameState.players[resolution.targetPlayerIndex]?.name ??
      localeContent.defaultPlayerName(resolution.targetPlayerIndex)
    lastEffect.value = t('app_party_defer_executed', { name: currentTargetName })
    return true
  }

  // 计算属性
  const hasActiveForcedOverlay = computed(
    () =>
      Boolean(currentPunishment.value) ||
      showTakeoffPunishmentDisplay.value ||
      showTrapDisplay.value ||
      showTrapChoiceDisplay.value ||
      showQADisplay.value ||
      showDareDisplay.value ||
      showBounceDisplay.value ||
      showDoublePunishmentReveal.value ||
      showChainPunishmentRoll.value ||
      showMercyDecision.value ||
      showTakeoffReliefDisplay.value ||
      partyInteractionBlocking.value ||
      gameState.gameStatus === 'showing_effect'
  )

  const canRollDice = computed(() => {
    return (
      gameStarted.value &&
      !gameFinished.value &&
      gameState.gameStatus === 'waiting' &&
      !sessionPaused.value &&
      !hasActiveForcedOverlay.value &&
      !passDeviceVisible.value
    )
  })

  const canPauseSession = computed(
    () =>
      gameStarted.value &&
      !gameFinished.value &&
      (gameState.gameStatus === 'waiting' ||
        gameState.gameStatus === 'configuring' ||
        hasActiveForcedOverlay.value)
  )

  const isConfigValid = computed(() => {
    return GameService.validatePunishmentConfig(gameState.punishmentConfig).isValid
  })

  const isBoardConfigValid = computed(() => {
    return GameService.validateBoardConfig(gameState.boardConfig)
  })

  const isTrapConfigValid = computed(() => {
    return validateTrapConfig(trapConfig.value)
  })

  const stepCompleted = computed(() => ({
    board: isBoardConfigValid.value,
    punishment: isConfigValid.value,
    trap: isTrapConfigValid.value,
  }))

  const allConfigValid = computed(() => {
    return isBoardConfigValid.value && isConfigValid.value && isTrapConfigValid.value
  })

  // UI辅助方法
  const getStatusSeverity = (status: string) => {
    switch (status) {
      case 'waiting':
        return 'info'
      case 'rolling':
        return 'warning'
      case 'moving':
        return 'warning'
      case 'finished':
        return 'success'
      case 'showing_effect':
        return 'warning'
      default:
        return 'info'
    }
  }

  // 页面导航
  const showIntro = () => {
    localGameSession.showIntro()
  }

  const recoverStalledMovement = () => {
    console.warn('检测到移动状态异常，正在恢复当前对局...')
    localGameSession.recoverStalledMovement()
    devLog('卡住的移动状态已恢复')
  }

  const healthCheckIntervalId = ref<number | null>(null)
  const movingStateEnteredAt = ref<number | null>(null)
  const playerMovingTimeoutMap = new Map<number, number>()

  const clearAllPlayerMovingTimeouts = () => {
    playerMovingTimeoutMap.forEach(timeoutId => {
      clearTimeout(timeoutId)
    })
    playerMovingTimeoutMap.clear()
  }

  // 状态检查机制
  const checkGameStateHealth = () => {
    const blockingOverlays = getBlockingOverlays(
      sessionPaused.value,
      partyInteractionBlocking.value
    )

    // 检查是否卡在 moving 或 rolling 状态超过 5 秒
    if (
      (gameState.gameStatus === 'moving' || gameState.gameStatus === 'rolling') &&
      !hasBlockingOverlay(blockingOverlays)
    ) {
      if (movingStateEnteredAt.value === null) {
        movingStateEnteredAt.value = Date.now()
      } else if (
        shouldRecoverMovingState(
          gameState.gameStatus,
          Date.now() - movingStateEnteredAt.value,
          blockingOverlays
        )
      ) {
        console.warn(`检测到游戏卡在${gameState.gameStatus}状态超过5秒，正在重置...`)
        movingStateEnteredAt.value = null
        recoverStalledMovement()
      }
    } else {
      movingStateEnteredAt.value = null
    }

    // 检查玩家移动状态是否异常
    gameState.players.forEach(player => {
      if (player.isMoving) {
        if (!playerMovingTimeoutMap.has(player.id)) {
          const timeoutId = window.setTimeout(() => {
            playerMovingTimeoutMap.delete(player.id)
            if (player.isMoving) {
              console.warn(`玩家 ${player.name} 的移动状态异常，正在清除...`)
              player.isMoving = false
            }
          }, 3000)
          playerMovingTimeoutMap.set(player.id, timeoutId)
        }
      } else {
        const timeoutId = playerMovingTimeoutMap.get(player.id)
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId)
          playerMovingTimeoutMap.delete(player.id)
        }
      }
    })
  }

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    console.error('未处理的Promise错误:', event.reason)
  }

  const handleGlobalError = (event: ErrorEvent) => {
    console.error('全局错误:', event.error)
  }

  // 添加全局错误监听
  const toggleAudio = () => {
    audioEnabled.value = audioService.toggle()
  }

  onMounted(() => {
    audioService.init()
    audioEnabled.value = audioService.enabled

    window.addEventListener('resize', onWindowResize)
    window.addEventListener('unhandledrejection', handleUnhandledRejection)

    // 监听全局错误
    window.addEventListener('error', handleGlobalError)

    // 定期检查游戏状态健康度
    healthCheckIntervalId.value = window.setInterval(checkGameStateHealth, 2000) // 每2秒检查一次

    // 初始化 Supabase Auth（非阻塞）
    authSetup.initAuth()

    // 组件挂载时初始化游戏
    initializeGame()

    // 初始化后尝试读取本地缓存配置并应用
    const cached = loadConfig()
    if (cached) {
      let shouldRepairCachedConfig = false
      if (cached.boardConfig) {
        // 向后兼容：旧配置可能缺少 chainPunishmentCells
        if (cached.boardConfig.chainPunishmentCells === undefined) {
          cached.boardConfig.chainPunishmentCells = 0
        }
        if (GameService.validateBoardConfig(cached.boardConfig)) {
          gameState.boardConfig = cached.boardConfig
          devLog('已加载棋盘配置:', cached.boardConfig)
        } else {
          shouldRepairCachedConfig = true
          console.warn('忽略不兼容的旧棋盘配置，已恢复默认棋盘')
        }
      }
      if (cached.punishmentConfig) {
        gameState.punishmentConfig = normalizePunishmentConfig(cached.punishmentConfig)
        devLog('已加载惩罚配置:', gameState.punishmentConfig)
      }
      if (cached.trapConfig) {
        trapConfig.value = cached.trapConfig
        devLog('已加载机关配置:', cached.trapConfig)
      }

      if (shouldRepairCachedConfig) {
        saveConfig({
          boardConfig: gameState.boardConfig,
          punishmentConfig: gameState.punishmentConfig,
          trapConfig: trapConfig.value,
        })
      }

      // 根据缓存重新生成棋盘
      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
    }

    // 加载玩家设置
    const cachedPlayerSettings = loadPlayerSettings()
    if (cachedPlayerSettings) {
      devLog('已加载玩家设置:', cachedPlayerSettings)
      gameState.players = createPlayersFromSettings(cachedPlayerSettings)
    }

    // 页面刷新或关闭前同步刷入快照
    window.addEventListener('beforeunload', saveCurrentSnapshot)

    // 未完成对局改用应用内卡片确认，不再阻塞浏览器原生弹窗。
    loadResumeSnapshots()

    // 将游戏状态暴露到全局作用域，方便调试
    if (import.meta.env.DEV) {
      const debugWindow = window as typeof window & {
        gameState: typeof gameState
        trapConfig: typeof trapConfig
        gameStarted: typeof gameStarted
        gameFinished: typeof gameFinished
        turnCount: typeof turnCount
        lastEffect: typeof lastEffect
        currentPunishment: typeof currentPunishment
        punishmentCombinations: typeof punishmentCombinations
        punishmentStep: typeof punishmentStep
        effectFromPosition: typeof effectFromPosition
        effectToPosition: typeof effectToPosition
        showTakeoffPunishmentDisplay: typeof showTakeoffPunishmentDisplay
        currentTakeoffPunishment: typeof currentTakeoffPunishment
        currentTakeoffDiceValue: typeof currentTakeoffDiceValue
        currentTakeoffExecutorIndex: typeof currentTakeoffExecutorIndex
        currentPunishmentExecutor: typeof currentPunishmentExecutor
        currentPunishmentTarget: typeof currentPunishmentTarget
        pendingRuleResolution: typeof pendingRuleResolution
        sessionPaused: typeof sessionPaused
        showTrapDisplay: typeof showTrapDisplay
        currentTrapPunishment: typeof currentTrapPunishment
        currentTrapDescription: typeof currentTrapDescription
        checkGameStateHealth: typeof checkGameStateHealth
        selectedMode: typeof selectedMode
        activeMode: typeof activeMode
        partyMode: typeof partyMode
        partyEventQueue: typeof partyEventQueue
        recordProgress: typeof recordProgress
        finishGameWithPlayer: typeof finishGameWithPlayer
        completePartyTurnForPlayer: typeof completePartyTurnForPlayer
        resolveNaturalVictory: typeof resolveNaturalVictory
        offerPartyPunishmentInterventionOrPresent: typeof offerPartyPunishmentInterventionOrPresent
      }

      debugWindow.gameState = gameState
      debugWindow.trapConfig = trapConfig
      debugWindow.gameStarted = gameStarted
      debugWindow.gameFinished = gameFinished
      debugWindow.turnCount = turnCount
      debugWindow.lastEffect = lastEffect
      debugWindow.currentPunishment = currentPunishment
      debugWindow.punishmentCombinations = punishmentCombinations
      debugWindow.punishmentStep = punishmentStep
      debugWindow.effectFromPosition = effectFromPosition
      debugWindow.effectToPosition = effectToPosition
      debugWindow.showTakeoffPunishmentDisplay = showTakeoffPunishmentDisplay
      debugWindow.currentTakeoffPunishment = currentTakeoffPunishment
      debugWindow.currentTakeoffDiceValue = currentTakeoffDiceValue
      debugWindow.currentTakeoffExecutorIndex = currentTakeoffExecutorIndex
      debugWindow.currentPunishmentExecutor = currentPunishmentExecutor
      debugWindow.currentPunishmentTarget = currentPunishmentTarget
      debugWindow.pendingRuleResolution = pendingRuleResolution
      debugWindow.sessionPaused = sessionPaused
      debugWindow.showTrapDisplay = showTrapDisplay
      debugWindow.currentTrapPunishment = currentTrapPunishment
      debugWindow.currentTrapDescription = currentTrapDescription
      debugWindow.checkGameStateHealth = checkGameStateHealth
      debugWindow.selectedMode = selectedMode
      debugWindow.activeMode = activeMode
      debugWindow.partyMode = partyMode
      debugWindow.partyEventQueue = partyEventQueue
      debugWindow.recordProgress = recordProgress
      debugWindow.finishGameWithPlayer = finishGameWithPlayer
      debugWindow.completePartyTurnForPlayer = completePartyTurnForPlayer
      debugWindow.resolveNaturalVictory = resolveNaturalVictory
      debugWindow.offerPartyPunishmentInterventionOrPresent =
        offerPartyPunishmentInterventionOrPresent
    }

    // 从localStorage恢复设置
    const savedAutoGuide = localStorage.getItem('autoGuideEnabled')
    if (savedAutoGuide !== null) {
      autoGuideEnabled.value = savedAutoGuide === 'true'
    }

    const savedGuideStatus = localStorage.getItem('hasShownGuide')
    if (savedGuideStatus) {
      try {
        const guideStatus = JSON.parse(savedGuideStatus)
        hasShownGuide.value = new Set(guideStatus)
      } catch (e) {
        console.warn('无法解析引导状态:', e)
      }
    }

    // One render-aware request; disposal also guards this queued nextTick.
    void nextTick(() => showAutoGuide())
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', onWindowResize)
    window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    window.removeEventListener('error', handleGlobalError)
    window.removeEventListener('beforeunload', saveCurrentSnapshot)

    if (snapshotSaveTimer) {
      clearTimeout(snapshotSaveTimer)
      snapshotSaveTimer = null
    }

    guideScheduler.dispose()
    destroyGuide()

    cancelLastEffectTimer()

    if (healthCheckIntervalId.value !== null) {
      clearInterval(healthCheckIntervalId.value)
      healthCheckIntervalId.value = null
    }
    clearAllPlayerMovingTimeouts()
    if (partyRewardNoticeTimer) clearTimeout(partyRewardNoticeTimer)
  })

  // 初始化游戏
  const initializeGame = () => {
    if (gameStarted.value && !gameFinished.value) {
      gameTelemetry.finishGame('user_ended', turnCount.value)
    }
    achievementSession.reset()
    gameState.players = GameService.createPlayers()
    gameState.currentPlayerIndex = 0
    gameState.diceValue = null
    gameState.gameStatus = 'intro'
    gameState.winner = null
    // Use locale-appropriate defaults so non-Chinese players get English content
    gameState.punishmentConfig = JSON.parse(JSON.stringify(localeContentRef.value.punishmentConfig))
    gameState.boardConfig = GameService.createBoardConfig()
    gameState.pendingEffect = null
    trapConfig.value = localeContentRef.value.standardTraps.map(trap => ({ ...trap }))

    // 在配置设置后创建棋盘
    gameState.board = GameService.createBoard(
      gameState.punishmentConfig,
      gameState.boardConfig,
      trapConfig.value
    )

    gameStarted.value = false
    gameFinished.value = false
    sessionPaused.value = false
    activeMode.value = null
    activePartyStudioConfig.value = null
    activePartyStartConfig.value = null
    classicConfigSnapshot.value = null
    partyMode.clear()
    localPartyMomentum.cancel()
    partyRewardNotice.value = ''
    partyDiceDecisionVisible.value = false
    partyPunishmentChoices.value = []
    partyPunishmentInterventionResolution.value = null
    partyPunishmentInterventionOptions.value = []
    pendingPartyLanding.value = null
    deferredPartyPunishments.value = []
    displayedPunishmentResumesTurn.value = false
    boundPartyPunishments.value = []
    displayedBoundPunishment.value = false
    partyEventQueue.value = []
    currentPartyEvent.value = null
    partyTurnHadPunishment.value = false
    currentPartyMiniGameKind.value = null
    currentPartyMiniGameSource.value = null
    partyTieCandidates.value = []
    turnCount.value = 0
    cancelLastEffectTimer()
    lastEffect.value = ''
    currentPunishment.value = null
    currentPunishmentExecutor.value = null // 清除执行惩罚的玩家
    currentPunishmentTarget.value = null
    pendingRuleResolution.value = null

    // 清除惩罚组合确认状态
    punishmentCombinations.value = []
    punishmentStep.value = 'config'
    resetEffectChainCount()
    resetOverlays()
    clearAllPlayerMovingTimeouts()
    partyEventState.value = createPartyEventState(loadPartyEventDeck())
  }

  // 更新惩罚配置
  const updatePunishmentConfig = (config: PunishmentConfig) => {
    gameState.punishmentConfig = config
    // 重新创建棋盘以应用新的惩罚配置
    gameState.board = GameService.createBoard(config, gameState.boardConfig, trapConfig.value)
  }

  // 更新棋盘配置
  const updateBoardConfig = (config: BoardConfig) => {
    gameState.boardConfig = config
    // 重新创建棋盘以应用新的棋盘配置
    gameState.board = GameService.createBoard(gameState.punishmentConfig, config, trapConfig.value)
  }

  // 更新机关配置
  const updateTrapConfig = (traps: TrapAction[]) => {
    trapConfig.value = traps.map(trap => ({ ...trap }))
    if (!validateTrapConfig(traps)) return
    // 重新创建棋盘以应用新的机关配置
    gameState.board = GameService.createBoard(
      gameState.punishmentConfig,
      gameState.boardConfig,
      traps
    )
  }

  const handleModeSelected = (mode: GameMode) => {
    selectedMode.value = mode
    saveGameMode(mode)
  }

  const handleLanguageChanged = (lang: string) => {
    devLog('语言已切换:', lang)
    // Sync locale-appropriate punishment config and traps so tool/body-part/position
    // names reflect the newly selected language immediately.
    gameState.punishmentConfig = JSON.parse(JSON.stringify(localeContentRef.value.punishmentConfig))
    trapConfig.value = localeContentRef.value.standardTraps.map(trap => ({ ...trap }))
    if (!gameStarted.value) {
      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
    }
  }

  const cloneConfig = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

  const startPartyGame = (playerConfig: PartyStartConfig): boolean => {
    const standardSnapshot = createStandardConfigSnapshot({
      boardConfig: cloneConfig(gameState.boardConfig),
      punishmentConfig: cloneConfig(gameState.punishmentConfig),
      traps: cloneConfig(trapConfig.value),
    })
    const partySnapshot = createModeConfig('party', standardSnapshot)
    const nextClassicSnapshot = {
      boardConfig: cloneConfig(standardSnapshot.boardConfig),
      punishmentConfig: cloneConfig(standardSnapshot.punishmentConfig),
      trapConfig: cloneConfig(standardSnapshot.traps),
    }
    const sceneKey = playerConfig.scenePreset ?? 'default'
    const scene = sceneKey !== 'default' ? GAME_CONFIG.PARTY_SCENE_PRESETS[sceneKey] : undefined
    const studio = playerConfig.studioConfig?.enabled ? playerConfig.studioConfig : undefined
    const nextBoardConfig = studio?.boardConfig
      ? cloneConfig(studio.boardConfig)
      : scene
        ? applyBoardConfigOverlay(partySnapshot.boardConfig, {
            ...scene.boardConfig,
            // 内置场景只覆盖格子构成；用户选择的棋盘大小必须继续生效。
            totalCells: partySnapshot.boardConfig.totalCells,
          })
        : cloneConfig(partySnapshot.boardConfig)
    const nextPunishmentConfig = cloneConfig(partySnapshot.punishmentConfig)

    const unlockedPartyContent = getUnlockedPartyContent(localProgress.value)
    // Use locale-appropriate party traps so English-locale players see English descriptions
    const localePartyTraps = localeContent.partyTraps
    const partyTraps =
      sceneKey === 'intimate'
        ? localePartyTraps.filter(trap => trap.trapVariant !== 'all_players')
        : [...localePartyTraps]
    const nextTraps = partyTraps.filter(
      trap =>
        !trap.trapVariant?.startsWith('mini_game_') ||
        unlockedPartyContent.miniGameTraps.includes(trap.trapVariant)
    )

    const constraintsFor = (act: PartyAct): PunishmentConstraints => ({
      ...getActConstraints(act),
      ...(scene?.actConstraintsOverride?.[act] ?? {}),
    })
    const warmupConstraints = constraintsFor('warmup')
    if (warmupConstraints.doublePunishmentChance !== undefined) {
      nextPunishmentConfig.doublePunishmentChance = warmupConstraints.doublePunishmentChance
    }

    const partyBoardConfig = createModeConfig(
      'party',
      createStandardConfigSnapshot({
        boardConfig: cloneConfig(nextBoardConfig),
        punishmentConfig: cloneConfig(nextPunishmentConfig),
        traps: cloneConfig(nextTraps),
        // Use locale-appropriate Q&A and Dare when no Studio content overrides them
        qaQuestions: studio
          ? Object.values(studio.qaQuestions).flat()
          : [
              ...localeContent.partyQaQuestions.warmup,
              ...localeContent.partyQaQuestions.heating,
              ...localeContent.partyQaQuestions.finale,
            ],
        dareInstructions: studio
          ? Object.values(studio.dareInstructions).flat()
          : [
              ...localeContent.partyDareInstructions.warmup,
              ...localeContent.partyDareInstructions.heating,
              ...localeContent.partyDareInstructions.finale,
            ],
      })
    )
    partyBoardConfig.boardConfig = cloneConfig(nextBoardConfig)
    partyBoardConfig.punishmentConfig = cloneConfig(nextPunishmentConfig)
    partyBoardConfig.traps = cloneConfig(nextTraps)
    partyBoardConfig.punishmentConstraints = { ...warmupConstraints }
    partyBoardConfig.stageConstraints = {
      warmup: { ...warmupConstraints },
      heating: { ...constraintsFor('heating') },
      finale: { ...constraintsFor('finale') },
    }

    if (!validateConfigSnapshot(partyBoardConfig)) {
      showError(t('party_invalid_config_title'), t('party_invalid_config_desc'))
      return false
    }

    const generatedBoard = GameService.createBoard(
      nextPunishmentConfig,
      nextBoardConfig,
      nextTraps,
      studio
        ? {
            qaQuestions: Object.values(studio.qaQuestions).flat(),
            dareInstructions: Object.values(studio.dareInstructions).flat(),
          }
        : {
            qaQuestions: [
              ...localeContent.partyQaQuestions.warmup,
              ...localeContent.partyQaQuestions.heating,
              ...localeContent.partyQaQuestions.finale,
            ],
            dareInstructions: [
              ...localeContent.partyDareInstructions.warmup,
              ...localeContent.partyDareInstructions.heating,
              ...localeContent.partyDareInstructions.finale,
            ],
          },
      undefined,
      partyBoardConfig
    )

    achievementSession.reset()
    activePartyStartConfig.value = cloneConfig(playerConfig)
    classicConfigSnapshot.value = nextClassicSnapshot
    activeMode.value = 'party'
    selectedPartyScene.value = sceneKey
    activePartyStudioConfig.value = studio ?? null
    gameState.players = GameService.createCustomPlayers(playerConfig.count, playerConfig.names)
    gameState.currentPlayerIndex = 0
    gameState.diceValue = null
    gameState.winner = null
    gameState.pendingEffect = null
    gameState.punishmentConfig = nextPunishmentConfig
    gameState.boardConfig = nextBoardConfig
    trapConfig.value = nextTraps
    gameState.board = studio
      ? applyPartyBoardLayout(generatedBoard, studio.cellLayout)
      : generatedBoard
    gameState.gameStatus = 'waiting'
    partyMode.start(gameState.players.length, studio?.director)
    localPartyMomentum.cancel()
    partyRewardNotice.value = ''
    partyEventState.value = createPartyEventState(playerConfig.eventDeck ?? loadPartyEventDeck())
    partyEventQueue.value = []
    currentPartyEvent.value = null
    partyTurnHadPunishment.value = false
    currentPartyMiniGameKind.value = null
    currentPartyMiniGameSource.value = null
    turnCount.value = 1
    gameFinished.value = false
    gameStarted.value = true
    trackLocalGameStart('party', gameState.players.length)
    return true
  }

  // 开始游戏
  const startGame = (playerConfig?: { count: number; names: string[] }) => {
    // 如果提供了玩家配置，创建自定义玩家
    if (playerConfig) {
      const { count, names } = playerConfig
      gameState.players = GameService.createCustomPlayers(count, names)
    } else {
      // 使用默认玩家配置
      gameState.players = GameService.createPlayers()
    }

    // 检查当前游戏状态
    if (gameState.gameStatus === 'intro') {
      // 如果从开始页面开始，先跳转到棋盘设置页面
      gameState.gameStatus = 'board_settings'
      return
    }

    if (gameState.gameStatus === 'settings' || gameState.gameStatus === 'board_settings') {
      generatePunishmentCombinations()
      return
    }

    // 直接开始游戏（从其他入口进入）
    gameState.gameStatus = 'waiting'
    gameStarted.value = true
    if (turnCount.value === 0) {
      turnCount.value = 1
    }
    trackLocalGameStart(activeMode.value ?? selectedMode.value, gameState.players.length)
  }

  // 强制开始游戏（用于侧边栏等控制按钮）
  const forceStartGame = () => {
    // 如果还没有惩罚组合，先生成并直接确认
    if (punishmentCombinations.value.length === 0) {
      // 计算需要的惩罚组合数量：基于实际棋盘中的惩罚格子数量
      const punishmentCells = gameState.board.filter(cell => cell.type === 'punishment')
      const totalPunishmentCells = punishmentCells.length

      // 生成惩罚组合
      const combinations = GameService.generateBalancedPunishmentCombinations(
        gameState.punishmentConfig,
        totalPunishmentCells
      )

      // 直接确认组合，不显示确认弹窗
      gameState.board = GameService.updateBoardWithConfirmedCombinations(
        gameState.board,
        combinations
      )

      punishmentCombinations.value = combinations
    }

    // 直接开始游戏
    gameState.gameStatus = 'waiting'
    gameStarted.value = true
    if (turnCount.value === 0) {
      turnCount.value = 1
    }
    trackLocalGameStart(activeMode.value ?? selectedMode.value, gameState.players.length)
  }

  // 重置游戏
  const resetGame = () => {
    if (gameStarted.value && !gameFinished.value) {
      gameTelemetry.finishGame('user_ended', turnCount.value)
    }
    achievementSession.reset()
    const resetMode = activeMode.value
    if (resetMode === 'party' && classicConfigSnapshot.value) {
      gameState.boardConfig = classicConfigSnapshot.value.boardConfig
      gameState.punishmentConfig = classicConfigSnapshot.value.punishmentConfig
      trapConfig.value = classicConfigSnapshot.value.trapConfig
      classicConfigSnapshot.value = null
    }
    // 重置游戏状态但保持配置
    const cachedPlayerSettings = loadPlayerSettings()
    gameState.players = createPlayersForReset(gameState.players, cachedPlayerSettings)
    gameState.board = GameService.createBoard(
      gameState.punishmentConfig,
      gameState.boardConfig,
      trapConfig.value
    )
    gameState.currentPlayerIndex = 0
    gameState.diceValue = null
    gameState.winner = null
    gameState.pendingEffect = null
    gameStarted.value = false
    gameFinished.value = false
    turnCount.value = 0
    cancelLastEffectTimer()
    lastEffect.value = ''
    currentPunishment.value = null
    currentPunishmentExecutor.value = null // 清除执行惩罚的玩家
    currentPunishmentTarget.value = null
    pendingRuleResolution.value = null
    sessionPaused.value = false
    partyMode.clear()
    localPartyMomentum.cancel()
    partyRewardNotice.value = ''
    partyDiceDecisionVisible.value = false
    partyPunishmentChoices.value = []
    partyPunishmentInterventionResolution.value = null
    partyPunishmentInterventionOptions.value = []
    pendingPartyLanding.value = null
    deferredPartyPunishments.value = []
    displayedPunishmentResumesTurn.value = false
    boundPartyPunishments.value = []
    displayedBoundPunishment.value = false
    partyEventQueue.value = []
    currentPartyEvent.value = null
    partyTurnHadPunishment.value = false
    currentPartyMiniGameKind.value = null
    currentPartyMiniGameSource.value = null
    partyTieCandidates.value = []
    activePartyStartConfig.value = null
    activeMode.value = null
    multiDevice.stopHost()

    // 清除惩罚组合确认状态
    punishmentCombinations.value = []
    punishmentStep.value = 'config'
    // 清除所有强制结算弹层，结束本局后不残留旧流程
    resetOverlays()
    selectedPartyScene.value = 'default'
    resetEffectChainCount()
    clearLocalGameSnapshot()
    clearAllPlayerMovingTimeouts()
    partyEventState.value = createPartyEventState(loadPartyEventDeck())

    // 升温局重置后回首页方可切换玩法；经典局保留原配置流程。
    gameState.gameStatus = resetMode === 'party' ? 'intro' : 'board_settings'
  }

  const pauseSession = () => {
    if (!canPauseSession.value) return
    if (isPartyGame.value) partyMode.pause()
    sessionPaused.value = true
  }

  const resumeSession = () => {
    if (isPartyGame.value) partyMode.resume()
    sessionPaused.value = false
  }

  const endPausedSession = () => {
    sessionPaused.value = false
    gameTelemetry.finishGame('user_ended', turnCount.value)
    resetGame()
  }

  const finishGameWithPlayer = (playerIndex: number, preserveClassicVictoryAudio = true) => {
    const winner = gameState.players[playerIndex]
    if (!winner) return
    if (!gameFinished.value) recordProgress({ kind: 'game_completed' })
    winner.isWinner = true
    gameState.winner = winner
    gameState.gameStatus = 'finished'
    gameFinished.value = true
    showVictoryScreen.value = true
    partyTieCandidates.value = []
    if (isPartyGame.value || preserveClassicVictoryAudio) {
      audioService.play('victory')
    }
    resetEffectChainCount()
  }

  type PartyTurnCompletion = 'continue' | 'limit_pending' | 'ended'

  const openNextPartyEvent = (): boolean => {
    if (
      !isPartyGame.value ||
      gameFinished.value ||
      currentPartyEvent.value ||
      currentPartyMiniGameKind.value
    ) {
      return false
    }
    const nextCard = partyEventQueue.value.shift()
    if (!nextCard) return false
    currentPartyEvent.value = nextCard
    gameState.gameStatus = 'configuring'
    return true
  }

  const resolveCurrentPartyEvent = (result: {
    selectedPlayerIndices?: readonly number[]
    voteChoice?: string
    voteCounts?: readonly number[]
    rpsWinnerPlayerIndices?: readonly number[]
  }) => {
    const card = currentPartyEvent.value
    if (!card) return
    partyEventState.value = activatePartyEvent(
      partyEventState.value,
      card,
      result.selectedPlayerIndices
    )
    if (result.voteChoice && card.effect.kind === 'vote') {
      const tally = card.effect.options
        .map(
          (option, index) =>
            `${option} ${t('vote_count_unit', { count: result.voteCounts?.[index] ?? 0 })}`
        )
        .join(isChineseLocale() ? '，' : ', ')
      lastEffect.value = t('app_party_event_vote_result', {
        title: card.title,
        choice: result.voteChoice,
        tally,
      })
    } else if (result.rpsWinnerPlayerIndices) {
      const winners = result.rpsWinnerPlayerIndices
        .map(index => gameState.players[index]?.name ?? localeContent.defaultPlayerName(index))
        .filter(Boolean)
        .join(isChineseLocale() ? '、' : ', ')
      lastEffect.value = t('app_party_event_rps_result', {
        title: card.title,
        winners: winners || t('app_party_event_rps_all'),
      })
    } else {
      lastEffect.value = t('app_party_event_activated', { title: card.title })
    }
    currentPartyEvent.value = null
    gameState.gameStatus = 'waiting'
    openNextPartyEvent()
  }

  const startCurrentEventMiniGame = () => {
    const card = currentPartyEvent.value
    if (card?.effect.kind !== 'mini_game') return
    currentPartyMiniGameKind.value = card.effect.game
    currentPartyMiniGameSource.value = 'event'
    currentPartyEvent.value = null
    gameState.gameStatus = 'configuring'
  }

  const finishPartyMiniGame = async (outcome: PartyMiniGameOutcome) => {
    const kind = currentPartyMiniGameKind.value
    const source = currentPartyMiniGameSource.value
    if (!kind || !source) return

    if (kind === 'reaction') {
      outcome.winnerPlayerIndices.forEach(playerIndex => {
        const player = gameState.players[playerIndex]
        if (player) player.pendingMiniGameImmunity = true
      })
    } else {
      outcome.loserPlayerIndices.forEach(playerIndex => {
        const player = gameState.players[playerIndex]
        if (player) player.pendingMiniGameMultiplier = 2
      })
    }
    lastEffect.value = outcome.summary
    currentPartyMiniGameKind.value = null
    currentPartyMiniGameSource.value = null
    gameState.gameStatus = 'waiting'

    if (source === 'trap') {
      pendingRuleResolution.value = null
      await continueAfterMove()
      return
    }
    openNextPartyEvent()
  }

  const completePartyTurnForPlayer = (playerIndex: number): PartyTurnCompletion => {
    if (!isPartyGame.value) return 'continue'
    const nextRoundEligibleReactionTargets = gameState.players.flatMap((player, index) =>
      (player.pendingSkippedTurns ?? 0) > 0 ? [] : [index]
    )
    const completedSession = partyMode.completeTurn(playerIndex, nextRoundEligibleReactionTargets)
    recordPartyEventSignal({
      kind: 'turn_completed',
      hadPunishment: partyTurnHadPunishment.value,
    })
    partyTurnHadPunishment.value = false
    if (!completedSession.shouldEnd) {
      return completedSession.timeLimitPending || completedSession.heatLimitPending
        ? 'limit_pending'
        : 'continue'
    }

    const leaders = getPartyTimeLimitLeaders(gameState.players.map(player => player.position))
    if (leaders.length === 1) {
      finishGameWithPlayer(leaders[0])
    } else {
      gameState.gameStatus = 'configuring'
      partyTieCandidates.value = leaders
    }
    return 'ended'
  }

  const requestPartyTieBreakRoll = (playerIndex: number) => {
    partyTieCandidates.value.forEach(candidateIndex => {
      multiDevice.clearPendingAction(candidateIndex)
    })
    multiDevice.requestAction(playerIndex, { type: 'tiebreak_roll' })
  }

  const finishPartyTieBreak = (winnerPlayerIndex: number) => {
    partyTieCandidates.value.forEach(candidateIndex => {
      multiDevice.clearPendingAction(candidateIndex)
    })
    multiDevice.broadcastStateToAll()
    finishGameWithPlayer(winnerPlayerIndex)
  }

  const resolveNaturalVictory = (playerIndex: number, preserveClassicVictoryAudio = true): void => {
    const completion = completePartyTurnForPlayer(playerIndex)
    if (completion === 'ended') return
    if (completion === 'limit_pending') {
      advanceToNextPlayablePlayer(true)
      return
    }
    finishGameWithPlayer(playerIndex, preserveClassicVictoryAudio)
  }

  const continuePartyMove = async () => {
    partyDiceDecisionVisible.value = false
    gameState.gameStatus = 'moving'
    await moveCurrentPlayer()
  }

  const performDiceRoll = async (isReroll = false) => {
    try {
      audioService.play('diceRoll')
      resetEffectChainCount()
      gameState.gameStatus = 'rolling'
      gameState.diceValue = GameService.rollDice()
      if (isPartyGame.value) {
        recordPartyEventSignal({ kind: 'dice_value', value: gameState.diceValue })
      }

      await new Promise(resolve => setTimeout(resolve, 1000))

      if (
        isPartyGame.value &&
        !isReroll &&
        partyMode.session.value?.reaction?.status === 'awaiting_roll'
      ) {
        const resolvedSession = partyMode.resolveRoll(gameState.diceValue)
        if (resolvedSession.reaction?.status === 'awaiting_decision') {
          const reactorIdx = resolvedSession.reaction.reactorPlayerIndex
          if (multiDevice.isRemotePlayer(reactorIdx)) {
            multiDevice.requestAction(reactorIdx, {
              type: 'reaction_decision',
              rolledValue: resolvedSession.reaction.rolledValue ?? gameState.diceValue,
              timeoutSeconds: 5,
            })
          }
          return
        }
        gameState.diceValue = resolvedSession.reaction?.finalDiceValue ?? gameState.diceValue
      }

      if (isPartyGame.value && !isReroll) {
        const currentIdx = gameState.currentPlayerIndex
        if (multiDevice.isRemotePlayer(currentIdx)) {
          multiDevice.requestAction(currentIdx, {
            type: 'dice_decision',
            diceValue: gameState.diceValue ?? 1,
            canReroll: canCurrentPlayerReroll.value,
            timeoutSeconds: 5,
          })
        }
        partyDiceDecisionVisible.value = true
        return
      }

      await continuePartyMove()
    } catch (error) {
      console.error('掷骰或执行移动时发生错误:', error)
      gameState.gameStatus = 'waiting'
      gameState.diceValue = null
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      if (currentPlayer) {
        currentPlayer.isMoving = false
      }
    }
  }

  const handlePartyReactionPrediction = async (prediction: PartyPrediction) => {
    const reactorPlayerIndex = partyReaction.value?.reactorPlayerIndex
    if (reactorPlayerIndex === undefined) return
    partyMode.submitPrediction(reactorPlayerIndex, prediction)
    await performDiceRoll()
  }

  const handlePartyReactionDecision = async (decision: PartyReactionDecision) => {
    const reactorPlayerIndex = partyReaction.value?.reactorPlayerIndex
    if (reactorPlayerIndex === undefined) return
    const previousTokens = partySession.value?.tokensRemaining ?? []
    const resolvedSession = partyMode.decideReaction(reactorPlayerIndex, decision)
    announcePartyTokenRewards(previousTokens, resolvedSession.tokensRemaining, [reactorPlayerIndex])
    gameState.diceValue = resolvedSession.reaction?.finalDiceValue ?? gameState.diceValue
    partyDiceDecisionVisible.value = true
  }

  const handlePartyReroll = async () => {
    if (!isPartyGame.value) return
    partyMode.spendToken(gameState.currentPlayerIndex, 'reroll')
    partyDiceDecisionVisible.value = false
    await performDiceRoll(true)
  }

  // 处理骰子滚动
  const handleDiceRoll = async () => {
    if (!canRollDice.value) return

    if (isPartyGame.value && presentNextDeferredPunishment()) return

    const currentPlayerIndex = gameState.currentPlayerIndex
    const currentPlayer = gameState.players[currentPlayerIndex]
    const pendingTurn = consumePendingSkippedTurn(currentPlayer)
    if (pendingTurn.shouldSkip) {
      gameState.players[currentPlayerIndex] = pendingTurn.player
      lastEffect.value = t('app_rest_skip_turn', { name: currentPlayer.name })
      advanceToNextPlayablePlayer()
      return
    }

    if (isPartyGame.value) {
      const partyTurn = partyMode.beginTurn(currentPlayerIndex)
      if (partyTurn.reaction?.status === 'awaiting_prediction') {
        if (multiDevice.isRemotePlayer(partyTurn.reaction.reactorPlayerIndex)) {
          multiDevice.requestAction(partyTurn.reaction.reactorPlayerIndex, {
            type: 'predict',
            timeoutSeconds: 5,
          })
        }
        return
      }
    }

    await performDiceRoll()
  }

  const skipMovementAnimation = ref(false)

  const calculateStepSequence = (
    fromPos: number,
    toPos: number,
    boardLength: number,
    diceValue?: number | null
  ): number[] => {
    if (fromPos === toPos) {
      return []
    }
    if (fromPos === 0) {
      return [toPos]
    }
    if (diceValue && fromPos + diceValue > boardLength) {
      const steps: number[] = []
      // 走到终点
      for (let p = fromPos + 1; p <= boardLength; p++) {
        steps.push(p)
      }
      // 反弹倒退
      for (let p = boardLength - 1; p >= toPos; p--) {
        steps.push(p)
      }
      return steps
    }
    if (toPos > fromPos) {
      const steps: number[] = []
      for (let p = fromPos + 1; p <= toPos; p++) {
        steps.push(p)
      }
      return steps
    }
    if (toPos < fromPos) {
      const steps: number[] = []
      for (let p = fromPos - 1; p >= toPos; p--) {
        steps.push(p)
      }
      return steps
    }
    return [toPos]
  }

  // 移动当前玩家（第一步：基本移动）
  const moveCurrentPlayer = async () => {
    try {
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      const diceValue = gameState.diceValue
      if (diceValue == null) {
        // 如果没有骰子值，重置状态并返回
        gameState.gameStatus = 'waiting'
        return
      }

      const fromPosition = currentPlayer.position

      const { newPosition, effect, punishment, cellEffect, canTakeOff, forcedTakeoffDueToFailure } =
        GameService.movePlayer(
          currentPlayer,
          diceValue,
          gameState.board,
          gameState.currentPlayerIndex,
          gameState.players.length,
          gameState.punishmentConfig,
          isPartyGame.value
            ? getCurrentPartyActConstraints(partySession.value?.act ?? 'warmup')
            : undefined
        )

      // 显示移动路径信息或起飞信息
      if (canTakeOff) {
        lastEffect.value = t('takeoff_success_move_1')
      } else if (effect) {
        lastEffect.value = effect
      } else {
        const fromText =
          fromPosition === 0
            ? t('effect_display_origin')
            : t('effect_display_cell_n', { n: fromPosition })
        const toText =
          newPosition === 0
            ? t('effect_display_origin')
            : t('effect_display_cell_n', { n: newPosition })
        lastEffect.value = `${fromText} → ${toText}`
      }

      const steps = calculateStepSequence(
        fromPosition,
        newPosition,
        gameState.board.length,
        diceValue
      )

      if (steps.length > 0) {
        // 执行逐格跳步动效
        currentPlayer.isMoving = true
        skipMovementAnimation.value = false

        for (let i = 0; i < steps.length; i++) {
          if (skipMovementAnimation.value) {
            currentPlayer.position = newPosition
            audioService.play('pieceStep')
            break
          }
          currentPlayer.position = steps[i]
          audioService.play('pieceStep')
          await new Promise(resolve => setTimeout(resolve, 160))
        }

        currentPlayer.position = newPosition
        currentPlayer.isMoving = false

        if (fromPosition !== newPosition) {
          gameBoardRef.value?.handleMovementFinish(newPosition)
        }
      }

      // 落点反馈：震颤与特殊格音效
      const targetCell = gameState.board[newPosition - 1]
      if (targetCell?.type === 'punishment' || targetCell?.type === 'trap') {
        gameBoardRef.value?.shakeBoard()
        if (targetCell.type === 'trap') {
          audioService.play('trap')
        } else {
          audioService.play('punishment')
        }
      } else if (targetCell?.type === 'bonus') {
        audioService.play('bonus')
      }

      // 等待短暂停顿以展示落点效果
      await new Promise(resolve => setTimeout(resolve, 280))

      // 检查是否到达终点
      const boardSize = gameState.board.length
      if (newPosition === boardSize) {
        resolveNaturalVictory(gameState.currentPlayerIndex)
        return
      }

      // 检查是否触发连续失败自动起飞
      if (forcedTakeoffDueToFailure) {
        failedTakeoffCountForMessage.value = gameState.punishmentConfig.maxTakeoffFailures || 5
        showTakeoffReliefDisplay.value = true
        // 保持moving状态，等待用户确认
        return
      }

      await handleLandingCellEffect({
        currentPlayer,
        fromPosition,
        newPosition,
        punishment,
        cellEffect,
        diceValue,
      })
    } catch (error) {
      console.error('移动玩家时发生错误:', error)
      // 确保在发生错误时重置游戏状态
      gameState.gameStatus = 'waiting'
      // 清除玩家移动状态
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      if (currentPlayer) {
        currentPlayer.isMoving = false
      }
    }
  }

  // 确认效果（第二步：处理格子效果）
  const confirmEffect = async () => {
    try {
      if (!gameState.pendingEffect) {
        // 如果没有待处理效果，重置状态并返回
        gameState.gameStatus = 'waiting'
        return
      }

      let currentPlayer = gameState.players[gameState.currentPlayerIndex]
      const landingPositionBeforeEffect = currentPlayer.position

      // 保存效果类型，因为后面会清除pendingEffect
      const pendingEffect = gameState.pendingEffect
      const effectType = pendingEffect.type
      const effectResolution = pendingRuleResolution.value
      if (effectResolution?.kind !== 'cell_effect') {
        throw new Error('缺少已解析的格子效果')
      }

      // 记录三段路径的位置
      const originalPosition = effectFromPosition.value // 原始位置（骰子移动前）
      const diceMovePosition = effectToPosition.value // 骰子移动后的位置

      // 处理格子效果
      const currentBoardSize = gameState.board.length
      const { newPosition } = GameService.processCellEffect(
        currentPlayer,
        pendingEffect,
        currentBoardSize
      )

      // 更新玩家位置与回合后果
      currentPlayer = applyTurnConsequence(currentPlayer, effectResolution.turnConsequence)
      currentPlayer.position = newPosition
      gameState.players[gameState.currentPlayerIndex] = currentPlayer

      // 立即清除待处理效果和状态，避免显示多余的弹窗
      gameState.pendingEffect = null
      pendingRuleResolution.value = null
      effectFromPosition.value = undefined
      effectToPosition.value = undefined
      gameState.gameStatus = 'waiting'

      // 显示三段移动路径信息
      if (
        effectType === 'move' ||
        effectType === 'reverse' ||
        effectType === 'restart' ||
        effectType === 'rest' ||
        effectType === 'bounce'
      ) {
        const moveDescription = getThreeStepMoveDescription(
          originalPosition,
          diceMovePosition,
          newPosition,
          effectType
        )
        lastEffect.value = moveDescription
      }

      // 等待移动动画完成
      await new Promise(resolve => setTimeout(resolve, 600))

      // 检查是否到达终点
      const boardSize = gameState.board.length
      if (newPosition === boardSize) {
        resolveNaturalVictory(gameState.currentPlayerIndex, false)
        return
      }

      // 连锁结算：继续检查当前落点是否还有效果
      if (landingPositionBeforeEffect === newPosition) {
        await continueAfterMove()
        return
      }

      await handleLandingCellEffect({
        currentPlayer,
        fromPosition: landingPositionBeforeEffect,
        newPosition,
      })
    } catch (error) {
      console.error('确认效果时发生错误:', error)
      // 确保在发生错误时重置游戏状态
      gameState.gameStatus = 'waiting'
      gameState.pendingEffect = null
      pendingRuleResolution.value = null
      effectFromPosition.value = undefined
      effectToPosition.value = undefined
      // 清除玩家移动状态
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      if (currentPlayer) {
        currentPlayer.isMoving = false
      }
    }
  }

  // 生成移动路径描述
  const getMoveDescription = (
    fromPosition: number,
    toPosition: number,
    effectType: string
  ): string => {
    const fromText =
      fromPosition === 0
        ? t('effect_display_origin')
        : t('effect_display_cell_n', { n: fromPosition })
    const toText =
      toPosition === 0 ? t('effect_display_origin') : t('effect_display_cell_n', { n: toPosition })

    switch (effectType) {
      case 'move':
      case 'reverse':
        return `${fromText} → ${toText}`
      case 'restart':
        return `${fromText} → ${t('effect_display_origin')}`
      case 'rest':
        return t('app_rest_in_cell', { cell: fromText })
      default:
        return `${fromText} → ${toText}`
    }
  }

  // 生成三段移动路径描述
  const getThreeStepMoveDescription = (
    originalPosition: number | undefined,
    diceMovePosition: number | undefined,
    finalPosition: number,
    effectType: string
  ): string => {
    if (originalPosition === undefined || diceMovePosition === undefined) {
      return getMoveDescription(originalPosition || 0, finalPosition, effectType)
    }

    const originalText =
      originalPosition === 0
        ? t('effect_display_origin')
        : t('effect_display_cell_n', { n: originalPosition })
    const diceMoveText =
      diceMovePosition === 0
        ? t('effect_display_origin')
        : t('effect_display_cell_n', { n: diceMovePosition })
    const finalText =
      finalPosition === 0
        ? t('effect_display_origin')
        : t('effect_display_cell_n', { n: finalPosition })

    switch (effectType) {
      case 'move':
      case 'reverse':
        return `${originalText} → ${diceMoveText} → ${finalText}`
      case 'restart':
        return `${originalText} → ${diceMoveText} → ${t('effect_display_origin')}`
      case 'rest':
        return `${originalText} → ${diceMoveText} (${t('board_cell_rest_short')})`
      default:
        return `${originalText} → ${diceMoveText} → ${finalText}`
    }
  }

  function advanceToNextPlayablePlayer(currentTurnAlreadyCompleted = false) {
    if (gameState.players.length === 0) return

    if (
      !currentTurnAlreadyCompleted &&
      completePartyTurnForPlayer(gameState.currentPlayerIndex) === 'ended'
    ) {
      return
    }

    gameState.currentPlayerIndex = GameService.getNextPlayer(
      gameState.currentPlayerIndex,
      gameState.players.length
    )
    turnCount.value++

    const pendingTurnBudget =
      gameState.players.reduce(
        (total, player) => total + Math.max(0, player.pendingSkippedTurns ?? 0),
        0
      ) + gameState.players.length
    let remainingChecks = pendingTurnBudget

    while (remainingChecks > 0) {
      const playerIndex = gameState.currentPlayerIndex
      const player = gameState.players[playerIndex]
      const consumedTurn = consumePendingSkippedTurn(player)
      if (!consumedTurn.shouldSkip) break

      gameState.players[playerIndex] = consumedTurn.player
      lastEffect.value = t('app_rest_skip_turn', { name: player.name })
      if (completePartyTurnForPlayer(playerIndex) === 'ended') return
      gameState.currentPlayerIndex = GameService.getNextPlayer(
        playerIndex,
        gameState.players.length
      )
      turnCount.value++
      remainingChecks--
    }

    gameState.diceValue = null
    gameState.gameStatus = 'waiting'
    openNextPartyEvent()
  }

  // 移动后的继续流程
  const continueAfterMove = async () => {
    try {
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      resetEffectChainCount()

      // 检查是否获胜
      if (GameService.checkWinner(currentPlayer, gameState.board.length)) {
        resolveNaturalVictory(gameState.currentPlayerIndex, false)
        return
      }

      // 等待移动动画完成
      await new Promise(resolve => setTimeout(resolve, 500))

      advanceToNextPlayablePlayer()

      // 清除上一步效果
      clearLastEffectDelayed(2000)
    } catch (error) {
      console.error('继续游戏流程时发生错误:', error)
      // 确保在发生错误时重置游戏状态
      gameState.gameStatus = 'waiting'
      gameState.diceValue = null
      // 清除玩家移动状态
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      if (currentPlayer) {
        currentPlayer.isMoving = false
      }
    }
  }

  // 确认惩罚
  const confirmPunishment = async (selectedCount?: number) => {
    if (
      punishmentConfirmationInFlight.value ||
      pendingRuleResolution.value?.kind !== 'punishment'
    ) {
      return
    }
    punishmentConfirmationInFlight.value = true
    try {
      let punishmentResolution = pendingRuleResolution.value
      if (
        punishmentResolution?.kind === 'punishment' &&
        punishmentResolution.count.kind === 'awaiting_external_count'
      ) {
        if (selectedCount === undefined || !currentPunishmentTarget.value) {
          throw new Error('需要先选择本次惩罚次数')
        }
        const finalizedResolution = finalizePunishmentCount(punishmentResolution, selectedCount)
        currentPunishment.value = toMutablePunishmentAction(finalizedResolution.action)
        pendingRuleResolution.value = finalizedResolution
        punishmentResolution = finalizedResolution
      }

      if (punishmentResolution?.kind === 'punishment') {
        recordCompletedPunishment(punishmentResolution)
      }

      if (
        punishmentResolution?.kind === 'punishment' &&
        isPartyPunishmentCompleted(punishmentResolution) &&
        punishmentResolution.variant === 'mutual' &&
        punishmentResolution.variantPhase === undefined
      ) {
        const returnedResolution = createMutualPunishmentReturn(punishmentResolution)
        mercyRequested.value = true
        lastEffect.value = t('app_party_mutual_next')
        presentResolvedPunishment(
          returnedResolution,
          gameState.players[returnedResolution.actorIndex],
          gameState.diceValue ?? undefined
        )
        return
      }

      if (
        punishmentResolution?.kind === 'punishment' &&
        isPartyPunishmentCompleted(punishmentResolution) &&
        punishmentResolution.variant === 'encore' &&
        punishmentResolution.variantPhase === undefined
      ) {
        const returnedResolution = createEncorePunishmentReturn(punishmentResolution)
        mercyRequested.value = true
        lastEffect.value = t('app_party_encore_next')
        presentResolvedPunishment(
          returnedResolution,
          gameState.players[returnedResolution.actorIndex],
          gameState.diceValue ?? undefined
        )
        return
      }

      if (presentNextBoundPunishment()) return
      if (displayedBoundPunishment.value) displayedBoundPunishment.value = false

      // 连锁惩罚：确认后进入连锁掷骰阶段
      if (isChainPunishment.value) {
        recordPartyPunishmentMomentum(punishmentResolution)
        currentPunishment.value = null
        showChainPunishmentRoll.value = true
        return
      }

      // 翻倍陷阱：如果当前不是翻倍状态，检查是否触发翻倍
      if (
        !isDoublePunishment.value &&
        currentPunishment.value &&
        punishmentResolution?.kind === 'punishment' &&
        isPartyPunishmentCompleted(punishmentResolution) &&
        punishmentResolution.variant !== 'mutual' &&
        punishmentResolution.variant !== 'encore'
      ) {
        const chance = isPartyGame.value
          ? (getCurrentPartyActConstraints(partySession.value?.act ?? 'warmup')
              .doublePunishmentChance ?? 0)
          : (gameState.punishmentConfig.doublePunishmentChance ?? 0)
        if (chance > 0 && SecureRandom.randomInt(1, 100) <= chance) {
          localPartyMomentum.markAmplified()
          pendingDoublePunishment.value = { ...currentPunishment.value }
          currentPunishment.value = null
          showDoublePunishmentReveal.value = true
          return
        }
      }

      // 正常结束惩罚
      recordPartyPunishmentMomentum(punishmentResolution)
      isDoublePunishment.value = false
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'

      if (displayedPunishmentResumesTurn.value) {
        displayedPunishmentResumesTurn.value = false
        presentNextDeferredPunishment()
        return
      }

      // 继续游戏流程
      await continueAfterPunishment()
    } catch (error) {
      console.error('确认惩罚时发生错误:', error)
      localPartyMomentum.cancel()
      gameState.gameStatus = 'waiting'
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      isDoublePunishment.value = false
      isChainPunishment.value = false
    } finally {
      punishmentConfirmationInFlight.value = false
    }
  }

  // 翻倍揭示确认：显示相同惩罚再来一次
  const confirmDoubleReveal = () => {
    showDoublePunishmentReveal.value = false
    isDoublePunishment.value = true
    currentPunishment.value = pendingDoublePunishment.value
    pendingDoublePunishment.value = null
    mercyRequested.value = true // 翻倍惩罚不可求饶
    gameState.gameStatus = 'configuring'
  }

  // 连锁掷骰结果处理
  const handleChainRollResult = (continueChain: boolean) => {
    showChainPunishmentRoll.value = false
    if (continueChain) {
      const actConstraints = isPartyGame.value
        ? getCurrentPartyActConstraints(partySession.value?.act ?? 'warmup')
        : undefined
      const newPunishment = GameService.generateRandomPunishment(
        gameState.punishmentConfig,
        actConstraints
      )
      const chainResolution = resolveRule({
        source: 'board_punishment',
        actorIndex: gameState.currentPlayerIndex,
        players: gameState.players,
        punishmentConfig: gameState.punishmentConfig,
        diceValue: gameState.diceValue ?? undefined,
        boardAction: newPunishment,
        punishmentVariant:
          isPartyGame.value && partySession.value
            ? pickPunishmentVariant(
                partySession.value.act,
                undefined,
                getUnlockedPartyContent(localProgress.value).punishmentVariants
              )
            : undefined,
      })
      const targetPlayer = gameState.players[chainResolution.targetPlayerIndex]
      if (chainResolution.countMultiplier) {
        targetPlayer.pendingMercyMultiplier = undefined
      }
      offerPartyPunishmentInterventionOrPresent(
        chainResolution,
        gameState.players[chainResolution.actorIndex],
        gameState.diceValue ?? undefined
      )
    } else {
      isChainPunishment.value = false
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'
      continueAfterPunishment()
    }
  }

  // 跳过惩罚
  const skipPunishment = async () => {
    try {
      localPartyMomentum.cancel()
      if (presentNextBoundPunishment()) return
      if (displayedBoundPunishment.value) displayedBoundPunishment.value = false

      // 跳过时同样处理连锁惩罚的后续掷骰
      if (isChainPunishment.value) {
        currentPunishment.value = null
        showChainPunishmentRoll.value = true
        return
      }

      isDoublePunishment.value = false
      isChainPunishment.value = false
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'

      if (displayedPunishmentResumesTurn.value) {
        displayedPunishmentResumesTurn.value = false
        presentNextDeferredPunishment()
        return
      }

      // 继续游戏流程
      await continueAfterPunishment()
    } catch (error) {
      console.error('跳过惩罚时发生错误:', error)
      localPartyMomentum.cancel()
      gameState.gameStatus = 'waiting'
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      isDoublePunishment.value = false
      isChainPunishment.value = false
    }
  }

  // 惩罚后的继续流程
  const continueAfterPunishment = async () => {
    try {
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      resetEffectChainCount()

      // 检查是否获胜
      if (GameService.checkWinner(currentPlayer, gameState.board.length)) {
        resolveNaturalVictory(gameState.currentPlayerIndex, false)
        return
      }

      // 等待移动动画完成
      await new Promise(resolve => setTimeout(resolve, 500))

      advanceToNextPlayablePlayer()

      // 清除上一步效果
      clearLastEffectDelayed(2000)
    } catch (error) {
      console.error('惩罚后继续游戏流程时发生错误:', error)
      // 确保在发生错误时重置游戏状态
      gameState.gameStatus = 'waiting'
      gameState.diceValue = null
      // 清除玩家移动状态
      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      if (currentPlayer) {
        currentPlayer.isMoving = false
      }
    }
  }

  const handleCellSelect = (cell: BoardCell) => {
    selectedCellPosition.value = cell.position
    cellInspectorOpen.value = true
  }

  const selectAdjacentCell = (offset: -1 | 1) => {
    if (!selectedBoardCell.value) return
    const nextPosition = Math.min(
      Math.max(selectedBoardCell.value.position + offset, 1),
      gameState.board.length
    )
    selectedCellPosition.value = nextPosition
    gameBoardRef.value?.scrollToCell(nextPosition)
  }

  const locateSelectedCell = () => {
    if (!selectedCellPosition.value) return
    gameBoardRef.value?.scrollToCell(selectedCellPosition.value)
  }

  const closeCellInspector = () => {
    cellInspectorOpen.value = false
    const selectedPosition = selectedCellPosition.value
    if (selectedPosition) {
      nextTick(() => gameBoardRef.value?.focusCell(selectedPosition))
    }
  }

  // 生成惩罚组合
  const generatePunishmentCombinations = () => {
    const punishmentCells = gameState.board.filter(cell => cell.type === 'punishment')
    const totalPunishmentCells = punishmentCells.length

    punishmentCombinations.value = GameService.generateBalancedPunishmentCombinationDefinitions(
      gameState.punishmentConfig,
      totalPunishmentCells
    )
    punishmentStep.value = 'confirm'
  }

  // 确认惩罚组合并开始游戏
  const confirmPunishmentCombinations = (combinations: PunishmentCombination[]) => {
    devLog('confirmPunishmentCombinations called, starting game')

    gameState.board = GameService.updateBoardWithConfirmedCombinationDefinitions(
      gameState.board,
      combinations,
      gameState.punishmentConfig
    )

    punishmentStep.value = 'config'
    gameState.gameStatus = 'waiting'
    gameStarted.value = true
    if (turnCount.value === 0) {
      turnCount.value = 1
    }
    trackLocalGameStart(activeMode.value ?? 'classic', gameState.players.length)
  }

  // 确认起飞惩罚
  const confirmTakeoffPunishment = async () => {
    const punishmentResolution = pendingRuleResolution.value
    if (punishmentConfirmationInFlight.value || punishmentResolution?.kind !== 'punishment') return
    punishmentConfirmationInFlight.value = true
    try {
      recordCompletedPunishment(punishmentResolution)

      if (
        isPartyPunishmentCompleted(punishmentResolution) &&
        punishmentResolution.variant === 'mutual' &&
        punishmentResolution.variantPhase === undefined
      ) {
        const returnedResolution = createMutualPunishmentReturn(punishmentResolution)
        mercyRequested.value = true
        lastEffect.value = t('app_party_mutual_next')
        presentResolvedPunishment(
          returnedResolution,
          gameState.players[returnedResolution.actorIndex],
          gameState.diceValue ?? undefined
        )
        return
      }

      if (
        isPartyPunishmentCompleted(punishmentResolution) &&
        punishmentResolution.variant === 'encore' &&
        punishmentResolution.variantPhase === undefined
      ) {
        const returnedResolution = createEncorePunishmentReturn(punishmentResolution)
        mercyRequested.value = true
        lastEffect.value = t('app_party_encore_next')
        presentResolvedPunishment(
          returnedResolution,
          gameState.players[returnedResolution.actorIndex],
          gameState.diceValue ?? undefined
        )
        return
      }

      if (presentNextBoundPunishment()) return
      if (displayedBoundPunishment.value) displayedBoundPunishment.value = false

      recordPartyPunishmentMomentum(punishmentResolution)
      showTakeoffPunishmentDisplay.value = false
      currentTakeoffPunishment.value = null
      currentTakeoffTarget.value = null
      currentTakeoffTriggeringPlayer.value = null
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'

      // 继续游戏流程
      await continueAfterPunishment()
    } finally {
      punishmentConfirmationInFlight.value = false
    }
  }

  const handleBackToPunishmentSettings = () => {
    punishmentStep.value = 'config'
    settingsTab.value = 'trap'
  }

  // 添加validation-failed事件处理
  const handleValidationFailed = (errorMessage: string) => {
    devLog('惩罚配置验证失败:', errorMessage)
    // 不需要重置游戏状态，只需要显示错误提示即可
    // 错误提示已经在PunishmentConfig组件中处理了
  }

  // 修改IntroPage组件的调用，使其能够接收玩家配置信息并传递给startGame方法
  const handleIntroStart = async (playerConfig: {
    count: number
    names: string[]
    mode: GameMode
    scenePreset?: PartyScenePreset | 'default'
    multiDevice?: boolean
    victoryConfig: VictoryConfig
    eventDeck: readonly PartyEventCard[]
    studioConfig: PartyStudioConfig
    quickStart?: boolean
  }) => {
    selectedMode.value = playerConfig.mode
    saveGameMode(playerConfig.mode)
    victoryConfig.value = { ...playerConfig.victoryConfig }

    if (playerConfig.mode === 'party') {
      const started = startPartyGame({
        ...playerConfig,
        mode: 'party',
        scenePreset: playerConfig.scenePreset ?? 'default',
      })
      if (!started) return
      if (playerConfig.multiDevice) {
        try {
          await multiDevice.startHost()
        } catch (e) {
          devLog('多设备模式启动失败:', e)
        }
      }
      return
    }

    achievementSession.reset()
    activeMode.value = 'classic'
    activePartyStudioConfig.value = null
    partyMode.clear()
    localPartyMomentum.cancel()
    partyRewardNotice.value = ''

    if (playerConfig.quickStart) {
      gameState.players = GameService.createCustomPlayers(playerConfig.count, playerConfig.names)
      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
      const punishmentCells = gameState.board.filter(cell => cell.type === 'punishment')
      const combinations = GameService.generateBalancedPunishmentCombinationDefinitions(
        gameState.punishmentConfig,
        punishmentCells.length
      )
      gameState.board = GameService.updateBoardWithConfirmedCombinationDefinitions(
        gameState.board,
        combinations,
        gameState.punishmentConfig
      )
      punishmentCombinations.value = combinations
      gameState.currentPlayerIndex = 0
      gameState.diceValue = null
      gameState.winner = null
      gameState.pendingEffect = null
      cancelLastEffectTimer()
      lastEffect.value = ''
      currentPunishment.value = null
      currentPunishmentExecutor.value = null
      currentPunishmentTarget.value = null
      pendingRuleResolution.value = null
      sessionPaused.value = false
      turnCount.value = 1
      gameFinished.value = false
      gameStarted.value = true
      gameState.gameStatus = 'waiting'
      trackLocalGameStart('classic', gameState.players.length)
      return
    }

    startGame(playerConfig)
  }

  // 为GameControls组件创建包装方法
  const handleGameControlsStart = () => {
    forceStartGame() // 强制开始游戏，跳过状态检查
  }

  // 计算游戏状态文本
  const gameStatusText = computed(() => {
    switch (gameState.gameStatus) {
      case 'waiting':
        return t('game_controls_status_waiting')
      case 'rolling':
        return t('game_controls_status_rolling')
      case 'moving':
        return t('game_controls_status_moving')
      case 'showing_effect':
        return t('game_controls_status_showing_effect')
      case 'finished':
        return t('game_controls_status_finished')
      case 'configuring':
        return t('game_controls_status_configuring')
      case 'intro':
        return t('game_controls_status_intro')
      case 'board_settings':
        return t('game_controls_status_board_settings')
      case 'settings':
        return t('game_controls_status_settings')
      default:
        return t('game_controls_status_unknown')
    }
  })

  // 确认机关陷阱
  const confirmTrap = async () => {
    try {
      const trapResolution = pendingRuleResolution.value
      if (trapResolution?.kind !== 'trap' || !trapResolution.acknowledgementRequired) {
        throw new Error('缺少已解析的机关确认')
      }

      showTrapDisplay.value = false
      showTrapChoiceDisplay.value = false
      currentTrapPunishment.value = null
      currentTrapDescription.value = ''
      currentTrapChoiceA.value = ''
      currentTrapChoiceB.value = ''
      currentTrapVariant.value = undefined
      currentTrapRouletteTarget.value = null
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'

      await continueAfterMove()
    } catch (error) {
      console.error('确认机关陷阱时发生错误:', error)
      gameState.gameStatus = 'waiting'
      showTrapDisplay.value = false
      showTrapChoiceDisplay.value = false
      currentTrapPunishment.value = null
      currentTrapDescription.value = ''
      pendingRuleResolution.value = null
    }
  }

  const confirmTrapChoice = async (_choice: 'A' | 'B') => {
    await confirmTrap()
  }

  const confirmQAAnswer = async () => {
    showQADisplay.value = false
    currentQAQuestion.value = ''
    pendingRuleResolution.value = null
    gameState.gameStatus = 'waiting'
    await continueAfterMove()
  }

  const confirmQARefuse = async () => {
    showQADisplay.value = false
    currentQAQuestion.value = ''
    pendingRuleResolution.value = null

    const actConstraints = partySession.value
      ? getCurrentPartyActConstraints(partySession.value.act)
      : undefined
    const punishment = createCompatiblePunishmentAction(
      gameState.punishmentConfig,
      undefined,
      actConstraints
    )
    const punishmentResolution = resolveRule({
      source: 'board_punishment',
      actorIndex: gameState.currentPlayerIndex,
      players: gameState.players,
      punishmentConfig: gameState.punishmentConfig,
      boardAction: punishment,
      punishmentVariant:
        isPartyGame.value && partySession.value
          ? pickPunishmentVariant(
              partySession.value.act,
              undefined,
              getUnlockedPartyContent(localProgress.value).punishmentVariants
            )
          : undefined,
    })
    const targetPlayer = gameState.players[punishmentResolution.targetPlayerIndex]
    if (punishmentResolution.countMultiplier) {
      targetPlayer.pendingMercyMultiplier = undefined
    }
    offerPartyPunishmentInterventionOrPresent(
      punishmentResolution,
      gameState.players[punishmentResolution.actorIndex],
      gameState.diceValue ?? undefined
    )
  }

  const confirmDare = async () => {
    showDareDisplay.value = false
    currentDareInstruction.value = ''
    pendingRuleResolution.value = null
    gameState.gameStatus = 'waiting'
    await continueAfterMove()
  }

  // 确认反弹效果
  const confirmBounce = async () => {
    try {
      if (pendingRuleResolution.value?.kind !== 'cell_effect') {
        throw new Error('缺少已解析的反弹效果')
      }

      const currentPlayer = gameState.players[gameState.currentPlayerIndex]
      const landingPosition = currentPlayer.position
      const bounceStartPosition = bounceFromPosition.value || landingPosition

      showBounceDisplay.value = false
      bounceFromPosition.value = 0
      bounceTargetPosition.value = 0
      bounceFinalPosition.value = 0
      bounceOverflowSteps.value = 0
      pendingRuleResolution.value = null
      gameState.gameStatus = 'waiting'

      // 反弹确认后继续结算反弹落点格子的效果
      await handleLandingCellEffect({
        currentPlayer,
        fromPosition: bounceStartPosition,
        newPosition: landingPosition,
      })
    } catch (error) {
      console.error('确认反弹时发生错误:', error)
      // 确保在发生错误时重置游戏状态
      gameState.gameStatus = 'waiting'
      showBounceDisplay.value = false
      bounceFromPosition.value = 0
      bounceTargetPosition.value = 0
      bounceFinalPosition.value = 0
      bounceOverflowSteps.value = 0
      pendingRuleResolution.value = null
    }
  }

  const showSettingsModal = ref(false)
  const viewerTab = ref<'board' | 'punishment' | 'trap'>('board')

  const exitToHome = () => {
    if (gameStarted.value && !gameFinished.value) {
      if (!confirm(t('app_confirm_exit_game'))) {
        return
      }
      gameTelemetry.finishGame('user_ended', turnCount.value)
    }
    multiDevice.stopHost()
    clearLocalGameSnapshot()
    initializeGame()
  }

  // 处理胜利结算画面的"再来一局"按钮
  const handleVictoryPlayAgain = async () => {
    const completedMode = activeMode.value
    const partyReplayConfig = activePartyStartConfig.value
      ? cloneConfig(activePartyStartConfig.value)
      : null
    showVictoryScreen.value = false
    resetGame()

    if (completedMode === 'party' && partyReplayConfig) {
      await nextTick()
      const started = startPartyGame(partyReplayConfig)
      if (!started) return
      if (partyReplayConfig.multiDevice) {
        try {
          await multiDevice.startHost()
        } catch (error) {
          devLog('多设备模式重启失败:', error)
        }
      }
      return
    }
  }

  const confirmTakeoffRelief = async () => {
    showTakeoffReliefDisplay.value = false
    gameState.gameStatus = 'waiting'
    await continueAfterMove()
  }

  // --- 多设备同步（手柄模式） ---
  const acknowledgementPlayerIndex = computed<number | null>(() => {
    const overlays = {
      currentPunishment: Boolean(currentPunishment.value),
      showTakeoffPunishment: showTakeoffPunishmentDisplay.value,
      showTrap: showTrapDisplay.value,
      showTrapChoice: showTrapChoiceDisplay.value,
      showQA: showQADisplay.value,
      showDare: showDareDisplay.value,
      showBounce: showBounceDisplay.value,
      showEffect: gameState.gameStatus === 'showing_effect',
      showTakeoffRelief: showTakeoffReliefDisplay.value,
    }
    if (overlays.currentPunishment || overlays.showTakeoffPunishment) {
      const resolution = pendingRuleResolution.value
      if (resolution?.kind === 'punishment') return resolution.targetPlayerIndex
    }
    return Object.values(overlays).some(Boolean) ? gameState.currentPlayerIndex : null
  })

  const multiDevice = useMultiDeviceHost({
    gameState,
    partySession,
    lastEffect,
    gameStarted,
    gameFinished,
    isPartyGame,
    sessionPaused,
    acknowledgementPlayerIndex,
    canRollDice,
    victoryConfig,
    overlayState: () => ({
      currentPunishment: Boolean(currentPunishment.value),
      showTakeoffPunishment: showTakeoffPunishmentDisplay.value,
      showTrap: showTrapDisplay.value,
      showTrapChoice: showTrapChoiceDisplay.value,
      showQA: showQADisplay.value,
      showDare: showDareDisplay.value,
      showBounce: showBounceDisplay.value,
      showEffect: gameState.gameStatus === 'showing_effect',
      showTakeoffRelief: showTakeoffReliefDisplay.value,
    }),
    actions: {
      handleDiceRoll,
      performDiceRoll,
      handlePartyReactionPrediction,
      handlePartyReactionDecision,
      handlePartyReroll,
      continuePartyMove,
      resolvePartyPunishmentChoice,
      resolvePartyPunishmentIntervention: intervention =>
        resolvePartyPunishmentIntervention(intervention),
      confirmPunishment,
      confirmEffect,
      handleTrapDismiss: () => confirmTrap(),
      handleTrapChoiceDismiss: () => confirmTrap(),
      handleQADismiss: () => {
        showQADisplay.value = false
        currentQAQuestion.value = ''
        pendingRuleResolution.value = null
        continueAfterMove()
      },
      handleDareDismiss: () => {
        showDareDisplay.value = false
        currentDareInstruction.value = ''
        pendingRuleResolution.value = null
        continueAfterMove()
      },
      handleBounceConfirm: () => confirmBounce(),
      confirmTakeoffPunishment,
      handleTakeoffReliefDismiss: () => confirmTakeoffRelief(),
      handlePartyTieBreakRoll: () => partyTieBreakRef.value?.roll(),
    },
  })
  const lanPairingAnswerInput = ref('')
  const submitLanPairingAnswer = async () => {
    const answer = lanPairingAnswerInput.value.trim()
    if (!answer) return
    if (await multiDevice.acceptPairingAnswer(answer)) lanPairingAnswerInput.value = ''
  }

  const multiDeviceEnabled = computed(() => multiDevice.enabled.value)
  const sharedScreenPunishmentInterventionOptions = computed(() =>
    multiDeviceEnabled.value
      ? projectSharedScreenInterventionOptions(
          partyPunishmentInterventionOptions.value,
          multiDevice.isRemotePlayer
        )
      : partyPunishmentInterventionOptions.value
  )

  const hidePassDevice = () => {
    passDeviceVisible.value = false
  }

  // 同场热座：每个新回合先把设备交给当前玩家；手柄模式各人自有屏幕，不打断。
  watch(
    () => [
      passDeviceEnabled.value,
      gameStarted.value,
      gameFinished.value,
      sessionPaused.value,
      gameState.gameStatus,
      gameState.currentPlayerIndex,
      gameState.players.length,
      activeMode.value,
      multiDeviceEnabled.value,
      hasActiveForcedOverlay.value,
      passDeviceMutedForGame.value,
    ],
    () => {
      if (
        !passDeviceEnabled.value ||
        passDeviceMutedForGame.value ||
        !gameStarted.value ||
        gameFinished.value ||
        sessionPaused.value ||
        multiDeviceEnabled.value ||
        gameState.players.length < 2 ||
        hasActiveForcedOverlay.value
      ) {
        hidePassDevice()
        return
      }
      if (gameState.gameStatus !== 'waiting') {
        hidePassDevice()
        return
      }
      const currentPlayerIndex = gameState.currentPlayerIndex
      if (currentPlayerIndex === lastPassDevicePlayerIndex) return
      passDevicePlayerIndex.value = currentPlayerIndex
      passDeviceVisible.value = true
      lastPassDevicePlayerIndex = currentPlayerIndex
      gameTelemetry.trackEvent('pass_device', {
        action: 'shown',
        mode: activeMode.value ?? 'unknown',
      })
    }
  )

  watch(gameStarted, started => {
    if (started) return
    lastPassDevicePlayerIndex = -1
    passDevicePlayerIndex.value = null
    passDeviceMutedForGame.value = false
    hidePassDevice()
  })

  const confirmPassDevice = () => {
    if (!passDeviceVisible.value) return
    hidePassDevice()
    gameTelemetry.trackEvent('pass_device', {
      action: 'confirmed',
      mode: activeMode.value ?? 'unknown',
    })
  }

  const mutePassDeviceForGame = () => {
    passDeviceMutedForGame.value = true
    hidePassDevice()
    gameTelemetry.trackEvent('pass_device', {
      action: 'muted',
      mode: activeMode.value ?? 'unknown',
    })
  }

  // 用户指引
  const startGuide = () => {
    guideScheduler.cancel()
    const currentStatus = gameState.gameStatus

    // 如果惩罚确认步骤正在显示，优先显示确认页面引导
    if (
      ['board_settings', 'settings'].includes(currentStatus) &&
      punishmentStep.value === 'confirm'
    ) {
      startPunishmentConfirmationGuide()
      return
    }

    // 根据当前页面状态选择对应的引导
    switch (currentStatus) {
      case 'intro':
        startIntroGuide()
        break
      case 'board_settings':
      case 'settings':
        if (settingsTab.value === 'board') startBoardSettingsGuide()
        else if (settingsTab.value === 'punishment') startPunishmentSettingsGuide()
        else startDefaultGuide()
        break
      case 'waiting':
      case 'rolling':
      case 'moving':
      case 'showing_effect':
        startGameGuide()
        break
      default:
        startDefaultGuide()
    }
  }

  let guideDriver: ReturnType<typeof createDriver> | null = null
  const destroyGuide = () => {
    const previous = guideDriver
    guideDriver = null
    previous?.destroy()
  }
  const createGuideDriver = () => {
    destroyGuide()
    const instance = createDriver({
      allowClose: true,
      overlayOpacity: 0.4,
      nextBtnText: t('guide_btn_next'),
      prevBtnText: t('guide_btn_prev'),
      doneBtnText: t('guide_btn_done'),
      onDestroyed: () => {
        if (guideDriver === instance) guideDriver = null
      },
    })
    guideDriver = instance
    return instance
  }

  // 开始页面引导
  const startIntroGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.game-title',
        popover: {
          title: t('guide_intro_welcome_title'),
          description: t('guide_intro_welcome_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.player-settings',
        popover: {
          title: t('guide_intro_players_title'),
          description: t('guide_intro_players_desc'),
          position: 'top',
        },
      },
      {
        element: '[data-testid="quick-start-game"]',
        popover: {
          title: t('guide_intro_start_title'),
          description: t('guide_intro_start_desc'),
          position: 'top',
        },
      },
    ])
    driver.drive(0)
  }

  // 棋盘设置页面引导
  const startBoardSettingsGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.settings-header',
        popover: {
          title: t('guide_board_title'),
          description: t('guide_board_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.board-config',
        popover: {
          title: t('guide_board_cells_title'),
          description: t('guide_board_cells_desc'),
          position: 'right',
        },
      },
      {
        element: '.trap-config',
        popover: {
          title: t('guide_board_traps_title'),
          description: t('guide_board_traps_desc'),
          position: 'right',
        },
      },
      {
        element: '.page-actions',
        popover: {
          title: t('guide_board_actions_title'),
          description: t('guide_board_actions_desc'),
          position: 'top',
        },
      },
    ])
    driver.drive(0)
  }

  // 惩罚设置页面引导
  const startPunishmentSettingsGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.settings-header',
        popover: {
          title: t('guide_punishment_title'),
          description: t('guide_punishment_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.config-section:nth-child(1)',
        popover: {
          title: t('guide_punishment_tools_title'),
          description: t('guide_punishment_tools_desc'),
          position: 'right',
        },
      },
      {
        element: '.config-section:nth-child(2)',
        popover: {
          title: t('guide_punishment_body_title'),
          description: t('guide_punishment_body_desc'),
          position: 'right',
        },
      },
      {
        element: '.config-section:nth-child(3)',
        popover: {
          title: t('guide_punishment_posture_title'),
          description: t('guide_punishment_posture_desc'),
          position: 'right',
        },
      },
      {
        element: '.config-section:nth-child(4)',
        popover: {
          title: t('guide_punishment_counts_title'),
          description: t('guide_punishment_counts_desc'),
          position: 'right',
        },
      },
    ])
    driver.drive(0)
  }

  // 游戏页面引导
  const startGameGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.dice-container',
        popover: {
          title: t('guide_game_dice_title'),
          description: t('guide_game_dice_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.player-status-section',
        popover: {
          title: t('guide_game_status_title'),
          description: t('guide_game_status_desc'),
          position: 'left',
        },
      },
      {
        element: '.board-section',
        popover: {
          title: t('guide_game_board_title'),
          description: t('guide_game_board_desc'),
          position: 'top',
        },
      },
    ])
    driver.drive(0)
  }

  // 惩罚确认页面引导
  const startPunishmentConfirmationGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.step-indicator',
        popover: {
          title: t('guide_confirm_title'),
          description: t('guide_confirm_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.stats-summary',
        popover: {
          title: t('guide_confirm_stats_title'),
          description: t('guide_confirm_stats_desc'),
          position: 'bottom',
        },
      },
      {
        element: '.combinations-list',
        popover: {
          title: t('guide_confirm_list_title'),
          description: t('guide_confirm_list_desc'),
          position: 'right',
        },
      },
      {
        element: '.confirm-actions',
        popover: {
          title: t('guide_confirm_actions_title'),
          description: t('guide_confirm_actions_desc'),
          position: 'top',
        },
      },
    ])
    driver.drive(0)
  }

  // 默认引导（兼容性）
  const startDefaultGuide = () => {
    const driver = createGuideDriver()
    driver.setSteps([
      {
        element: '.app',
        popover: {
          title: t('guide_default_title'),
          description: t('guide_default_desc'),
          position: 'center',
        },
      },
    ])
    driver.drive(0)
  }

  // 自动引导功能 - 当进入新页面时自动显示引导
  const hasShownGuide = ref(new Set<string>())
  const autoGuideEnabled = ref(false) // 可以控制是否启用自动引导
  const showGuideSettings = ref(false) // 控制引导设置菜单显示

  // 配置导出功能
  const showConfigExport = ref(false)

  // 账户 / 云同步
  const authSetup = useAuth()
  const showAuthModal = ref(false)
  watch(
    () => authSetup.isPasswordRecovery.value,
    recovery => {
      if (recovery) showAuthModal.value = true
    }
  )
  watch(
    activeAccount,
    () => {
      // Cancel all prior-session state when an external login changes the account.
      applyingStoredState++
      initializeGame()
      loadResumeSnapshots()
      void nextTick(() => {
        applyingStoredState--
      })
    },
    { flush: 'sync' }
  )
  watch(
    storageRevision,
    () => {
      localProgress.value = loadLocalProgress()
      if (gameStarted.value) return
      applyingStoredState++
      void nextTick(() => {
        applyingStoredState--
      })
      const language = loadLocalePreference()
      setActiveLanguage(language || 'zh', false)
      const cached = loadConfig()
      const defaults = createModeConfig(
        'classic',
        createStandardConfigSnapshot({
          boardConfig: GameService.createBoardConfig(),
          punishmentConfig: localeContentRef.value.punishmentConfig,
          traps: localeContentRef.value.standardTraps,
        })
      )
      if (cached) {
        gameState.boardConfig = cached.boardConfig
        gameState.punishmentConfig = normalizePunishmentConfig(cached.punishmentConfig)
        trapConfig.value = cached.trapConfig
      } else {
        gameState.boardConfig = defaults.boardConfig
        gameState.punishmentConfig = defaults.punishmentConfig
        trapConfig.value = defaults.traps
      }
      const players = loadPlayerSettings()
      gameState.players = players ? createPlayersFromSettings(players) : GameService.createPlayers()
      selectedMode.value = loadGameMode()
      victoryConfig.value = loadVictoryConfig()
      partyEventState.value = createPartyEventState(loadPartyEventDeck())
      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
    },
    { flush: 'sync' }
  )

  const { currentUser } = authSetup

  const currentGuidePage = () => {
    const status = gameState.gameStatus
    if (['board_settings', 'settings'].includes(status)) {
      if (punishmentStep.value === 'confirm') return 'punishment_confirmation'
      if (settingsTab.value === 'board') return 'board_settings'
      if (settingsTab.value === 'punishment') return 'settings'
      return null
    }
    if (status === 'intro') return 'intro'
    if (status === 'waiting') return 'game'
    return null
  }
  const guideScheduler = createAutoGuideScheduler({
    context: () => `${gameState.gameStatus}:${punishmentStep.value}:${settingsTab.value}`,
    canStart: page =>
      autoGuideEnabled.value &&
      currentGuidePage() === page &&
      !hasShownGuide.value.has(page) &&
      !guideDriver?.isActive() &&
      !document.querySelector('dialog[open], [aria-modal="true"]'),
    start: page => {
      if (page === 'punishment_confirmation') startPunishmentConfirmationGuide()
      else if (page === 'game') startGameGuide()
      else startGuide()
      return Boolean(guideDriver?.isActive())
    },
    markShown: page => hasShownGuide.value.add(page),
  })
  const showAutoGuide = () => guideScheduler.schedule(currentGuidePage())

  const persistAutoGuideSetting = () => {
    localStorage.setItem('autoGuideEnabled', autoGuideEnabled.value.toString())
  }

  // 重置引导状态
  const resetGuideStatus = () => {
    hasShownGuide.value.clear()
    localStorage.removeItem('hasShownGuide')
    devLog('引导状态已重置')
  }

  // 配置导出功能
  const openConfigExport = () => {
    showConfigExport.value = true
  }

  const closeConfigExport = () => {
    showConfigExport.value = false
  }

  const handleExportSuccess = (filename: string) => {
    devLog(`配置导出成功: ${filename}`)
    // 可以在这里添加成功提示
  }

  const handleExportError = (error: string) => {
    console.error(`配置导出失败: ${error}`)
    // 可以在这里添加错误提示
  }

  const prepareForConfigImport = () => {
    const importedDuringActiveSession = gameStarted.value || activeMode.value !== null
    if (gameStarted.value) {
      gameTelemetry.finishGame('config_import', turnCount.value)
    }
    if (importedDuringActiveSession) {
      resetGame()
    }
  }

  const handleImportSuccess = async (message: string) => {
    devLog(`配置导入成功: ${message}`)

    // 重新加载玩家设置
    const playerSettings = loadPlayerSettings()
    devLog('从localStorage加载的玩家设置:', playerSettings)

    if (playerSettings) {
      devLog('更新游戏状态中的玩家信息')

      // 使用nextTick确保响应式更新
      await nextTick()

      gameState.players = createPlayersFromSettings(playerSettings)

      // 重置游戏状态
      gameState.currentPlayerIndex = 0
      gameState.diceValue = null
      gameState.winner = null

      devLog('玩家设置已更新:', playerSettings)
      devLog('新的游戏玩家列表:', gameState.players)

      // 触发自定义事件通知其他组件
      window.dispatchEvent(
        new CustomEvent('playerSettingsUpdated', {
          detail: playerSettings,
        })
      )
    } else {
      devLog('没有找到玩家设置数据')
    }

    // 重新加载其他配置
    const config = loadConfig()
    let configUpdated = false

    if (config) {
      if (config.punishmentConfig) {
        gameState.punishmentConfig = normalizePunishmentConfig(config.punishmentConfig)
        devLog('惩罚配置已更新')
        configUpdated = true
      }
      if (config.boardConfig) {
        if (config.boardConfig.chainPunishmentCells === undefined) {
          config.boardConfig.chainPunishmentCells = 0
        }
        gameState.boardConfig = config.boardConfig
        devLog('棋盘配置已更新')
        configUpdated = true
      }
      if (config.trapConfig) {
        trapConfig.value = config.trapConfig
        devLog('机关配置已更新')
        configUpdated = true
      }
    }

    const boardRegenerated = configUpdated || Boolean(playerSettings)

    // 如果配置有更新，重新生成棋盘
    if (boardRegenerated) {
      devLog('重新生成棋盘...')

      // 使用nextTick确保所有响应式更新完成
      await nextTick()

      gameState.board = GameService.createBoard(
        gameState.punishmentConfig,
        gameState.boardConfig,
        trapConfig.value
      )
      devLog('棋盘已重新生成')

      // 重置游戏状态
      if (gameStarted.value) {
        gameState.currentPlayerIndex = 0
        gameState.diceValue = null
        gameState.winner = null
        gameStarted.value = false
        gameFinished.value = false
        turnCount.value = 0
        devLog('游戏状态已重置')
      }
    }

    // 再次使用nextTick确保所有DOM更新完成
    await nextTick()

    showImportSuccess(message, boardRegenerated)

    devLog('导入处理完成，所有更新已应用')
  }

  const handleImportError = (error: string) => {
    console.error(`配置导入失败: ${error}`)
    showImportError(error)
  }

  // Cancel synchronously on every page/step transition, before stale tasks can run.
  watch(
    [() => gameState.gameStatus, punishmentStep, settingsTab],
    () => {
      guideScheduler.cancel()
      destroyGuide()
      showAutoGuide()
    },
    { flush: 'sync' }
  )
  watch(
    autoGuideEnabled,
    enabled => {
      guideScheduler.cancel()
      if (enabled) showAutoGuide()
      else destroyGuide()
    },
    { flush: 'sync' }
  )

  // 保存引导状态
  watch(
    () => hasShownGuide.value,
    newValue => {
      localStorage.setItem('hasShownGuide', JSON.stringify(Array.from(newValue)))
    },
    { deep: true }
  )
</script>

<template>
  <div
    class="app"
    :class="{
      'app--intro': gameState.gameStatus === 'intro',
      'app--settings':
        gameState.gameStatus === 'board_settings' || gameState.gameStatus === 'settings',
      'app--game':
        gameState.gameStatus !== 'intro' &&
        gameState.gameStatus !== 'board_settings' &&
        gameState.gameStatus !== 'settings',
      'app--party-studio': isPartyGame && activePartyStudioConfig?.enabled,
    }"
    :style="partyStudioThemeStyle"
  >
    <!-- 开始页面 -->
    <IntroPage
      v-if="gameState.gameStatus === 'intro'"
      :initial-mode="selectedMode"
      :resume-summary="archivedResumeSummary"
      @start="handleIntroStart"
      @mode-selected="handleModeSelected"
      @language-changed="handleLanguageChanged"
      @resume-archived="resumeArchivedSnapshot"
      @dismiss-archived="dismissArchivedSnapshot"
    />

    <!-- 统一设置页面（Stepper 引导布局） -->
    <div
      v-else-if="gameState.gameStatus === 'board_settings' || gameState.gameStatus === 'settings'"
      class="settings-page"
    >
      <div class="page-container">
        <div class="settings-header">
          <h2>
            <Settings :size="24" />
            {{ $t('app_settings_title') }}
          </h2>
          <p>{{ $t('app_settings_desc') }}</p>
        </div>

        <!-- Stepper 步骤指示器 -->
        <div v-if="punishmentStep === 'config'" class="settings-stepper">
          <button
            class="stepper-item"
            :class="{
              'stepper-item--active': settingsTab === 'board',
              'stepper-item--completed': stepCompleted.board && settingsTab !== 'board',
              'stepper-item--invalid': !stepCompleted.board && settingsTab !== 'board',
            }"
            @click="settingsTab = 'board'"
          >
            <span class="stepper-number">
              <Check v-if="stepCompleted.board && settingsTab !== 'board'" :size="14" />
              <AlertCircle v-else-if="!stepCompleted.board && settingsTab !== 'board'" :size="14" />
              <span v-else>1</span>
            </span>
            <span class="stepper-label">{{ $t('app_settings_step_board') }}</span>
          </button>

          <span
            class="stepper-connector"
            :class="{ 'stepper-connector--done': stepCompleted.board }"
          ></span>

          <button
            class="stepper-item"
            :class="{
              'stepper-item--active': settingsTab === 'punishment',
              'stepper-item--completed': stepCompleted.punishment && settingsTab !== 'punishment',
              'stepper-item--invalid': !stepCompleted.punishment && settingsTab !== 'punishment',
            }"
            @click="settingsTab = 'punishment'"
          >
            <span class="stepper-number">
              <Check v-if="stepCompleted.punishment && settingsTab !== 'punishment'" :size="14" />
              <AlertCircle
                v-else-if="!stepCompleted.punishment && settingsTab !== 'punishment'"
                :size="14"
              />
              <span v-else>2</span>
            </span>
            <span class="stepper-label">{{ $t('app_settings_step_punishment') }}</span>
          </button>

          <span
            class="stepper-connector"
            :class="{ 'stepper-connector--done': stepCompleted.punishment }"
          ></span>

          <button
            class="stepper-item"
            :class="{
              'stepper-item--active': settingsTab === 'trap',
              'stepper-item--completed': stepCompleted.trap && settingsTab !== 'trap',
              'stepper-item--invalid': !stepCompleted.trap && settingsTab !== 'trap',
            }"
            @click="settingsTab = 'trap'"
          >
            <span class="stepper-number">
              <Check v-if="stepCompleted.trap && settingsTab !== 'trap'" :size="14" />
              <AlertCircle v-else-if="!stepCompleted.trap && settingsTab !== 'trap'" :size="14" />
              <span v-else>3</span>
            </span>
            <span class="stepper-label">{{ $t('app_settings_step_trap') }}</span>
          </button>
        </div>

        <!-- 确认页面（独立于 Tab 内容） -->
        <PunishmentConfirmation
          v-if="punishmentStep === 'confirm'"
          :combinations="punishmentCombinations"
          @confirm="confirmPunishmentCombinations"
          @regenerate="generatePunishmentCombinations"
          @back-to-settings="handleBackToPunishmentSettings"
        />

        <!-- Tab 内容（仅在配置阶段显示） -->
        <div v-else class="settings-tab-content">
          <BoardConfigPanel
            v-show="settingsTab === 'board'"
            :config="gameState.boardConfig"
            @update="updateBoardConfig"
          />

          <PunishmentConfigPanel
            v-show="settingsTab === 'punishment'"
            :config="gameState.punishmentConfig"
            @update="updatePunishmentConfig"
            @validation-failed="handleValidationFailed"
          />

          <TrapConfigPanel
            v-show="settingsTab === 'trap'"
            :traps="trapConfig"
            @update="updateTrapConfig"
          />
        </div>

        <!-- 上下文操作按钮 -->
        <div v-if="punishmentStep === 'config'" class="page-actions">
          <button v-if="settingsTab !== 'board'" class="btn btn-secondary" @click="prevStep">
            <ArrowLeft :size="16" />
            <span class="btn-text">{{ $t('app_settings_prev') }}</span>
          </button>
          <button v-else class="btn btn-secondary" @click="showIntro">
            <ArrowLeft :size="16" />
            <span class="btn-text">{{ $t('app_settings_back_home') }}</span>
          </button>

          <button
            v-if="settingsTab === 'trap'"
            class="btn btn-primary"
            :disabled="!allConfigValid"
            @click="generatePunishmentCombinations"
          >
            <Target :size="16" />
            <span class="btn-text">{{ $t('app_settings_generate') }}</span>
          </button>
          <button v-else class="btn btn-primary" @click="nextStep">
            <span class="btn-text">{{ $t('app_settings_next') }}</span>
            <ArrowRight :size="16" />
          </button>
        </div>
      </div>
    </div>

    <!-- 游戏页面 -->
    <div v-else class="game-page">
      <header class="game-header">
        <div class="header-content">
          <h1>
            <Dices :size="20" />
            {{ $t('game_title') }}
          </h1>

          <div v-if="gameStarted" class="header-status">
            <Badge :value="turnCount" class="turn-badge" />
            <Tag
              :value="gameStatusText"
              :severity="getStatusSeverity(gameState.gameStatus)"
              class="status-tag"
            />
          </div>

          <GameRoster
            v-if="gameState.players.length > 0"
            :players="gameState.players"
            :current-player-index="gameState.currentPlayerIndex"
            :total-cells="gameState.board.length"
            :party-act-label="isPartyGame ? partyActLabel : undefined"
            :party-round="isPartyGame ? partySession?.roundNumber : undefined"
            :party-ruleset-version="isPartyGame ? RULESET_VERSION_BY_MODE.party : undefined"
            :tokens-remaining="
              isPartyGame && !multiDeviceEnabled ? partySession?.tokensRemaining : undefined
            "
            class="header-players"
          />

          <div class="header-actions">
            <span
              v-if="multiDeviceEnabled"
              class="multi-device-badge"
              :title="
                $t('app_settings_multi_device_title', {
                  n: multiDevice.getConnectedPlayerCount(),
                  total: gameState.players.length,
                })
              "
            >
              📱 {{ multiDevice.getConnectedPlayerCount() }}/{{ gameState.players.length }}
            </span>
            <button
              v-if="canPauseSession && !sessionPaused && !hasActiveForcedOverlay"
              class="header-icon-btn header-pause-btn"
              :title="$t('app_pause_game')"
              :aria-label="$t('app_pause_game')"
              @click="pauseSession"
            >
              <Pause :size="18" aria-hidden="true" />
            </button>
            <button
              v-if="gameStarted"
              class="header-icon-btn header-account-btn"
              data-testid="account-entry"
              :title="
                currentUser
                  ? $t('app_account_logged_in', { email: currentUser.email ?? '' })
                  : $t('app_account_login')
              "
              :aria-label="$t('app_account_login')"
              @click="showAuthModal = true"
            >
              <span v-if="currentUser" class="auth-avatar-badge">
                {{ (currentUser.user_metadata?.name ?? currentUser.email ?? '?')[0].toUpperCase() }}
              </span>
              <User v-else :size="18" />
            </button>
            <button
              v-if="gameStarted"
              class="header-icon-btn"
              :title="$t('app_settings_view_settings')"
              @click="showSettingsModal = true"
            >
              <Settings :size="18" />
            </button>
            <button
              v-if="gameStarted"
              class="header-icon-btn"
              :title="$t('app_settings_back_main')"
              @click="exitToHome"
            >
              <Home :size="18" />
            </button>
            <PButton
              v-if="!gameStarted"
              :label="$t('start_game')"
              icon="pi pi-play"
              class="p-button-success p-button-sm"
              @click="handleGameControlsStart"
            />
            <PButton
              v-if="gameFinished"
              :label="$t('play_again')"
              icon="pi pi-refresh"
              class="p-button-info p-button-sm"
              @click="handleVictoryPlayAgain"
            />
            <button
              class="audio-toggle-btn"
              :title="audioEnabled ? $t('app_settings_mute') : $t('app_settings_unmute')"
              @click="toggleAudio"
            >
              <Volume2 v-if="audioEnabled" :size="18" />
              <VolumeX v-else :size="18" />
            </button>
          </div>
        </div>
      </header>

      <main class="game-main">
        <!-- Bug 4 Fix: 全局移动动画跳过遮罩，拦截下层点击 -->
        <div
          v-if="isAnyPlayerMoving"
          class="movement-skip-overlay"
          @click.stop.prevent="skipMovementAnimation = true"
        ></div>

        <PartyHeatMeter
          v-if="isPartyGame && partySession"
          :heat="partySession.heat"
          :act="partySession.act"
          :heat-limit-pending="partySession.heatLimitPending"
          :current-player-contribution="currentPartyHeatContribution"
          :reward-notice="partyRewardNotice"
        />
        <div class="game-cockpit">
          <div class="board-section">
            <GameBoard
              ref="gameBoardRef"
              :board="gameState.board"
              :players="gameState.players"
              :current-player-index="gameState.currentPlayerIndex"
              :selected-position="selectedCellPosition"
              :interaction-disabled="
                hasActiveForcedOverlay || sessionPaused || gameFinished || partyInteractionBlocking
              "
              @select-cell="handleCellSelect"
            />
          </div>

          <aside
            v-if="!isMobileView"
            class="game-sidecar"
            :aria-label="$t('app_settings_board_aria')"
          >
            <GameTurnDock
              :players="gameState.players"
              :current-player-index="gameState.currentPlayerIndex"
              :total-cells="gameState.board.length"
              :can-roll="canRollDice"
              :dice-value="gameState.diceValue"
              :last-effect="lastEffect"
              :turn-count="turnCount"
              :mobile="false"
              @roll="handleDiceRoll"
            />
            <CellInspector
              :cell="selectedBoardCell"
              :total-cells="gameState.board.length"
              :players="gameState.players"
              :visible="true"
              :mobile="false"
              @close="cellInspectorOpen = false"
              @previous="selectAdjacentCell(-1)"
              @next="selectAdjacentCell(1)"
              @locate="locateSelectedCell"
            />
          </aside>
        </div>

        <GameTurnDock
          v-if="isMobileView"
          :players="gameState.players"
          :current-player-index="gameState.currentPlayerIndex"
          :total-cells="gameState.board.length"
          :can-roll="canRollDice"
          :dice-value="gameState.diceValue"
          :last-effect="lastEffect"
          :turn-count="turnCount"
          :mobile="true"
          @roll="handleDiceRoll"
        />

        <CellInspector
          v-if="isMobileView"
          :cell="selectedBoardCell"
          :total-cells="gameState.board.length"
          :players="gameState.players"
          :visible="cellInspectorOpen"
          :mobile="true"
          @close="closeCellInspector"
          @previous="selectAdjacentCell(-1)"
          @next="selectAdjacentCell(1)"
          @locate="locateSelectedCell"
        />
      </main>

      <!-- 惩罚显示弹窗 -->
      <PunishmentDisplay
        :punishment="currentPunishment"
        :executor-player="currentPunishmentExecutor"
        :target-player="currentPunishmentTarget"
        :count-selection="currentPunishmentCountSelection"
        :count-multiplier="currentPunishmentCountMultiplier"
        :variant="currentPunishmentVariant"
        :variant-phase="currentPunishmentVariantPhase"
        :can-request-mercy="canRequestBoardMercy"
        @confirm="confirmPunishment"
        @skip="skipPunishment"
        @request-mercy="handleMercyRequest('board')"
        @variant-action="handlePunishmentVariantAction"
      />

      <!-- 求饶决策弹窗 -->
      <MercyDecision
        :visible="showMercyDecision"
        :punishment="mercySource === 'board' ? currentPunishment : currentTakeoffPunishment"
        :executor-player="mercyExecutorPlayer"
        :target-player="mercyTargetPlayer"
        :halved-strikes="mercyHalvedStrikes"
        @mercy-result="handleMercyResult"
      />

      <!-- 效果显示弹窗 -->
      <EffectDisplay
        :visible="gameState.gameStatus === 'showing_effect'"
        :effect="gameState.pendingEffect"
        :from-position="effectFromPosition"
        :to-position="effectToPosition"
        @confirm="confirmEffect"
      />
    </div>

    <!-- 起飞惩罚显示弹窗 -->
    <TakeoffPunishmentDisplay
      :visible="showTakeoffPunishmentDisplay"
      :punishment="currentTakeoffPunishment"
      :dice-value="currentTakeoffDiceValue"
      :executor-name="
        currentTakeoffExecutorIndex !== undefined && currentTakeoffExecutorIndex >= 0
          ? gameState.players[currentTakeoffExecutorIndex]?.name || ''
          : ''
      "
      :target-name="currentTakeoffTarget?.name ?? ''"
      :triggering-player-name="currentTakeoffTriggeringPlayer?.name ?? ''"
      :can-request-mercy="canRequestTakeoffMercy"
      @confirm="confirmTakeoffPunishment"
      @request-mercy="handleMercyRequest('takeoff')"
    />

    <!-- 机关陷阱弹窗 -->
    <TrapDisplay
      :show="showTrapDisplay"
      :trap-description="currentTrapDescription"
      @confirm="confirmTrap"
    />

    <TrapChoiceDisplay
      :show="showTrapChoiceDisplay"
      :description="currentTrapDescription"
      :choice-a="currentTrapChoiceA"
      :choice-b="currentTrapChoiceB"
      :player="gameState.players[gameState.currentPlayerIndex]"
      :roulette-target="currentTrapRouletteTarget"
      :trap-variant="currentTrapVariant"
      @choose="confirmTrapChoice"
      @confirm="confirmTrap"
    />

    <QADisplay
      :show="showQADisplay"
      :question="currentQAQuestion"
      :player="gameState.players[gameState.currentPlayerIndex]"
      @answer="confirmQAAnswer"
      @refuse="confirmQARefuse"
    />

    <DareDisplay
      :show="showDareDisplay"
      :instruction="currentDareInstruction"
      :player="gameState.players[gameState.currentPlayerIndex]"
      @confirm="confirmDare"
    />

    <!-- 反弹效果弹窗 -->
    <BounceDisplay
      :visible="showBounceDisplay"
      :from-position="bounceFromPosition"
      :target-position="bounceTargetPosition"
      :final-position="bounceFinalPosition"
      :overflow-steps="bounceOverflowSteps"
      :end-point="gameState.board.length"
      @confirm="confirmBounce"
    />

    <!-- 翻倍惩罚揭示弹窗 -->
    <DoublePunishmentReveal :visible="showDoublePunishmentReveal" @confirm="confirmDoubleReveal" />

    <!-- 连锁惩罚掷骰弹窗 -->
    <ChainPunishmentRoll :visible="showChainPunishmentRoll" @result="handleChainRollResult" />

    <PartyReactionOverlay
      v-if="
        !multiDeviceEnabled || !multiDevice.isRemotePlayer(partyReaction?.reactorPlayerIndex ?? -1)
      "
      :reaction="partyReaction"
      :players="gameState.players"
      :paused="sessionPaused"
      @predict="handlePartyReactionPrediction"
      @decide="handlePartyReactionDecision"
    />

    <PartyDiceDecision
      v-if="!multiDeviceEnabled || !multiDevice.isRemotePlayer(gameState.currentPlayerIndex)"
      :visible="partyDiceDecisionVisible"
      :player-name="
        gameState.players[gameState.currentPlayerIndex]?.name ??
        $t('app_settings_current_player_fallback')
      "
      :dice-value="gameState.diceValue ?? 1"
      :tokens-remaining="currentPartyTokens"
      :can-reroll="canCurrentPlayerReroll"
      :paused="sessionPaused"
      @reroll="handlePartyReroll"
      @continue="continuePartyMove"
    />

    <PartyPunishmentChoice
      v-if="!multiDeviceEnabled || !multiDevice.isRemotePlayer(gameState.currentPlayerIndex)"
      :visible="partyPunishmentChoices.length === 2"
      :choices="partyPunishmentChoices"
      :tokens-remaining="currentPartyTokens"
      :paused="sessionPaused"
      @select="resolvePartyPunishmentChoice"
      @skip="resolvePartyPunishmentChoice()"
    />

    <PartyPunishmentIntervention
      :visible="partyPunishmentInterventionResolution !== null"
      :resolution="partyPunishmentInterventionResolution"
      :players="gameState.players"
      :options="sharedScreenPunishmentInterventionOptions"
      :tokens-remaining="partySession?.tokensRemaining ?? []"
      :paused="sessionPaused"
      @apply="resolvePartyPunishmentIntervention"
      @skip="resolvePartyPunishmentIntervention()"
    />

    <PartyEventCardOverlay
      :card="currentPartyEvent"
      :players="gameState.players"
      @resolve="resolveCurrentPartyEvent"
      @start-mini-game="startCurrentEventMiniGame"
    />

    <PartyMiniGame
      :visible="currentPartyMiniGameKind !== null"
      :kind="currentPartyMiniGameKind"
      :players="gameState.players"
      :actor-player-index="gameState.currentPlayerIndex"
      :paused="sessionPaused"
      @complete="finishPartyMiniGame"
    />

    <PartyTieBreak
      ref="partyTieBreakRef"
      :visible="partyTieCandidates.length > 1"
      :players="gameState.players"
      :candidate-indices="partyTieCandidates"
      @turn="requestPartyTieBreakRoll"
      @winner="finishPartyTieBreak"
    />

    <AchievementNotice
      :achievements="pendingAchievementNotices"
      :blocked="!canRollDice || showAuthModal || showConfigExport || showSettingsModal"
      @consumed="pendingAchievementNotices = []"
    />

    <!-- 胜利结算画面 -->
    <VictoryScreen
      :show="showVictoryScreen"
      :winner="gameState.winner"
      :all-players="gameState.players"
      :mode="activeMode"
      :party-highlight="partyHighlight"
      :new-achievements="newSessionAchievements"
      :poster-highlights="
        partySession
          ? [
              $t('poster_reactions', { count: partySession.successfulReactionCount }),
              $t('poster_chain', { count: partySession.longestChain }),
            ]
          : undefined
      "
      :victory-config="activeMode === 'party' ? victoryConfig : undefined"
      @play-again="handleVictoryPlayAgain"
    />

    <!-- 起飞失败过多自动起飞弹窗 -->
    <TakeoffReliefDisplay
      :visible="showTakeoffReliefDisplay"
      :failed-count="failedTakeoffCountForMessage"
      @confirm="confirmTakeoffRelief"
    />

    <!-- 多设备连接面板 -->
    <div
      v-if="
        multiDeviceEnabled && multiDevice.roomInfo.value && !multiDevice.allPlayersConnected.value
      "
      class="multi-device-lobby"
    >
      <div class="multi-device-lobby-card">
        <h2>{{ $t('app_lan_waiting') }}</h2>
        <p class="room-code-label">{{ $t('app_lan_room_code') }}</p>
        <p class="room-code">{{ multiDevice.roomInfo.value.roomId }}</p>
        <p class="room-url">{{ multiDevice.roomInfo.value.gameUrl }}</p>
        <div class="lan-pairing-panel">
          <p>{{ $t('app_lan_instruction_detail') }}</p>
          <small>{{ $t('app_lan_webrtc_detail') }}</small>
          <label>
            <span>{{ $t('app_lan_invite') }}</span>
            <textarea
              :value="multiDevice.pairingOffer.value"
              readonly
              :placeholder="$t('app_lan_collecting')"
              data-testid="lan-pairing-offer"
            />
          </label>
          <label>
            <span>{{ $t('app_lan_pairing') }}</span>
            <textarea
              v-model="lanPairingAnswerInput"
              :placeholder="$t('app_lan_answer_placeholder')"
              data-testid="lan-pairing-answer-input"
            />
          </label>
          <button
            type="button"
            :disabled="!lanPairingAnswerInput.trim()"
            data-testid="lan-pairing-submit"
            @click="submitLanPairingAnswer"
          >
            {{ $t('app_lan_connect_btn') }}
          </button>
          <p v-if="multiDevice.pairingError.value" class="lan-pairing-error">
            {{ multiDevice.pairingError.value }}
          </p>
        </div>
        <div class="connection-list">
          <div
            v-for="player in gameState.players"
            :key="player.id"
            class="connection-item"
            :class="{
              connected: multiDevice.connectedPlayers.value.some(
                c => c.playerIndex === player.id - 1 && c.status === 'connected'
              ),
            }"
          >
            <span class="player-dot" :style="{ background: player.color }" />
            <span>{{ player.name }}</span>
            <span class="connection-status-icon">
              {{
                multiDevice.connectedPlayers.value.some(
                  c => c.playerIndex === player.id - 1 && c.status === 'connected'
                )
                  ? '✓'
                  : '...'
              }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!--
      暂停入口只能有一个。常态在顶栏（远离骰子，避免单手误触），
      但机关/惩罚/问答这些强制浮层的 .modal-overlay 是 z-index 2000，
      会盖住顶栏 —— 玩到一半被浮层困住、无法暂停或结束本局是很糟的。
      所以浮层期间降级为 z-index 19000 的悬浮版；
      移动端再隐藏，避免与底部惩罚操作栏抢位置。
    -->
    <button
      v-if="canPauseSession && !sessionPaused && hasActiveForcedOverlay"
      class="session-pause-trigger"
      :aria-label="$t('app_pause_game')"
      @click="pauseSession"
    >
      <Pause :size="18" aria-hidden="true" />
      <span>{{ $t('app_pause_game') }}</span>
    </button>

    <SessionPauseOverlay
      :visible="sessionPaused"
      @resume="resumeSession"
      @end-session="endPausedSession"
    />

    <PassDeviceOverlay
      :visible="passDeviceVisible && Boolean(passDevicePlayer)"
      :player-name="passDevicePlayer?.name ?? ''"
      :player-color="passDevicePlayer?.color ?? ''"
      @confirm="confirmPassDevice"
      @mute="mutePassDeviceForGame"
    />

    <!-- 用户引导按钮和设置 -->
    <div class="guide-controls">
      <!-- 语言切换按钮与下拉菜单 -->
      <div class="lang-controls">
        <button
          class="lang-btn"
          :title="$t('app_language_selector_title')"
          data-testid="app-language-btn"
          @click="showLanguageMenu = !showLanguageMenu"
        >
          <Languages :size="20" />
        </button>

        <div v-if="showLanguageMenu" class="lang-menu glass-card">
          <div class="lang-menu-title">{{ $t('app_language_selector_label') }}</div>
          <div class="lang-options">
            <button
              v-for="lang in supportedLanguages"
              :key="lang.code"
              class="lang-option-btn"
              :class="{ active: currentLanguage === lang.code }"
              @click="handleSwitchLanguage(lang.code)"
            >
              {{ lang.name }}
            </button>
          </div>
        </div>
      </div>

      <!-- 配置导出按钮 -->
      <button class="export-btn" :title="$t('config_export_title')" @click="openConfigExport">
        <Upload :size="20" />
      </button>

      <!-- 账户 / 云同步按钮 -->
      <button
        class="auth-btn"
        data-testid="account-entry"
        :title="
          currentUser
            ? $t('app_account_logged_in', { email: currentUser.email ?? '' })
            : $t('app_account_login')
        "
        @click="showAuthModal = true"
      >
        <span v-if="currentUser" class="auth-avatar-badge">
          {{ (currentUser.user_metadata?.name ?? currentUser.email ?? '?')[0].toUpperCase() }}
        </span>
        <User v-else :size="20" />
      </button>

      <!-- 主要引导按钮 -->
      <button class="guide-btn" :title="$t('app_guide_btn')" @click="startGuide">
        <HelpCircle :size="20" />
      </button>

      <!-- 引导设置菜单 -->
      <div class="guide-settings">
        <button
          class="settings-toggle"
          :title="$t('app_guide_settings')"
          @click="showGuideSettings = !showGuideSettings"
        >
          <Settings :size="18" />
        </button>

        <!-- 设置菜单 -->
        <div v-if="showGuideSettings" class="settings-menu">
          <div class="settings-item">
            <label class="setting-label">
              <input
                v-model="autoGuideEnabled"
                type="checkbox"
                class="setting-checkbox"
                @change="persistAutoGuideSetting"
              />
              <span class="checkbox-text">{{ $t('app_guide_auto') }}</span>
            </label>
          </div>

          <div class="settings-item">
            <button
              class="reset-btn"
              :title="$t('app_guide_reset_status')"
              @click="resetGuideStatus"
            >
              <RotateCcw :size="16" />
              <span class="reset-text">{{ $t('app_guide_reset') }}</span>
            </button>
          </div>

          <div class="settings-footer">
            <small>{{ $t('app_guide_first_visit') }}</small>
          </div>
        </div>
      </div>
    </div>

    <!-- 未完成对局：应用内恢复卡片 -->
    <div v-if="resumeCard" class="modal-overlay resume-card-overlay" data-testid="resume-card">
      <div
        class="modal-content resume-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resume-card-title"
      >
        <h2 id="resume-card-title">{{ $t('resume_session_confirm') }}</h2>
        <p class="resume-card-meta">
          {{ $t('resume_card_saved_at', { time: formatSnapshotTime(resumeCard.timestamp) }) }}
        </p>
        <ul class="resume-card-players">
          <li v-for="(player, index) in resumeCard.players" :key="`${player.name}-${index}`">
            <span class="resume-card-dot" :style="{ background: player.color }"></span>
            <span class="resume-card-name">{{ player.name }}</span>
            <span class="resume-card-position">
              {{
                player.position > 0
                  ? $t('resume_card_position', { position: player.position })
                  : $t('resume_card_ready')
              }}
            </span>
          </li>
        </ul>
        <p class="resume-card-hint">{{ $t('resume_card_keep_hint') }}</p>
        <div class="resume-card-actions">
          <button
            class="btn btn-primary"
            data-testid="resume-continue"
            @click="continuePendingSnapshot"
          >
            {{ $t('resume_card_continue') }}
          </button>
          <button
            class="btn btn-secondary"
            data-testid="resume-abandon"
            @click="abandonPendingSnapshot"
          >
            {{ $t('resume_card_abandon') }}
          </button>
        </div>
      </div>
    </div>

    <!-- 配置导出对话框 -->
    <ConfigExport
      :visible="showConfigExport"
      @close="closeConfigExport"
      @export-success="handleExportSuccess"
      @export-error="handleExportError"
      @import-will-apply="prepareForConfigImport"
      @import-success="handleImportSuccess"
      @import-error="handleImportError"
    />

    <!-- 账户 / 云同步对话框 -->
    <AuthModal :show="showAuthModal" :game-active="gameStarted" @close="showAuthModal = false" />

    <!-- 游戏设置查看对话框 -->
    <PDialog
      v-model:visible="showSettingsModal"
      :header="$t('app_settings_view_rules')"
      :modal="true"
      :style="{ width: '90vw', maxWidth: '600px' }"
    >
      <div class="settings-viewer">
        <div class="settings-stepper" style="margin-bottom: 1rem; justify-content: center">
          <button
            class="stepper-item"
            :class="{ 'stepper-item--active': viewerTab === 'board' }"
            @click="viewerTab = 'board'"
          >
            <span class="stepper-label">{{ $t('app_settings_step_board') }}</span>
          </button>
          <span class="stepper-connector"></span>
          <button
            class="stepper-item"
            :class="{ 'stepper-item--active': viewerTab === 'punishment' }"
            @click="viewerTab = 'punishment'"
          >
            <span class="stepper-label">{{ $t('app_settings_step_punishment') }}</span>
          </button>
          <span class="stepper-connector"></span>
          <button
            class="stepper-item"
            :class="{ 'stepper-item--active': viewerTab === 'trap' }"
            @click="viewerTab = 'trap'"
          >
            <span class="stepper-label">{{ $t('app_settings_step_trap') }}</span>
          </button>
        </div>
        <div class="viewer-content" style="max-height: 60vh; overflow-y: auto">
          <div style="pointer-events: none; opacity: 0.95">
            <BoardConfigPanel v-if="viewerTab === 'board'" :config="gameState.boardConfig" />
            <PunishmentConfigPanel
              v-else-if="viewerTab === 'punishment'"
              :config="gameState.punishmentConfig"
            />
            <TrapConfigPanel v-else-if="viewerTab === 'trap'" :traps="trapConfig" />
          </div>
        </div>
      </div>
    </PDialog>

    <PDialog
      v-model:visible="importFeedbackVisible"
      modal
      :header="importFeedbackTitle"
      :style="{ width: 'min(92vw, 420px)' }"
      @hide="closeImportFeedback"
    >
      <div class="import-feedback" :class="`import-feedback--${importFeedbackType}`">
        <span class="import-feedback-icon">
          {{ importFeedbackType === 'success' ? '\u2713' : '\u2717' }}
        </span>
        <p class="import-feedback-message">{{ importFeedbackMessage }}</p>
      </div>
    </PDialog>
  </div>
</template>

<style scoped>
  .app {
    min-height: 100dvh;
    background-color: var(--bg-primary);
    background-image: radial-gradient(ellipse at top, rgba(102, 126, 234, 0.15), transparent 60%);
  }

  .movement-skip-overlay {
    position: fixed;
    inset: 0;
    z-index: 1000;
    cursor: pointer;
  }

  .app--party-studio {
    background: var(--party-studio-background);
  }

  .app--party-studio .game-header,
  .app--party-studio .game-sidecar {
    border-color: color-mix(in srgb, var(--party-studio-accent) 48%, transparent);
  }

  .app--party-studio .multi-device-badge,
  .app--party-studio .turn-badge {
    color: var(--party-studio-accent);
  }

  .import-feedback {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .import-feedback-icon {
    font-size: 1.2rem;
    line-height: 1.5rem;
  }

  .import-feedback-message {
    margin: 0;
    white-space: pre-line;
    line-height: 1.5;
    color: var(--text-secondary);
  }

  .import-feedback--error .import-feedback-message {
    color: var(--color-danger);
  }

  .page-container {
    max-width: min(800px, 90vw);
    width: 100%;
  }

  .page-actions {
    display: flex;
    justify-content: space-between;
    margin-top: clamp(1rem, 4vw, 2rem);
    gap: clamp(0.5rem, 2vw, 1rem);
    flex-wrap: wrap;
  }

  .combinations-info {
    text-align: center;
    color: var(--text-primary);
    margin: clamp(0.5rem, 2vw, 1rem) 0;
    padding: clamp(0.5rem, 2vw, 1rem);
    background: var(--bg-glass);
    border-radius: var(--radius-sm);
    backdrop-filter: blur(var(--glass-blur));
    border: var(--glass-border);
    box-shadow: var(--glass-shadow);
    font-size: clamp(0.8rem, 2.5vw, 1rem);
  }

  /* 设置页面样式 */
  .settings-page {
    min-height: 100dvh;
    padding: clamp(0.5rem, 3vw, 1rem);
    width: 100%;
    background-color: var(--bg-primary);
  }

  /* Stepper 步骤指示器 */
  .settings-stepper {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-bottom: clamp(1rem, 3vw, 1.5rem);
    padding: clamp(0.5rem, 2vw, 0.75rem) clamp(0.5rem, 2vw, 1rem);
    background: var(--bg-secondary);
    border-radius: var(--radius-md);
  }

  .stepper-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    border: 2px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: all var(--transition-fast);
  }

  .stepper-item:hover {
    color: var(--text-primary);
    background: var(--bg-glass);
  }

  .stepper-number {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 50%;
    background: var(--bg-glass);
    border: 1px solid var(--text-secondary);
    font-size: 0.75rem;
    font-weight: 700;
    flex-shrink: 0;
    transition: all var(--transition-fast);
  }

  .stepper-label {
    white-space: nowrap;
  }

  .stepper-item--active {
    color: var(--text-primary);
    background: var(--bg-glass);
    border-color: rgba(102, 126, 234, 0.4);
    box-shadow: var(--glow-sm) rgba(102, 126, 234, 0.2);
  }

  .stepper-item--active .stepper-number {
    background: rgba(102, 126, 234, 0.3);
    border-color: rgba(102, 126, 234, 0.8);
    color: #fff;
  }

  .stepper-item--completed .stepper-number {
    background: rgba(34, 197, 94, 0.2);
    border-color: rgba(34, 197, 94, 0.6);
    color: rgba(34, 197, 94, 1);
  }

  .stepper-item--invalid .stepper-number {
    background: rgba(245, 158, 11, 0.15);
    border-color: rgba(245, 158, 11, 0.5);
    color: rgba(245, 158, 11, 1);
  }

  .stepper-connector {
    flex: 0 0 clamp(1rem, 4vw, 2.5rem);
    height: 2px;
    background: var(--text-secondary);
    opacity: 0.3;
    border-radius: 1px;
    transition: all var(--transition-fast);
  }

  .stepper-connector--done {
    background: rgba(34, 197, 94, 0.6);
    opacity: 1;
  }

  @media (max-width: 480px) {
    .stepper-label {
      display: none;
    }

    .stepper-item {
      padding: 0.4rem 0.6rem;
    }

    .stepper-connector {
      flex: 0 0 0.75rem;
    }
  }

  .settings-tab-content {
    min-height: 300px;
  }

  .settings-header {
    text-align: center;
    margin-bottom: clamp(1rem, 4vw, 1.5rem);
  }

  .settings-header h2 {
    margin: 0 0 clamp(0.25rem, 1vw, 0.5rem) 0;
    font-size: clamp(1.5rem, 6vw, 2rem);
    font-weight: bold;
    color: var(--text-primary);
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  }

  .settings-header p {
    margin: 0;
    font-size: clamp(0.8rem, 2.5vw, 1rem);
    color: var(--text-secondary);
  }

  /* 游戏页面样式 */
  .game-page {
    min-height: 100dvh;
    width: 100%;
    display: flex;
    flex-direction: column;
    background:
      radial-gradient(circle at 50% -10%, rgba(76, 116, 94, 0.22), transparent 38%),
      linear-gradient(145deg, #081914, #06130f);
  }

  .game-header {
    position: relative;
    z-index: 20;
    padding: 0.55rem 1rem;
    background: rgba(8, 24, 19, 0.92);
    backdrop-filter: blur(14px);
    border-bottom: 1px solid rgba(216, 181, 112, 0.22);
    box-shadow: 0 8px 28px rgba(1, 10, 8, 0.26);
    flex-shrink: 0;
  }

  .header-content {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    max-width: 1400px;
    margin: 0 auto;
  }

  .game-header h1 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: bold;
    color: #fff7e7;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .header-status {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-shrink: 0;
  }

  .header-players {
    flex: 1;
    min-width: 0;
    justify-content: center;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-shrink: 0;
  }

  .header-icon-btn,
  .audio-toggle-btn {
    background: rgba(236, 218, 180, 0.07);
    border: 1px solid rgba(218, 181, 112, 0.2);
    border-radius: 10px;
    color: #cabd9f;
    padding: 0.4rem;
    cursor: pointer;
    transition: all var(--transition-fast);
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
  }

  .header-icon-btn:hover,
  .audio-toggle-btn:hover {
    color: #fff5df;
    background: rgba(236, 218, 180, 0.13);
  }

  .game-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
    min-height: 0;
  }

  .game-cockpit {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(290px, 340px);
    gap: 1rem;
    padding: 1rem;
  }

  .board-section {
    min-height: 0;
    position: relative;
    display: flex;
  }

  .board-section :deep(.game-board) {
    flex: 1;
  }

  .game-sidecar {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow-y: auto;
  }

  .game-sidecar :deep(.cell-inspector) {
    flex: 1;
  }

  /* 状态样式 */
  .mercy-multiplier-badge {
    font-size: 0.7rem;
    font-weight: bold;
    color: #fff;
    background: linear-gradient(135deg, #f59e0b, #d97706);
    padding: 0.1rem 0.35rem;
    border-radius: 999px;
    box-shadow: 0 0 8px rgba(245, 158, 11, 0.45);
  }

  .turn-badge {
    background: var(--color-accent);
  }

  .status-tag {
    font-size: 0.8rem;
  }

  /* 动画效果 */
  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.7;
    }
  }

  @keyframes bounce {
    0%,
    20%,
    50%,
    80%,
    100% {
      transform: translateY(0);
    }
    40% {
      transform: translateY(-5px);
    }
    60% {
      transform: translateY(-3px);
    }
  }

  /* 移动端适配 */
  @media (max-width: 768px) {
    .game-header {
      padding: 0.4rem 0.5rem;
    }

    .header-content {
      gap: 0.35rem;
    }

    .game-header h1,
    .header-status {
      display: none;
    }

    .header-players {
      flex: 1 1 auto;
      min-width: 0;
    }

    .game-cockpit {
      display: block;
      min-height: 0;
      padding: 0.45rem 0.45rem 100px;
    }

    .board-section {
      height: calc(100dvh - 150px);
      min-height: 430px;
    }
  }

  @media (max-width: 480px) {
    .game-header h1 {
      font-size: 0.85rem;
    }

    .header-actions .p-button {
      font-size: 0.75rem;
      padding: 0.25rem 0.5rem;
    }
  }

  /* 横屏模式：保持同一信息层级，只压缩垂直空间 */
  @media (orientation: landscape) and (max-height: 600px) {
    .game-header {
      padding-block: 0.3rem;
    }

    .board-section {
      height: calc(100dvh - 132px);
      min-height: 260px;
    }
  }

  /* 减少动画偏好 */
  @media (prefers-reduced-motion: reduce) {
    * {
      transition-duration: 0.1s !important;
    }
  }

  .status-showing_effect {
    color: #ab47bc;
    animation: pulse 1s infinite;
  }

  .status-finished {
    color: #96ceb4;
  }

  .status-configuring {
    color: #ffa726;
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }

  /* 用户指引按钮 */
  .guide-btn {
    position: fixed;
    bottom: 1.5rem;
    right: 1.5rem;
    background: var(--color-punishment);
    color: #fff;
    border: 1px solid rgba(255, 71, 87, 0.4);
    border-radius: 50%;
    width: 60px;
    height: 60px;
    font-size: 1.8rem;
    cursor: pointer;
    box-shadow: 0 4px 16px rgba(255, 71, 87, 0.35);
    transition: transform var(--transition-fast);
    z-index: 1100;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
  }

  .guide-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(255, 71, 87, 0.45);
  }

  .guide-icon {
    font-size: 1.5rem;
  }

  .guide-text {
    font-size: 0.8rem;
    font-weight: 600;
  }

  /* 用户引导设置 */
  .guide-controls {
    position: fixed;
    bottom: 1.5rem;
    left: 1.5rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    z-index: 1100;
  }

  .export-btn,
  .auth-btn,
  .lang-btn {
    background: rgba(59, 130, 246, 0.75);
    color: white;
    border: 1px solid rgba(59, 130, 246, 0.35);
    border-radius: 50%;
    width: 60px;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 4px 16px rgba(59, 130, 246, 0.25);
    transition: all var(--transition-fast);
    backdrop-filter: blur(var(--glass-blur));
    font-size: 1.2rem;
    font-weight: 600;
  }

  .export-btn:hover,
  .auth-btn:hover,
  .lang-btn:hover {
    transform: translateY(-2px);
    background: rgba(59, 130, 246, 0.9);
    border-color: rgba(59, 130, 246, 0.5);
    box-shadow: 0 6px 20px rgba(59, 130, 246, 0.35);
  }

  /* 语言切换按钮与菜单 */
  .lang-controls {
    position: relative;
  }

  .lang-btn {
    background: rgba(16, 185, 129, 0.75);
    border-color: rgba(16, 185, 129, 0.35);
    box-shadow: 0 4px 16px rgba(16, 185, 129, 0.25);
  }

  .lang-btn:hover {
    background: rgba(16, 185, 129, 0.9);
    border-color: rgba(16, 185, 129, 0.5);
    box-shadow: 0 6px 20px rgba(16, 185, 129, 0.35);
  }

  .lang-menu {
    position: absolute;
    top: 0;
    left: calc(100% + 0.75rem);
    min-width: 170px;
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 12px;
    padding: 0.5rem;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
    z-index: 1200;
    backdrop-filter: blur(12px);
  }

  .lang-menu-title {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--text-muted, #94a3b8);
    padding: 0.25rem 0.5rem 0.5rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    margin-bottom: 0.25rem;
  }

  .lang-options {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    max-height: 280px;
    overflow-y: auto;
  }

  .lang-option-btn {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 0.35rem 0.6rem;
    border-radius: 8px;
    border: none;
    background: transparent;
    color: #e2e8f0;
    font-size: 0.85rem;
    cursor: pointer;
    text-align: left;
    transition: all 0.15s ease;
  }

  .lang-option-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: white;
  }

  .lang-option-btn.active {
    background: rgba(16, 185, 129, 0.25);
    color: #34d399;
    font-weight: 600;
  }

  .export-icon {
    font-size: 1.2rem;
  }

  .export-text {
    display: none;
    margin-left: 0.5rem;
    font-size: 0.8rem;
    font-weight: 600;
  }

  /* 账户按钮 */
  .auth-btn {
    background: rgba(99, 102, 241, 0.75);
    border-color: rgba(99, 102, 241, 0.35);
    box-shadow: 0 4px 16px rgba(99, 102, 241, 0.25);
  }

  .auth-btn:hover {
    background: rgba(99, 102, 241, 0.9);
    border-color: rgba(99, 102, 241, 0.5);
    box-shadow: 0 6px 20px rgba(99, 102, 241, 0.35);
  }

  .auth-avatar-badge {
    font-size: 1.1rem;
    font-weight: 700;
    line-height: 1;
  }

  .guide-settings {
    position: relative;
  }

  .settings-toggle {
    -webkit-appearance: none;
    appearance: none;
    padding: 0;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-glass);
    color: var(--text-primary);
    border: var(--glass-border);
    border-radius: 50%;
    width: 50px;
    height: 50px;
    min-width: 50px;
    min-height: 50px;
    font-size: 1.2rem;
    cursor: pointer;
    box-shadow: var(--glass-shadow);
    transition: all var(--transition-fast);
    backdrop-filter: blur(var(--glass-blur));
  }

  .settings-toggle:hover {
    transform: translateY(-2px);
    background: var(--bg-glass-hover);
    border-color: rgba(255, 71, 87, 0.4);
  }

  .settings-menu {
    position: absolute;
    bottom: 60px;
    left: 0;
    background: var(--bg-glass);
    border-radius: var(--radius-md);
    padding: 1rem;
    box-shadow: var(--glass-shadow-lg);
    backdrop-filter: blur(var(--glass-blur));
    border: var(--glass-border);
    min-width: 200px;
    animation: fadeInUp var(--transition-normal);
  }

  @keyframes fadeInUp {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .settings-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .settings-item:last-child {
    margin-bottom: 0;
  }

  .setting-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9rem;
    color: var(--text-primary);
    cursor: pointer;
  }

  .setting-checkbox {
    width: 16px;
    height: 16px;
    accent-color: var(--color-punishment);
  }

  .checkbox-text {
    font-weight: 500;
    color: var(--text-primary);
  }

  .reset-btn {
    background: var(--color-punishment);
    color: #fff;
    border: none;
    border-radius: var(--radius-sm);
    padding: 0.5rem 1rem;
    font-size: 0.85rem;
    cursor: pointer;
    transition: all var(--transition-fast);
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    justify-content: center;
  }

  .reset-btn:hover {
    background: #e8414f;
    transform: translateY(-1px);
  }

  .reset-icon {
    font-size: 1rem;
  }

  .reset-text {
    font-weight: 500;
    color: var(--text-primary);
  }

  .settings-footer {
    margin-top: 0.75rem;
    padding-top: 0.75rem;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    font-size: 0.75rem;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.3;
  }

  .session-pause-trigger {
    position: fixed;
    z-index: 19000;
    right: 1rem;
    bottom: 6rem;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 44px;
    padding: 0.7rem 1rem;
    color: white;
    background: rgba(30, 41, 59, 0.96);
    border: 1px solid rgba(147, 197, 253, 0.55);
    border-radius: 999px;
    box-shadow: var(--glass-shadow-lg);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .session-pause-trigger:hover {
    background: rgba(37, 99, 235, 0.96);
  }

  .session-pause-trigger:focus-visible {
    outline: 3px solid #93c5fd;
    outline-offset: 3px;
  }

  /*
    账户入口不能因为“清掉左下角悬浮按钮”而彻底消失：
    移动端对局中 .guide-controls 整体隐藏，同步入口也跟着没了。
    顶栏版只在移动端出现，桌面端继续用悬浮版，避免同一个控件出现两次。
  */
  .header-account-btn {
    display: none;
  }

  /* 移动端适配 */
  @media (max-width: 768px) {
    .app--settings .guide-controls,
    .app--game .guide-controls {
      display: none;
    }

    .app--game .guide-btn {
      display: none;
    }

    .app--game .header-account-btn {
      display: inline-flex;
    }

    .session-pause-trigger {
      display: none;
    }

    .guide-btn {
      width: 50px;
      height: 50px;
      font-size: 1.5rem;
      bottom: 1rem;
      right: 1rem;
    }

    .guide-text {
      display: none;
    }

    .guide-controls {
      bottom: 1rem;
      left: 1rem;
    }

    .export-btn,
    .auth-btn,
    .lang-btn {
      width: 50px;
      height: 50px;
      font-size: 1rem;
    }

    .export-text {
      display: none;
    }

    .settings-toggle {
      width: 40px;
      height: 40px;
      min-width: 40px;
      min-height: 40px;
      font-size: 1rem;
    }

    .settings-menu {
      min-width: 180px;
      padding: 0.75rem;
    }
  }

  /* --- Multi-device lobby --- */
  .multi-device-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    background: rgba(225, 194, 127, 0.15);
    color: var(--color-accent, #e1c27f);
    font-size: 0.8rem;
    font-weight: 600;
  }

  .multi-device-lobby {
    position: fixed;
    inset: 0;
    z-index: 2000;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(4px);
    padding: 1rem;
  }

  .multi-device-lobby-card {
    background: var(--color-surface, #1a1a2e);
    border-radius: var(--radius-lg, 12px);
    padding: 2rem;
    text-align: center;
    max-width: 680px;
    width: 100%;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  }

  .multi-device-lobby-card h2 {
    margin: 0 0 1.5rem;
    font-size: 1.3rem;
  }

  .room-code-label {
    font-size: 0.85rem;
    color: var(--color-text-muted, #8a8780);
    margin-bottom: 0.25rem;
  }

  .room-code {
    font-size: 2.5rem;
    font-weight: 800;
    letter-spacing: 0.3em;
    color: var(--color-accent, #e1c27f);
    margin-bottom: 0.5rem;
  }

  .room-url {
    font-size: 0.7rem;
    color: var(--color-text-muted, #8a8780);
    word-break: break-all;
    margin-bottom: 1.5rem;
  }

  .lan-pairing-panel {
    display: grid;
    gap: 0.65rem;
    margin-bottom: 1.25rem;
    padding: 0.9rem;
    text-align: left;
    background: rgb(255 255 255 / 0.04);
    border: 1px solid rgb(225 194 127 / 0.22);
    border-radius: 10px;
  }

  .lan-pairing-panel p,
  .lan-pairing-panel small {
    margin: 0;
  }

  .lan-pairing-panel small {
    color: var(--color-text-muted, #8a8780);
  }

  .lan-pairing-panel label {
    display: grid;
    gap: 0.3rem;
    font-size: 0.78rem;
  }

  .lan-pairing-panel textarea {
    min-height: 76px;
    padding: 0.55rem;
    color: var(--color-text, #e8e6e3);
    font:
      0.7rem/1.3 ui-monospace,
      SFMono-Regular,
      Menlo,
      monospace;
    background: rgb(0 0 0 / 0.24);
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 7px;
    resize: vertical;
  }

  .lan-pairing-panel button {
    min-height: 42px;
  }

  .lan-pairing-error {
    color: #fca5a5;
  }

  .connection-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .connection-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.04);
    transition: all 0.3s;
  }

  .connection-item.connected {
    background: rgba(52, 211, 153, 0.1);
  }

  .connection-item .player-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .connection-status-icon {
    margin-left: auto;
    font-size: 0.9rem;
  }

  .connection-item.connected .connection-status-icon {
    color: #34d399;
  }

  .app--intro .guide-controls {
    position: absolute;
    top: 0.5rem;
    bottom: auto;
    left: 50%;
    transform: translateX(-50%);
    flex-direction: row;
    align-items: center;
    gap: 0.5rem;
  }
  .app--intro .guide-btn {
    position: static;
  }
  .app--intro .settings-menu,
  .app--intro .lang-menu {
    top: calc(100% + 0.5rem);
    bottom: auto;
    left: 0;
  }
  .app--intro .settings-menu {
    left: auto;
    right: 0;
  }
  .app--intro .guide-controls button:not(.lang-option-btn):not(.reset-btn) {
    width: 44px;
    height: 44px;
    min-height: 44px;
  }

  /* ===== 未完成对局恢复卡片 ===== */
  .resume-card-overlay {
    z-index: 2100;
  }

  .resume-card {
    text-align: left;
  }

  .resume-card h2 {
    margin: 0 0 0.4rem;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .resume-card-meta {
    margin: 0 0 1rem;
    color: var(--text-secondary);
    font-size: 0.88rem;
  }

  .resume-card-players {
    list-style: none;
    margin: 0 0 0.9rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .resume-card-players li {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.55rem 0.7rem;
    border-radius: 10px;
    background: rgb(255 255 255 / 0.04);
    border: 1px solid rgb(255 255 255 / 0.06);
  }

  .resume-card-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .resume-card-name {
    color: var(--text-primary);
    font-weight: 600;
  }

  .resume-card-position {
    margin-left: auto;
    color: var(--text-secondary);
    font-size: 0.82rem;
    white-space: nowrap;
  }

  .resume-card-hint {
    margin: 0 0 1rem;
    color: var(--text-muted);
    font-size: 0.78rem;
    line-height: 1.5;
  }

  .resume-card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.7rem;
  }

  .resume-card-actions .btn {
    flex: 1 1 140px;
  }
</style>
