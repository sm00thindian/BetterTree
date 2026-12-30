import { THIS_YEAR } from '../lib/now'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Landmark, X } from 'lucide-react'
import { useKeptScroll } from '../components/useScrollMemory'
import { liveSearchParams, useUrlFilters } from '../components/urlState'
import { useLoadedTree } from '../state/TreeContext'
import { Card, PageHeader, Segmented, cx } from '../components/ui'
import { ancestorsOf, birthDate, deathDate, isLikelyLiving } from '../lib/tree'
import { maxOf, minOf } from '../lib/stats'
import { CATEGORY_LABEL, HISTORY, forPeoples, type HistoryCategory } from '../data/history'
import { heritageConnections } from '../lib/heritage'

type Scope = 'ancestors' | 'everyone'

const ROW = 26
const AXIS_H = 28
/** Years shown for someone with no death date who is not thought to be living */
const UNKNOWN_SPAN = 60

const CATEGORIES = Object.keys(CATEGORY_LABEL) as HistoryCategory[]
const DEFAULT_CATEGORIES: HistoryCategory[] = ['war', 'epidemic', 'migration']
/** The kinds of event a URL asks for: a list, "none" when all are off, and the usual three when it does not say */
const categoriesOf = (params: URLSearchParams) => {
  const list = params.get('events')?.split(',')
  return new Set(list ? CATEGORIES.filter((c) => list.includes(c)) : DEFAULT_CATEGORIES)
}

