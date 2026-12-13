<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowRight, PartyPopper, X } from '@lucide/vue'
  import Dice from './Dice.vue'
  import { GAME_CONFIG } from '../config/gameConfig'
  import { createPunishmentConfig } from '@flying-chess/game-core/config'
  import type { PunishmentAction } from '@flying-chess/game-core/config'
  import { generatePunishmentCombinations } from '@flying-chess/game-core/punishment-combinations'
  import { localizePunishmentDescription } from '../utils/locale'
  import { SecureRandom } from '../utils/secureRandom'
  import { gameTelemetry } from '../services/gameTelemetry'

  /**
   * 单人样本局。
   *
   * Umami 数据显示 game_started → game_completed 只有 10.1%，而流量主要是
   * 单条推文带来的、在应用内浏览器里点开的孤立访客 —— 他们凑不齐 2–8 人，
   * 于是根本进不到核心循环。这个组件让人在 3 分钟内单独走完
   * 掷骰 → 移动 → 抽惩罚，再去决定要不要真的组局。
   *
   * 它刻意不是一种游戏模式：
   *   - 不写本地进度与成就
   *   - 不上报 game_started / game_completed，只用独立的 solo_demo 事件，
   *     免得把主漏斗的分子分母搅浑
   */

  const props = defineProps<{ open: boolean }>()
  const emit = defineEmits<{ close: []; 'play-real': [] }>()

  const { t, locale } = useI18n()

  const dialogRef = ref<HTMLDialogElement | null>(null)

  const TRACK_LENGTH = 8
  const FINISH_INDEX = TRACK_LENGTH - 1
  // 除了起点和终点，每一格都是惩罚格。
  // 之前只在 2/4/6 放惩罚，结果存在“掷出 3 再掷出 4 直接冲线”的路径，
  // 能让玩家走完试玩却一次惩罚也没看到 —— 那这个试玩就白做了。
  const PUNISHMENT_INDEXES = [1, 2, 3, 4, 5, 6] as const
  const DICE_SETTLE_MS = 1200
  const STEP_MS = 240

  const position = ref(0)
  const diceValue = ref<number | null>(null)
  const rolling = ref(false)
  const moving = ref(false)
  const currentPunishment = ref<PunishmentAction | null>(null)
  const punishments = ref<PunishmentAction[]>([])
  const finished = ref(false)
  const rolls = ref(0)

  let timers: number[] = []
  const clearTimers = () => {
    timers.forEach(clearTimeout)
    timers = []
  }
  const later = (fn: () => void, ms: number) => {
    timers.push(window.setTimeout(fn, ms))
  }

  const cells = computed(() =>
    Array.from({ length: TRACK_LENGTH }, (_, index) => ({
      index,
      isPunishment: (PUNISHMENT_INDEXES as readonly number[]).includes(index),
      isFinish: index === FINISH_INDEX,
      isStart: index === 0,
    }))
  )

  const punishmentFor = (index: number): PunishmentAction | undefined => {
    const slot = (PUNISHMENT_INDEXES as readonly number[]).indexOf(index)
    return slot === -1 ? undefined : punishments.value[slot]
  }

  const canRoll = computed(
    () =>
      props.open && !rolling.value && !moving.value && !finished.value && !currentPunishment.value
  )

  const reset = () => {
    clearTimers()
    position.value = 0
    diceValue.value = null
    rolling.value = false
    moving.value = false
    currentPunishment.value = null
    finished.value = false
    rolls.value = 0
    // 用真实内容生成，才能让人看到真正的惩罚长什么样。
    punishments.value = generatePunishmentCombinations(
      createPunishmentConfig(),
      PUNISHMENT_INDEXES.length
    )
  }

  const landOn = (index: number) => {
    moving.value = false
    if (index >= FINISH_INDEX) {
      finished.value = true
      gameTelemetry.trackEvent('solo_demo', { action: 'complete', rolls: String(rolls.value) })
      return
    }
    const punishment = punishmentFor(index)
    if (punishment) {
      currentPunishment.value = punishment
      gameTelemetry.trackEvent('solo_demo', { action: 'punish' })
    }
  }

  const advanceTo = (target: number) => {
    moving.value = true
    const step = () => {
      if (position.value >= target) {
        landOn(position.value)
        return
      }
      position.value += 1
      later(step, STEP_MS)
    }
    step()
  }

  const handleRoll = () => {
    if (!canRoll.value) return
    rolling.value = true
    rolls.value += 1
    gameTelemetry.trackEvent('solo_demo', { action: 'roll' })

    later(() => {
      const value = SecureRandom.randomInt(GAME_CONFIG.DICE.MIN_VALUE, GAME_CONFIG.DICE.MAX_VALUE)
      diceValue.value = value
      rolling.value = false
      advanceTo(Math.min(position.value + value, FINISH_INDEX))
    }, DICE_SETTLE_MS)
  }

  const dismissPunishment = () => {
    currentPunishment.value = null
  }

  const close = () => {
    clearTimers()
    gameTelemetry.trackEvent('solo_demo', { action: 'exit' })
    emit('close')
  }

  const playReal = () => {
    clearTimers()
    emit('play-real')
  }

  watch(
    () => props.open,
    async open => {
      if (open) {
        reset()
        gameTelemetry.trackEvent('solo_demo', { action: 'start' })
        await nextTick()
        // 用 showModal 而不是 open 属性：前者才有 backdrop、焦点困住与 Esc 处理。
        if (dialogRef.value && !dialogRef.value.open) dialogRef.value.showModal()
      } else {
        clearTimers()
        dialogRef.value?.close()
      }
    },
    { immediate: true }
  )

  onBeforeUnmount(clearTimers)

  const localizedDescription = computed(() =>
    currentPunishment.value
      ? localizePunishmentDescription(currentPunishment.value, locale.value)
      : ''
  )
