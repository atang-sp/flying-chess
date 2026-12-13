/**
 * 运行环境能力探测。
 *
 * 这个产品实际有三类入口：系统浏览器（完整体验）、应用内浏览器（Twitter / 微信等，
 * 功能大面积降级）、已安装的 PWA。UI 必须知道自己处在哪一种里 ——
 * 否则会把用不了的功能摆在用户面前。
 *
 * Umami 90 天数据显示 ios-webview 19% + chromium-webview 18%，约四成访客
 * 来自应用内浏览器。这些环境里 navigator.share、WebRTC、PWA 安装和后台保活
 * 都可能不可用，而它们恰好是本产品的差异点。
 */

export type EmbeddedBrowserKind =
  | 'twitter'
  | 'wechat'
  | 'qq'
  | 'facebook'
  | 'instagram'
  | 'line'
  | 'other'

interface EmbeddedPattern {
  readonly pattern: RegExp
  readonly kind: EmbeddedBrowserKind
}

// 顺序即优先级：先匹配更具体的应用标记。
const EMBEDDED_PATTERNS: readonly EmbeddedPattern[] = [
  { pattern: /MicroMessenger/i, kind: 'wechat' },
  { pattern: /\bQQ\/[\d.]+/i, kind: 'qq' },
  { pattern: /Twitter/i, kind: 'twitter' },
  { pattern: /\bFB(?:AN|AV|_IAB)\b/i, kind: 'facebook' },
  { pattern: /Instagram/i, kind: 'instagram' },
  { pattern: /\bLine\/[\d.]+/i, kind: 'line' },
  // Android WebView 标记。Chromium Custom Tabs 不带这个标记，
  // 所以不会把真正的浏览器（含多数 App 打开外链用的 Custom Tab）误判成降级环境。
  { pattern: /;\s*wv\)/i, kind: 'other' },
]

export function detectEmbeddedBrowser(userAgent: string): EmbeddedBrowserKind | null {
  if (!userAgent) return null
  for (const { pattern, kind } of EMBEDDED_PATTERNS) {
    if (pattern.test(userAgent)) return kind
  }
  return null
}

function currentUserAgent(): string {
  return typeof navigator === 'undefined' ? '' : (navigator.userAgent ?? '')
}

export function isEmbeddedBrowser(userAgent: string = currentUserAgent()): boolean {
  return detectEmbeddedBrowser(userAgent) !== null
}

/** 已作为 PWA 安装并从主屏启动 —— 此时本来就在浏览器之外，不该再提示"用浏览器打开"。 */
export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  const displayModeStandalone = window.matchMedia?.('(display-mode: standalone)').matches === true
  return iosStandalone || displayModeStandalone
}

/** 多设备手柄（手机当手柄）依赖 WebRTC；应用内浏览器经常禁用或限制它。 */
export function supportsWebRtc(): boolean {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function'
}
