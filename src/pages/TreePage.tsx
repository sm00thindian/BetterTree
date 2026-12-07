import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { hierarchy, tree as d3tree, type HierarchyPointNode } from 'd3-hierarchy'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom'
import { arc } from 'd3-shape'
import { Home, Locate, Minus, Plus, UserRound } from 'lucide-react'
import { useLoadedTree, useMediaUrl } from '../state/TreeContext'
import type { Person, TreeData } from '../lib/model'
import { birthDate, birthYear, childrenOf, fatherOf, lifespanLabel, motherOf, spousesOf } from '../lib/tree'
import { personCountry } from '../lib/stats'
import { Button, PageHeader, PersonChip, SERIES, Segmented, primaryImageKey, sexColor } from '../components/ui'

type Mode = 'hourglass' | 'fan'

interface Node {
  id: number
  children?: Node[]
}

const CARD_W = 188
const CARD_H = 64

function ancestorTree(t: TreeData, id: number, depth: number): Node {
  const node: Node = { id }
  if (depth > 0) {
    const kids = [fatherOf(t, id), motherOf(t, id)].filter(Boolean).map((p) => ancestorTree(t, p!.id, depth - 1))
    if (kids.length) node.children = kids
  }
  return node
}

function descendantTree(t: TreeData, id: number, depth: number, seen = new Set<number>()): Node {
  seen.add(id)
  const node: Node = { id }
  if (depth > 0) {
    const kids = childrenOf(t, id)
      .filter((c) => !seen.has(c.id))
      .sort((a, b) => (birthDate(t, a)?.sort ?? 0) - (birthDate(t, b)?.sort ?? 0))
      .map((c) => descendantTree(t, c.id, depth - 1, seen))
    if (kids.length) node.children = kids
  }
  return node
}

export function TreePage() {
  const { id } = useParams()
  const { tree, homeId, displayName } = useLoadedTree()
  const navigate = useNavigate()
  const focusId = id && tree.people[Number(id)] ? Number(id) : homeId!
  const [mode, setMode] = useState<Mode>('hourglass')
  const [up, setUp] = useState(3)
  const [down, setDown] = useState(2)
  const [fanGens, setFanGens] = useState(6)
  const [colorBy, setColorBy] = useState<'country' | 'century' | 'sex'>('country')
  const focus = tree.people[focusId]
  const setFocus = (pid: number) => navigate(`/tree/${pid}`)

  return (
    <>
      <PageHeader
        title="Family tree"
        subtitle={
          <>
            Centered on <span className="font-medium text-ink">{displayName(focus)}</span>. Click a person to re-center, or double-click to open their profile.
          </>
        }
        actions={
          <>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'hourglass', label: 'Hourglass' },
                { value: 'fan', label: 'Fan chart' },
              ]}
            />
            {homeId && focusId !== homeId && (
              <Button onClick={() => setFocus(homeId)} title="Back to home person">
                <Home size={15} /> Home
              </Button>
            )}
            <Button onClick={() => navigate(`/person/${focusId}`)}>
              <UserRound size={15} /> Profile
            </Button>
          </>
        }
      />
      <div className="card relative h-[calc(100vh-13rem)] min-h-[480px] overflow-hidden">
        <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/90 px-3 py-2 text-sm backdrop-blur">
          {mode === 'hourglass' ? (
            <>
              <Stepper label="Ancestors" value={up} min={1} max={8} onChange={setUp} />
              <Stepper label="Descendants" value={down} min={0} max={6} onChange={setDown} />
            </>
          ) : (
            <>
              <Stepper label="Generations" value={fanGens} min={2} max={9} onChange={setFanGens} />
              <label className="flex items-center gap-2 text-muted">
                Color
                <select value={colorBy} onChange={(e) => setColorBy(e.target.value as typeof colorBy)} className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-ink">
                  <option value="country">Country</option>
                  <option value="century">Birth century</option>
                  <option value="sex">Sex</option>
                </select>
              </label>
            </>
          )}
        </div>
        {mode === 'hourglass' ? (
          <Hourglass focusId={focusId} up={up} down={down} onFocus={setFocus} onOpen={(pid) => navigate(`/person/${pid}`)} />
        ) : (
          <FanChart focusId={focusId} gens={fanGens} colorBy={colorBy} onFocus={setFocus} onOpen={(pid) => navigate(`/person/${pid}`)} />
        )}
      </div>
    </>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted">{label}</span>
      <button className="rounded-md border border-line p-0.5 disabled:opacity-40" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>
        <Minus size={13} />
      </button>
      <span className="w-4 text-center font-medium tabular-nums">{value}</span>
      <button className="rounded-md border border-line p-0.5 disabled:opacity-40" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
        <Plus size={13} />
      </button>
    </div>
  )
}

