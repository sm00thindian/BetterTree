import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowDownUp, Download, GitCommitVertical, Search } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { liveSearchParams, useUrlText } from '../components/urlState'
import { Avatar, Badge, Button, Meter, PageHeader, PersonChip, cx, Select } from '../components/ui'
import { ancestorsOf, birthDate, birthOf, deathDate, deathOf, isLikelyLiving, lifespanLabel, relationship, searchPeople } from '../lib/tree'
import { century, countBy } from '../lib/stats'

type SortKey = 'name' | 'birth' | 'complete'
/** People shown before "Show more" */
const PAGE = 100

export function PeoplePage() {
  const { tree, homeId, completenessById, issues, reviewed, isHidden, displayName } = useLoadedTree()
  const [params, setParams] = useSearchParams()
  // Every filter lives in the URL, so Back from a profile returns to the same list
  const q = params.get('q') ?? ''
  const [qText, setQText] = useUrlText(q)
  const sortParam = params.get('sort')
  const sort: SortKey = sortParam === 'name' || sortParam === 'complete' ? sortParam : 'birth'
  const limit = Math.max(PAGE, Number(params.get('limit')) || PAGE)
  const surname = params.get('surname') ?? ''
  const centuryFilter = params.get('century') ?? ''
  const scope = params.get('scope') ?? 'all'

  const setParam = (k: string, v: string) => {
    const next = liveSearchParams()
    if (v) next.set(k, v)
    else next.delete(k)
    // A different filter starts the list from the top again
    if (k !== 'limit') next.delete('limit')
    setParams(next, { replace: true })
  }

  const ancestors = useMemo(() => (homeId ? ancestorsOf(tree, homeId) : new Map<number, number>()), [tree, homeId])
  const issueCount = useMemo(() => {
    const m = new Map<number, number>()
    for (const i of issues) if (i.severity !== 'info' && !reviewed.has(i.id)) m.set(i.personId, (m.get(i.personId) ?? 0) + 1)
    return m
  }, [issues, reviewed])
  const surnames = useMemo(() => countBy(Object.values(tree.people), (p) => p.surname || undefined).sort((a, b) => a.name.localeCompare(b.name)), [tree])

  const rows = useMemo(() => {
    let list = q ? searchPeople(tree, q, 5000) : Object.values(tree.people)
    if (surname) list = list.filter((p) => p.surname === surname)
    if (centuryFilter) list = list.filter((p) => {
      const y = birthDate(tree, p)?.year
      return y !== undefined && String(century(y)) === centuryFilter
    })
    if (scope === 'ancestors') list = list.filter((p) => ancestors.has(p.id))
    if (scope === 'issues') list = list.filter((p) => issueCount.has(p.id))
    if (scope === 'living') list = list.filter((p) => isLikelyLiving(tree, p))
    const sorted = [...list]
    if (!q || sort !== 'name')
      sorted.sort((a, b) => {
        if (sort === 'name') return `${a.surname} ${a.given}`.localeCompare(`${b.surname} ${b.given}`)
        if (sort === 'complete') return (completenessById[a.id] ?? 0) - (completenessById[b.id] ?? 0)
        return (birthDate(tree, a)?.sort ?? 9999) - (birthDate(tree, b)?.sort ?? 9999)
      })
    return sorted
  }, [tree, q, surname, centuryFilter, scope, sort, ancestors, issueCount, completenessById])

  const visible = rows.slice(0, limit)
  const rels = useMemo(() => {
    const m = new Map<number, string | undefined>()
    if (homeId) for (const p of visible) m.set(p.id, relationship(tree, homeId, p.id))
    return m
  }, [tree, homeId, visible])

  const exportCsv = () => {
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
    const lines = [['ID', 'Name', 'Sex', 'Birth', 'Birth place', 'Death', 'Death place', 'Completeness'].join(',')]
    for (const p of rows) {
      if (isHidden(p)) continue
      const b = birthOf(tree, p)
      const d = deathOf(tree, p)
      lines.push(
        [p.id, p.fullName, p.sex, b?.date.display, tree.places[b?.placeId ?? -1]?.name, d?.date.display, tree.places[d?.placeId ?? -1]?.name, completenessById[p.id]]
          .map(esc)
          .join(','),
      )
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = 'people.csv'
    a.click()
  }

  const centuries = [1500, 1600, 1700, 1800, 1900, 2000]

  return (
    <>
      <PageHeader
        title="People"
        subtitle={`${rows.length.toLocaleString()} of ${Object.keys(tree.people).length.toLocaleString()} people`}
        actions={
          <Button onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </Button>
        }
      />
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="field flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3">
          <Search size={15} className="text-muted" />
          <input
            value={qText}
            onChange={(e) => {
              setQText(e.target.value)
              setParam('q', e.target.value)
            }}
            placeholder="Filter by name or year" aria-label="Filter by name or year" className="h-9 flex-1 bg-transparent text-sm placeholder:text-faint" />
        </div>
        <Select value={surname} onChange={(e) => setParam('surname', e.target.value)} className="min-w-0 max-w-full">
          <option value="">All surnames</option>
          {surnames.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name} ({s.value})
            </option>
          ))}
        </Select>
        <Select value={centuryFilter} onChange={(e) => setParam('century', e.target.value)}>
          <option value="">Any century</option>
          {centuries.map((c) => (
            <option key={c} value={c}>
              Born {c}s
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-1">
          {[
            ['all', 'Everyone'],
            ['ancestors', 'Direct ancestors'],
            ['issues', 'Has issues'],
            ['living', 'Possibly living'],
          ].map(([v, l]) => (
            <button key={v} onClick={() => setParam('scope', v === 'all' ? '' : v)} aria-pressed={scope === v} className={cx('tap rounded-lg px-3 py-1.5 text-sm', scope === v ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-surface-2')}>
              {l}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          <ArrowDownUp size={14} />
          <Select value={sort} onChange={(e) => setParam('sort', e.target.value === 'birth' ? '' : e.target.value)} aria-label="Sort by">
            <option value="birth">Birth date</option>
            <option value="name">Surname</option>
            <option value="complete">Least complete</option>
          </Select>
        </label>
      </div>

      {/* Phones get one card per person; the table needs about 900px */}
      <ul className="card divide-y divide-line/60 md:hidden">
        {visible.map((p) => {
          const hidden = isHidden(p)
          const born = tree.places[birthOf(tree, p)?.placeId ?? -1]?.name
          const rel = rels.get(p.id)
          const n = issueCount.get(p.id)
          return (
            <li key={p.id}>
              <Link to={`/person/${p.id}`} className="flex items-center gap-3 p-3 active:bg-surface-2">
                <Avatar person={p} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{displayName(p)}</div>
                  {!hidden && (
                    <>
                      <div className="truncate text-sm text-muted">{[lifespanLabel(tree, p) || (isLikelyLiving(tree, p) ? 'Living' : ''), born].filter(Boolean).join(' · ') || 'No dates recorded'}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {rel && <span className="text-xs text-muted">{rel}</span>}
                        {ancestors.has(p.id) && <Badge tone="accent">Direct</Badge>}
                        {n ? <Badge tone="rose">{n} issue{n > 1 ? 's' : ''}</Badge> : null}
                      </div>
                    </>
                  )}
                </div>
                <Meter value={completenessById[p.id] ?? 0} compact />
              </Link>
            </li>
          )
        })}
        {!visible.length && <li className="p-6 text-center text-sm text-muted">Nobody matches these filters.</li>}
      </ul>

      <div className="card hidden overflow-x-auto md:block">
        {/* Fixed columns: a long name or place is cut inside its cell instead of pushing later columns off screen */}
        <table className="w-full min-w-[980px] table-fixed text-sm">
          <colgroup>
            <col />
            <col className="w-[19%]" />
            <col className="w-[19%]" />
            <col className="w-[21%]" />
            <col className="w-[13.5rem]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3 font-medium">Person</th>
              <th className="px-4 py-3 font-medium">Born</th>
              <th className="px-4 py-3 font-medium">Died</th>
              <th className="px-4 py-3 font-medium">Relationship</th>
              <th className="px-4 py-3 font-medium">Profile</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => {
              const hidden = isHidden(p)
              const b = birthOf(tree, p)
              const d = deathOf(tree, p)
              const bd = birthDate(tree, p)
              const dd = deathDate(tree, p)
              return (
                <tr key={p.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                  <td className="px-3 py-1.5">
                    <PersonChip person={p} sub={hidden ? '' : p.altNames[0] ? `aka ${p.altNames[0]}` : `#${p.id}`} size={34} />
                  </td>
                  <td className="px-4 py-2">
                    {!hidden && (
                      <>
                        <div>{bd?.display || <span className="text-faint">—</span>}</div>
                        <div className="truncate text-xs text-muted" title={tree.places[b?.placeId ?? -1]?.name}>{tree.places[b?.placeId ?? -1]?.name}</div>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {!hidden && (
                      <>
                        <div>{dd?.display || <span className="text-faint">{isLikelyLiving(tree, p) ? 'Living' : '—'}</span>}</div>
                        <div className="truncate text-xs text-muted" title={tree.places[d?.placeId ?? -1]?.name}>{tree.places[d?.placeId ?? -1]?.name}</div>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2 text-muted">
                    {/* One line per row: long relationships are cut with the full text on hover */}
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 truncate" title={rels.get(p.id)}>
                        {rels.get(p.id) ?? '—'}
                      </span>
                      {ancestors.has(p.id) && (
                        <span role="img" aria-label="Direct ancestor" title="Direct ancestor" className="shrink-0 text-accent-strong">
                          <GitCommitVertical size={15} />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-3">
                      <Meter value={completenessById[p.id] ?? 0} />
                      {issueCount.get(p.id) ? (
                        <Link to={`/person/${p.id}#issues`}>
                          <Badge tone="rose">{issueCount.get(p.id)} issue{issueCount.get(p.id)! > 1 ? 's' : ''}</Badge>
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!visible.length && <div className="p-6 text-center text-sm text-muted">Nobody matches these filters.</div>}
      </div>
      {rows.length > limit && (
        <div className="mt-3 text-center">
          <Button variant="ghost" onClick={() => setParam('limit', String(limit + 200))}>
            Show more ({(rows.length - limit).toLocaleString()} remaining)
          </Button>
        </div>
      )}
    </>
  )
}
