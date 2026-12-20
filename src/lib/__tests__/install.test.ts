import { describe, expect, it } from 'vitest'
import { installPlatform } from '../install'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

describe('installPlatform', () => {
  it('recognizes phones', () => {
    expect(installPlatform(IPHONE, 5, false)).toBe('ios')
    expect(installPlatform(PIXEL, 5, false)).toBe('android')
  })
  it('tells an iPad from a Mac by its touch screen', () => {
    expect(installPlatform(MAC, 5, false)).toBe('ios')
    expect(installPlatform(MAC, 0, false)).toBe('none')
  })
  it('offers nothing on desktop or once installed', () => {
    expect(installPlatform(WINDOWS, 0, false)).toBe('none')
    expect(installPlatform(IPHONE, 5, true)).toBe('none')
    expect(installPlatform(PIXEL, 5, true)).toBe('none')
  })
})
