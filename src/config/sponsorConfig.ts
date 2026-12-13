// 赞助入口的唯一真相源是一个 URL。
//
// 是否显示、走哪条渠道，全部由这个 URL 推导出来 —— 所以"占位链接被发到线上"
// 这种事故在结构上不可能发生：拿不到可用的 https 链接，入口就直接隐藏。
//
// 上线只需要填一个地址（下面 DEFAULT_SPONSOR_URL，或用 VITE_SPONSOR_URL 注入）：
//   爱发电   https://afdian.com/a/你的ID
//   面包多   https://mianbaoduo.com/o/你的ID
// Stripe 对本站内容类别属于 Restricted Business，不要用。

export type SponsorProvider = 'afdian' | 'mianbaoduo' | 'stripe' | 'custom'

export interface SponsorConfig {
  readonly enabled: boolean
  readonly provider: SponsorProvider
  readonly url: string
}

const DISABLED: SponsorConfig = Object.freeze({
  enabled: false,
  provider: 'custom',
  url: '',
})

/** 改这一行即可上线，不需要动任何其他代码。 */
const DEFAULT_SPONSOR_URL = ''

const HOST_PROVIDERS: ReadonlyArray<readonly [suffix: string, provider: SponsorProvider]> = [
  ['afdian.com', 'afdian'],
  ['afdian.net', 'afdian'],
  ['mianbaoduo.com', 'mianbaoduo'],
  ['buy.stripe.com', 'stripe'],
]

// 含这些片段的 URL 从来没有打算给玩家看到。
const REJECT_MARKERS = ['placeholder', 'example.com', 'your-', 'changeme', 'todo']

function detectProvider(hostname: string): SponsorProvider {
  const host = hostname.toLowerCase()
  const hit = HOST_PROVIDERS.find(([suffix]) => host === suffix || host.endsWith(`.${suffix}`))
  return hit ? hit[1] : 'custom'
}

/**
 * 把原始配置解析成可用的赞助入口。任何不合规输入都退化为 DISABLED，
 * 绝不抛错 —— 赞助是附属功能，不能因此拖垮应用启动。
 */
export function parseSponsorUrl(raw: string | null | undefined): SponsorConfig {
  const value = (raw ?? '').trim()
  if (value === '') return DISABLED

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return DISABLED
  }

  if (parsed.protocol !== 'https:') return DISABLED
  if (parsed.hostname === '') return DISABLED

  const haystack = value.toLowerCase()
  if (REJECT_MARKERS.some(marker => haystack.includes(marker))) return DISABLED

  return Object.freeze({
    enabled: true,
    provider: detectProvider(parsed.hostname),
    url: parsed.toString(),
  })
}

const envUrl = (import.meta.env?.VITE_SPONSOR_URL ?? '').trim()

export const SPONSOR_CONFIG: SponsorConfig = parseSponsorUrl(envUrl || DEFAULT_SPONSOR_URL)
