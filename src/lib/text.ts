const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Decode HTML entities, drop RootsMagic/HTML formatting tags and collapse whitespace. */
export function cleanText(s: string): string {
  if (!s) return ''
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(i|b|u|em|strong|p|span|font|sup|sub)\b[^>]*>/gi, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
        // Out-of-range numbers are left as written: String.fromCodePoint throws on them
        return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m
      }
      return ENTITIES[e.toLowerCase()] ?? m
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Text of a saved web page, read in the encoding its own <meta charset> names (UTF-8 when it names none or an unknown one). */
export function decodeHtml(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1]
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/** Parse "Key: Value; Key: Value" detail strings that Ancestry census imports produce. */
export function parseDetailPairs(details: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const chunk of details.split(';')) {
    const m = /^\s*([A-Za-z][A-Za-z ]{1,40}):\s*(.+?)\s*$/.exec(chunk)
    if (m) out[m[1].trim()] = m[2]
  }
  return out
}

/** Longest prefix of `text` that fits `maxWidth` with an ellipsis appended. */
export function ellipsize(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (measure(text) <= maxWidth) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measure(`${text.slice(0, mid).trimEnd()}…`) <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}…` : '…'
}

/**
 * Break a label into at most `maxLines` lines that each fit `maxWidth`, at word
 * boundaries. Whatever doesn't fit on the last line is cut with an ellipsis, so
 * the result never overflows. `measure` returns the rendered width of a string.
 */
export function wrapLabel(text: string, maxWidth: number, measure: (s: string) => number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let i = 0
  while (i < words.length && lines.length < maxLines) {
    if (lines.length === maxLines - 1) {
      lines.push(ellipsize(words.slice(i).join(' '), maxWidth, measure))
      break
    }
    let line = words[i++]
    while (i < words.length && measure(`${line} ${words[i]}`) <= maxWidth) line += ` ${words[i++]}`
    // A single word wider than the line is cut with an ellipsis
    lines.push(ellipsize(line, maxWidth, measure))
  }
  return lines
}

/** A file size people can read: "840 KB", "12 MB", "1.4 GB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let v = bytes / 1024
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${v >= 10 || u === 0 ? Math.round(v) : v.toFixed(1)} ${units[u]}`
}
