import { describe, expect, it } from 'vitest'
import { parseSponsorUrl } from '../config/sponsorConfig'

describe('parseSponsorUrl', () => {
  it('disables the entry when no URL is configured', () => {
    for (const value of [undefined, null, '', '   ']) {
      expect(parseSponsorUrl(value)).toEqual({ enabled: false, provider: 'custom', url: '' })
    }
  })

  it('disables the entry for unparseable or non-https values', () => {
    expect(parseSponsorUrl('not a url').enabled).toBe(false)
    expect(parseSponsorUrl('http://afdian.com/a/demo').enabled).toBe(false)
    expect(parseSponsorUrl('javascript:alert(1)').enabled).toBe(false)
    expect(parseSponsorUrl('//afdian.com/a/demo').enabled).toBe(false)
  })

  it('refuses placeholder URLs that were never meant to ship', () => {
    expect(parseSponsorUrl('https://buy.stripe.com/test_placeholder').enabled).toBe(false)
    expect(parseSponsorUrl('https://example.com/pay').enabled).toBe(false)
    expect(parseSponsorUrl('https://afdian.com/a/your-id').enabled).toBe(false)
    expect(parseSponsorUrl('https://afdian.com/a/CHANGEME').enabled).toBe(false)
  })

  it('enables and labels the known Chinese channels', () => {
    expect(parseSponsorUrl('https://afdian.com/a/atang')).toEqual({
      enabled: true,
      provider: 'afdian',
      url: 'https://afdian.com/a/atang',
    })
    expect(parseSponsorUrl('https://afdian.net/a/atang').provider).toBe('afdian')
    expect(parseSponsorUrl('https://mianbaoduo.com/o/atang').provider).toBe('mianbaoduo')
  })

  it('falls back to custom for any other https host', () => {
    expect(parseSponsorUrl('https://ko-fi.com/atang').provider).toBe('custom')
  })

  it('does not mislabel lookalike hosts as a known provider', () => {
    expect(parseSponsorUrl('https://afdian.com.evil.example/a/x').provider).toBe('custom')
    expect(parseSponsorUrl('https://notafdian.com/a/x').provider).toBe('custom')
  })

  it('normalizes the stored URL', () => {
    expect(parseSponsorUrl('  https://afdian.com/a/atang  ').url).toBe('https://afdian.com/a/atang')
  })
})
