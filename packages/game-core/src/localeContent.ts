/**
 * 各语言玩法内容的唯一加载点。
 *
 * 内容存在 `./content/<lang>.json`，不是代码。给内容包加一条工具、改一句罚词，
 * 只需要改 JSON —— 不需要动 TypeScript、不需要重新发版。
 *
 * 不变量（`punishmentLocalization.ts` 依赖它）：
 * 所有语言的 `tools` / `bodyParts` / `positions` 的 **槽位数量和顺序必须一致** ——
 * 跨语言翻译是按 Object.keys 的下标做映射的，不是按名字。新增条目请 10 个文件一起加。
 * `content.test.ts` 会守住这条。
 */
import type { PunishmentConfig, TrapAction } from './sharedConfig'

// JSON 导入必须带 import attribute：Vite 和 vitest 不要求，但 Playwright 的
// Node ESM loader（以及任何直接跑这几个包的 Node 工具）会报
// “needs an import attribute of type: json”。
import zh from './content/zh.json' with { type: 'json' }
import en from './content/en.json' with { type: 'json' }
import ja from './content/ja.json' with { type: 'json' }
import ko from './content/ko.json' with { type: 'json' }
import es from './content/es.json' with { type: 'json' }
import fr from './content/fr.json' with { type: 'json' }
import de from './content/de.json' with { type: 'json' }
import ru from './content/ru.json' with { type: 'json' }
import pt from './content/pt.json' with { type: 'json' }
import it from './content/it.json' with { type: 'json' }

export interface PartyScript {
  readonly warmup: readonly string[]
  readonly heating: readonly string[]
  readonly finale: readonly string[]
}

/** `content/<lang>.json` 的形状。与 `LocaleContent` 唯一的差别是玩家名是模板而不是函数。 */
export interface LocaleContentData {
  readonly punishmentConfig: PunishmentConfig
  readonly standardTraps: TrapAction[]
  readonly partyTraps: TrapAction[]
  readonly partyQaQuestions: PartyScript
  readonly partyDareInstructions: PartyScript
  /** 形如 `玩家{index}`，渲染时替换为从 1 开始的序号。 */
  readonly defaultPlayerName: string
}

export interface LocaleContent {
  punishmentConfig: PunishmentConfig
  standardTraps: TrapAction[]
  partyTraps: TrapAction[]
  partyQaQuestions: PartyScript
  partyDareInstructions: PartyScript
  defaultPlayerName: (index: number) => string
}

export const SUPPORTED_CONTENT_LANGUAGES = [
  'zh',
  'en',
  'ja',
  'ko',
  'es',
  'fr',
  'de',
  'ru',
  'pt',
  'it',
] as const

export type ContentLanguage = (typeof SUPPORTED_CONTENT_LANGUAGES)[number]

/** 把 JSON 数据转成运行时需要的形状（玩家名模板 → 函数）。 */
export function buildLocaleContent(data: LocaleContentData): LocaleContent {
  const template = data.defaultPlayerName
  return {
    punishmentConfig: data.punishmentConfig,
    standardTraps: data.standardTraps,
    partyTraps: data.partyTraps,
    partyQaQuestions: data.partyQaQuestions,
    partyDareInstructions: data.partyDareInstructions,
    defaultPlayerName: (index: number) => template.replace('{index}', String(index + 1)),
  }
}

/**
 * JSON 导入会把 `trapVariant` 推断成 `string`，而不是它的字面量联合类型。
 * 这些是随构建产物一起打包的可信数据，在导入边界收敛成一次断言就够了；
 * 将来接入远程内容包时，校验要放在网络边界，而不是这里。
 */
const asContentData = (value: unknown): LocaleContentData => value as LocaleContentData

const RAW_CONTENT: Readonly<Record<ContentLanguage, LocaleContentData>> = {
  zh: asContentData(zh),
  en: asContentData(en),
  ja: asContentData(ja),
  ko: asContentData(ko),
  es: asContentData(es),
  fr: asContentData(fr),
  de: asContentData(de),
  ru: asContentData(ru),
  pt: asContentData(pt),
  it: asContentData(it),
}

// 构建一次并复用：getLocaleContent 在模块加载期就会被调用多次，
// 每次都重建会产生大量重复对象，也会让跨语言的引用比较失效。
const CONTENT: Readonly<Record<ContentLanguage, LocaleContent>> = Object.fromEntries(
  SUPPORTED_CONTENT_LANGUAGES.map(lang => [lang, buildLocaleContent(RAW_CONTENT[lang])])
) as Record<ContentLanguage, LocaleContent>

/** 按 BCP-47 前缀取内容；未知语言回落到英文。 */
export function getLocaleContent(language: string): LocaleContent {
  const normalized = (language || '').toLowerCase()
  if (normalized.startsWith('zh')) return CONTENT.zh
  for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
    if (lang !== 'zh' && normalized.startsWith(lang)) return CONTENT[lang]
  }
  return CONTENT.en
}