</script>

<template>
  <dialog
    v-if="open"
    ref="dialogRef"
    class="solo-demo"
    data-testid="solo-demo"
    @cancel.prevent="close"
  >
    <header>
      <h2>{{ t('demo_title') }}</h2>
      <button
        type="button"
        :aria-label="t('demo_exit')"
        data-testid="solo-demo-close"
        @click="close"
      >
        <X :size="20" aria-hidden="true" />
      </button>
    </header>

    <p class="solo-demo__intro">{{ t('demo_intro') }}</p>

    <ol class="solo-demo__track">
      <li
        v-for="cell in cells"
        :key="cell.index"
        class="solo-demo__cell"
        :class="{
          'is-punishment': cell.isPunishment,
          'is-finish': cell.isFinish,
          'is-start': cell.isStart,
          'is-current': position === cell.index,
        }"
      >
        <span v-if="cell.isPunishment" class="solo-demo__mark" aria-hidden="true">⚡</span>
        <span class="solo-demo__index">{{ cell.index }}</span>
        <span v-if="position === cell.index" class="solo-demo__token" aria-hidden="true">🎲</span>
      </li>
    </ol>

    <div class="solo-demo__stage">
      <template v-if="finished">
        <div class="solo-demo__finish">
          <PartyPopper :size="30" aria-hidden="true" />
          <p>{{ t('demo_complete') }}</p>
        </div>
        <div class="solo-demo__actions">
          <button
            type="button"
            class="solo-demo__primary"
            data-testid="solo-demo-play-real"
            @click="playReal"
          >
            {{ t('demo_play_real') }}
            <ArrowRight :size="18" aria-hidden="true" />
          </button>
          <button type="button" @click="reset">{{ t('demo_again') }}</button>
        </div>
      </template>

      <template v-else-if="currentPunishment">
        <div class="solo-demo__punishment" data-testid="solo-demo-punishment">
          <span class="solo-demo__punishment-label">{{ t('demo_punishment') }}</span>
          <strong>{{ localizedDescription }}</strong>
        </div>
        <div class="solo-demo__actions">
          <button
            type="button"
            class="solo-demo__primary"
            data-testid="solo-demo-continue"
            @click="dismissPunishment"
          >
            {{ t('demo_continue') }}
            <ArrowRight :size="18" aria-hidden="true" />
          </button>
        </div>
      </template>

      <template v-else>
        <div class="solo-demo__dice" data-testid="solo-demo-dice">
          <Dice :can-roll="canRoll" :value="diceValue" @roll="handleRoll" />
        </div>
        <p class="solo-demo__status" role="status">{{ t('demo_hint') }}</p>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
  .solo-demo {
    width: min(520px, calc(100% - 1.5rem));
    max-height: calc(100dvh - 1.5rem);
    overflow-y: auto;
    box-sizing: border-box;
    margin: auto;
    padding: 1rem;
    border: 1px solid #cbaa63;
    border-radius: 20px;
    color: #f9edcf;
    background: #152b23;
  }

  .solo-demo::backdrop {
    background: #06120de6;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }

  h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  header button {
    min-width: 36px;
    min-height: 36px;
    border: none;
    border-radius: 8px;
    color: #cfdbd1;
    background: transparent;
    cursor: pointer;
  }

  .solo-demo__intro {
    margin: 0.5rem 0 0.8rem;
    font-size: 0.82rem;
    line-height: 1.5;
    color: #cfdbd1;
  }

  .solo-demo__track {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 3px;
    padding: 0;
    margin: 0 0 0.9rem;
    list-style: none;
  }

  .solo-demo__cell {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    aspect-ratio: 1;
    border: 1px solid #cbaa6340;
    border-radius: 8px;
    font-size: 0.6rem;
    color: #cfdbd1;
    background: #1c3a2f;
  }

  .solo-demo__cell.is-punishment {
    border-color: #cbaa63aa;
    background: #26483a;
  }

  .solo-demo__cell.is-finish {
    border-color: #7fd39a;
  }

  .solo-demo__cell.is-start {
    border-color: #8fb8ff;
  }

  .solo-demo__cell.is-current {
    outline: 2px solid #f9edcf;
    outline-offset: 1px;
  }

  .solo-demo__mark {
    position: absolute;
    top: 2px;
    font-size: 0.55rem;
  }

  .solo-demo__index {
    opacity: 0.45;
    font-size: 0.55rem;
    position: absolute;
    bottom: 1px;
  }

  .solo-demo__token {
    font-size: 0.9rem;
  }

  .solo-demo__stage {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    min-height: 190px;
  }

  .solo-demo__status {
    margin: 0;
    font-size: 0.78rem;
    color: #cfdbd1;
    text-align: center;
  }

  .solo-demo__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    width: 100%;
  }

  .solo-demo__actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 42px;
    padding: 0.45rem 0.9rem;
    border: 1px solid #cbaa6380;
    border-radius: 10px;
    color: inherit;
    background: #2a4437;
    cursor: pointer;
  }

  .solo-demo__actions .solo-demo__primary {
    border-color: #cbaa63;
    background: #3a5c49;
  }

  .solo-demo__punishment {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    width: 100%;
    padding: 0.75rem 0.9rem;
    border: 1px solid #cbaa63;
    border-radius: 12px;
    background: #1c3a2f;
    box-sizing: border-box;
  }

  .solo-demo__punishment-label {
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    color: #cbaa63;
  }

  .solo-demo__punishment strong {
    font-size: 0.95rem;
    line-height: 1.5;
  }

  .solo-demo__finish {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
    text-align: center;
  }

  .solo-demo__finish p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.55;
  }

  @media (max-width: 420px) {
    .solo-demo__track {
      gap: 2px;
    }
    .solo-demo__cell {
      font-size: 0.55rem;
    }
  }
</style>