type Box = { x0: number; y0: number; x1: number; y1: number }

function useZoom(deps: unknown[], bounds?: Box) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [transform, setTransform] = useState(zoomIdentity)
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null)
  const center = (scale = 0.85) => {
    const svg = svgRef.current
    if (!svg || !zoomRef.current) return
    const { width, height } = svg.getBoundingClientRect()
    if (bounds) {
      // Fit the whole drawing, leaving room for the floating controls
      const bw = bounds.x1 - bounds.x0 + 80
      const bh = bounds.y1 - bounds.y0 + 140
      const k = Math.max(0.15, Math.min(1, width / bw, height / bh))
      const cx = (bounds.x0 + bounds.x1) / 2
      const cy = (bounds.y0 + bounds.y1) / 2
      select(svg).call(zoomRef.current.transform, zoomIdentity.translate(width / 2 - cx * k, height / 2 + 20 - cy * k).scale(k))
      return
    }
    select(svg).call(zoomRef.current.transform, zoomIdentity.translate(width / 2, height / 2).scale(scale))
  }
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 2.5])
      .filter((e: Event) => !(e.type === 'dblclick'))
      .on('zoom', (e) => setTransform(e.transform))
    zoomRef.current = z
    select(svg).call(z)
    center()
    return () => {
      select(svg).on('.zoom', null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  const zoomBy = (k: number) => svgRef.current && zoomRef.current && select(svgRef.current).call(zoomRef.current.scaleBy, k)
  return { svgRef, transform, center, zoomBy }
}

function ZoomControls({ onIn, onOut, onCenter }: { onIn: () => void; onOut: () => void; onCenter: () => void }) {
  return (
    <div className="absolute bottom-4 right-4 z-10 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/90 backdrop-blur">
      {[
        { icon: Plus, fn: onIn, label: 'Zoom in' },
        { icon: Minus, fn: onOut, label: 'Zoom out' },
        { icon: Locate, fn: onCenter, label: 'Re-center' },
      ].map(({ icon: Icon, fn, label }) => (
        <button key={label} onClick={fn} className="p-2 text-muted hover:bg-surface-2 hover:text-ink" aria-label={label} title={label}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  )
}

function Hourglass({ focusId, up, down, onFocus, onOpen }: { focusId: number; up: number; down: number; onFocus: (id: number) => void; onOpen: (id: number) => void }) {
  const { tree } = useLoadedTree()
  // Horizontal hourglass: ancestors fan out to the left, descendants to the right.
  const layout = useMemo(() => {
    const row = CARD_H + 14
    const col = CARD_W + 64
    const sep = (a: HierarchyPointNode<Node>, b: HierarchyPointNode<Node>) => (a.parent === b.parent ? 1 : 1.15)
    const anc = d3tree<Node>().nodeSize([row, col]).separation(sep)(hierarchy(ancestorTree(tree, focusId, up)))
    const desc = d3tree<Node>().nodeSize([row, col]).separation(sep)(hierarchy(descendantTree(tree, focusId, down)))
    const spouses = spousesOf(tree, focusId)
      .map((s) => s.spouse)
      .filter((s): s is Person => !!s)
    const spouseY = (i: number) => (i % 2 === 0 ? 1 : -1) * (Math.floor(i / 2) + 1) * (CARD_H + 36)
    const ys = [...anc.descendants(), ...desc.descendants()].map((n) => n.x).concat(spouses.map((_, i) => spouseY(i)))
    const bounds: Box = {
      x0: -Math.max(...anc.descendants().map((n) => n.y)) - CARD_W / 2,
      x1: Math.max(0, ...desc.descendants().map((n) => n.y)) + CARD_W / 2,
      y0: Math.min(...ys) - CARD_H / 2,
      y1: Math.max(...ys) + CARD_H / 2,
    }
    return { anc, desc, spouses, spouseY, bounds }
  }, [tree, focusId, up, down])
  const { svgRef, transform, center, zoomBy } = useZoom([focusId, up, down], layout.bounds)

  // Elbow link between card edges; dir = -1 for ancestors (leftwards), 1 for descendants
  const link = (a: HierarchyPointNode<Node>, b: HierarchyPointNode<Node>, dir: number) => {
    const x0 = dir * a.y + (dir * CARD_W) / 2
    const x1 = dir * b.y - (dir * CARD_W) / 2
    const mid = (x0 + x1) / 2
    return `M${x0},${a.x} H${mid} V${b.x} H${x1}`
  }

  return (
    <>
      <svg ref={svgRef} className="h-full w-full cursor-grab touch-none active:cursor-grabbing">
        <g transform={transform.toString()}>
          <g fill="none" stroke="var(--border)" strokeWidth={2}>
            {layout.anc.links().map((l) => (
              <path key={`a${l.source.data.id}-${l.target.data.id}-${l.target.x}`} d={link(l.source, l.target, -1)} />
            ))}
            {layout.desc.links().map((l) => (
              <path key={`d${l.source.data.id}-${l.target.data.id}`} d={link(l.source, l.target, 1)} />
            ))}
          </g>
          {layout.spouses.map((s, i) => {
            const y = layout.spouseY(i)
            return (
              <g key={`s${s.id}`}>
                <line x1={0} x2={0} y1={(Math.sign(y) * CARD_H) / 2} y2={y - (Math.sign(y) * CARD_H) / 2} stroke="var(--accent)" strokeDasharray="4 4" strokeWidth={2} />
                <PersonCard person={s} x={0} y={y} spouse onClick={onFocus} onOpen={onOpen} />
              </g>
            )
          })}
          {layout.anc.descendants().map((n) => (
            <PersonCard key={`a${n.data.id}-${n.depth}-${n.x}`} person={tree.people[n.data.id]} x={-n.y} y={n.x} focus={n.depth === 0} onClick={onFocus} onOpen={onOpen} />
          ))}
          {layout.desc.descendants().slice(1).map((n) => (
            <PersonCard key={`d${n.data.id}`} person={tree.people[n.data.id]} x={n.y} y={n.x} onClick={onFocus} onOpen={onOpen} />
          ))}
        </g>
      </svg>
      <ZoomControls onIn={() => zoomBy(1.25)} onOut={() => zoomBy(0.8)} onCenter={() => center()} />
      <FocusPanel focusId={focusId} />
    </>
  )
}

function PersonCard({ person, x, y, focus, spouse, onClick, onOpen }: { person?: Person; x: number; y: number; focus?: boolean; spouse?: boolean; onClick: (id: number) => void; onOpen: (id: number) => void }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  const url = useMediaUrl(isHidden(person) ? undefined : primaryImageKey(tree.media, person))
  if (!person) return null
  const name = displayName(person)
  const short = name.length > 22 ? `${name.slice(0, 21)}…` : name
  const clipId = `clip-${person.id}-${Math.round(x)}-${Math.round(y)}`
  return (
    <g
      transform={`translate(${x - CARD_W / 2},${y - CARD_H / 2})`}
      className="cursor-pointer"
      onClick={() => onClick(person.id)}
      onDoubleClick={() => onOpen(person.id)}
    >
      <title>{`${name}${isHidden(person) ? '' : ` (${lifespanLabel(tree, person)})`}`}</title>
      <rect width={CARD_W} height={CARD_H} rx={14} fill={focus ? 'var(--accent-soft)' : 'var(--surface-2)'} stroke={focus ? 'var(--accent)' : spouse ? 'var(--accent)' : 'var(--border)'} strokeWidth={focus ? 2 : 1} strokeDasharray={spouse ? '4 3' : undefined} />
      <rect x={0} y={10} width={4} height={CARD_H - 20} rx={2} fill={sexColor(person)} />
      <clipPath id={clipId}>
        <circle cx={34} cy={CARD_H / 2} r={18} />
      </clipPath>
      <circle cx={34} cy={CARD_H / 2} r={19} fill="var(--surface-3)" stroke={sexColor(person)} strokeWidth={1.5} />
      {url ? (
        <image href={url} x={16} y={CARD_H / 2 - 18} width={36} height={36} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
      ) : (
        <text x={34} y={CARD_H / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--muted)">
          {isHidden(person) ? '•' : `${person.given[0] ?? ''}${person.surname[0] ?? ''}`}
        </text>
      )}
      <text x={60} y={27} fontSize={13} fontWeight={600} fill="var(--text)">
        {short}
      </text>
      <text x={60} y={45} fontSize={11.5} fill="var(--muted)">
        {isHidden(person) ? 'Living' : lifespanLabel(tree, person) || '—'}
      </text>
    </g>
  )
}

function FocusPanel({ focusId }: { focusId: number }) {
  const { tree } = useLoadedTree()
  const p = tree.people[focusId]
  const sibs = useMemo(() => {
    const fam = tree.families[p.parentFamilyIds[0]]
    return (fam?.childIds ?? []).filter((c) => c !== focusId).map((c) => tree.people[c])
  }, [tree, p, focusId])
  if (!sibs.length) return null
  return (
    <div className="scroll-thin absolute right-4 top-4 z-10 hidden max-h-[45%] w-60 overflow-y-auto rounded-xl border border-line bg-surface/90 p-2 backdrop-blur md:block">
      <div className="px-1.5 pb-1 text-xs font-medium uppercase tracking-wider text-muted">Siblings ({sibs.length})</div>
      {sibs.map((s) => (
        <PersonChip key={s.id} person={s} size={28} />
      ))}
    </div>
  )
}

const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']

function FanChart({ focusId, gens, colorBy, onFocus, onOpen }: { focusId: number; gens: number; colorBy: 'country' | 'century' | 'sex'; onFocus: (id: number) => void; onOpen: (id: number) => void }) {
  const { tree, displayName, isHidden, countryOf } = useLoadedTree()

  // Stable country → color assignment by frequency across the whole tree
  const countryColor = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of Object.values(tree.people)) {
      const c = personCountry(tree, p, (id) => countryOf(id))
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    const order = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
    const m = new Map<string, string>()
    order.forEach((c, i) => m.set(c, i < 7 ? SERIES[i] : SERIES[7]))
    return { map: m, legend: order.slice(0, 7).map((c, i) => ({ name: c, color: SERIES[i] })).concat(order.length > 7 ? [{ name: 'Other', color: SERIES[7] }] : []) }
  }, [tree, countryOf])

  const segments = useMemo(() => {
    const out: { id: number; gen: number; idx: number }[] = []
    const walk = (pid: number, gen: number, idx: number) => {
      if (gen > gens) return
      out.push({ id: pid, gen, idx })
      const f = fatherOf(tree, pid)
      const m = motherOf(tree, pid)
      if (f) walk(f.id, gen + 1, idx * 2)
      if (m) walk(m.id, gen + 1, idx * 2 + 1)
    }
    walk(focusId, 0, 0)
    return out
  }, [tree, focusId, gens])

  const inner = 70
  const ringW = (g: number) => (g <= 4 ? 78 : g <= 6 ? 64 : 46)
  const radius = (g: number) => {
    let r = inner
    for (let i = 1; i < g; i++) r += ringW(i)
    return r
  }
  const span = (Math.PI * 4) / 3
  const start = -span / 2
  const R = radius(gens + 1)
  const { svgRef, transform, center, zoomBy } = useZoom([focusId, gens], { x0: -R, x1: R, y0: -R + R / 3, y1: R / 2 + R / 3 })

  const fillFor = (p: Person) => {
    if (colorBy === 'sex') return sexColor(p)
    if (colorBy === 'century') {
      const y = birthYear(tree, p)
      if (y === undefined) return 'var(--surface-3)'
      const i = Math.max(0, Math.min(RAMP.length - 1, Math.floor((2000 - y) / 50)))
      return RAMP[RAMP.length - 1 - i]
    }
    const c = personCountry(tree, p, (id) => countryOf(id))
    return (c && countryColor.map.get(c)) || 'var(--surface-3)'
  }
  const centuryLegend = [
    { name: '1950+', color: RAMP[6] },
    { name: '1850–1949', color: RAMP[4] },
    { name: '1750–1849', color: RAMP[2] },
    { name: 'before 1750', color: RAMP[0] },
  ]
  const legend =
    colorBy === 'country'
      ? countryColor.legend
      : colorBy === 'century'
        ? centuryLegend
        : [
            { name: 'Male', color: 'var(--male)' },
            { name: 'Female', color: 'var(--female)' },
          ]

  const focus = tree.people[focusId]
  return (
    <>
      <svg ref={svgRef} className="h-full w-full cursor-grab touch-none active:cursor-grabbing">
        <g transform={`${transform.toString()} translate(0, ${radius(gens + 1) / 3})`}>
          {segments
            .filter((s) => s.gen > 0)
            .map((s) => {
              const p = tree.people[s.id]
              const n = 2 ** s.gen
              const a0 = start + (s.idx / n) * span
              const a1 = start + ((s.idx + 1) / n) * span
              const r0 = radius(s.gen)
              const r1 = r0 + ringW(s.gen)
              const d = arc()({ innerRadius: r0, outerRadius: r1, startAngle: a0, endAngle: a1, padAngle: 0.004 })!
              const mid = (a0 + a1) / 2
              const rm = (r0 + r1) / 2
              const deg = (mid * 180) / Math.PI
              const radial = s.gen >= 4
              const name = displayName(p)
              const room = radial ? ringW(s.gen) - 8 : ((a1 - a0) * rm) - 8
              const maxChars = Math.max(0, Math.floor(room / 6.2))
              const label = isHidden(p) ? 'Living' : name.length > maxChars ? (p.surname.length <= maxChars ? p.surname : name.slice(0, Math.max(0, maxChars - 1)) + '…') : name
              const fill = fillFor(p)
              return (
                <g key={`${s.gen}-${s.idx}`} className="cursor-pointer" onClick={() => onFocus(p.id)} onDoubleClick={() => onOpen(p.id)}>
                  <title>{`${name} (${lifespanLabel(tree, p)})`}</title>
                  <path d={d} fill={fill} stroke="var(--surface)" strokeWidth={2} className="transition-opacity hover:opacity-80" />
                  {maxChars >= 3 && (
                    <g transform={`rotate(${(mid * 180) / Math.PI - 90}) translate(${rm},0) rotate(${radial ? (deg < 0 ? 180 : 0) : 90})`}>
                      <text textAnchor="middle" dy="0.35em" fontSize={s.gen <= 3 ? 12 : 10.5} fontWeight={s.gen <= 2 ? 600 : 500} fill="#fff" style={{ paintOrder: 'stroke', stroke: 'rgb(0 0 0 / 0.35)', strokeWidth: 2.5 }}>
                        {label}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
          <circle r={inner - 6} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={2} />
          <text textAnchor="middle" dy="-0.2em" fontSize={13} fontWeight={600} fill="var(--text)">
            {displayName(focus).split(' ').slice(0, 2).join(' ')}
          </text>
          <text textAnchor="middle" dy="1.2em" fontSize={11} fill="var(--muted)">
            {isHidden(focus) ? '' : lifespanLabel(tree, focus)}
          </text>
        </g>
      </svg>
      <div className="absolute bottom-4 left-4 z-10 max-w-sm rounded-xl border border-line bg-surface/90 p-3 text-xs backdrop-blur">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {legend.map((l) => (
            <span key={l.name} className="flex items-center gap-1.5 text-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} />
              {l.name}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-2.5 w-2.5 rounded-sm bg-surface-3" />
            Unknown
          </span>
        </div>
      </div>
      <ZoomControls onIn={() => zoomBy(1.25)} onOut={() => zoomBy(0.8)} onCenter={() => center()} />
    </>
  )
}
