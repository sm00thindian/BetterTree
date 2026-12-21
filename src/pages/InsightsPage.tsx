import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { Link } from 'react-router'
import { Medal } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { Card, ChartTooltip, PageHeader, PersonChip, SERIES, Segmented, Stat, cx, Select } from '../components/ui'
import { HeritageBar } from '../components/HeritageBar'
import {
  century,
  countBy,
  detailFacts,
  heritageBreakdown,
  linearRegression,
  maxOf,
  mean,
  median,
  minOf,
  namingPatterns,
  originsByGeneration,
  pearson,
  personCountry,
  personFeatures,
  type PersonFeatures,
} from '../lib/stats'
import { ageAtDeath, birthDate, childrenOf, deathDate, deathOf } from '../lib/tree'
import type { Person } from '../lib/model'

type Tab = 'social' | 'culture' | 'geography' | 'correlations'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const period = (y: number) => Math.floor(y / 50) * 50

export function InsightsPage() {
  const [tab, setTab] = useState<Tab>('social')
  return (
    <>
      <PageHeader
        title="Insights"
        subtitle="Patterns across generations, drawn from your own records"
        actions={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'social', label: 'Social' },
              { value: 'culture', label: 'Culture' },
              { value: 'geography', label: 'Geography' },
              { value: 'correlations', label: 'Correlations' },
            ]}
          />
        }
      />
      {tab === 'social' && <Social />}
      {tab === 'culture' && <Culture />}
      {tab === 'geography' && <Geography />}
      {tab === 'correlations' && <Correlations />}
    </>
  )
}

