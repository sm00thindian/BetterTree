import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Download } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { useUrlFilters, useUrlText } from '../components/urlState'
import { saveCsv } from '../components/saveCsv'
import { SearchField, Badge, Button, Empty, PageHeader, Select, ShowMore, cx } from '../components/ui'
import { FactMarks } from '../components/FactMarks'
import { factRows, factTable, factTypes, searchFacts } from '../lib/facts'
import { ancestorsOf } from '../lib/tree'
import { plural } from '../lib/text'

/** One set of columns for the headings and every row, from tablets up; on a phone a row wraps */
const COLUMNS = 'md:grid md:grid-cols-[minmax(0,9rem)_minmax(0,1.2fr)_minmax(0,9rem)_minmax(0,1.5fr)_5rem]'

/** Every fact in the tree as a list, for one fact type or all, with the same list as a spreadsheet file. */
export function FactsPage() {
  const { tree, homeId, isHidden } = useLoadedTree()
  const { params, setParam, limit, showMore } = useUrlFilters()
  const [notes, setNotes] = useState(false)
  const types = useMemo(() => factTypes(tree), [tree])
  // Filters live in the URL, so Back from a profile returns to the same list
  const type = types.some((t) => t.type === params.get('type')) ? params.get('type')! : ''
  const q = params.get('q') ?? ''
  const [qText, setQText] = useUrlText(q)
  const scope = params.get('scope') === 'ancestors' ? 'ancestors' : 'all'

  const direct = useMemo(() => (homeId ? new Set([homeId, ...ancestorsOf(tree, homeId).keys()]) : undefined), [tree, homeId])
  const all = useMemo(() => factRows(tree, { type: type || undefined, only: scope === 'ancestors' ? direct : undefined, isHidden }), [tree, type, scope, direct, isHidden])
  const rows = useMemo(() => searchFacts(all, q), [all, q])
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
        subtitle={`${plural(rows.length, 'fact')}${type ? ` of type ${type}` : ''}${q.trim() ? ` matching “${q.trim()}”` : ''}. The file has one row per fact and is made in this browser.`}
        actions={
          <Button onClick={() => saveCsv(`facts${type ? `-${type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}.csv`, factTable(rows, { notes }))} disabled={rows.length === 0}>
            <Download size={15} /> Export CSV
          </Button>
        }
      />
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <SearchField
          value={qText}
          onChange={(v) => {
            setQText(v)
            setParam('q', v)
          }}
          placeholder="Search names, places, details"
          label="Search facts"
        />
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
        <div className="card">
          <div className={cx('hidden gap-x-4 border-b border-line px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted', COLUMNS)} aria-hidden>
            <span>Fact</span>
            <span>Person</span>
            <span>Date</span>
            <span>Place</span>
            <span>Sources</span>
          </div>
          <ul className="divide-y divide-line" aria-label="Facts">
            {visible.map((r) => (
              <li key={r.eventId} className={cx('flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm md:gap-x-4', COLUMNS)}>
                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Badge>{r.type}</Badge>
                  <FactMarks proof={r.proof} isPrivate={r.private} />
                </span>
                <span className="min-w-0 break-words font-medium">
                  {person(r.personId, r.person)}
                  {r.partner && <> and {person(r.partnerId, r.partner)}</>}
                </span>
                {/* Kept when empty from tablets up, where it holds its column */}
                <span className={cx('min-w-0 text-muted', !r.date && 'hidden md:block')}>{r.date}</span>
                <span className={cx('min-w-0 break-words text-muted', !r.site && !r.place && 'hidden md:block')}>{[r.site, r.place].filter(Boolean).join(' · ')}</span>
                <span className={cx('text-xs text-muted', !r.sources && 'hidden md:block')}>{r.sources > 0 && plural(r.sources, 'source')}</span>
                {r.details && <span className="line-clamp-2 basis-full break-words text-muted md:col-span-4 md:col-start-2">{r.details}</span>}
                {r.shared && <span className="basis-full break-words text-xs text-muted md:col-span-4 md:col-start-2">Shared with {r.shared}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ShowMore total={rows.length} limit={limit} onMore={showMore} className="mt-4" />
    </>
  )
}
