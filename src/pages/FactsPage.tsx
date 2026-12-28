import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Download } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { liveSearchParams } from '../components/urlState'
import { saveCsv } from '../components/saveCsv'
import { Badge, Button, Empty, PageHeader, Select } from '../components/ui'
import { FactMarks } from '../components/FactMarks'
import { factRows, factTable, factTypes } from '../lib/facts'
import { ancestorsOf } from '../lib/tree'

/** Facts shown before "Show more" */
const PAGE = 100

/** Every fact in the tree as a list, for one fact type or all, with the same list as a spreadsheet file. */
export function FactsPage() {
  const { tree, homeId, isHidden } = useLoadedTree()
  const [params, setParams] = useSearchParams()
  const [notes, setNotes] = useState(false)
  const types = useMemo(() => factTypes(tree), [tree])
  // Filters live in the URL, so Back from a profile returns to the same list
  const type = types.some((t) => t.type === params.get('type')) ? params.get('type')! : ''
  const scope = params.get('scope') === 'ancestors' ? 'ancestors' : 'all'
  const limit = Math.max(PAGE, Number(params.get('limit')) || PAGE)
  const setParam = (k: string, v: string) => {
    const next = liveSearchParams()
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'limit') next.delete('limit')
    setParams(next, { replace: true })
  }

  const direct = useMemo(() => (homeId ? new Set([homeId, ...ancestorsOf(tree, homeId).keys()]) : undefined), [tree, homeId])
  const rows = useMemo(() => factRows(tree, { type: type || undefined, only: scope === 'ancestors' ? direct : undefined, isHidden }), [tree, type, scope, direct, isHidden])
  const visible = rows.slice(0, limit)
  const person = (id: number | undefined, name: string) =>
    id === undefined ? (
      name
    ) : (
      <Link to={`/person/${id}`} className="hover:text-accent-strong hover:underline">
        {name}
      </Link>
    )

  return (
    <>
      <PageHeader
        title="Facts"
        subtitle={`${rows.length.toLocaleString()} ${rows.length === 1 ? 'fact' : 'facts'}${type ? ` of type ${type}` : ''}. The file has one row per fact and is made in this browser.`}
        actions={
          <Button onClick={() => saveCsv(`facts${type ? `-${type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}.csv`, factTable(rows, { notes }))} disabled={rows.length === 0}>
            <Download size={15} /> Export CSV
          </Button>
        }
      />
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <Select value={type} onChange={(e) => setParam('type', e.target.value)} aria-label="Fact type" className="min-w-0 max-w-full">
          <option value="">All fact types ({Object.keys(tree.events).length.toLocaleString()})</option>
          {types.map((t) => (
            <option key={t.type} value={t.type}>
              {t.type} ({t.count.toLocaleString()})
            </option>
          ))}
        </Select>
        <Select value={scope} onChange={(e) => setParam('scope', e.target.value === 'all' ? '' : e.target.value)} aria-label="People">
          <option value="all">Everyone</option>
          <option value="ancestors">Direct ancestors</option>
        </Select>
        <label className="tap flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} className="accent-[var(--accent)]" /> Include notes in the file
        </label>
      </div>
      {rows.length === 0 ? (
        <Empty>No facts match.</Empty>
      ) : (
        <ul className="card divide-y divide-line" aria-label="Facts">
          {visible.map((r) => (
            <li key={r.eventId} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
              <Badge>{r.type}</Badge>
              <FactMarks proof={r.proof} isPrivate={r.private} />
              <span className="min-w-0 font-medium">
                {person(r.personId, r.person)}
                {r.partner && <> and {person(r.partnerId, r.partner)}</>}
              </span>
              <span className="min-w-0 text-muted">{[r.date, r.site, r.place].filter(Boolean).join(' · ')}</span>
              {r.sources > 0 && <span className="text-xs text-muted">{r.sources === 1 ? '1 source' : `${r.sources} sources`}</span>}
              {r.details && <span className="line-clamp-2 basis-full break-words text-muted">{r.details}</span>}
              {r.shared && <span className="basis-full break-words text-xs text-muted">Shared with {r.shared}</span>}
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <div className="mt-4 text-center">
          <Button variant="ghost" onClick={() => setParam('limit', String(limit + 200))}>
            Show more ({(rows.length - limit).toLocaleString()} remaining)
          </Button>
        </div>
      )}
    </>
  )
}