function Social() {
  const { tree, isHidden, displayName } = useLoadedTree()
  const d = useMemo(() => {
    const people = Object.values(tree.people)
    const lifeBy = new Map<number, number[]>()
    const infant = new Map<number, { died: number; n: number }>()
    for (const p of people) {
      const by = birthDate(tree, p)?.year
      if (by === undefined) continue
      const age = ageAtDeath(tree, p)
      if (age !== undefined) {
        const k = period(by)
        lifeBy.set(k, [...(lifeBy.get(k) ?? []), age])
        const c = century(by)
        const v = infant.get(c) ?? { died: 0, n: 0 }
        v.n++
        if (age < 5) v.died++
        infant.set(c, v)
      }
    }
    const lifespan = [...lifeBy.entries()]
      .filter(([, a]) => a.length >= 3)
      .sort((a, b) => a[0] - b[0])
      .map(([k, a]) => ({ period: `${k}`, median: Math.round(median(a)), n: a.length }))
    const childMortality = [...infant.entries()]
      .filter(([, v]) => v.n >= 5)
      .sort((a, b) => a[0] - b[0])
      .map(([c, v]) => ({ century: `${c}s`, pct: Math.round((v.died / v.n) * 100), n: v.n }))

    // Family size & parental ages by parent's birth period
    const famBy = new Map<number, number[]>()
    const motherAge = new Map<number, number[]>()
    const fatherAge = new Map<number, number[]>()
    const marryF: number[] = []
    const marryM: number[] = []
    const gaps: number[] = []
    const genLen: number[] = []
    for (const p of people) {
      const f = personFeatures(tree, p)
      if (f.birthYear === undefined) continue
      const k = period(f.birthYear)
      if (f.children !== undefined && f.children > 0) famBy.set(k, [...(famBy.get(k) ?? []), f.children])
      if (f.ageAtFirstChild !== undefined) (p.sex === 'F' ? motherAge : fatherAge).set(k, [...((p.sex === 'F' ? motherAge : fatherAge).get(k) ?? []), f.ageAtFirstChild])
      if (f.ageAtMarriage !== undefined) (p.sex === 'F' ? marryF : marryM).push(f.ageAtMarriage)
      if (f.spouseAgeGap !== undefined && p.sex === 'M') gaps.push(f.spouseAgeGap)
      const bs = birthDate(tree, p)?.sort
      for (const c of childrenOf(tree, p.id)) {
        const cs = birthDate(tree, c)?.sort
        if (bs !== undefined && cs !== undefined && cs - bs > 12 && cs - bs < 70) genLen.push(cs - bs)
      }
    }
    const periods = [...new Set([...famBy.keys(), ...motherAge.keys(), ...fatherAge.keys()])].sort((a, b) => a - b)
    const family = periods
      .filter((k) => (famBy.get(k)?.length ?? 0) >= 3)
      .map((k) => ({ period: `${k}`, children: Math.round(mean(famBy.get(k)!) * 10) / 10, n: famBy.get(k)!.length }))
    const parentAge = periods
      .filter((k) => (motherAge.get(k)?.length ?? 0) >= 2 || (fatherAge.get(k)?.length ?? 0) >= 2)
      .map((k) => ({
        period: `${k}`,
        Mothers: motherAge.get(k)?.length ? Math.round(median(motherAge.get(k)!)) : null,
        Fathers: fatherAge.get(k)?.length ? Math.round(median(fatherAge.get(k)!)) : null,
      }))

    const season = MONTHS.map((m) => ({ month: m, Births: 0, Deaths: 0 }))
    for (const e of Object.values(tree.events)) {
      if (!e.date.month || e.date.modifier !== 'exact') continue
      if (e.type === 'Birth') season[e.date.month - 1].Births++
      if (e.type === 'Death') season[e.date.month - 1].Deaths++
    }

    const longest = people
      .map((p) => ({ p, age: ageAtDeath(tree, p) }))
      .filter((x): x is { p: Person; age: number } => x.age !== undefined && !isHidden(x.p))
      .sort((a, b) => b.age - a.age)
      .slice(0, 5)
    const biggest = Object.values(tree.families)
      .filter((f) => f.childIds.length > 0)
      .sort((a, b) => b.childIds.length - a.childIds.length)
      .slice(0, 5)
      .map((f) => ({ f, p: tree.people[f.fatherId ?? f.motherId ?? -1], n: f.childIds.length }))
      .filter((x) => x.p)
    return {
      lifespan,
      childMortality,
      family,
      parentAge,
      season,
      marryF: median(marryF),
      marryM: median(marryM),
      gap: median(gaps),
      genLen: mean(genLen),
      longest,
      biggest,
      facts: detailFacts(tree),
    }
  }, [tree, isHidden])

  const fmt = (n: number, unit = '') => (Number.isFinite(n) ? `${Math.round(n)}${unit}` : '—')
  // The service text is the person's own record, so a hidden person's row is left out, not just renamed
  const military = d.facts.military.filter((m) => !isHidden(tree.people[m.personId]))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Generation" value={fmt(d.genLen, 'y')} hint="Mean parent age at a child’s birth" />
        <Stat label="Brides married at" value={fmt(d.marryF)} hint="Median age" />
        <Stat label="Grooms married at" value={fmt(d.marryM)} hint="Median age" />
        <Stat label="Spouse age gap" value={fmt(d.gap, 'y')} hint="Median difference" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Median lifespan" subtitle="By birth period (people with both dates)">
          <SimpleBars data={d.lifespan} x="period" y="median" name="Median age at death" unit=" yrs" color={SERIES[0]} />
        </Card>
        <Card title="Died before age 5" subtitle="Share of people with known lifespans, by birth century">
          <SimpleBars data={d.childMortality} x="century" y="pct" name="Died under 5" unit="%" color={SERIES[1]} />
        </Card>
        <Card title="Family size" subtitle="Average recorded children per parent, by parent’s birth period">
          <SimpleBars data={d.family} x="period" y="children" name="Children" color={SERIES[2]} />
        </Card>
        <Card title="Age at first child" subtitle="Median, by parent’s birth period">
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={d.parentAge} margin={{ left: -18, right: 16, top: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="period" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} domain={['dataMin - 3', 'dataMax + 3']} />
                <Tooltip content={<ChartTooltip unit=" yrs" />} labelFormatter={(l) => `Born ${l}s`} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                <Line dataKey="Mothers" stroke="var(--female)" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                <Line dataKey="Fathers" stroke="var(--male)" strokeWidth={2} dot={{ r: 4 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Seasons of life" subtitle="Births and deaths by month (exact dates only)">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.season} margin={{ left: -18, right: 8, top: 8 }} barGap={2}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Births" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Deaths" fill={SERIES[1]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card title="Longest lives">
            {d.longest.map(({ p, age }) => (
              <PersonChip key={p.id} person={p} sub={`${age} years`} size={30} />
            ))}
          </Card>
          <Card title="Largest families">
            {d.biggest.map(({ f, p, n }) => (
              <PersonChip key={f.id} person={p} sub={`${n} children${f.fatherId && f.motherId ? ` with ${displayName(tree.people[f.motherId])}` : ''}`} size={30} />
            ))}
          </Card>
        </div>
        <Card title="Occupations" subtitle="From census and occupation records">
          <TagCloud items={d.facts.occupation} />
        </Card>
        <Card title="Military service" subtitle={`${military.length} records`} actions={<Medal size={16} className="text-muted" />}>
          <ul className="space-y-2">
            {military.map((m, i) => (
              <li key={i}>
                <PersonChip person={tree.people[m.personId]} sub={m.text ? m.text.slice(0, 110) + (m.text.length > 110 ? '…' : '') : m.year ? String(m.year) : 'Service recorded'} size={30} />
              </li>
            ))}
            {!military.length && <li className="text-sm text-muted">No military events recorded.</li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}

function SimpleBars({ data, x, y, name, unit, color }: { data: Record<string, unknown>[]; x: string; y: string; name: string; unit?: string; color: string }) {
  if (!data.length) return <p className="text-sm text-muted">Not enough data.</p>
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: -18, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={x} tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip unit={unit} />} />
          <Bar dataKey={y} name={name} fill={color} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function TagCloud({ items }: { items: { name: string; value: number }[] }) {
  if (!items.length) return <p className="text-sm text-muted">None recorded.</p>
  const max = items[0].value
  return (
    <div className="flex flex-wrap gap-2">
      {items.slice(0, 30).map((o) => (
        <span key={o.name} className="rounded-full border border-line bg-surface-2 px-3 py-1" style={{ fontSize: 12 + 6 * (o.value / max) }}>
          {o.name} <span className="text-muted">{o.value}</span>
        </span>
      ))}
    </div>
  )
}

function Culture() {
  const { tree, homeId, countryOf, displayName } = useLoadedTree()
  const d = useMemo(() => {
    const people = Object.values(tree.people)
    const countryOfPerson = (p: Person) => personCountry(tree, p, (id) => countryOf(id))
    const totals = countBy(people, countryOfPerson)
    const top = totals.slice(0, 5).map((c) => c.name)
    const byCentury = new Map<number, Record<string, number>>()
    for (const p of people) {
      const y = birthDate(tree, p)?.year
      const c = countryOfPerson(p)
      if (y === undefined || !c) continue
      const k = century(y)
      const row = byCentury.get(k) ?? {}
      const key = top.includes(c) ? c : 'Other'
      row[key] = (row[key] ?? 0) + 1
      byCentury.set(k, row)
    }
    const stacked = [...byCentury.entries()].sort((a, b) => a[0] - b[0]).map(([k, row]) => ({ century: `${k}s`, ...row }))
    const keys = [...top, ...(totals.length > 5 ? ['Other'] : [])]

    // Surname × century heat table
    const topSurnames = countBy(people, (p) => p.surname || undefined).slice(0, 12).map((s) => s.name)
    const centuries = [...new Set(people.map((p) => birthDate(tree, p)?.year).filter((y): y is number => y !== undefined).map(century))].sort((a, b) => a - b)
    const grid = topSurnames.map((s) => ({
      surname: s,
      cells: centuries.map((c) => people.filter((p) => p.surname === s && birthDate(tree, p)?.year !== undefined && century(birthDate(tree, p)!.year!) === c).length),
    }))
    const gridMax = Math.max(1, ...grid.flatMap((g) => g.cells))

    // Names by century
    const namesBy = new Map<number, Map<string, number>>()
    for (const p of people) {
      const y = birthDate(tree, p)?.year
      const first = p.given.split(/\s+/)[0]
      if (y === undefined || !first) continue
      const m = namesBy.get(century(y)) ?? new Map<string, number>()
      m.set(first, (m.get(first) ?? 0) + 1)
      namesBy.set(century(y), m)
    }
    const names = [...namesBy.entries()].sort((a, b) => a[0] - b[0]).map(([c, m]) => ({ century: c, top: [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6) }))

    // Record languages
    const langs = countBy(
      Object.values(tree.events).filter((e) => e.date.lang),
      (e) => (e.date.lang === 'fr' ? 'French' : e.date.lang === 'es' ? 'Spanish' : undefined),
    )
    return { stacked, keys, grid, gridMax, centuries, names, langs, naming: namingPatterns(tree), religion: detailFacts(tree).religion }
  }, [tree, countryOf])
  const heritage = useMemo(() => (homeId ? heritageBreakdown(tree, homeId, (id) => countryOf(id)) : []), [tree, homeId, countryOf])
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Documented heritage" subtitle={homeId ? `Ancestral origins of ${displayName(tree.people[homeId])}` : undefined}>
        <HeritageBar data={heritage} />
        <p className="mt-4 text-xs text-muted">Based on the paper trail, not DNA. Each line is credited to its most distant ancestor with a known place.</p>
      </Card>
      <GenerationOrigins />
      <Card title="Naming traditions">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="font-display text-3xl font-semibold">{pct(d.naming.afterParent, d.naming.checked)}%</div>
            <div className="text-sm text-muted">share a given name with a parent</div>
          </div>
          <div>
            <div className="font-display text-3xl font-semibold">{pct(d.naming.afterGrandparent, d.naming.checked)}%</div>
            <div className="text-sm text-muted">more share one with a grandparent</div>
          </div>
        </div>
        {d.langs.length > 0 && (
          <p className="mt-4 text-sm text-muted">
            Some records were written in {d.langs.map((l) => `${l.name} (${l.value} dates)`).join(' and ')}, which hints at the communities where they were kept.
          </p>
        )}
        {d.religion.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            Recorded religion: {d.religion.map((r) => `${r.name} (${r.value})`).join(', ')}.
          </p>
        )}
      </Card>
      <Card title="Birth country by century" subtitle="Top five countries, the rest grouped as Other" className="lg:col-span-2">
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={d.stacked} margin={{ left: -18, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="century" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {d.keys.map((k, i) => (
                <Bar key={k} dataKey={k} stackId="a" fill={k === 'Other' ? SERIES[7] : SERIES[i]} stroke="var(--surface)" strokeWidth={2} radius={i === d.keys.length - 1 ? [4, 4, 0, 0] : undefined} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Surnames through time" subtitle="People born per century, most common surnames" className="lg:col-span-2">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="py-1 pr-3 text-left font-medium">Surname</th>
                {d.centuries.map((c) => (
                  <th key={c} className="px-1 py-1 font-medium">
                    {c}s
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.grid.map((g) => (
                <tr key={g.surname}>
                  <td className="py-0.5 pr-3">
                    <Link to={`/people?surname=${encodeURIComponent(g.surname)}`} className="hover:text-accent-strong">
                      {g.surname}
                    </Link>
                  </td>
                  {g.cells.map((v, i) => (
                    <td key={i} className="p-0.5">
                      <div
                        title={`${g.surname}, ${d.centuries[i]}s: ${v}`}
                        className={cx('flex h-8 items-center justify-center rounded-md text-xs tabular-nums', !v ? 'text-faint' : v / d.gridMax >= 0.75 ? 'text-on-series' : 'text-ink')}
                        style={{ background: v ? `color-mix(in srgb, var(--series-1) ${25 + 75 * (v / d.gridMax)}%, var(--surface-2))` : 'var(--surface-2)' }}
                      >
                        {v || ''}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Popular first names by century" className="lg:col-span-2">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {d.names.map((n) => (
            <div key={n.century}>
              <div className="mb-1 font-display text-lg font-semibold">{n.century}s</div>
              <ol className="space-y-0.5 text-sm">
                {n.top.map(([name, c]) => (
                  <li key={name} className="flex justify-between">
                    <span>{name}</span>
                    <span className="tabular-nums text-muted">{c}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Geography() {
  const { tree, countryOf, coords, geo, isHidden } = useLoadedTree()
  const d = useMemo(() => {
    const flows = new Map<string, { from: string; to: string; people: number[] }>()
    let stayed = 0
    let moved = 0
    const emigrants: Person[] = []
    for (const p of Object.values(tree.people)) {
      const bc = countryOf(tree.events[p.birthEventId ?? -1]?.placeId)
      const dEv = deathOf(tree, p) ?? (p.burialEventId !== undefined ? tree.events[p.burialEventId] : undefined)
      const dc = countryOf(dEv?.placeId)
      if (!bc || !dc) continue
      if (bc === dc) stayed++
      else {
        moved++
        const k = `${bc}→${dc}`
        const f = flows.get(k) ?? { from: bc, to: dc, people: [] }
        f.people.push(p.id)
        flows.set(k, f)
        if (!isHidden(p)) emigrants.push(p)
      }
    }
    const mob = Object.values(tree.people)
      .map((p) => personFeatures(tree, p, coords))
      .filter((f) => f.mobilityKm !== undefined && f.birthYear !== undefined)
    const buckets = [
      { label: 'Same place', max: 15 },
      { label: '15–100 km', max: 100 },
      { label: '100–500 km', max: 500 },
      { label: '500–2,000 km', max: 2000 },
      { label: '2,000 km+', max: Infinity },
    ].map((b, i, arr) => ({ label: b.label, n: mob.filter((f) => f.mobilityKm! <= b.max && (i === 0 || f.mobilityKm! > arr[i - 1].max)).length }))
    return { flows: [...flows.values()].sort((a, b) => b.people.length - a.people.length), stayed, moved, emigrants, buckets, mobN: mob.length }
  }, [tree, countryOf, coords, isHidden])

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Born here, died there" subtitle={`${d.moved} of ${d.moved + d.stayed} people with both places died in a different country`}>
        <ul className="space-y-2">
          {d.flows.slice(0, 10).map((f) => (
            <li key={`${f.from}${f.to}`} className="flex items-center gap-3 text-sm">
              <span className="w-32 truncate text-right">{f.from}</span>
              <span className="text-muted">→</span>
              <span className="w-32 truncate">{f.to}</span>
              <div className="h-2 flex-1 rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-teal" style={{ width: `${(f.people.length / d.flows[0].people.length) * 100}%` }} />
              </div>
              <span className="w-6 tabular-nums text-muted">{f.people.length}</span>
            </li>
          ))}
          {!d.flows.length && <li className="text-sm text-muted">No cross-border lives found yet.</li>}
        </ul>
      </Card>
      <Card title="Lifetime distance" subtitle={d.mobN ? `Birthplace to place of death, ${d.mobN} people` : 'Needs located places'}>
        {d.mobN ? (
          <SimpleBars data={d.buckets} x="label" y="n" name="People" color={SERIES[2]} />
        ) : (
          <p className="text-sm text-muted">
            {geo.running ? 'Locating places…' : 'Locate places on the '}
            {!geo.running && (
              <Link to="/map" className="text-accent-strong hover:underline">
                Map page
              </Link>
            )}{' '}
            to measure how far people moved.
          </p>
        )}
      </Card>
      <Card title="Immigrants & emigrants" subtitle="People who crossed a border during their life" className="lg:col-span-2">
        <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
          {d.emigrants.slice(0, 30).map((p) => {
            const b = countryOf(tree.events[p.birthEventId ?? -1]?.placeId)
            const dd = countryOf((deathOf(tree, p) ?? tree.events[p.burialEventId ?? -1])?.placeId)
            return <PersonChip key={p.id} person={p} sub={`${b} → ${dd}${deathDate(tree, p)?.year ? ` · d. ${deathDate(tree, p)?.year}` : ''}`} size={30} />
          })}
        </div>
      </Card>
    </div>
  )
}

const FEATURES: { key: keyof PersonFeatures; label: string }[] = [
  { key: 'birthYear', label: 'Birth year' },
  { key: 'lifespan', label: 'Lifespan' },
  { key: 'children', label: 'Children' },
  { key: 'ageAtFirstChild', label: 'Age at first child' },
  { key: 'ageAtMarriage', label: 'Age at marriage' },
  { key: 'spouseAgeGap', label: 'Spouse age gap' },
  { key: 'mobilityKm', label: 'Lifetime distance (km)' },
]

// Diverging blue ↔ red with a neutral gray midpoint
function divergingColor(r: number) {
  if (!Number.isFinite(r)) return 'var(--surface-2)'
  const pole = r >= 0 ? 'var(--series-1)' : 'var(--series-8)'
  return `color-mix(in srgb, ${pole} ${Math.round(Math.abs(r) * 100)}%, var(--surface-3))`
}

function Correlations() {
  const { tree, coords, displayName } = useLoadedTree()
  const feats = useMemo(() => Object.values(tree.people).map((p) => personFeatures(tree, p, coords)), [tree, coords])
  const [xKey, setX] = useState<keyof PersonFeatures>('birthYear')
  const [yKey, setY] = useState<keyof PersonFeatures>('lifespan')

  const matrix = useMemo(
    () =>
      FEATURES.map((a) =>
        FEATURES.map((b) => {
          const pairs = feats.filter((f) => f[a.key] !== undefined && f[b.key] !== undefined)
          return { r: pearson(pairs.map((f) => f[a.key] as number), pairs.map((f) => f[b.key] as number)), n: pairs.length }
        }),
      ),
    [feats],
  )
  const pts = feats.filter((f) => f[xKey] !== undefined && f[yKey] !== undefined).map((f) => ({ x: f[xKey] as number, y: f[yKey] as number, id: f.id }))
  const r = pearson(pts.map((p) => p.x), pts.map((p) => p.y))
  const reg = linearRegression(pts.map((p) => p.x), pts.map((p) => p.y))
  const xs = pts.map((p) => p.x)
  const line = pts.length > 2 ? [minOf(xs), maxOf(xs)].map((x) => ({ x, y: reg.intercept + reg.slope * x })) : []
  const label = (k: keyof PersonFeatures) => FEATURES.find((f) => f.key === k)!.label
  const strength = (v: number) => (!Number.isFinite(v) ? 'insufficient data' : Math.abs(v) < 0.1 ? 'no meaningful' : Math.abs(v) < 0.3 ? 'a weak' : Math.abs(v) < 0.5 ? 'a moderate' : 'a strong')

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,520px)_1fr]">
      <Card title="Correlation matrix" subtitle="Pearson r between per-person measures. Click a cell to explore it." className="min-w-0">
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                <th />
                {FEATURES.map((f) => (
                  <th key={f.key} className="h-28 w-12 align-bottom font-medium text-muted">
                    <div className="mx-auto w-4 whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{f.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((a, i) => (
                <tr key={a.key}>
                  <th className="whitespace-nowrap pr-2 text-right font-medium text-muted">{a.label}</th>
                  {FEATURES.map((b, j) => {
                    const c = matrix[i][j]
                    const usable = c.n >= 8 && Number.isFinite(c.r)
                    return (
                      <td key={b.key} className="p-[1px]">
                        <button
                          onClick={() => {
                            setX(b.key)
                            setY(a.key)
                          }}
                          title={`${a.label} × ${b.label}: r = ${Number.isFinite(c.r) ? c.r.toFixed(2) : '—'} (n = ${c.n})`}
                          className={cx('flex h-11 w-12 items-center justify-center rounded-[4px] tabular-nums', xKey === b.key && yKey === a.key && 'ring-2 ring-[var(--accent)]')}
                          style={{ background: usable && i !== j ? divergingColor(c.r) : 'var(--surface-2)' }}
                        >
                          {i === j ? '' : usable ? c.r.toFixed(2) : <span className="text-faint">n&lt;8</span>}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>−1</span>
          <div className="h-2 w-40 rounded-full" style={{ background: 'linear-gradient(90deg, var(--series-8), var(--surface-3), var(--series-1))' }} />
          <span>+1</span>
          <span className="sm:ml-2">Correlation is not causation, and small samples are noisy.</span>
        </div>
      </Card>
      <Card
        className="min-w-0"
        title={`${label(yKey)} vs. ${label(xKey)}`}
        subtitle={`${pts.length} people · r = ${Number.isFinite(r) ? r.toFixed(2) : '—'}, ${strength(r)} ${r > 0 ? 'positive' : r < 0 ? 'negative' : ''} relationship`}
      >
        {/* Axis pickers sit on their own row so the title never gets squeezed */}
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          <Select value={yKey} onChange={(e) => setY(e.target.value as keyof PersonFeatures)} className="min-w-0 max-w-full">
            {FEATURES.map((f) => (
              <option key={f.key} value={f.key}>
                Y: {f.label}
              </option>
            ))}
          </Select>
          <Select value={xKey} onChange={(e) => setX(e.target.value as keyof PersonFeatures)} className="min-w-0 max-w-full">
            {FEATURES.map((f) => (
              <option key={f.key} value={f.key}>
                X: {f.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="h-[420px]">
          <ResponsiveContainer>
            <ScatterChart margin={{ left: 0, right: 16, top: 8, bottom: 16 }}>
              <CartesianGrid />
              <XAxis type="number" dataKey="x" name={label(xKey)} domain={['auto', 'auto']} tickLine={false} axisLine={false} label={{ value: label(xKey), position: 'insideBottom', offset: -8, fill: 'var(--muted)', fontSize: 12 }} />
              <YAxis type="number" dataKey="y" name={label(yKey)} domain={['auto', 'auto']} tickLine={false} axisLine={false} label={{ value: label(yKey), angle: -90, position: 'insideLeft', fill: 'var(--muted)', fontSize: 12 }} />
              <ZAxis range={[60, 60]} />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as { x: number; y: number; id?: number } | undefined
                  if (!active || !p?.id) return null
                  return (
                    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-xl">
                      <div className="font-medium">{displayName(tree.people[p.id])}</div>
                      <div className="text-muted">
                        {label(xKey)}: {p.x} · {label(yKey)}: {p.y}
                      </div>
                    </div>
                  )
                }}
              />
              <Scatter data={pts} fill={SERIES[0]} fillOpacity={0.75} stroke="var(--surface)" strokeWidth={1} />
              {line.length > 0 && <Scatter data={line} line={{ stroke: 'var(--amber)', strokeWidth: 2 }} shape={() => <g />} legendType="none" />}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-muted">The amber line is the least-squares trend. Hover a dot to see who it is.</p>
      </Card>
    </div>
  )
}

const GEN_LABEL = (g: number) => (g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`)

/** Each generation as a 100% bar of its ancestor slots: by country, unknown place, or not yet found. */
function GenerationOrigins() {
  const { tree, homeId, countryOf, displayName } = useLoadedTree()
  const rows = useMemo(() => (homeId ? originsByGeneration(tree, homeId, (id) => countryOf(id), 10) : []), [tree, homeId, countryOf])
  const order = useMemo(() => {
    const tot = new Map<string, number>()
    for (const r of rows) for (const [c, n] of Object.entries(r.countries)) tot.set(c, (tot.get(c) ?? 0) + n)
    return [...tot.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  }, [rows])
  const colorOf = (c: string) => (order.indexOf(c) < 6 ? SERIES[order.indexOf(c)] : SERIES[7])
  const legend = [...order.slice(0, 6).map((c) => ({ name: c, color: colorOf(c) })), ...(order.length > 6 ? [{ name: 'Other', color: SERIES[7] }] : [])]
  if (!rows.length) return null
  return (
    <Card title="Origins by generation" subtitle={`Ancestors of ${displayName(tree.people[homeId!])}: where each generation came from, and how many are still unknown`} className="lg:col-span-2">
      <div className="space-y-2.5">
        {rows.map((r) => {
          const segs = [
            ...Object.entries(r.countries)
              .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
              .map(([c, n]) => ({ name: c, n, color: colorOf(c) })),
            { name: 'Place unknown', n: r.unknown, color: 'var(--faint)' },
            { name: 'Not yet found', n: r.slots - r.found, color: 'var(--surface-3)' },
          ].filter((x) => x.n > 0)
          return (
            <div key={r.gen} className="grid grid-cols-[minmax(0,9rem)_1fr_4.5rem] items-center gap-3 text-sm">
              <span className="truncate text-muted">{GEN_LABEL(r.gen)}</span>
              <div className="flex h-5 gap-[2px] overflow-hidden rounded-[4px]">
                {segs.map((x) => (
                  <div key={x.name} title={`${x.name}: ${x.n} of ${r.slots}`} style={{ width: `${(x.n / r.slots) * 100}%`, background: x.color }} />
                ))}
              </div>
              <span className="text-right tabular-nums text-muted">
                {r.found}/{r.slots}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {legend.map((l) => (
          <span key={l.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} />
            {l.name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-faint" /> Place unknown
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-surface-3" /> Not yet found
        </span>
      </div>
      <p className="mt-3 text-xs text-muted">The right column shows ancestors found out of the possible slots in each generation, which is a measure of how complete your research is.</p>
    </Card>
  )
}
