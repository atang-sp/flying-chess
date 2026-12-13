import { describe, expect, it } from 'vitest'
import {
  buildLocaleContent,
  getLocaleContent,
  SUPPORTED_CONTENT_LANGUAGES,
  type ContentLanguage,
} from './localeContent'
import { STANDARD_PUNISHMENT_CONFIG } from './sharedConfig'

const SLOT_KEYS = ['tools', 'bodyParts', 'positions'] as const

const slotCounts = (lang: ContentLanguage) => {
  const config = getLocaleContent(lang).punishmentConfig
  return {
    tools: Object.keys(config.tools).length,
    bodyParts: Object.keys(config.bodyParts).length,
    positions: Object.keys(config.positions).length,
  }
}

describe('locale content', () => {
  it('resolves every supported language to its own content', () => {
    // 每个语言的工具名必须互不相同 —— 否则就是某个语言忘了翻译、
    // 直接拷贝了另一种语言的内容。
    const seen = new Map<string, ContentLanguage>()
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      const content = getLocaleContent(lang)
      expect(content.defaultPlayerName(0).endsWith('1'), lang).toBe(true)

      const fingerprint = Object.keys(content.punishmentConfig.tools).join('|')
      const clash = seen.get(fingerprint)
      expect(clash, `${lang} 的工具列表与 ${clash} 完全相同`).toBeUndefined()
      seen.set(fingerprint, lang)
    }
    expect(seen.size).toBe(SUPPORTED_CONTENT_LANGUAGES.length)
  })

  it('keeps punishment slots aligned across every language', () => {
    // punishmentLocalization.ts 按 Object.keys 的下标跨语言映射名称。
    // 任何一个语言的条目数不同，翻译就会错位到别的工具上。
    const reference = slotCounts('zh')
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      for (const key of SLOT_KEYS) {
        expect(slotCounts(lang)[key], `${lang}.${key}`).toBe(reference[key])
      }
    }
  })

  it('only references body parts that exist in the same language', () => {
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      const config = getLocaleContent(lang).punishmentConfig
      const bodyParts = new Set(Object.keys(config.bodyParts))
      for (const [positionName, position] of Object.entries(config.positions)) {
        expect(position.compatibleBodyParts.length, `${lang}/${positionName}`).toBeGreaterThan(0)
        for (const part of position.compatibleBodyParts) {
          expect(bodyParts.has(part), `${lang}/${positionName} 引用了不存在的部位 ${part}`).toBe(
            true
          )
        }
      }
    }
  })

  it('gives every entry a name matching its key', () => {
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      const config = getLocaleContent(lang).punishmentConfig
      for (const key of SLOT_KEYS) {
        for (const [name, entry] of Object.entries(config[key])) {
          expect(entry.name, `${lang}.${key}.${name}`).toBe(name)
        }
      }
    }
  })

  it('keeps weights and ranges usable', () => {
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      const config = getLocaleContent(lang).punishmentConfig
      expect(config.minStrikes, lang).toBeGreaterThanOrEqual(1)
      expect(config.maxStrikes, lang).toBeGreaterThan(config.minStrikes)
      expect(config.step, lang).toBeGreaterThan(0)
      expect(config.maxTakeoffFailures, lang).toBeGreaterThan(0)
      expect(config.doublePunishmentChance, lang).toBeGreaterThanOrEqual(0)
      expect(config.doublePunishmentChance, lang).toBeLessThanOrEqual(100)
      for (const key of SLOT_KEYS) {
        for (const [name, entry] of Object.entries(config[key])) {
          expect(entry.ratio, `${lang}.${key}.${name}`).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('renders player names 1-based', () => {
    for (const lang of SUPPORTED_CONTENT_LANGUAGES) {
      const { defaultPlayerName } = getLocaleContent(lang)
      expect(defaultPlayerName(0)).toContain('1')
      expect(defaultPlayerName(0)).not.toBe(defaultPlayerName(1))
      expect(defaultPlayerName(9)).toContain('10')
    }
  })

  it('matches language prefixes and falls back to English', () => {
    expect(getLocaleContent('zh-TW').punishmentConfig).toBe(getLocaleContent('zh').punishmentConfig)
    expect(getLocaleContent('pt-BR').punishmentConfig).toBe(getLocaleContent('pt').punishmentConfig)
    expect(getLocaleContent('fr-CA').punishmentConfig).toBe(getLocaleContent('fr').punishmentConfig)
    expect(getLocaleContent('xx').punishmentConfig).toBe(getLocaleContent('en').punishmentConfig)
    expect(getLocaleContent('').punishmentConfig).toBe(getLocaleContent('en').punishmentConfig)
  })

  it('exposes Chinese content as the standard configuration', () => {
    // 经典局的「标准配置」就是中文内容，两者必须是同一份对象，
    // 否则改内容会漏掉其中一个入口。
    expect(STANDARD_PUNISHMENT_CONFIG).toBe(getLocaleContent('zh').punishmentConfig)
  })

  it('builds player names from a template', () => {
    const content = buildLocaleContent({
      ...getLocaleContent('en'),
      punishmentConfig: getLocaleContent('en').punishmentConfig,
      defaultPlayerName: 'Tester {index}',
    })
    expect(content.defaultPlayerName(0)).toBe('Tester 1')
    expect(content.defaultPlayerName(4)).toBe('Tester 5')
  })
})
