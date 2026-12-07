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
        return Number.isFinite(code) ? String.fromCodePoint(code) : m
      }
      return ENTITIES[e.toLowerCase()] ?? m
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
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
