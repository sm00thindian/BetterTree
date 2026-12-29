import { SERIES } from './ui'

export interface HeritageRow {
  name: string
  value: number
  /** Drawn hatched: counted from being named in records, not from a recorded fact */
  fromRecords?: boolean
  /** The share nothing accounts for, drawn neutral gray and last */
  unknown?: boolean
}

/** A CSS fill for something assumed and not recorded: stripes of the colour and a paler one */
export const hatch = (color: string) => `repeating-linear-gradient(135deg, ${color} 0 3px, color-mix(in srgb, ${color} 35%, var(--surface)) 3px 6px)`

/**
 * 100% stacked bar with a legend and direct percentages. Categories past the
 * 7th fold into "Other"; the unknown share (flagged, or named "Undocumented")
 * is always neutral gray and last.
 * The legend always shows the full name: it takes as many columns as fit
 * (one in a narrow card) and wraps long names instead of cutting them.
 */
export function HeritageBar({ data }: { data: HeritageRow[] }) {
  const isUnknown = (d: HeritageRow) => d.unknown || d.name === 'Undocumented'
  const known = data.filter((d) => !isUnknown(d))
  const unknown = data.find(isUnknown)
  const top = known.slice(0, 7)
  const rest = known.slice(7).reduce((a, b) => a + b.value, 0)
  const colored: (HeritageRow & { color: string })[] = [
    ...top.map((d, i) => ({ ...d, color: SERIES[i] })),
    ...(rest > 0 ? [{ name: 'Other', value: Math.round(rest * 10) / 10, color: SERIES[7] }] : []),
    ...(unknown ? [{ ...unknown, color: 'var(--surface-3)' }] : []),
  ]
  const rows = colored.map((r) => ({
    ...r,
    key: `${r.fromRecords ? 'r' : 'g'}|${r.name}`,
    fill: r.fromRecords ? hatch(r.color) : r.color,
    note: r.fromRecords ? ' (from records)' : '',
  }))
  const total = rows.reduce((a, b) => a + b.value, 0) || 1
  // A share from a line many generations back is real but tiny
  const pct = (v: number) => (v < 0.1 ? 'under 0.1%' : `${v}%`)
  return (
    <div>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-md" role="img" aria-label={`Heritage breakdown: ${rows.map((r) => `${r.name}${r.note} ${pct(r.value)}`).join(', ')}`}>
        {rows.map((r) => (
          <div key={r.key} title={`${r.name}${r.note}: ${pct(r.value)}`} style={{ width: `${(r.value / total) * 100}%`, minWidth: 2, background: r.fill }} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-6 gap-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="flex items-start gap-2">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: r.fill }} />
            <span className="min-w-0 flex-1 break-words text-muted">
              {r.name}
              {r.note && <span className="text-faint">{r.note}</span>}
            </span>
            <span className="shrink-0 pl-2 font-medium tabular-nums">{pct(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
