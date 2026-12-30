import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CircleMarker, MapContainer, Polyline, Tooltip as LTooltip } from 'react-leaflet'
import { ExternalLink, Loader2, MapPinned, Pause, Play, Route, X } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { LocatingBar, LocatingCount } from '../components/LocatingStatus'
import { BaseTiles, FitBounds } from '../components/MapBits'
import { Badge, Button, Card, PageHeader, PersonChip, Segmented, cx, Select } from '../components/ui'
import { birthDate, fatherOf, motherOf } from '../lib/tree'
import { haversineKm, maxOf, mean, minOf } from '../lib/stats'
import { plural } from '../lib/text'
import { placeSummary, type WikiSummary } from '../lib/wiki'
import { locatablePlaces } from '../lib/geocode'
import { WebLinks } from '../components/WebLinks'
import { indigenousLand } from '../lib/heritage'
import type { TreeEvent } from '../lib/model'

type Mode = 'places' | 'migration' | 'center'
const EVENT_TYPES = ['All', 'Birth', 'Death', 'Marriage', 'Residence', 'Burial'] as const
// Three periods only: the first three palette slots are the ones validated for overlapping marks.
const PERIODS: [number, string, string][] = [
  [1800, 'var(--series-1)', 'before 1800'],
  [1900, 'var(--series-2)', '1800s'],
  [Infinity, 'var(--series-3)', '1900 and later'],
]
const centuryColor = (y: number) => PERIODS.find(([c]) => y < c)![1]

