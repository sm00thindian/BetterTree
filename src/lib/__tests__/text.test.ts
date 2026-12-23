import { describe, expect, it } from 'vitest'
import { cleanText, decodeHtml, ellipsize, formatBytes, occupationTitle, wrapLabel } from '../text'

// A stand-in for canvas text metrics: capitals are wider than lower-case letters.
const measure = (s: string) => [...s].reduce((w, ch) => w + (ch === ' ' ? 3 : /[A-Z]/.test(ch) ? 10 : 6), 0)

describe('cleanText', () => {
  it('decodes entities and leaves impossible ones as written', () => {
    expect(cleanText('Tom &amp; Ann&#8217;s <b>farm</b>')).toBe('Tom & Ann’s farm')
    expect(cleanText('odd &#99999999; text')).toBe('odd &#99999999; text')
  })
})

describe('decodeHtml', () => {
  it('reads a page in the encoding it declares, and as UTF-8 otherwise', () => {
    const latin = Uint8Array.from([...'<meta charset="windows-1252"><p>caf'].map((c) => c.charCodeAt(0)).concat(0xe9))
    expect(decodeHtml(latin)).toContain('café')
    expect(decodeHtml(new TextEncoder().encode('<p>café</p>'))).toBe('<p>café</p>')
    expect(decodeHtml(new TextEncoder().encode('<meta charset="no-such-set"><p>café</p>'))).toContain('café')
  })
})

describe('ellipsize', () => {
  it('leaves text that fits alone', () => {
    expect(ellipsize('Ivan Moss', 100, measure)).toBe('Ivan Moss')
  })
  it('cuts by width, not by character count', () => {
    const lower = ellipsize('abcdefghijklmnop', 60, measure)
    const upper = ellipsize('ABCDEFGHIJKLMNOP', 60, measure)
    expect(measure(lower)).toBeLessThanOrEqual(60)
    expect(measure(upper)).toBeLessThanOrEqual(60)
    expect(upper.length).toBeLessThan(lower.length)
    expect(lower.endsWith('…')).toBe(true)
  })
})

describe('wrapLabel', () => {
  it('keeps a short name on one line', () => {
    expect(wrapLabel('Ivan Moss', 120, measure)).toEqual(['Ivan Moss'])
  })
  it('breaks a long name at a word boundary', () => {
    expect(wrapLabel('Bartholomew Maximilian Moss', 120, measure)).toEqual(['Bartholomew', 'Maximilian Moss'])
  })
  it('never returns a line wider than the box', () => {
    for (const name of ['BARTHOLOMEW Maximilian MOSS (Di Castelnuovo)', 'Wolfeschlegelsteinhausenbergerdorff', 'A B C D E F G H I J K L M N O P Q R S T U V']) {
      const lines = wrapLabel(name, 120, measure)
      expect(lines.length).toBeLessThanOrEqual(2)
      for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(120)
    }
  })
  it('marks what was cut from the last line', () => {
    const lines = wrapLabel('BARTHOLOMEW Maximilian MOSS (Di Castelnuovo)', 120, measure)
    expect(lines[1].endsWith('…')).toBe(true)
  })
  it('handles empty text', () => {
    expect(wrapLabel('  ', 120, measure)).toEqual([])
  })
})

describe('formatBytes', () => {
  it('picks a readable unit', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(840 * 1024)).toBe('840 KB')
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB')
    expect(formatBytes(162 * 1024 * 1024)).toBe('162 MB')
    expect(formatBytes(1.4 * 1024 ** 3)).toBe('1.4 GB')
  })
})

describe('occupationTitle', () => {
  it('leaves an ordinary occupation as written', () => {
    expect(occupationTitle('Farmer')).toBe('Farmer')
    expect(occupationTitle('  Clerk,  dry goods store ')).toBe('Clerk, dry goods store')
    expect(occupationTitle('Supt. of Schools')).toBe('Supt. of Schools')
  })

  it('takes the job from the start of a paragraph of notes', () => {
    expect(occupationTitle('Deputy Constable, Ashby County (signed court papers as Deputy Constable; date not given by the archivist).')).toBe('Deputy Constable')
    expect(occupationTitle('Justice of the Peace (signed court papers; date not given). Also co-signed a bond in 1821.')).toBe('Justice of the Peace')
    expect(occupationTitle('Schoolteacher. Taught at the district school for thirty years before retiring.')).toBe('Schoolteacher')
    expect(occupationTitle('Blacksmith - kept the forge on the river road until the flood of 1913')).toBe('Blacksmith')
  })

  it('cuts a sentence with no such break at a word', () => {
    const title = occupationTitle('He worked on the river boats between the two towns for most of his life')
    expect(title).toBe('He worked on the river boats between the…')
    expect(title.length).toBeLessThanOrEqual(41)
  })
})
