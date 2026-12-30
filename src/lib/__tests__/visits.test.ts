import { describe, expect, it } from 'vitest'
import { shouldCount, visitUrl } from '../visits'

describe('visitUrl', () => {
  it('names one fixed page and passes on only the host that linked here', () => {
    expect(visitUrl('mytree', '', 'example.org')).toBe('https://mytree.goatcounter.com/count?p=%2F')
    const url = new URL(visitUrl('mytree', 'https://groups.example/g/main/message/7?who=Ann+Moss', 'example.org'))
    expect([...url.searchParams]).toEqual([['p', '/'], ['r', 'https://groups.example']])
  })
  it('leaves out its own site and a referrer that is not an address', () => {
    expect(visitUrl('mytree', 'https://example.org/BetterTree/#/person/4', 'example.org')).not.toContain('r=')
    expect(visitUrl('mytree', 'nonsense', 'example.org')).not.toContain('r=')
  })
})

describe('shouldCount', () => {
  it('counts an ordinary visit', () => {
    expect(shouldCount({ doNotTrack: null }, 'example.org')).toBe(true)
  })
  it('skips anyone who asks not to be tracked, automated browsers and development', () => {
    expect(shouldCount({ doNotTrack: '1' }, 'example.org')).toBe(false)
    expect(shouldCount({ globalPrivacyControl: true }, 'example.org')).toBe(false)
    expect(shouldCount({ webdriver: true }, 'example.org')).toBe(false)
    expect(shouldCount({}, 'localhost')).toBe(false)
  })
})
