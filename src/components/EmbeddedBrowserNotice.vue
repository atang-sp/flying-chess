<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Copy, Check, X } from '@lucide/vue'
  import { detectEmbeddedBrowser, isStandaloneApp } from '../utils/environment'
  import { gameTelemetry } from '../services/gameTelemetry'

  const { t } = useI18n()

  const kind = detectEmbeddedBrowser(
    typeof navigator === 'undefined' ? '' : (navigator.userAgent ?? '')
  )
  const visible = ref(kind !== null && !isStandaloneApp())
  const copied = ref(false)
  const copyFailed = ref(false)

  // 去掉 hash 与 query：房间号/会话令牌不该被转发出去。
  const publicLink = computed(() =>
    typeof window === 'undefined' ? '' : `${window.location.origin}${window.location.pathname}`
  )

  onMounted(() => {
    if (!visible.value) return
    gameTelemetry.trackEvent('embedded_notice', { action: 'shown', kind: kind ?? 'unknown' })
  })

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicLink.value)
      copied.value = true
      copyFailed.value = false
      gameTelemetry.trackEvent('embedded_notice', { action: 'copy', kind: kind ?? 'unknown' })
    } catch {
      // 应用内浏览器经常拒绝 clipboard 权限，就把链接直接摆出来让用户手动选。
      copied.value = false
      copyFailed.value = true
    }
  }

  const dismiss = () => {
    visible.value = false
    gameTelemetry.trackEvent('embedded_notice', { action: 'dismiss', kind: kind ?? 'unknown' })
  }
</script>

<template>
  <aside v-if="visible" class="embedded-notice" role="status" data-testid="embedded-notice">
    <div class="embedded-notice__text">
      <strong>{{ t('embedded_notice_title') }}</strong>
      <span>{{ t('embedded_notice_body') }}</span>
      <code v-if="copyFailed" class="embedded-notice__fallback">{{ publicLink }}</code>
    </div>
    <div class="embedded-notice__actions">
      <button type="button" class="embedded-notice__copy" @click="copyLink">
        <Check v-if="copied" :size="16" aria-hidden="true" />
        <Copy v-else :size="16" aria-hidden="true" />
        {{ copied ? t('embedded_notice_copied') : t('embedded_notice_copy') }}
      </button>
      <button
        type="button"
        class="embedded-notice__dismiss"
        :aria-label="t('embedded_notice_dismiss')"
        @click="dismiss"
      >
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
  </aside>
</template>

<style scoped>
  .embedded-notice {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    margin: 0 0 1rem;
    padding: 0.7rem 0.9rem;
    border: 1px solid #cbaa6355;
    border-radius: 12px;
    color: #f9edcf;
    background: #1c3a2f;
  }

  .embedded-notice__text {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.8rem;
    line-height: 1.45;
  }

  .embedded-notice__text strong {
    font-size: 0.85rem;
  }

  .embedded-notice__text span {
    color: #cfdbd1;
  }

  .embedded-notice__actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-left: auto;
    flex-shrink: 0;
  }

  .embedded-notice__copy {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 36px;
    padding: 0.35rem 0.7rem;
    border: 1px solid #cbaa6380;
    border-radius: 8px;
    color: inherit;
    background: #2a4437;
    cursor: pointer;
    white-space: nowrap;
  }

  .embedded-notice__dismiss {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 36px;
    min-height: 36px;
    border: none;
    border-radius: 8px;
    color: #cfdbd1;
    background: transparent;
    cursor: pointer;
  }

  .embedded-notice__fallback {
    margin-top: 0.3rem;
    padding: 0.25rem 0.4rem;
    border-radius: 6px;
    font-size: 0.7rem;
    color: #f9edcf;
    background: #0d2019;
    word-break: break-all;
    user-select: all;
  }

  @media (max-width: 520px) {
    .embedded-notice {
      flex-direction: column;
    }
    .embedded-notice__actions {
      margin-left: 0;
    }
  }
</style>
