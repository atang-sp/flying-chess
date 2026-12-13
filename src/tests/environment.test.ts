import { describe, expect, it } from 'vitest'
import { detectEmbeddedBrowser, isEmbeddedBrowser } from '../utils/environment'

// 真实 UA 片段，用来锁住"别把普通浏览器误判成降级环境"这条线。
const UA = {
  twitterIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone',
  twitterAndroid:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36 TwitterAndroid',
  wechat:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.42(0x18002a2b) NetType/WIFI Language/zh_CN',
  wechatAndroid:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36 MicroMessenger/8.0.42.2460(0x28002A35) WeChat/arm64 Weixin NetType/WIFI',
  qq: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36 QQ/8.9.68.11325',
  facebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/430.0.0.1]',
  instagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.0',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.163 Mobile Safari/537.36',
  // 以下是"正常浏览器"，必须判成非降级
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
  // Custom Tabs：App 打开外链时常用，但能力完整，不该降级
  androidCustomTab:
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
  desktopChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  miuiBrowser:
    'Mozilla/5.0 (Linux; U; Android 13; zh-cn; 2201123C) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/109.0.5414.118 Mobile Safari/537.36 XiaoMi/MiuiBrowser/17.3.12',
}

describe('detectEmbeddedBrowser', () => {
  it('identifies the in-app browsers that dominate the traffic', () => {
    expect(detectEmbeddedBrowser(UA.twitterIos)).toBe('twitter')
    expect(detectEmbeddedBrowser(UA.twitterAndroid)).toBe('twitter')
    // cn.bing 与 weixin110.qq.com 是两个主要来源，后者就是微信内置浏览器
    expect(detectEmbeddedBrowser(UA.wechat)).toBe('wechat')
    expect(detectEmbeddedBrowser(UA.wechatAndroid)).toBe('wechat')
  })

  it('identifies the other common in-app browsers', () => {
    expect(detectEmbeddedBrowser(UA.qq)).toBe('qq')
    expect(detectEmbeddedBrowser(UA.facebook)).toBe('facebook')
    expect(detectEmbeddedBrowser(UA.instagram)).toBe('instagram')
    expect(detectEmbeddedBrowser(UA.androidWebView)).toBe('other')
  })

  it('leaves real browsers alone', () => {
    // 这几种环境能力完整，误判会让用户看到毫无必要的降级提示。
    expect(detectEmbeddedBrowser(UA.iosSafari)).toBeNull()
    expect(detectEmbeddedBrowser(UA.androidChrome)).toBeNull()
    expect(detectEmbeddedBrowser(UA.androidCustomTab)).toBeNull()
    expect(detectEmbeddedBrowser(UA.desktopChrome)).toBeNull()
    expect(detectEmbeddedBrowser(UA.miuiBrowser)).toBeNull()
  })

  it('treats empty input as a normal browser instead of guessing', () => {
    expect(detectEmbeddedBrowser('')).toBeNull()
    expect(isEmbeddedBrowser('')).toBe(false)
  })
})
