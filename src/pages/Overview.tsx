import { TODAY } from '../lib/now'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, BookOpen, CalendarHeart, Camera, GitFork, Globe2, Hourglass, MapPin, Share2, Users } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { Card, ChartTooltip, Meter, PageHeader, PersonChip, SeverityBadge, Stat, SERIES } from '../components/ui'
import { HeritageBar } from '../components/HeritageBar'
import { SetupChecklist } from '../components/SetupChecklist'
import { InstallHint } from '../components/InstallHint'
import { countBy, decade, generationDepth, heritageBreakdown, mean } from '../lib/stats'
import { birthYear } from '../lib/tree'
import { RULES, openCounts, openSummary } from '../lib/quality'

export function Overview() {
  const { tree, homeId, issues, reviewed, completenessById, countryOf, displayName, isHidden, activeMeta } = useLoadedTree()
  const home = homeId ? tree.people[homeId] : undefined

  const s = useMemo(() => {
    const people = Object.values(tree.people)
    const years = people.map((p) => birthYear(tree, p)).filter((y): y is number => y !== undefined)
    const minY = Math.min(...years)
    const maxY = Math.max(...years)
    const byDecade = countBy(years, (y) => String(decade(y)))
      .map((d) => ({ decade: Number(d.name), births: d.value }))
      .sort((a, b) => a.decade - b.decade)
    const surnames = countBy(people, (p) => p.surname || undefined).slice(0, 8)
    const countries = new Set(Object.values(tree.places).map((p) => countryOf(p.id)).filter(Boolean))
    const today = TODAY
    const onThisDay = Object.values(tree.events)
      .filter((e) => e.date.month === today.getMonth() + 1 && e.date.day === today.getDate() && e.date.modifier === 'exact')
      .map((e) => ({ e, person: e.ownerType === 'person' ? tree.people[e.ownerId] : tree.people[tree.families[e.ownerId]?.fatherId ?? -1] }))
      .filter((x) => x.person && !isHidden(x.person))
      .slice(0, 6)
    return {
      people,
      minY,
      maxY,
      byDecade,
      surnames,
      countries: countries.size,
      onThisDay,
      photos: Object.values(tree.media).filter((m) => m.blobKey && m.category === 'portrait').length,
      records: Object.values(tree.media).filter((m) => m.blobKey && m.category === 'record').length,
      citations: Object.keys(tree.citations).length,
      avgComplete: Math.round(mean(Object.values(completenessById))),
      generations: homeId ? generationDepth(tree, homeId) + 1 : 0,
    }
  }, [tree, completenessById, countryOf, homeId, isHidden])

  const heritage = useMemo(() => (homeId ? heritageBreakdown(tree, homeId, (id) => countryOf(id)) : []), [tree, homeId, countryOf])
  const open = issues.filter((i) => !reviewed.has(i.id))
  const sev = openCounts(issues, reviewed)
  const topRules = Object.entries(
    open.filter((i) => i.severity !== 'info').reduce<Record<string, number>>((m, i) => ((m[i.rule] = (m[i.rule] ?? 0) + 1), m), {}),
  ).sort((a, b) => b[1] - a[1])

  return (
    <>
      <PageHeader
        tabTitle="Overview"
        title={
          <>
            The <span className="text-gradient">{home?.surname || 'Family'}</span> family
          </>
        }
        subtitle={`${s.people.length.toLocaleString()} people across ${s.generations} generations, from ${s.minY} to ${s.maxY}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            {home && (
              <Link to={`/tree/${home.id}`} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-on-accent shadow-lg shadow-accent/20 hover:bg-accent-strong">
                <GitFork size={16} /> Open tree
              </Link>
            )}
            {activeMeta?.source === 'local' && (
              <Link to="/trees" className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium hover:border-accent/60">
                <Share2 size={16} /> Share with family
              </Link>
            )}
          </div>
        }
      />

      <InstallHint className="mb-4" />
      <SetupChecklist />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="People" value={s.people.length.toLocaleString()} icon={<Users size={14} />} hint={`${Object.keys(tree.families).length} families`} />
        <Stat label="Generations" value={s.generations} icon={<GitFork size={14} />} hint={home ? `from ${displayName(home).split(' ')[0]}` : undefined} />
        <Stat label="Span" value={`${s.maxY - s.minY}y`} icon={<Hourglass size={14} />} hint={`${s.minY}–${s.maxY}`} />
        <Stat label="Places" value={Object.keys(tree.places).length} icon={<MapPin size={14} />} hint={`${s.countries} countries`} />
        <Stat label="Citations" value={s.citations.toLocaleString()} icon={<BookOpen size={14} />} hint={`${Object.keys(tree.sources).length} sources`} />
        <Link to="/media" className="contents">
          <Stat label="Photos" value={s.photos} icon={<Camera size={14} />} hint={s.photos + s.records ? `+ ${s.records} record images` : 'None in this import'} />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Births by decade" subtitle="When documented family members were born" className="xl:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={s.byDecade} margin={{ left: -18, right: 8, top: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="decade" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip />} labelFormatter={(d) => `${d}s`} />
                <Bar dataKey="births" name="Births" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="Tree health"
          subtitle={openSummary(sev)}
          actions={
            <Link to="/review" className="inline-flex items-center gap-1 text-sm text-accent-strong hover:underline">
              Review <ArrowRight size={14} />
            </Link>
          }
        >
          <div className="mb-4 flex gap-5">
            {(['critical', 'warning', 'info'] as const).map((k) => (
              <div key={k}>
                <div className="font-display text-2xl font-semibold tabular-nums">{sev[k]}</div>
                <SeverityBadge severity={k} />
              </div>
            ))}
          </div>
          <ul className="space-y-2 text-sm">
            {topRules.slice(0, 5).map(([rule, n]) => (
              <li key={rule} className="flex justify-between">
                <span className="text-muted">{RULES[rule as keyof typeof RULES].label}</span>
                <span className="font-medium tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm">
            <span className="text-muted">Average profile completeness</span>
            <Meter value={s.avgComplete} />
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Most common surnames">
          <ul className="space-y-2.5">
            {s.surnames.map((x) => (
              <li key={x.name}>
                <Link to={`/people?surname=${encodeURIComponent(x.name)}`} className="group block">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium group-hover:text-accent-strong">{x.name}</span>
                    <span className="tabular-nums text-muted">{x.value}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface-3">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(x.value / s.surnames[0].value) * 100}%` }} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Documented heritage" subtitle={home ? `Ancestral origins of ${displayName(home)}` : undefined} actions={<Globe2 size={16} className="text-muted" />}>
          {heritage.length ? <HeritageBar data={heritage} /> : <p className="text-sm text-muted">Not enough place data yet.</p>}
          <p className="mt-4 text-xs text-muted">
            Each ancestral line is credited to its most distant ancestor with a known place, weighted ½ per generation. Locating places on the
            Map improves this.
          </p>
        </Card>

        <Card title="On this day" subtitle={TODAY.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} actions={<CalendarHeart size={16} className="text-muted" />}>
          {s.onThisDay.length ? (
            <ul className="space-y-1">
              {s.onThisDay.map(({ e, person }) => (
                <li key={e.id}>
                  <PersonChip person={person} sub={`${e.type} · ${e.date.year}`} size={32} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No recorded births, marriages or deaths on today’s date.</p>
          )}
        </Card>
      </div>
    </>
  )
}
