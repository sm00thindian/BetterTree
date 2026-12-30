import { useMemo } from 'react'
import { Link } from 'react-router'
import { Check, CircleHelp, Download, Minus, Search, type LucideIcon } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { useUrlFilters, useUrlTick } from '../components/urlState'
import { useKeptScroll } from '../components/useScrollMemory'
import { saveCsv } from '../components/saveCsv'
import { Button, Empty, PageHeader, Select, cx, ShowMore } from '../components/ui'
import { CENSUS_SCHEDULES, CENSUS_WORDS, censusCountries, censusGrid, censusSurname, censusTable, takenIn, type CensusStatus } from '../lib/census'
import { censusSearchUrl } from '../lib/external'
import { ancestorsOf, knowsShared } from '../lib/tree'
import type { Person } from '../lib/model'

// Status is always an icon and a word as well as a colour
const MARK: Record<Exclude<CensusStatus, 'none'>, { icon: LucideIcon; label: string; className: string; hint: string }> = {
  found: { icon: Check, label: 'Found', className: 'bg-teal/15 text-teal', hint: 'The tree has this census for the person.' },
  missing: { icon: Search, label: 'To find', className: 'bg-rose/15 text-rose', hint: 'The tree shows the person alive and living there, with no census recorded.' },
  maybe: { icon: CircleHelp, label: 'Maybe', className: 'bg-amber/15 text-amber', hint: 'The tree does not say for certain that the person was alive and living there.' },
  lost: { icon: Minus, label: 'Records lost', className: 'bg-surface-3 text-muted', hint: 'Most returns for this year do not survive.' },
}
const ORDER = ['found', 'missing', 'maybe', 'lost'] as const

