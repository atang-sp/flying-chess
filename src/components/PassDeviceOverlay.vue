<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import { Hand } from '@lucide/vue'

  const props = defineProps<{
    visible: boolean
    playerName: string
    playerColor: string
  }>()

  const emit = defineEmits<{
    (event: 'confirm'): void
    (event: 'mute'): void
  }>()

  const confirmButton = ref<HTMLButtonElement | null>(null)

  watch(
    () => props.visible,
    async visible => {
      if (!visible) return
      await nextTick()
      confirmButton.value?.focus()
    }
  )
</script>

<template>
  <div v-if="visible" class="pass-device-overlay" data-testid="pass-device-overlay">
    <section
      class="pass-device-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pass-device-title"
    >
      <span class="pass-device-avatar" :style="{ background: playerColor }">
        <Hand :size="26" />
      </span>
      <h2 id="pass-device-title">
        {{ $t('pass_device_handoff_title', { name: playerName }) }}
      </h2>
      <p>{{ $t('pass_device_handoff_desc', { name: playerName }) }}</p>
      <button
        ref="confirmButton"
        type="button"
        class="btn btn-primary pass-device-confirm"
        data-testid="pass-device-confirm"
        @click="emit('confirm')"
      >
        {{ $t('pass_device_handoff_confirm', { name: playerName }) }}
      </button>
      <button
        type="button"
        class="pass-device-disable"
        data-testid="pass-device-disable"
        @click="emit('mute')"
      >
        {{ $t('pass_device_disable') }}
      </button>
    </section>
  </div>
</template>

<style scoped>
  .pass-device-overlay {
    position: fixed;
    inset: 0;
    z-index: 2300;
    display: grid;
    place-items: center;
    padding: 1rem;
    background:
      radial-gradient(circle at 50% 0%, rgb(199 157 82 / 0.16), transparent 45%),
      rgb(2 12 10 / 0.88);
    backdrop-filter: blur(10px);
  }

  .pass-device-card {
    width: min(440px, 100%);
    padding: clamp(1.4rem, 6vw, 2.2rem);
    border: 1px solid rgb(218 181 111 / 0.42);
    border-radius: 24px;
    background: linear-gradient(rgb(255 255 255 / 0.03), transparent 30%), #12231e;
    box-shadow:
      0 28px 80px rgb(0 0 0 / 0.5),
      inset 0 0 0 4px rgb(255 255 255 / 0.02);
    text-align: center;
  }

  .pass-device-avatar {
    display: inline-grid;
    width: 54px;
    height: 54px;
    place-items: center;
    border-radius: 50%;
    color: #10201a;
    box-shadow: 0 0 0 5px rgb(255 255 255 / 0.06);
  }

  .pass-device-card h2 {
    margin: 1rem 0 0.5rem;
    color: var(--text-primary);
    font-size: clamp(1.35rem, 5vw, 1.8rem);
    line-height: 1.2;
  }

  .pass-device-card p {
    margin: 0 0 1.2rem;
    color: var(--text-secondary);
    font-size: 0.9rem;
    line-height: 1.55;
  }

  .pass-device-confirm {
    width: 100%;
    min-height: 50px;
    font-size: 1rem;
  }

  .pass-device-disable {
    margin-top: 0.9rem;
    padding: 0.5rem 0.65rem;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .pass-device-disable:hover {
    color: var(--text-primary);
  }

  :focus-visible {
    outline: 2px solid #f2d79f;
    outline-offset: 3px;
  }
</style>
