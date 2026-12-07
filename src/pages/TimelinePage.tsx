import { THIS_YEAR } from '../lib/now'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useLoadedTree } from '../state/TreeContext'
import { Card, PageHeader, Segmented, cx } from '../components/ui'
import { ancestorsOf, birthDate, deathDate, isLikelyLiving } from '../lib/tree'
import { CATEGORY_LABEL, HISTORY, type HistoryCategory } from '../data/history'

type Scope = 'ancestors' | 'everyone'

const ROW = 22
const LABEL_W = 220

export function TimelinePage() {
  const { tree, homeId, displayName, isHidden, countryOf } = useLoadedTree()
  const navigate = useNavigate()
  const [scope, setScope] = useState<Scope>('ancestors')
  const [cats, setCats] = useState<Set<HistoryCategory>>(new Set(['war', 'epidemic', 'migration']))
  const [hover, setHover] = useState<string>()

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

  if (!rows.length) return <Card title="Timeline">No dated people to show.</Card>
  const minY = Math.floor(Math.min(...rows.map((r) => r.b)) / 25) * 25
  const maxY = Math.ceil(THIS_YEAR / 25) * 25
  const W = Math.max(900, (maxY - minY) * 4)
  const x = (y: number) => LABEL_W + ((y - minY) / (maxY - minY)) * (W - LABEL_W - 20)
  const H = rows.length * ROW + 40
  const ticks: number[] = []
  for (let y = minY; y <= maxY; y += 25) ticks.push(y)
  const history = HISTORY.filter((h) => cats.has(h.category) && (h.regions.includes('World') || h.regions.some((r) => countries.has(r))) && h.year >= minY)

  return (
    <>
      <PageHeader
        title="Lifelines"
        subtitle="Overlapping lives across the generations, set against the events that shaped them"
        actions={
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: 'ancestors', label: 'Direct ancestors' },
              { value: 'everyone', label: 'Everyone' },
            ]}
          />
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(CATEGORY_LABEL) as HistoryCategory[]).map((c) => (
          <button
            key={c}
            onClick={() => setCats((prev) => {
              const n = new Set(prev)
              if (n.has(c)) n.delete(c)
              else n.add(c)
              return n
            })}
            className={cx('rounded-full border px-3 py-1 text-sm transition', cats.has(c) ? 'border-amber/60 bg-amber/15 text-amber' : 'border-line text-muted hover:text-ink')}
          >
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <div className="card scroll-thin overflow-auto">
        <svg width={W} height={H} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={24} y2={H} stroke="var(--grid)" />
              <text x={x(t)} y={16} textAnchor="middle" fontSize={11} fill="var(--muted)">
                {t}
              </text>
            </g>
          ))}
          {history.map((h) => {
            const x0 = x(h.year)
            const x1 = Math.max(x(h.endYear ?? h.year) , x0 + 3)
            const id = `${h.year}${h.title}`
            return (
              <g key={id} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(undefined)}>
                <rect x={x0} y={24} width={x1 - x0} height={H - 24} fill="var(--amber)" opacity={hover === id ? 0.22 : 0.09} />
                <title>{`${h.year}${h.endYear ? `–${h.endYear}` : ''}: ${h.title}. ${h.blurb}`}</title>
              </g>
            )
          })}
          {rows.map((r, i) => {
            const y = 30 + i * ROW
            const end = r.d ?? r.b + 60
            return (
              <g key={r.p.id} className="cursor-pointer" onClick={() => navigate(`/person/${r.p.id}`)}>
                <rect x={0} y={y - 3} width={W} height={ROW} fill="transparent" className="hover:fill-[var(--surface-2)]" />
                <text x={12} y={y + 11} fontSize={12} fill="var(--text)">
                  {displayName(r.p).length > 30 ? displayName(r.p).slice(0, 29) + '…' : displayName(r.p)}
                </text>
                <rect
                  x={x(r.b)}
                  y={y + 2}
                  width={Math.max(4, x(end) - x(r.b))}
                  height={ROW - 9}
                  rx={4}
                  fill={r.p.sex === 'F' ? 'var(--female)' : r.p.sex === 'M' ? 'var(--male)' : 'var(--unknown-sex)'}
                  opacity={r.estimatedEnd && r.d === undefined ? 0.35 : 0.9}
                />
                <title>{`${displayName(r.p)}: ${r.b}–${r.d ?? '?'}`}</title>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap gap-5 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-male" /> Male</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-female" /> Female</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-male opacity-35" /> Death date unknown (shown as 60 years)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded bg-amber/30" /> Historical event (hover for details)</span>
      </div>
    </>
  )
}