/** One row per person and one column per census year: what the tree has, and what is still to find. */
export function CensusPage() {
  const { tree, homeId, isHidden, displayName, countryOf } = useLoadedTree()
  const { params, setParam, limit, showMore } = useUrlFilters()
  const countries = useMemo(() => censusCountries(tree, countryOf), [tree, countryOf])
  const schedule = countries.find((s) => s.country === params.get('country')) ?? countries[0]
  const direct = useMemo(() => (homeId ? new Set([homeId, ...ancestorsOf(tree, homeId).keys()]) : new Set<number>()), [tree, homeId])
  // Direct ancestors are the usual list to work through; a home person with none recorded gets everyone
  const scope = params.get('scope') === 'all' || direct.size < 2 ? 'all' : 'ancestors'
  const table = useKeptScroll<HTMLDivElement>()
  const [toFindOnly, setToFindOnly] = useUrlTick('show', 'tofind')

  const grid = useMemo(() => {
    if (!schedule) return undefined
    const people = Object.values(tree.people)
      .filter((p) => !isHidden(p) && (scope === 'all' || direct.has(p.id)))
      .sort((a, b) => `${a.surname} ${a.given}`.localeCompare(`${b.surname} ${b.given}`))
    return censusGrid(tree, schedule, people, countryOf)
  }, [tree, schedule, scope, direct, isHidden, countryOf])

  if (!schedule || !grid)
    return (
      <>
        <PageHeader title="Census tracker" subtitle="Which censuses each person should be in, and which the tree already has." />
        <Empty>
          No place in this tree is in a country with a census list yet ({CENSUS_SCHEDULES.map((s) => s.country).join(', ')}). Places are read from their names; locating them on the Map page can fill in the rest.
        </Empty>
      </>
    )

  const rows = toFindOnly ? grid.rows.filter((r) => r.missing > 0) : grid.rows
  const shown = toFindOnly ? { ...grid, rows } : grid
  const visible = rows.slice(0, limit)
  const notes = [
    grid.years.some((y) => y < (schedule.headsOnlyBefore ?? 0)) && `Before ${schedule.headsOnlyBefore} the census named only the head of each household, so anyone but a grown man is a maybe.`,
    grid.years.map((y) => schedule.lost?.[y]).find(Boolean),
  ].filter(Boolean)

  const mark = (person: Person, year: number, status: CensusStatus) => {
    if (status === 'none') return null
    const m = MARK[status]
    const look = cx('tap inline-flex size-6 items-center justify-center rounded-md', m.className)
    if (status !== 'missing' && status !== 'maybe')
      return (
        <span role="img" aria-label={`${year}: ${CENSUS_WORDS[status]}`} title={`${year}: ${m.label}. ${m.hint}`} className={look}>
          <m.icon size={13} />
        </span>
      )
    const surname = censusSurname(tree, person, schedule, year)
    const search = `Search FamilySearch for ${[person.given, surname].filter(Boolean).join(' ')}`
    return (
      <a
        href={censusSearchUrl(tree, person, surname, schedule.country, takenIn(schedule, year))}
        target="_blank"
        rel="noreferrer"
        aria-label={`${year}: ${CENSUS_WORDS[status]}. ${search}`}
        title={`${year}: ${m.label}. ${m.hint} ${search}.`}
        className={cx('transition hover:ring-2 hover:ring-current', look)}
      >
        <m.icon size={13} />
      </a>
    )
  }

  return (
    <>
      <PageHeader
        title="Census tracker"
        subtitle={`Which censuses each person should be in, and which the tree already has. ${rows.length.toLocaleString()} ${rows.length === 1 ? 'person' : 'people'}.`}
        actions={
          <Button onClick={() => saveCsv(`census-${schedule.country.toLowerCase().replace(/[^a-z]+/g, '-')}.csv`, censusTable(shown, displayName))} disabled={rows.length === 0}>
            <Download size={15} /> Export CSV
          </Button>
        }
      />
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <Select value={schedule.country} onChange={(e) => setParam('country', e.target.value)} aria-label="Country">
          {countries.map((s) => (
            <option key={s.country} value={s.country}>
              {s.country}
            </option>
          ))}
        </Select>
        <Select value={scope} onChange={(e) => setParam('scope', e.target.value === 'all' ? 'all' : '')} aria-label="People" disabled={direct.size < 2}>
          <option value="ancestors">Direct ancestors</option>
          <option value="all">Everyone</option>
        </Select>
        <label className="tap flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={toFindOnly}
            onChange={(e) => setToFindOnly(e.target.checked)}
            className="accent-[var(--accent)]"
          />{' '}
          Only people with a census to find
        </label>
      </div>
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Key">
        {ORDER.map((s) => {
          const m = MARK[s]
          return (
            <li key={s} className="flex items-center gap-2" title={m.hint}>
              <span className={cx('inline-flex size-6 items-center justify-center rounded-md', m.className)}>
                <m.icon size={13} />
              </span>
              <span>
                {m.label} <span className="tabular-nums text-muted">{grid.totals[s].toLocaleString()}</span>
              </span>
            </li>
          )
        })}
      </ul>
      {grid.totals.missing + grid.totals.maybe > 0 && (
        <p className="mb-4 text-sm text-muted">Select a “To find” or “Maybe” mark to search FamilySearch for that person in that year. It opens in a new tab with their name, birth years and country filled in. Sign in there first with a free account: without one, FamilySearch leaves census records out.</p>
      )}
      {rows.length === 0 ? (
        <Empty>{toFindOnly ? 'Nobody listed has a census still to find.' : `Nobody listed was alive and in ${schedule.country} for a census.`}</Empty>
      ) : (
        // Scrolls both ways inside the card so the names and the years can stay pinned. Its height leaves room for the
        // note below, so the years are in view even with the page scrolled to its end.
        <div ref={table} className="card scroll-thin isolate max-h-[calc(100dvh-16rem)] min-h-[320px] overflow-auto" tabIndex={0} role="group" aria-label="Censuses by person">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 top-0 z-20 border-b border-line bg-surface px-3 py-2 text-left font-medium">
                  Person
                </th>
                {grid.years.map((y) => (
                  <th key={y} scope="col" className="sticky top-0 z-10 border-b border-line bg-surface px-1 py-2 text-xs font-medium tabular-nums text-muted">
                    {y}
                  </th>
                ))}
                <th scope="col" className="sticky top-0 z-10 border-b border-line bg-surface px-3 py-2 text-left text-xs font-medium text-muted">
                  Other
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.person.id}>
                  <th scope="row" className="sticky left-0 z-10 max-w-[11rem] border-b border-line bg-surface px-3 py-1.5 text-left font-normal sm:max-w-none">
                    <Link to={`/person/${r.person.id}`} className="block truncate font-medium hover:text-accent-strong hover:underline">
                      {displayName(r.person)}
                    </Link>
                    <span className="text-xs tabular-nums text-muted">
                      {r.born ?? '?'}–{r.died ?? '?'}
                    </span>
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={grid.years[i]} className="border-b border-line px-1 py-1.5 text-center">
                      {mark(r.person, grid.years[i], c)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap border-b border-line px-3 py-1.5 text-xs text-muted">{r.other.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ShowMore total={rows.length} limit={limit} onMore={showMore} className="mt-4" />
      <p className="mt-4 max-w-3xl text-sm text-muted">
        A census counts as found when the tree has a Census fact for that year, or a fact cited to a census source. It counts as still to find only when the tree shows the person alive and living in {schedule.country} at the time; otherwise it is a
        maybe.{' '}
        {knowsShared(tree)
          ? 'A census or residence shared with other household members in RootsMagic counts for each of them.'
          : 'A fact shared with other household members counts only for the person it is recorded on.'}{' '}
        {notes.join(' ')}
      </p>
    </>
  )
}
