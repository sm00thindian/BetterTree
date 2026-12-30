import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { hierarchy, tree as d3tree, type HierarchyPointNode } from 'd3-hierarchy'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior } from 'd3-zoom'
import { arc } from 'd3-shape'
import { Home, Locate, Maximize2, Minus, Plus, UserRound, X } from 'lucide-react'
import { useLoadedTree, useMediaUrl } from '../state/TreeContext'
import type { Person, TreeData } from '../lib/model'
import { birthDate, birthYear, fatherOf, lifespanLabel, lineChildrenOf, motherOf, relationship, siblingsOf, spousesOf } from '../lib/tree'
import { personCountry, placedCountry, type PlacedCountry } from '../lib/stats'
import { hatch } from '../components/HeritageBar'
import { ellipsize, wrapLabel } from '../lib/text'
import { Avatar, Button, PageHeader, PersonChip, SERIES, Segmented, primaryImageKey, sexColor, Select } from '../components/ui'

type Mode = 'hourglass' | 'fan'

interface Node {
  id: number
  children?: Node[]
}

const CARD_W = 196
const CARD_H = 64
/** Space between generations. Less on a phone, where it leaves the edge of the grandparents' cards in view */
const GEN_GAP = 64
const GEN_GAP_NARROW = 16
/** Space for text on a card: right of the avatar, with a little padding */
const CARD_TEXT_X = 60
const CARD_TEXT_W = CARD_W - CARD_TEXT_X - 10
const NAME_FONT = '600 13px "Geist Variable", ui-sans-serif, system-ui, sans-serif'

// Names are measured, not counted: "ROSS" is far wider than "illi" at the same length.
let measureCtx: CanvasRenderingContext2D | null | undefined
const widthCache = new Map<string, number>()
function nameWidth(text: string) {
  let w = widthCache.get(text)
  if (w === undefined) {
    if (measureCtx === undefined) {
      measureCtx = document.createElement('canvas').getContext('2d')
      if (measureCtx) measureCtx.font = NAME_FONT
    }
    // Without a canvas (or before it reports metrics) assume a wide average glyph
    w = measureCtx ? measureCtx.measureText(text).width * 1.03 : text.length * 8
    widthCache.set(text, w)
  }
  return w
}
/** Widths measured before the web font arrives are for the fallback font; measure again once it has. */
function useFontsReady() {
  const [ready, setReady] = useState(() => typeof document === 'undefined' || document.fonts.status === 'loaded')
  useEffect(() => {
    if (ready) return
    let alive = true
    void document.fonts.ready.then(() => {
      if (!alive) return
      widthCache.clear()
      setReady(true)
    })
    return () => {
      alive = false
    }
  }, [ready])
  return ready
}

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
    const kids = lineChildrenOf(t, id)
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
  // Phones start with fewer generations so cards stay readable; more are one tap away
  const [narrow] = useState(isNarrow)
  const [up, setUp] = useState(narrow ? 2 : 3)
  const [down, setDown] = useState(narrow ? 1 : 2)
  const [fanGens, setFanGens] = useState(narrow ? 4 : 6)
  // Selecting a person offers the two things you can do with them; nothing happens on the first tap alone
  const [selected, setSelected] = useState<{ id: number; focusId: number }>()
  const selectedId = selected?.focusId === focusId ? selected.id : undefined
  const select = (pid?: number) => setSelected(pid === undefined ? undefined : { id: pid, focusId })
  const [colorBy, setColorBy] = useState<'country' | 'century' | 'sex'>('country')
  const focus = tree.people[focusId]
  const setFocus = (pid: number) => navigate(`/tree/${pid}`)
  const sheet = (note?: string) =>
    selectedId !== undefined &&
    tree.people[selectedId] && (
      <SelectionSheet
        person={tree.people[selectedId]}
        note={note}
        isFocus={selectedId === focusId}
        onCenter={() => setFocus(selectedId)}
        onOpen={() => navigate(`/person/${selectedId}`)}
        onClose={() => select(undefined)}
      />
    )

  return (
    <>
      <PageHeader
        title="Family tree"
        subtitle={
          <>
            Centered on <span className="font-medium text-ink">{displayName(focus)}</span>. Select a person to re-center the tree or open their profile.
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
      <div className="card relative h-[calc(100dvh-18rem)] min-h-[420px] overflow-hidden md:h-[calc(100vh-13rem)] md:min-h-[480px]">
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
                <Select value={colorBy} onChange={(e) => setColorBy(e.target.value as typeof colorBy)} compact>
                  <option value="country">Country</option>
                  <option value="century">Birth century</option>
                  <option value="sex">Sex</option>
                </Select>
              </label>
            </>
          )}
        </div>
        {mode === 'hourglass' ? (
          <>
            <Hourglass focusId={focusId} up={up} down={down} selectedId={selectedId} onSelect={select} />
            {sheet()}
          </>
        ) : (
          <FanChart focusId={focusId} gens={fanGens} colorBy={colorBy} selectedId={selectedId} sheet={sheet} onSelect={select} />
        )}
      </div>
    </>
  )
}

const isNarrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 639px)').matches

/**
 * Why a person whose own facts name no country is drawn in one, for the chart and the selection sheet. A
 * hidden living child is not named, and neither is where or when they were born.
 */
function fromChildNote(t: TreeData, placed: PlacedCountry | undefined, displayName: (p: Person) => string, isHidden: (p: Person) => boolean): string | undefined {
  const from = placed?.fromChild
  if (!from) return undefined
  const born = [t.places[from.placeId]?.name, from.year].filter(Boolean).join(', ')
  const how = isHidden(from.child) ? 'a child was born' : `their child ${displayName(from.child)} was born (${born})`
  return `Their own facts name no country. Drawn as ${placed.country}, where ${how}.`
}

/** Keeps an element's height in a CSS variable on its parent, for what is placed around it */
function useHeightVar(name: `--${string}`) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.parentElement
    if (!el || !parent) return
    const measure = () => parent.style.setProperty(name, `${el.offsetHeight}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
      parent.style.removeProperty(name)
    }
  }, [name])
  return ref
}

/** What you can do with the selected person. A bottom sheet on phones, a floating bar on larger screens. */
function SelectionSheet({ person, note, isFocus, onCenter, onOpen, onClose }: { person: Person; note?: string; isFocus: boolean; onCenter: () => void; onOpen: () => void; onClose: () => void }) {
  const { tree, homeId, displayName, isHidden } = useLoadedTree()
  const hidden = isHidden(person)
  const rel = homeId && !hidden ? relationship(tree, homeId, person.id) : undefined
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // The zoom buttons stand clear of the sheet on a phone, and how tall it is depends on the note
  const ref = useHeightVar('--sheet-h')
  return (
    <div
      ref={ref}
      role="group"
      aria-label={`Selected: ${displayName(person)}`}
      className="fixed inset-x-3 bottom-3 z-30 rounded-2xl border border-line bg-surface p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:left-1/2 sm:z-20 sm:w-[26rem] sm:-translate-x-1/2"
    >
      <div className="flex items-center gap-3">
        <Avatar person={person} size={44} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{displayName(person)}</div>
          <div className="truncate text-sm text-muted">{hidden ? 'Hidden while living people are hidden' : [lifespanLabel(tree, person), rel].filter(Boolean).join(' · ')}</div>
        </div>
        <button onClick={onClose} className="tap inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Close selection">
          <X size={16} />
        </button>
      </div>
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
      <div className="mt-3 flex gap-2">
        {!isFocus && (
          <Button onClick={onCenter} grow>
            <Locate size={15} /> Center here
          </Button>
        )}
        <Button variant="primary" onClick={onOpen} grow>
          <UserRound size={15} /> Open profile
        </Button>
      </div>
    </div>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted">{label}</span>
      <button className="tap inline-flex size-7 items-center justify-center rounded-md border border-line disabled:opacity-40" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label.toLowerCase()}`}>
        <Minus size={14} />
      </button>
      <span className="w-4 text-center font-medium tabular-nums">{value}</span>
      <button className="tap inline-flex size-7 items-center justify-center rounded-md border border-line disabled:opacity-40" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label.toLowerCase()}`}>
        <Plus size={14} />
      </button>
    </div>
  )
}

type Box = { x0: number; y0: number; x1: number; y1: number }

const MIN_ZOOM = 0.15
/** Smallest scale at which names can still be read: larger on phones, where the canvas is narrow. */
const readableScale = (width: number) => (width < 640 ? 0.8 : 0.55)

/**
 * Pan/zoom for a drawing with known `bounds`. `center()` fits the drawing when it
 * stays readable; otherwise it keeps a readable scale and centers on `anchor`
 * (the focus person), leaving the rest to panning. `anchor` is given half the
 * view's width in the drawing's units. `center(true)` always fits everything.
 */
function useZoom(deps: unknown[], bounds: Box, anchor: (halfWidth: number) => [number, number]) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [transform, setTransform] = useState(zoomIdentity)
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null)
  const center = (fitAll = false) => {
    const svg = svgRef.current
    if (!svg || !zoomRef.current) return
    const { width, height } = svg.getBoundingClientRect()
    // Leave room for the floating controls
    const bw = bounds.x1 - bounds.x0 + 80
    const bh = bounds.y1 - bounds.y0 + 140
    const fit = Math.min(1, width / bw, height / bh)
    const floor = fitAll ? MIN_ZOOM : readableScale(width)
    const k = Math.max(floor, fit)
    const [cx, cy] = fit >= floor ? [(bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2] : anchor(width / 2 / k)
    select(svg).call(zoomRef.current.transform, zoomIdentity.translate(width / 2 - cx * k, height / 2 + 20 - cy * k).scale(k))
  }
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([MIN_ZOOM, 2.5])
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
  /** Shift the view by a number of screen pixels */
  const panBy = (dx: number, dy: number) => {
    const svg = svgRef.current
    if (!svg || !zoomRef.current) return
    const k = zoomTransform(svg).k
    select(svg).call(zoomRef.current.translateBy, dx / k, dy / k)
  }
  return { svgRef, transform, center, zoomBy, panBy }
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const CHART_HELP = 'Use the arrow keys to move between people and Enter to select one.'

/**
 * Arrow keys move focus to the nearest person in that direction, as drawn on
 * screen, and pan the canvas when that person is out of view. Only one person
 * is a Tab stop, so Tab passes through the chart instead of visiting everyone.
 */
function moveFocus(e: React.KeyboardEvent<SVGSVGElement>, panBy: (dx: number, dy: number) => void) {
  const dir = ARROWS[e.key]
  const from = (e.target as Element).closest('.tree-node')
  if (!dir || !from) return
  e.preventDefault()
  const middle = (el: Element) => {
    const r = el.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  }
  const [fx, fy] = middle(from)
  let best: SVGGElement | undefined
  let bestScore = Infinity
  for (const el of e.currentTarget.querySelectorAll<SVGGElement>('.tree-node')) {
    if (el === from) continue
    const [x, y] = middle(el)
    const along = (x - fx) * dir[0] + (y - fy) * dir[1]
    if (along <= 1) continue
    // Prefer people straight ahead over closer ones off to the side
    const score = along + 3 * (Math.abs((x - fx) * dir[1]) + Math.abs((y - fy) * dir[0]))
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  }
  if (!best) return
  best.focus({ preventScroll: true })
  const view = e.currentTarget.getBoundingClientRect()
  const r = best.getBoundingClientRect()
  const pad = 24
  const dx = r.left < view.left + pad ? view.left + pad - r.left : r.right > view.right - pad ? view.right - pad - r.right : 0
  const dy = r.top < view.top + pad ? view.top + pad - r.top : r.bottom > view.bottom - pad ? view.bottom - pad - r.bottom : 0
  if (dx || dy) panBy(dx, dy)
}

/**
 * On a phone the selection sheet lies over the foot of the chart, so the buttons move up by its height (`--sheet-h`),
 * less that of a legend under the chart (`--legend-h`), which has raised them already.
 */
function ZoomControls({ onIn, onOut, onCenter, onFit }: { onIn: () => void; onOut: () => void; onCenter: () => void; onFit: () => void }) {
  return (
    <div className="absolute right-4 z-10 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/90 backdrop-blur bottom-[calc(max(var(--sheet-h,0px)-var(--legend-h,0px),0px)+1rem)] sm:bottom-4">
      {[
        { icon: Plus, fn: onIn, label: 'Zoom in' },
        { icon: Minus, fn: onOut, label: 'Zoom out' },
        { icon: Locate, fn: onCenter, label: 'Re-center' },
        { icon: Maximize2, fn: onFit, label: 'Fit whole tree' },
      ].map(({ icon: Icon, fn, label }) => (
        <button key={label} onClick={fn} className="tap inline-flex size-8 items-center justify-center text-muted hover:bg-surface-2 hover:text-ink" aria-label={label} title={label}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  )
}

function Hourglass({ focusId, up, down, selectedId, onSelect }: { focusId: number; up: number; down: number; selectedId?: number; onSelect: (id?: number) => void }) {
  const { tree } = useLoadedTree()
  const [narrow] = useState(isNarrow)
  const col = CARD_W + (narrow ? GEN_GAP_NARROW : GEN_GAP)
  // Horizontal hourglass: ancestors fan out to the left, descendants to the right.
  const layout = useMemo(() => {
    const row = CARD_H + 14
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
  }, [tree, focusId, up, down, col])
  // When the tree can't fit readably, show the focus person with their parents' column beside them. On a phone
  // they go to the right edge, which leaves room at the left for the grandparents' cards to show there are more,
  // but never further than the ancestors reach, which would leave that room empty and the children out of view.
  const anchor = (halfWidth: number): [number, number] => {
    if (!layout.anc.children) return [0, 0]
    const between = -col / 2
    const atRightEdge = CARD_W / 2 + 10 - halfWidth
    const atFirstAncestors = layout.bounds.x0 - 10 + halfWidth
    return [narrow ? Math.min(between, Math.max(atRightEdge, atFirstAncestors)) : between, 0]
  }
  const { svgRef, transform, center, zoomBy, panBy } = useZoom([focusId, up, down], layout.bounds, anchor)
  useFontsReady()

  // Elbow link between card edges; dir = -1 for ancestors (leftwards), 1 for descendants
  const link = (a: HierarchyPointNode<Node>, b: HierarchyPointNode<Node>, dir: number) => {
    const x0 = dir * a.y + (dir * CARD_W) / 2
    const x1 = dir * b.y - (dir * CARD_W) / 2
    const mid = (x0 + x1) / 2
    return `M${x0},${a.x} H${mid} V${b.x} H${x1}`
  }

  return (
    <>
      <svg ref={svgRef} role="group" aria-label={`Family tree. ${CHART_HELP}`} onKeyDown={(e) => moveFocus(e, panBy)} className="h-full w-full cursor-grab touch-none active:cursor-grabbing" onClick={(e) => e.target === e.currentTarget && onSelect(undefined)}>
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
                <PersonCard person={s} x={0} y={y} spouse selected={s.id === selectedId} onSelect={onSelect} />
              </g>
            )
          })}
          {layout.anc.descendants().map((n) => (
            <PersonCard key={`a${n.data.id}-${n.depth}-${n.x}`} person={tree.people[n.data.id]} x={-n.y} y={n.x} focus={n.depth === 0} selected={n.data.id === selectedId} onSelect={onSelect} />
          ))}
          {layout.desc.descendants().slice(1).map((n) => (
            <PersonCard key={`d${n.data.id}`} person={tree.people[n.data.id]} x={n.y} y={n.x} selected={n.data.id === selectedId} onSelect={onSelect} />
          ))}
        </g>
      </svg>
      <ZoomControls onIn={() => zoomBy(1.25)} onOut={() => zoomBy(0.8)} onCenter={() => center()} onFit={() => center(true)} />
      <FocusPanel focusId={focusId} />
    </>
  )
}

function PersonCard({ person, x, y, focus, spouse, selected, onSelect }: { person?: Person; x: number; y: number; focus?: boolean; spouse?: boolean; selected?: boolean; onSelect: (id: number) => void }) {
  const { tree, displayName, isHidden, isMediaHidden } = useLoadedTree()
  const url = useMediaUrl(isHidden(person) ? undefined : primaryImageKey(tree.media, person, isMediaHidden))
  if (!person) return null
  const name = displayName(person)
  // One line when it fits, otherwise two; the second is cut with an ellipsis rather than spilling out
  const lines = wrapLabel(name, CARD_TEXT_W, nameWidth, 2)
  const two = lines.length > 1
  const clipId = `clip-${person.id}-${Math.round(x)}-${Math.round(y)}`
  return (
    <g
      transform={`translate(${x - CARD_W / 2},${y - CARD_H / 2})`}
      className="tree-node cursor-pointer"
      role="button"
      tabIndex={focus ? 0 : -1}
      aria-pressed={!!selected}
      aria-label={`${name}${isHidden(person) ? '' : `, ${lifespanLabel(tree, person)}`}${focus ? ', center of the tree' : spouse ? ', spouse' : ''}`}
      onClick={() => onSelect(person.id)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        onSelect(person.id)
      }}
    >
      <rect
        width={CARD_W}
        height={CARD_H}
        rx={14}
        fill={focus || selected ? 'var(--accent-soft)' : 'var(--surface-2)'}
        stroke={selected ? 'var(--accent-strong)' : focus || spouse ? 'var(--accent)' : 'var(--border)'}
        strokeWidth={selected ? 3 : focus ? 2 : 1}
        strokeDasharray={spouse && !selected ? '4 3' : undefined}
      />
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
      <title>{name}</title>
      <text x={CARD_TEXT_X} y={two ? 20 : 27} fontSize={13} fontWeight={600} fill="var(--text)">
        {lines.map((line, i) => (
          <tspan key={i} x={CARD_TEXT_X} dy={i ? 15 : 0}>
            {line}
          </tspan>
        ))}
      </text>
      <text x={CARD_TEXT_X} y={two ? 52 : 45} fontSize={11.5} fill="var(--muted)">
        {isHidden(person) ? 'Living' : lifespanLabel(tree, person) || '—'}
      </text>
    </g>
  )
}

function FocusPanel({ focusId }: { focusId: number }) {
  const { tree } = useLoadedTree()
  // Every family the person is a child in, as on their own page: the first one listed may be a step-parent's
  const sibs = useMemo(() => siblingsOf(tree, focusId), [tree, focusId])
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

function FanChart({ focusId, gens, colorBy, selectedId, sheet, onSelect }: { focusId: number; gens: number; colorBy: 'country' | 'century' | 'sex'; selectedId?: number; sheet: (note?: string) => React.ReactNode; onSelect: (id?: number) => void }) {
  const { tree, displayName, isHidden, countryOf } = useLoadedTree()
  const hatchId = `hatch${useId().replace(/\W/g, '')}`

  // Stable country → color assignment by frequency across the whole tree
  const countryColor = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of Object.values(tree.people)) {
      const c = personCountry(tree, p, countryOf)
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
  // The country of each person in the rings: their own, or hatched, the one a child's birth puts them in.
  // The person in the middle is not drawn by country.
  const placed = useMemo(() => new Map(segments.filter((s) => s.gen > 0).map((s) => [s.id, placedCountry(tree, tree.people[s.id], countryOf)])), [tree, segments, countryOf])
  // One hatch pattern for each colour drawn that way
  const hatched = useMemo(() => {
    const colors = new Set<string>()
    for (const c of placed.values()) if (c?.fromChild && countryColor.map.has(c.country)) colors.add(countryColor.map.get(c.country)!)
    return [...colors]
  }, [placed, countryColor])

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
  // When the fan can't fit at a readable size, start on the center person with the inner rings above
  const { svgRef, transform, center, zoomBy, panBy } = useZoom([focusId, gens], { x0: -R, x1: R, y0: -R + R / 3, y1: R / 2 + R / 3 }, () => [0, R / 3 - 90])

  // Only someone in the rings is in `placed`, so nobody else is given a reason
  const whyStriped = (pid?: number) =>
    pid !== undefined && colorBy === 'country' && !isHidden(tree.people[pid]) ? fromChildNote(tree, placed.get(pid), displayName, isHidden) : undefined
  const fillFor = (p: Person) => {
    if (colorBy === 'sex') return sexColor(p)
    if (colorBy === 'century') {
      const y = birthYear(tree, p)
      if (y === undefined) return 'var(--surface-3)'
      const i = Math.max(0, Math.min(RAMP.length - 1, Math.floor((2000 - y) / 50)))
      return RAMP[RAMP.length - 1 - i]
    }
    const c = placed.get(p.id)
    const color = c && countryColor.map.get(c.country)
    if (!color) return 'var(--surface-3)'
    return c.fromChild ? `url(#${hatchId}-${hatched.indexOf(color)})` : color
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
  const legendRef = useHeightVar('--legend-h')
  useFontsReady()
  // The center circle is narrower near its top and bottom, so its lines get less than the full diameter
  const centerLines = wrapLabel(displayName(focus), (inner - 6) * 2 - 26, nameWidth, 2)
  return (
    <>
      <div className="flex h-full flex-col">
        <div className="relative min-h-0 flex-1">
          <svg ref={svgRef} role="group" aria-label={`Fan chart. ${CHART_HELP}`} onKeyDown={(e) => moveFocus(e, panBy)} className="h-full w-full cursor-grab touch-none active:cursor-grabbing" onClick={(e) => e.target === e.currentTarget && onSelect(undefined)}>
            {colorBy === 'country' && (
              <defs>
                {hatched.map((color, i) => (
                  <pattern key={color} id={`${hatchId}-${i}`} patternUnits="userSpaceOnUse" width={8} height={8} patternTransform="rotate(45)">
                    <rect width={8} height={8} fill="var(--surface)" />
                    <rect width={8} height={8} fill={color} opacity={0.4} />
                    <rect width={4} height={8} fill={color} />
                  </pattern>
                ))}
              </defs>
            )}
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
                  const room = radial ? ringW(s.gen) - 10 : (a1 - a0) * rm - 10
                  const fontSize = s.gen <= 3 ? 12 : 10.5
                  // Measured at the card font size and scaled: full name, else surname, else a cut name
                  const width = (t: string) => (nameWidth(t) * fontSize) / 13
                  const label = isHidden(p) ? 'Living' : width(name) <= room ? name : p.surname && width(p.surname) <= room ? p.surname : ellipsize(name, room, width)
                  const fill = fillFor(p)
                  const why = whyStriped(p.id)
                  return (
                    <g
                      key={`${s.gen}-${s.idx}`}
                      className="tree-node cursor-pointer"
                      role="button"
                      tabIndex={-1}
                      aria-pressed={p.id === selectedId}
                      aria-label={`${name}${isHidden(p) ? '' : `, ${lifespanLabel(tree, p)}`}, generation ${s.gen}${why ? `. ${why}` : ''}`}
                      onClick={() => onSelect(p.id)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        onSelect(p.id)
                      }}
                    >
                      {why && <title>{why}</title>}
                      <path d={d} fill={fill} stroke={p.id === selectedId ? 'var(--text)' : 'var(--surface)'} strokeWidth={p.id === selectedId ? 3 : 2} className="transition-opacity hover:opacity-80" />
                      {room >= 22 && label !== '…' && (
                        <g transform={`rotate(${(mid * 180) / Math.PI - 90}) translate(${rm},0) rotate(${radial ? (deg < 0 ? 180 : 0) : 90})`}>
                          <text textAnchor="middle" dy="0.35em" fontSize={fontSize} fontWeight={s.gen <= 2 ? 600 : 500} fill="#fff" style={{ paintOrder: 'stroke', stroke: 'rgb(0 0 0 / 0.35)', strokeWidth: 2.5 }}>
                            {label}
                          </text>
                        </g>
                      )}
                    </g>
                  )
                })}
              <g
                className="tree-node cursor-pointer"
                role="button"
                tabIndex={0}
                aria-pressed={focusId === selectedId}
                aria-label={`${displayName(focus)}, center of the chart`}
                onClick={() => onSelect(focusId)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  onSelect(focusId)
                }}
              >
                <circle r={inner - 6} fill="var(--accent-soft)" stroke={focusId === selectedId ? 'var(--accent-strong)' : 'var(--accent)'} strokeWidth={focusId === selectedId ? 3 : 2} />
                <title>{displayName(focus)}</title>
                <text textAnchor="middle" y={centerLines.length > 1 ? -12 : -3} fontSize={13} fontWeight={600} fill="var(--text)">
                  {centerLines.map((line, i) => (
                    <tspan key={i} x={0} dy={i ? 15 : 0}>
                      {line}
                    </tspan>
                  ))}
                </text>
                <text textAnchor="middle" y={centerLines.length > 1 ? 22 : 15} fontSize={11} fill="var(--muted)">
                  {isHidden(focus) ? '' : lifespanLabel(tree, focus)}
                </text>
              </g>
            </g>
          </svg>
          <ZoomControls onIn={() => zoomBy(1.25)} onOut={() => zoomBy(0.8)} onCenter={() => center()} onFit={() => center(true)} />
        </div>
        {/* Under the chart, not over it, where it would cover the outer rings */}
        <div ref={legendRef} className="border-t border-line px-4 py-2.5 text-xs">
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
          {colorBy === 'country' && hatched.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 text-muted">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: hatch('var(--muted)') }} />
              Striped: no country from their own facts, so drawn where a child was born
            </div>
          )}
        </div>
      </div>
      {sheet(whyStriped(selectedId))}
    </>
  )
}