export function MapPage() {
  const { tree, coords, geo, startGeocoding, stopGeocoding, markGeoErrorSeen, isHidden, displayName } = useLoadedTree()
  const [mode, setMode] = useState<Mode>('places')
  const [type, setType] = useState<(typeof EVENT_TYPES)[number]>('All')
  const years = useMemo(() => {
    const ys = Object.values(tree.events).map((e) => e.date.year).filter((y): y is number => y !== undefined && y > 1000)
    return [Math.floor(minOf(ys) / 10) * 10, Math.ceil(maxOf(ys) / 10) * 10]
  }, [tree])
  const [until, setUntil] = useState(years[1])
  // The open place lives in the URL, so search results can link to it and Back returns to it
  const [params, setParams] = useSearchParams()
  const selectedParam = Number(params.get('place'))
  const selected = tree.places[selectedParam] ? selectedParam : undefined
  const setSelected = (id?: number) => setParams(id ? { place: String(id) } : {}, { replace: true })

  const places = locatablePlaces(tree)
  const located = places.filter((pl) => coords[pl.id]).length
  // Not looked up yet. Some may be on the map all the same, by the coordinates they were given in RootsMagic.
  const waiting = places.filter((pl) => geo.byPlace[pl.id] === undefined)
  const waitingOnMap = waiting.filter((pl) => coords[pl.id]).length

  const events = useMemo(
    () =>
      Object.values(tree.events).filter((e) => {
        if (!e.placeId || !coords[e.placeId]) return false
        if (type !== 'All' && e.type !== type) return false
        if (e.date.year !== undefined && e.date.year > until) return false
        const owner = e.ownerType === 'person' ? tree.people[e.ownerId] : undefined
        return !owner || !isHidden(owner)
      }),
    [tree, coords, type, until, isHidden],
  )

  const byPlace = useMemo(() => {
    const m = new Map<number, TreeEvent[]>()
    for (const e of events) m.set(e.placeId!, [...(m.get(e.placeId!) ?? []), e])
    return [...m.entries()].map(([placeId, evs]) => ({ placeId, evs, ll: coords[placeId]! })).sort((a, b) => b.evs.length - a.evs.length)
  }, [events, coords])

  // This page says why the lookup broke off, so the others need not go on about it
  useEffect(() => {
    if (geo.error) markGeoErrorSeen()
  }, [geo.error, markGeoErrorSeen])

  // Parent birthplace → child birthplace
  const migrations = useMemo(() => {
    const out: { from: [number, number]; to: [number, number]; year: number; childId: number; km: number }[] = []
    for (const child of Object.values(tree.people)) {
      const cb = tree.events[child.birthEventId ?? -1]
      const cy = birthDate(tree, child)?.year
      if (!cb?.placeId || !coords[cb.placeId] || cy === undefined || cy > until || isHidden(child)) continue
      for (const par of [fatherOf(tree, child.id), motherOf(tree, child.id)]) {
        const pb = par ? tree.events[par.birthEventId ?? -1] : undefined
        if (!pb?.placeId || !coords[pb.placeId] || pb.placeId === cb.placeId) continue
        const from = coords[pb.placeId]!
        const to = coords[cb.placeId]!
        const km = haversineKm(from, to)
        if (km > 15) out.push({ from, to, year: cy, childId: child.id, km })
      }
    }
    return out
  }, [tree, coords, until, isHidden])

  // Mean birthplace per generation-ish (by quarter century)
  const centers = useMemo(() => {
    const buckets = new Map<number, [number, number][]>()
    for (const p of Object.values(tree.people)) {
      const b = tree.events[p.birthEventId ?? -1]
      const y = birthDate(tree, p)?.year
      if (!b?.placeId || !coords[b.placeId] || y === undefined || y > until) continue
      const k = Math.floor(y / 25) * 25
      buckets.set(k, [...(buckets.get(k) ?? []), coords[b.placeId]!])
    }
    return [...buckets.entries()]
      .filter(([, pts]) => pts.length >= 2)
      .sort((a, b) => a[0] - b[0])
      .map(([period, pts]) => ({ period, n: pts.length, ll: [mean(pts.map((p) => p[0])), mean(pts.map((p) => p[1]))] as [number, number] }))
  }, [tree, coords, until])

  const [playing, setPlaying] = useState(false)
  const [first, last] = years
  // Goes on from where it was paused, and from the start once it has reached the end
  const togglePlay = () => {
    if (!playing && until >= last) setUntil(first)
    setPlaying(!playing)
  }
  useEffect(() => {
    if (!playing) return
    const step = setTimeout(() => {
      const next = Math.min(until + 10, last)
      setUntil(next)
      if (next >= last) setPlaying(false)
    }, 450)
    return () => clearTimeout(step)
  }, [playing, until, last])

  const fitPoints = mode === 'center' ? centers.map((c) => c.ll) : byPlace.map((p) => p.ll)
  const maxCount = byPlace[0]?.evs.length ?? 1

  return (
    <>
      <PageHeader
        title="Map"
        subtitle="Where your family lived, moved, and put down roots"
        actions={
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'places', label: 'Places' },
              { value: 'migration', label: 'Migration' },
              { value: 'center', label: 'Center of gravity' },
            ]}
          />
        }
      />

      {waiting.length > 0 && (
        <div className="card mb-4 flex flex-wrap items-center gap-4 p-4">
          <div className="rounded-xl bg-accent-soft p-2.5 text-accent-strong">
            <MapPinned size={20} />
          </div>
          <div className="min-w-[240px] flex-1">
            <div className="font-medium">
              {located} of {places.length} places located
            </div>
            <div className="text-sm text-muted">
              Places are located with OpenStreetMap’s free Nominatim service at 1 per second. Only place names are sent, and results are cached in this browser. You can use the other pages meanwhile, as long as this tab stays open and you don’t switch to another tree.
              {waitingOnMap > 0 && ' A place that came with coordinates stays where you put it: looking it up only adds its country and local history.'}
            </div>
            {geo.running && <LocatingBar className="mt-2" />}
            {geo.error && <div className="mt-1 text-sm text-rose">{geo.error}</div>}
          </div>
          {geo.running ? (
            <Button onClick={stopGeocoding}>
              <Loader2 size={15} className="animate-spin" /> Stop (<LocatingCount />)
            </Button>
          ) : (
            <Button variant="primary" onClick={startGeocoding}>
              <MapPinned size={15} /> {waitingOnMap === waiting.length ? 'Look up' : 'Locate'} {waiting.length} places
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-4 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* `isolate` keeps the map's layers and the panels laid over it (numbered in the hundreds) under the menu and dialogs */}
        <div className="card relative isolate h-[calc(100vh-16rem)] min-h-[460px] overflow-hidden">
          <MapContainer center={[45, -80]} zoom={4} className="h-full w-full" worldCopyJump>
            <BaseTiles />
            <FitBounds points={fitPoints} />
            {mode === 'places' &&
              byPlace.map(({ placeId, evs, ll }) => (
                <CircleMarker
                  key={placeId}
                  center={ll}
                  radius={5 + 13 * Math.sqrt(evs.length / maxCount)}
                  eventHandlers={{ click: () => setSelected(placeId) }}
                  pathOptions={{ color: 'var(--surface)', weight: 2, fillColor: selected === placeId ? 'var(--amber)' : 'var(--accent)', fillOpacity: 0.85 }}
                >
                  <LTooltip>
                    <strong>{tree.places[placeId].name}</strong>
                    <br />
                    {plural(evs.length, 'event')}
                  </LTooltip>
                </CircleMarker>
              ))}
            {mode === 'migration' &&
              migrations.map((m, i) => (
                <Polyline key={i} positions={curve(m.from, m.to)} pathOptions={{ color: centuryColor(m.year), weight: 2, opacity: 0.75 }}>
                  <LTooltip sticky>
                    {displayName(tree.people[m.childId])} born {m.year}, {Math.round(m.km).toLocaleString()} km from a parent’s birthplace
                  </LTooltip>
                </Polyline>
              ))}
            {mode === 'migration' &&
              migrations.map((m, i) => <CircleMarker key={`t${i}`} center={m.to} radius={4} pathOptions={{ color: 'var(--surface)', weight: 1, fillColor: centuryColor(m.year), fillOpacity: 1 }} />)}
            {mode === 'center' && (
              <>
                <Polyline positions={centers.map((c) => c.ll)} pathOptions={{ color: 'var(--accent)', weight: 3 }} />
                {centers.map((c, i) => (
                  <CircleMarker key={c.period} center={c.ll} radius={6 + Math.min(10, Math.sqrt(c.n))} pathOptions={{ color: 'var(--surface)', weight: 2, fillColor: i === centers.length - 1 ? 'var(--rose)' : 'var(--teal)', fillOpacity: 1 }}>
                    <LTooltip permanent={i === 0 || i === centers.length - 1} direction="right">
                      {c.period}–{c.period + 24}: {c.n} births
                    </LTooltip>
                  </CircleMarker>
                ))}
              </>
            )}
          </MapContainer>

          <div className="absolute bottom-4 left-4 right-4 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/90 px-3 py-2 text-sm backdrop-blur md:right-auto md:min-w-[460px]">
            <button onClick={togglePlay} className="tap inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent" aria-label={playing ? 'Pause' : 'Play through time'}>
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <span className="text-muted">Up to</span>
            <input
              type="range"
              min={first}
              max={last}
              step={10}
              value={until}
              onChange={(e) => {
                // Moving the slider by hand takes over from playing
                setPlaying(false)
                setUntil(Number(e.target.value))
              }}
              aria-label="Show events up to this year"
              className="min-w-28 flex-1 accent-[var(--accent)]"
            />
            <span className="w-12 font-display text-lg font-semibold tabular-nums">{until}</span>
            {mode === 'places' && (
              <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Event type" compact>
                {EVENT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            )}
          </div>
          {mode === 'migration' && (
            <div className="absolute right-4 top-4 z-[500] rounded-xl border border-line bg-surface/90 p-3 text-xs backdrop-blur">
              <div className="mb-1.5 font-medium">Child born in</div>
              {PERIODS.map(([, c, l]) => (
                <div key={l} className="flex items-center gap-2 text-muted">
                  <span className="h-0.5 w-4 rounded" style={{ background: c }} />
                  {l}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {selected ? (
            // Keyed by place, so one place's Wikipedia summary never shows under another
            <PlacePanel key={selected} placeId={selected} onClose={() => setSelected(undefined)} />
          ) : mode === 'migration' ? (
            <MigrationStats migrations={migrations} />
          ) : (
            <Card title="Most significant places" subtitle={`${byPlace.length} located places shown`}>
              <ul className="scroll-thin max-h-[60vh] space-y-1 overflow-y-auto">
                {byPlace.slice(0, 40).map(({ placeId, evs }) => (
                  <li key={placeId}>
                    <button onClick={() => setSelected(placeId)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2">
                      <span className="min-w-0 flex-1 truncate">{tree.places[placeId].name}</span>
                      <span className="tabular-nums text-muted">{evs.length}</span>
                    </button>
                  </li>
                ))}
                {!byPlace.length && <li className="text-sm text-muted">Locate places to see them here.</li>}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

/** Gentle arc between two points so overlapping migrations stay readable. */
function curve(a: [number, number], b: [number, number]): [number, number][] {
  const mid: [number, number] = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.15, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.15]
  const pts: [number, number][] = []
  for (let t = 0; t <= 1.0001; t += 0.1) {
    pts.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mid[0] + t ** 2 * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * mid[1] + t ** 2 * b[1]])
  }
  return pts
}

function MigrationStats({ migrations }: { migrations: { year: number; km: number; childId: number }[] }) {
  const { tree } = useLoadedTree()
  const byCentury = new Map<number, number[]>()
  for (const m of migrations) {
    const c = Math.floor(m.year / 100) * 100
    byCentury.set(c, [...(byCentury.get(c) ?? []), m.km])
  }
  // One line per person: a child born away from both parents has two journeys, often the same one twice
  const longest = [...migrations]
    .sort((a, b) => b.km - a.km)
    .filter((m, i, all) => all.findIndex((o) => o.childId === m.childId) === i)
    .slice(0, 6)
  return (
    <>
      <Card title="Distance from parents’ birthplaces" subtitle="Median distance by the child’s birth century">
        <ul className="space-y-2 text-sm">
          {[...byCentury.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([c, kms]) => {
              const sorted = [...kms].sort((a, b) => a - b)
              const med = sorted[Math.floor(sorted.length / 2)]
              return (
                <li key={c} className="flex items-center justify-between">
                  <span>{c}s</span>
                  <span className="text-muted">
                    <span className="font-medium tabular-nums text-ink">{Math.round(med).toLocaleString()} km</span> · {plural(kms.length, 'move')}
                  </span>
                </li>
              )
            })}
          {!migrations.length && <li className="text-muted">No moves found among located birthplaces.</li>}
        </ul>
      </Card>
      {longest.length > 0 && (
        <Card title="Longest journeys">
          {longest.map((m) => (
            <PersonChip key={m.childId} person={tree.people[m.childId]} sub={`${Math.round(m.km).toLocaleString()} km · born ${m.year}`} size={30} />
          ))}
        </Card>
      )}
    </>
  )
}

function PlacePanel({ placeId, onClose }: { placeId: number; onClose: () => void }) {
  const { tree, geo, isHidden } = useLoadedTree()
  const place = tree.places[placeId]
  const g = geo.byPlace[placeId]
  const [wiki, setWiki] = useState<WikiSummary | null | 'loading'>()
  const evs = Object.values(tree.events)
    .filter((e) => e.placeId === placeId)
    .sort((a, b) => (a.date.sort ?? 9999) - (b.date.sort ?? 9999))
  const ref = g?.wikipedia ?? place.parts[0]
  const land = indigenousLand(place.name)
  return (
    <Card
      title={place.name}
      subtitle={g ? `${g.label}${g.approximate ? ' (approximate)' : ''}` : undefined}
      actions={
        <button onClick={onClose} className="tap -m-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Close">
          <X size={16} />
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {g?.country && <Badge tone="teal">{g.country}</Badge>}
        {g?.state && <Badge>{g.state}</Badge>}
        <Badge tone="accent">{plural(evs.length, 'event')}</Badge>
        {land && <Badge tone="amber">Indigenous land</Badge>}
      </div>
      {land && <p className="mb-3 text-sm text-muted">{land}</p>}
      {!!place.urls?.length && (
        <div className="mb-3">
          <WebLinks links={place.urls} />
        </div>
      )}
      {wiki === undefined && (
        <Button
          onClick={async () => {
            setWiki('loading')
            setWiki(await placeSummary(ref))
          }}
        >
          About this place
        </Button>
      )}
      {wiki === 'loading' && <Loader2 size={18} className="animate-spin text-muted" />}
      {wiki && wiki !== 'loading' && (
        <div className="mb-3 rounded-xl bg-surface-2 p-3">
          {wiki.thumbnail && <img src={wiki.thumbnail} alt="" className="mb-2 h-28 w-full rounded-lg object-cover" />}
          <p className="line-clamp-6 text-sm leading-relaxed">{wiki.extract}</p>
          <a href={wiki.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-accent-strong hover:underline">
            Wikipedia <ExternalLink size={11} />
          </a>
        </div>
      )}
      {wiki === null && <p className="mb-3 text-sm text-muted">No Wikipedia article found.</p>}
      <div className="scroll-thin mt-3 max-h-[45vh] space-y-0.5 overflow-y-auto">
        {evs.map((e) => {
          const pid = e.ownerType === 'person' ? e.ownerId : tree.families[e.ownerId]?.fatherId ?? tree.families[e.ownerId]?.motherId
          const p = pid ? tree.people[pid] : undefined
          if (!p || isHidden(p)) return null
          return <PersonChip key={e.id} person={p} sub={`${e.type}${e.date.display ? ` · ${e.date.display}` : ''}`} size={28} />
        })}
      </div>
      <div className={cx('mt-3 flex items-center gap-1 text-[11px] text-faint')}>
        <Route size={11} /> Place data © OpenStreetMap contributors
      </div>
    </Card>
  )
}
