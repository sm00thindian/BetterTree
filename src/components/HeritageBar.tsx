import { SERIES } from './ui'

/**
 * 100% stacked bar with a legend and direct percentages. Categories past the
 * 7th fold into "Other"; "Undocumented" is always neutral gray and last.
 * The legend always shows the full place name: it takes as many columns as fit
 * (one in a narrow card) and wraps long names instead of cutting them.
 */
export function HeritageBar({ data }: { data: { name: string; value: number }[] }) {
  const known = data.filter((d) => d.name !== 'Undocumented')
  const unknown = data.find((d) => d.name === 'Undocumented')
  const top = known.slice(0, 7)
  const rest = known.slice(7).reduce((a, b) => a + b.value, 0)
  const rows = [
    ...top.map((d, i) => ({ ...d, color: SERIES[i] })),
    ...(rest > 0 ? [{ name: 'Other', value: Math.round(rest * 10) / 10, color: SERIES[7] }] : []),
    ...(unknown ? [{ ...unknown, color: 'var(--surface-3)' }] : []),
  ]
  const total = rows.reduce((a, b) => a + b.value, 0) || 1
  return (
    <div>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-md" role="img" aria-label={`Heritage breakdown: ${rows.map((r) => `${r.name} ${r.value}%`).join(', ')}`}>
        {rows.map((r) => (
          <div key={r.name} title={`${r.name}: ${r.value}%`} style={{ width: `${(r.value / total) * 100}%`, background: r.color }} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-6 gap-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.name} className="flex items-start gap-2">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: r.color }} />
            <span className="min-w-0 flex-1 break-words text-muted">{r.name}</span>
            <span className="shrink-0 pl-2 font-medium tabular-nums">{r.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