export function TimelinePage() {
  const { tree, homeId, displayName, isHidden, countryOf } = useLoadedTree()
  const navigate = useNavigate()
  // Both filters live in the URL, so Back from a profile returns to the same chart
  const { params, setParam } = useUrlFilters()
  const scope: Scope = params.get('scope') === 'everyone' ? 'everyone' : 'ancestors'
  const cats = categoriesOf(params)
  const toggleCategory = (c: HistoryCategory) => {
    // From the address bar as it is now, so a quick second change keeps the first
    const next = categoriesOf(liveSearchParams())
    if (!next.delete(c)) next.add(c)
    setParam('events', CATEGORIES.filter((k) => next.has(k)).join(',') || 'none')
  }
  const chart = useKeptScroll<HTMLDivElement>()
  const [hover, setHover] = useState<string>()
  const [picked, setPicked] = useState<string>()

  const rows = useMemo(() => {
    const anc = homeId ? ancestorsOf(tree, homeId) : new Map<number, number>()
    const now = THIS_YEAR
    const list = Object.values(tree.people)
      .filter((p) => (scope === 'ancestors' ? anc.has(p.id) || p.id === homeId : true))
      .filter((p) => !isHidden(p))
      .map((p) => {
        const b = birthDate(tree, p)?.year
        const dRaw = deathDate(tree, p)?.year
        const living = isLikelyLiving(tree, p)
        const d = dRaw ?? (living ? now : undefined)
        return { p, b, d, estimatedEnd: dRaw === undefined, gen: anc.get(p.id) ?? 0 }
      })
      .filter((r): r is typeof r & { b: number } => r.b !== undefined)
      .sort((a, z) => a.b - z.b)
    return list
  }, [tree, homeId, scope, isHidden])

  const countries = useMemo(() => {
    const s = new Set<string>()
    for (const r of rows) for (const eid of r.p.eventIds) {
      const c = countryOf(tree.events[eid].placeId)
      if (c) s.add(c)
    }
    return s
  }, [rows, tree, countryOf])
  // History tied to particular peoples shows only when someone on the chart is connected to them
  const connections = useMemo(() => {
    const s = new Set<string>()
    for (const r of rows) for (const c of heritageConnections(tree, r.p, 0)) s.add(c)
    return s
  }, [rows, tree])

  if (!rows.length) return <Card title="Timeline">No dated people to show.</Card>
  const endOf = (r: (typeof rows)[number]) => Math.min(THIS_YEAR, r.d ?? r.b + UNKNOWN_SPAN)
  const minY = Math.floor(minOf(rows.map((r) => r.b)) / 25) * 25
  // The axis ends where the last life shown ends, not at today. A mistaken birth after that still has its place on it.
  const maxY = Math.max(minY + 50, maxOf(rows.map((r) => Math.max(r.b, endOf(r)))))
  const W = Math.max(640, (maxY - minY) * 4)
  const x = (y: number) => 16 + ((y - minY) / (maxY - minY)) * (W - 32)
  const H = rows.length * ROW + 8
  const ticks: number[] = []
  for (let y = minY; y <= maxY; y += 25) ticks.push(y)
  const history = HISTORY.filter(
    (h) => cats.has(h.category) && forPeoples(h, connections) && (h.regions.includes('World') || h.regions.some((r) => countries.has(r))) && (h.endYear ?? h.year) >= minY && h.year <= maxY,
  )
  const idOf = (h: (typeof HISTORY)[number]) => `${h.year}${h.title}`
  const shown = history.find((h) => idOf(h) === (hover ?? picked)) ?? history.find((h) => idOf(h) === picked)

  return (
    <>
      <PageHeader
        title="Timeline"
        subtitle="Overlapping lives across the generations, set against the events that shaped them"
        actions={
          <Segmented
            value={scope}
            onChange={(v) => setParam('scope', v === 'everyone' ? v : '')}
            options={[
              { value: 'ancestors', label: 'Direct ancestors' },
              { value: 'everyone', label: 'Everyone' },
            ]}
          />
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            aria-pressed={cats.has(c)}
            onClick={() => toggleCategory(c)}
            className={cx('tap rounded-full border px-3 py-1 text-sm transition', cats.has(c) ? 'border-amber/60 bg-amber/15 text-amber' : 'border-line text-muted hover:text-ink')}
          >
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {/* What the selected band is: readable on touch, where there is no hover */}
      <div className="mb-3 flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-sm" aria-live="polite">
        <Landmark size={16} className="shrink-0 text-amber" />
        {shown ? (
          <>
            <div className="min-w-0 flex-1">
              <span className="font-display font-semibold tabular-nums">{shown.endYear ? `${shown.year}–${shown.endYear}` : shown.year}</span>{' '}
              <span className="font-medium">{shown.title}</span>
              <span className="text-muted"> · {shown.blurb}</span>
            </div>
            {picked && idOf(shown) === picked && (
              <button onClick={() => setPicked(undefined)} className="tap -my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Clear selected event">
                <X size={16} />
              </button>
            )}
          </>
        ) : (
          <span className="text-muted">{history.length ? 'Select a shaded band to see the event behind it.' : 'Turn on a category above to see historical events.'}</span>
        )}
      </div>

      {/* Scrolls both ways inside the card so the names and the year axis can stay pinned */}
      <div ref={chart} className="card scroll-thin isolate max-h-[calc(100dvh-17rem)] min-h-[320px] overflow-auto" tabIndex={0} role="group" aria-label="Lifelines chart">
        <div className="w-max [--label:8.5rem] sm:[--label:14rem]">
          <div className="sticky top-0 z-20 flex border-b border-line bg-surface">
            <div className="sticky left-0 z-30 w-[var(--label)] shrink-0 border-r border-line bg-surface px-3 text-xs font-medium uppercase leading-7 tracking-wider text-muted">
              {rows.length.toLocaleString()} people
            </div>
            <svg width={W} height={AXIS_H} className="block shrink-0" aria-hidden>
              {ticks.map((t) => (
                <text key={t} x={x(t)} y={18} textAnchor="middle" fontSize={11} fill="var(--muted)">
                  {t}
                </text>
              ))}
            </svg>
          </div>
          <div className="flex">
            <ul className="sticky left-0 z-10 w-[var(--label)] shrink-0 border-r border-line bg-surface py-1">
              {rows.map((r) => (
                <li key={r.p.id} style={{ height: ROW }}>
                  <Link
                    to={`/person/${r.p.id}`}
                    className="flex h-full items-center truncate px-3 text-xs hover:bg-surface-2 hover:text-accent-strong"
                    title={`${displayName(r.p)}: ${r.b}–${r.d ?? '?'}`}
                  >
                    <span className="truncate">{displayName(r.p)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <svg width={W} height={H} className="block shrink-0">
              {ticks.map((t) => (
                <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={H} stroke="var(--grid)" />
              ))}
              {history.map((h) => {
                const x0 = x(Math.max(h.year, minY))
                const x1 = Math.max(x(Math.min(h.endYear ?? h.year, maxY)), x0 + 4)
                const id = idOf(h)
                const on = id === hover || id === picked
                return (
                  <rect
                    key={id}
                    x={x0}
                    y={0}
                    width={x1 - x0}
                    height={H}
                    fill="var(--amber)"
                    opacity={on ? 0.28 : 0.1}
                    className="cursor-pointer"
                    onMouseEnter={() => setHover(id)}
                    onMouseLeave={() => setHover(undefined)}
                    onClick={() => setPicked(picked === id ? undefined : id)}
                  />
                )
              })}
              {rows.map((r, i) => {
                const y = 4 + i * ROW
                return (
                  <rect
                    key={r.p.id}
                    x={x(r.b)}
                    y={y + 6}
                    width={Math.max(4, x(endOf(r)) - x(r.b))}
                    height={ROW - 12}
                    rx={4}
                    fill={r.p.sex === 'F' ? 'var(--female)' : r.p.sex === 'M' ? 'var(--male)' : 'var(--unknown-sex)'}
                    opacity={r.estimatedEnd && r.d === undefined ? 0.35 : 0.9}
                    className="cursor-pointer hover:opacity-100"
                    onClick={() => navigate(`/person/${r.p.id}`)}
                  >
                    <title>{`${displayName(r.p)}: ${r.b}–${r.d ?? '?'}`}</title>
                  </rect>
                )
              })}
            </svg>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-male" /> Male</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-female" /> Female</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-male opacity-35" /> Death date unknown (shown as {UNKNOWN_SPAN} years)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-amber/30" /> Historical event (select for details)</span>
      </div>
    </>
  )
}
