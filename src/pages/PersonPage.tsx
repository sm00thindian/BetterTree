import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ArrowLeft, BookMarked, BookOpen, CheckCircle2, ChevronDown, Circle, ExternalLink, GitFork, Globe2, Handshake, Home, Landmark, Loader2, Lock, MapPin, ScrollText, Sparkles } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { MediaLightbox, MediaTile, describeMedia } from '../components/MediaViewer'
import type { Citation, Media, Person, Proof, TreeEvent } from '../lib/model'
import { FactMarks } from '../components/FactMarks'
import { THIS_YEAR } from '../lib/now'
import { readPref, writePref } from '../lib/storage'
import {
  birthDate,
  childLinks,
  childWord,
  deathDate,
  isLikelyLiving,
  lifespanLabel,
  parentGroups,
  parentLinks,
  parentWord,
  relationship,
  siblingsOf,
  spousesOf,
  factOrder,
  factOwners,
  sharedFactsOf,
  sharedNames,
  keptIn,
} from '../lib/tree'
import { CATEGORY_LABEL, historyFor } from '../data/history'
import { researchLinks } from '../lib/external'
import { CitationText } from '../components/CitationText'
import { NationRecords } from '../components/NationRecords'
import { WebLinks } from '../components/WebLinks'
import { RULES } from '../lib/quality'
import { surnameSummary, type WikiSummary } from '../lib/wiki'
import { localHistory, type LocalEvent } from '../lib/localhistory'
import { occupationTitle, parseDetailPairs } from '../lib/text'
import { evidenceText, heritageConnections, indigenousLand, personRecordEvidence, recordedHeritage } from '../lib/heritage'
import { Avatar, Badge, Button, ButtonLink, Card, Empty, Meter, PersonChip, SeverityBadge, cx } from '../components/ui'
import { LifeMap } from '../components/LifeMap'
import { FindingDetail } from '../components/Finding'
import { cameFrom, lastPeopleSearch } from '../components/navHistory'
import { useDocumentTitle } from '../components/useDocumentTitle'
import { addRecent } from '../lib/recent'

interface TimelineItem {
  key: string
  sort: number
  year: number
  /** Label shown instead of the year, e.g. "1955–1975" */
  yearLabel?: string
  title: string
  detail?: ReactNode
  place?: string
  /** Why the place is Indigenous land, when its name says so */
  land?: string
  kind: 'self' | 'family' | 'history'
  icon?: ReactNode
  age?: number
  /** Citations for a recorded event (empty = unsourced); absent for derived and history entries */
  citationIds?: number[]
  /** What the owner marked on the fact in RootsMagic */
  proof?: Proof
  private?: boolean
}

export function PersonPage() {
  const { id } = useParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { tree, homeId, setHomeId, completenessById, issues, reviewed, toggleReviewed, isHidden, isMediaHidden, displayName, countryOf, geo, activeMeta } = useLoadedTree()
  const p = tree.people[Number(id)]
  const hidden = isHidden(p)
  // displayName masks a hidden person, so their name never reaches the tab title or history
  useDocumentTitle(p ? displayName(p) : 'Person not found')
  // Remember visible profiles for the search palette's "Recently viewed"
  const treeId = activeMeta?.id
  useEffect(() => {
    if (treeId && p && !hidden) addRecent(treeId, p.id)
  }, [treeId, p, hidden])
  // Off by default so a profile leads with the person's own events; the choice is remembered
  const [showHistory, setShowHistoryState] = useState(() => readPref('lifeHistory', false))
  const setShowHistory = (v: boolean) => {
    setShowHistoryState(v)
    writePref('lifeHistory', v)
  }
  /** Life-story event whose sources are expanded */
  const [citesOpen, setCitesOpen] = useState<string>()
  const [local, setLocal] = useState<{ forId: number; state: 'loading' | 'done' | 'error'; events: LocalEvent[]; error?: string }>()
  const localEvents = local?.forId === p?.id ? local : undefined

  // Wikidata IDs of the places this person lived (birth, death, then most-used)
  const lifePlaces = useMemo(() => {
    if (!p) return [] as { qid: string; name: string }[]
    const order = [...p.eventIds]
      .map((id) => tree.events[id])
      .sort((a, b) => (a.type === 'Birth' ? -2 : a.type === 'Death' ? -1 : 0) - (b.type === 'Birth' ? -2 : b.type === 'Death' ? -1 : 0))
    const out: { qid: string; name: string }[] = []
    for (const e of order) {
      const g = e.placeId ? geo.byPlace[e.placeId] : undefined
      if (g?.wikidata && !g.approximate && !out.some((x) => x.qid === g.wikidata)) out.push({ qid: g.wikidata, name: tree.places[e.placeId!].parts[0] })
    }
    return out.slice(0, 4)
  }, [p, tree, geo.byPlace])

  // HashRouter keeps the in-page anchor in the router location, not window.location.hash
  // (the anchors' scroll margin clears the phone header at its tallest, with the lookup of places shown in it;
  // padding on the scrolling element instead would break the return to where a page was left)
  useEffect(() => {
    if (hash === '#issues') document.getElementById('issues')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [id, hash])

  // Names in the story are masked for hidden living people, so it is made again when that is switched
  const timeline = useMemo(() => {
    if (!p) return []
    const items = buildTimeline(p)
    const b = birthDate(tree, p)
    for (const le of localEvents?.events ?? [])
      items.push({
        key: `l${le.qid}`,
        sort: Math.max(le.year + 0.5, (b?.sort ?? le.year) + 0.01),
        year: le.year,
        title: le.kind === 'founded' ? `${le.title} founded` : le.title,
        detail: le.description,
        kind: 'history',
        place: `Local history · ${lifePlaces.find((x) => x.qid === le.placeQid)?.name ?? ''}`,
        age: b?.year !== undefined ? Math.max(0, le.year - b.year) : undefined,
      })
    return items.sort((a, z) => a.sort - z.sort)
  }, [p, tree, countryOf, localEvents, lifePlaces, isHidden, displayName]) // eslint-disable-line react-hooks/exhaustive-deps

  // Returns to the People list as it was left when that is the previous page; otherwise opens it with its last filters
  const back = (
    <Link
      to={{ pathname: '/people', search: lastPeopleSearch() }}
      onClick={(e) => {
        if (!cameFrom('/people') || e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        navigate(-1)
      }}
      className="tap mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted hover:text-ink"
    >
      <ArrowLeft size={15} /> People
    </Link>
  )
  if (!p)
    return (
      <>
        {back}
        <Empty>Person not found.</Empty>
      </>
    )
  if (hidden)
    return (
      <>
        {back}
        <Empty>This person may be living and is hidden. Turn off “Living people hidden” in the sidebar to view.</Empty>
      </>
    )

  function buildTimeline(person: Person): TimelineItem[] {
    const items: TimelineItem[] = []
    const b = birthDate(tree, person)
    const d = deathDate(tree, person)
    const age = (s?: number) => (s !== undefined && b?.sort !== undefined ? Math.floor(s - b.sort) : undefined)
    // Who else takes part in a fact: "with Ruth Lee (Witness), Agnes Boyle (Boarder)"
    const sharedWith = (e: TreeEvent) => {
      const others = sharedNames(tree, e, displayName, person.id)
      return others.length ? `with ${others.join(', ')}` : ''
    }
    const push = (e: TreeEvent, kind: TimelineItem['kind'], title: string, lead?: string) => {
      // A fact with no date still has its place in the story when RootsMagic was given a sort date for it
      const at = factOrder(e)
      if (at === undefined) return
      const dated = e.date.year !== undefined
      items.push({
        key: `e${e.id}-${title}`,
        sort: at,
        year: e.date.year ?? Math.floor(at),
        yearLabel: dated ? undefined : 'Undated',
        title,
        detail: [lead, e.date.display, e.details, sharedWith(e)].filter(Boolean).join(' · '),
        place: [e.site, tree.places[e.placeId ?? -1]?.name].filter(Boolean).join(', '),
        land: tree.places[e.placeId ?? -1] && indigenousLand(tree.places[e.placeId!].name),
        kind,
        age: dated ? age(e.date.sort) : undefined,
        citationIds: e.citationIds,
        proof: e.proof,
        private: e.private,
      })
    }
    for (const eid of person.eventIds) push(tree.events[eid], 'self', tree.events[eid].type)
    // Facts of other people that this person takes part in: a census of the household, a wedding they witnessed
    for (const { fact, role } of sharedFactsOf(tree, person)) {
      const owners = factOwners(tree, fact)
      if (owners.some(isHidden)) continue
      push(fact, 'self', `${fact.type} of ${owners.map(displayName).join(' & ')}`, `as ${role}`)
    }
    for (const { spouse, familyId } of spousesOf(tree, person.id)) {
      for (const eid of tree.families[familyId].eventIds) {
        const e = tree.events[eid]
        push(e, 'self', spouse ? `${e.type}: ${displayName(spouse)}` : e.type)
      }
      if (spouse) {
        const sd = deathDate(tree, spouse)
        if (sd?.sort !== undefined && (!d?.sort || sd.sort <= d.sort + 0.01))
          items.push({ key: `sd${spouse.id}`, sort: sd.sort, year: sd.year!, title: `Spouse ${displayName(spouse)} died`, detail: sd.display, kind: 'family', age: age(sd.sort) })
      }
    }
    // A birth in the life story is a child of their own; a stepchild or ward was born before they came into it
    for (const link of childLinks(tree, person.id)) {
      const c = link.child
      const cb = birthDate(tree, c)
      if (cb?.sort !== undefined && !isHidden(c) && (!link.tie || link.tie === 'adopted'))
        items.push({ key: `c${c.id}`, sort: cb.sort, year: cb.year!, title: `${childWord(link)} ${displayName(c)} born`, detail: cb.display, kind: 'family', age: age(cb.sort) })
    }
    for (const link of parentLinks(tree, person.id)) {
      const par = link.parent
      const pd = deathDate(tree, par)
      if (pd?.sort !== undefined && b?.sort !== undefined && pd.sort >= b.sort && (!d?.sort || pd.sort <= d.sort))
        items.push({ key: `pd${par.id}`, sort: pd.sort, year: pd.year!, title: `${parentWord(link)} ${displayName(par)} died`, detail: pd.display, kind: 'family', age: age(pd.sort) })
    }
    if (b?.year !== undefined) {
      const end = d?.year ?? (isLikelyLiving(tree, person) ? THIS_YEAR : b.year + 80)
      const countries = new Set<string>()
      for (const eid of person.eventIds) {
        const c = countryOf(tree.events[eid].placeId)
        if (c) countries.add(c)
      }
      for (const h of historyFor(b.year, end, countries, heritageConnections(tree, person)))
        items.push({
          key: `h${h.year}${h.title}`,
          // Ongoing events that began before birth are placed just after it
          sort: Math.max(h.year + 0.5, (b.sort ?? b.year) + 0.01),
          year: h.year,
          yearLabel: h.endYear ? `${h.year}–${h.endYear}` : undefined,
          title: h.title,
          detail: h.blurb,
          kind: 'history',
          icon: <Landmark size={14} />,
          age: Math.max(0, h.year - b.year),
          place: CATEGORY_LABEL[h.category],
        })
    }
    return items.sort((a, z) => a.sort - z.sort)
  }

  const siblings = siblingsOf(tree, p.id)
  const spouses = spousesOf(tree, p.id)
  const rel = homeId ? relationship(tree, homeId, p.id) : undefined
  const myIssues = issues.filter((i) => i.personId === p.id)
  const citations = [...new Set([...p.citationIds, ...p.eventIds.flatMap((e) => tree.events[e].citationIds)])].map((c) => tree.citations[c]).filter(Boolean)
  const facts = new Map<string, string>()
  for (const eid of p.eventIds) for (const [k, v] of Object.entries(parseDetailPairs(tree.events[eid].details))) if (['Religion', 'Occupation', 'Marital Status'].includes(k) && !facts.has(k)) facts.set(k, v)
  const occupation = p.eventIds.map((e) => tree.events[e]).find((e) => e.type === 'Occupation')?.details
  if (occupation && !facts.has('Occupation')) facts.set('Occupation', occupation)
  // The header names the job; a paragraph of notes stays with its event in the life story
  if (facts.has('Occupation')) facts.set('Occupation', occupationTitle(facts.get('Occupation')!))
  for (const f of recordedHeritage(tree, p)) facts.set(f.label, facts.has(f.label) ? `${facts.get(f.label)}, ${f.value}` : f.value)
  const namedIn = personRecordEvidence(tree, p)
  const disproven = Object.values(tree.disproven ?? {}).filter((e) => (e.ownerType === 'person' ? e.ownerId === p.id : p.spouseFamilyIds.includes(e.ownerId)))
  const media = p.mediaIds.map((m) => tree.media[m]).filter((m) => m?.blobKey && !isMediaHidden(m))
  const visibleTimeline = timeline.filter((t) => showHistory || t.kind !== 'history')
  const historyCount = timeline.filter((t) => t.kind === 'history').length
  const kinds = new Set(visibleTimeline.map((t) => t.kind))

  return (
    <>
      {back}
      <div className="card relative mb-6 overflow-hidden p-6 md:p-8">
        <div className="pointer-events-none absolute inset-0 opacity-60" style={{ background: 'radial-gradient(40rem 16rem at 0% 0%, var(--accent-soft), transparent 70%)' }} />
        <div className="relative flex flex-wrap items-center gap-4 sm:gap-6">
          <Avatar person={p} size={104} className="hidden sm:flex" />
          <Avatar person={p} size={64} className="sm:hidden" />
          <div className="min-w-0 flex-1 basis-[14rem]">
            <div className="flex flex-wrap items-center gap-2">
              {homeId && homeId !== p.id ? (
                <Link to={`/related?a=${homeId}&b=${p.id}`} className="tap inline-flex items-center rounded-full hover:underline" title="See the line between the home person and this one">
                  <Badge tone="accent">
                    {rel ? `${rel} · see how` : 'How are we related?'} <Handshake size={12} aria-hidden />
                  </Badge>
                </Link>
              ) : (
                rel && <Badge tone="accent">{rel}</Badge>
              )}
              {isLikelyLiving(tree, p) && <Badge tone="teal">Possibly living</Badge>}
              <Badge>#{p.id}</Badge>
            </div>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">{p.fullName}</h1>
            <div className="mt-1 text-muted">
              {lifespanLabel(tree, p)}
              {p.altNames.length > 0 && <span> · also known as {p.altNames.map((n) => (p.altNameKinds?.[n] ? `${n} (${p.altNameKinds[n]})` : n)).join(', ')}</span>}
              {!!p.privateNames?.length && (
                <span>
                  {' '}
                  · <Lock size={12} className="inline align-[-1px]" aria-hidden /> private name{p.privateNames.length === 1 ? '' : 's'}: {p.privateNames.join(', ')}
                </span>
              )}
              {p.nickname && <span> · “{p.nickname}”</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {[...facts.entries()].map(([k, v]) => (
                <span key={k}>
                  <span className="text-muted">{k}:</span> {v}
                </span>
              ))}
            </div>
            {namedIn && (
              <div className="mt-2 flex items-start gap-1.5 text-sm">
                <ScrollText size={14} className="mt-0.5 shrink-0 text-muted" />
                <span>
                  <span className="text-muted">In records:</span> {evidenceText(tree, namedIn).join('. ')}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-3">
            <Meter value={completenessById[p.id] ?? 0} />
            <div className="flex flex-wrap gap-2">
              <ButtonLink to={`/tree/${p.id}`}>
                <GitFork size={15} /> Tree
              </ButtonLink>
              <ButtonLink to={`/book/${p.id}`} title="A printable book of this person’s ancestors">
                <BookMarked size={15} /> Make a book
              </ButtonLink>
              {homeId !== p.id && (
                <Button onClick={() => setHomeId(p.id)} title="Make this person the home person for relationships and heritage">
                  <Home size={15} /> Set as home
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* min-w-0 on both columns: a long link title is cut short, where the column would otherwise grow to fit it */}
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <div className="min-w-0 space-y-4">
          <Card
            title="Life story"
            subtitle={showHistory ? 'Personal and family events alongside the history they lived through' : 'Personal and family events'}
            actions={
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={showHistory} onChange={(e) => setShowHistory(e.target.checked)} className="accent-[var(--accent)]" />
                Historical context
              </label>
            }
          >
            {visibleTimeline.length ? (
              <ol className="relative ml-3 border-l border-line">
                {visibleTimeline.map((t) => (
                  <li key={t.key} className="relative pb-5 pl-6 last:pb-0">
                    <span
                      className={cx(
                        'absolute -left-[7px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-4 ring-[var(--surface)]',
                        t.kind === 'self' ? 'bg-accent' : t.kind === 'family' ? 'bg-teal' : 'bg-amber',
                      )}
                    />
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-lg font-semibold tabular-nums">{t.yearLabel ?? t.year}</span>
                      <span className={cx('font-medium', t.kind === 'history' && 'text-amber')}>{t.title}</span>
                      <FactMarks proof={t.proof} isPrivate={t.private} />
                      {t.age !== undefined && t.age >= 0 && <span className="text-xs text-muted">{t.kind === 'history' && t.yearLabel && t.age === 0 ? 'during childhood' : `age ${t.age}`}</span>}
                    </div>
                    {t.detail && <div className={cx('mt-0.5 text-sm', t.kind === 'history' ? 'text-muted italic' : 'text-muted')}>{t.detail}</div>}
                    {t.place && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-faint">
                        {t.kind === 'history' ? <Landmark size={12} /> : <MapPin size={12} />}
                        {t.place}
                        {t.land && (
                          <span title={t.land} className="ml-1 rounded-md bg-surface-2 px-1.5 py-px font-medium text-muted">
                            Indigenous land<span className="sr-only">: {t.land}</span>
                          </span>
                        )}
                      </div>
                    )}
                    {t.citationIds &&
                      (t.citationIds.length ? (
                        <button
                          onClick={() => setCitesOpen(citesOpen === t.key ? undefined : t.key)}
                          aria-expanded={citesOpen === t.key}
                          className="tap mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted hover:text-ink"
                        >
                          <BookOpen size={12} /> {t.citationIds.length} source{t.citationIds.length === 1 ? '' : 's'}
                          <ChevronDown size={12} className={cx('transition', citesOpen === t.key && 'rotate-180')} />
                        </button>
                      ) : (
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-faint">
                          <BookOpen size={12} /> No source cited
                        </div>
                      ))}
                    {citesOpen === t.key && (
                      <ul className="mt-2 space-y-2.5 border-l-2 border-line pl-3 text-sm">
                        {t.citationIds!.map((c) => tree.citations[c] && <CitationItem key={c} citation={tree.citations[c]} />)}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>No dated events recorded.</Empty>
            )}
            {!showHistory && historyCount > 0 && (
              <button onClick={() => setShowHistory(true)} className="tap mt-4 flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-left text-sm text-muted hover:border-accent/60 hover:text-ink">
                <Landmark size={14} className="shrink-0 text-amber" />
                <span className="min-w-0 flex-1">
                  {historyCount} historical event{historyCount === 1 ? '' : 's'} during this life
                </span>
                <span className="font-medium text-accent-strong">Show</span>
              </button>
            )}
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted">
              {kinds.has('self') && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" /> Own life events</span>}
              {kinds.has('family') && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal" /> Family events</span>}
              {kinds.has('history') && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber" /> Historical context</span>}
            </div>
          </Card>

          {disproven.length > 0 && (
            <Card title="Disproven" subtitle="Marked disproven in RootsMagic, so nothing is worked out from these">
              <ul className="space-y-2 text-sm">
                {disproven.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-medium">{e.type}</span>
                    <FactMarks proof={e.proof} isPrivate={e.private} />
                    <span className="text-muted">{[e.date.display, e.details, e.site, tree.places[e.placeId ?? -1]?.name].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <NationRecords person={p} />

          <Card title="Places in this life" subtitle="Where recorded events happened">
            <LifeMap person={p} />
          </Card>

          {p.note && (
            <Card title="Notes" actions={<ScrollText size={16} className="text-muted" />}>
              <p className="whitespace-pre-line text-sm leading-relaxed">{p.note}</p>
            </Card>
          )}

          {media.length > 0 && <PersonMedia media={media} />}
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Family">
            {parentGroups(tree, p.id).map((g) => (
              <FamilyGroup key={g.heading} label={g.heading} people={g.people} />
            ))}
            <FamilyGroup label={`Siblings (${siblings.length})`} people={siblings} />
            {spouses.map(({ spouse, familyId }) => {
              const fam = tree.families[familyId]
              const marriage = fam.eventIds.map((e) => tree.events[e]).find((e) => e.type === 'Marriage')
              return (
                <div key={familyId} className="mt-3 rounded-xl border border-line p-2">
                  <div className="px-1.5 text-xs font-medium uppercase tracking-wider text-muted">
                    Spouse{marriage?.date.display ? ` · married ${marriage.date.display}` : ''}
                  </div>
                  {spouse ? <PersonChip person={spouse} /> : <div className="p-2 text-sm text-muted">Unknown spouse</div>}
                  {fam.childIds.length > 0 && (
                    <div className="ml-4 border-l border-line pl-2">
                      {fam.childIds.map((c) => (
                        <PersonChip key={c} person={tree.people[c]} size={28} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </Card>

          <div id="issues" className="scroll-mt-20 max-lg:scroll-mt-34">
            <Card title="Review findings" subtitle={myIssues.length ? `${myIssues.length} for this person` : undefined}>
              {myIssues.length ? (
                <ul className="space-y-2">
                  {myIssues.map((i) => (
                    <li key={i.id} className={cx('flex items-start gap-3 rounded-xl border border-line p-3', reviewed.has(i.id) && 'opacity-50')}>
                      <button onClick={() => toggleReviewed(i.id)} className="tap -m-2 inline-flex shrink-0 items-center justify-center rounded-lg text-muted hover:text-teal" title={reviewed.has(i.id) ? 'Mark as open' : 'Mark as reviewed'} aria-label={reviewed.has(i.id) ? 'Mark as open' : 'Mark as reviewed'}>
                        {reviewed.has(i.id) ? <CheckCircle2 size={18} className="text-teal" /> : <Circle size={18} />}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{RULES[i.rule].label}</span>
                          <SeverityBadge severity={i.severity} />
                        </div>
                        <FindingDetail issue={i} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 text-sm text-teal">
                  <CheckCircle2 size={16} /> No problems found.
                </p>
              )}
            </Card>
          </div>

          <div id="sources" className="scroll-mt-20 max-lg:scroll-mt-34">
            <Card title="Sources" subtitle={`${citations.length} citation${citations.length === 1 ? '' : 's'} for this person and their events`} actions={<BookOpen size={16} className="text-muted" />}>
              {citations.length ? (
                <ul className="scroll-thin max-h-96 space-y-3 overflow-y-auto text-sm">
                  {citations.map((c) => (
                    <CitationItem key={c.id} citation={c} />
                  ))}
                </ul>
              ) : (
                <Empty>No sources cited. A good research target.</Empty>
              )}
            </Card>
          </div>

          <Card title="Local history" subtitle="Notable events and institutions founded where they lived, from Wikidata" actions={<Landmark size={16} className="text-muted" />}>
            {!lifePlaces.length ? (
              <p className="text-sm text-muted">
                Needs located places.{' '}
                <Link to="/map" className="text-accent-strong hover:underline">
                  Locate places on the Map page
                </Link>
                .
              </p>
            ) : !localEvents ? (
              <>
                <p className="mb-3 text-sm text-muted">{lifePlaces.map((x) => x.name).join(', ')}</p>
                <Button
                  onClick={async () => {
                    const b = birthDate(tree, p)?.year
                    const d = deathDate(tree, p)?.year ?? (b !== undefined ? Math.min(THIS_YEAR, b + 90) : undefined)
                    if (b === undefined) return setLocal({ forId: p.id, state: 'error', events: [], error: 'A birth year is needed.' })
                    setLocal({ forId: p.id, state: 'loading', events: [] })
                    try {
                      setLocal({ forId: p.id, state: 'done', events: await localHistory(lifePlaces.map((x) => x.qid), b - 2, d!) })
                    } catch (err) {
                      setLocal({ forId: p.id, state: 'error', events: [], error: (err as Error).message })
                    }
                  }}
                >
                  Find local history
                </Button>
              </>
            ) : localEvents.state === 'loading' ? (
              <Loader2 size={18} className="animate-spin text-muted" />
            ) : localEvents.state === 'error' ? (
              <p className="text-sm text-rose">{localEvents.error}</p>
            ) : localEvents.events.length ? (
              <ul className="scroll-thin max-h-72 space-y-2 overflow-y-auto text-sm">
                {localEvents.events.map((e) => (
                  <li key={e.qid} className="flex gap-3">
                    <span className="w-10 shrink-0 font-display font-semibold tabular-nums">{e.year}</span>
                    <div className="min-w-0">
                      {e.url ? (
                        <a href={e.url} target="_blank" rel="noreferrer" className="font-medium hover:text-accent-strong">
                          {e.title}
                        </a>
                      ) : (
                        <span className="font-medium">{e.title}</span>
                      )}
                      {e.kind === 'founded' && <span className="text-muted"> founded</span>}
                      {e.description && <div className="truncate text-xs text-muted">{e.description}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing notable recorded for these places during this lifetime.</p>
            )}
            {localEvents?.state === 'done' && localEvents.events.length > 0 && <p className="mt-3 text-xs text-muted">Also added to the life story.</p>}
            <p className="mt-3 text-[11px] text-faint">Only place IDs and years are sent to wikidata.org.</p>
          </Card>

          <SurnameCard key={p.surname} surname={p.surname} />

          <Card title="Keep researching" subtitle="Free sites, searched for this person" actions={<Sparkles size={16} className="text-muted" />}>
            {!!p.urls?.length && (
              <div className="mb-3 border-b border-line pb-3">
                <div className="mb-1 text-xs font-medium text-muted">Web links kept in {keptIn(tree)}</div>
                <WebLinks links={p.urls} />
              </div>
            )}
            <ul className="space-y-1">
              {researchLinks(tree, p).map((l) => (
                <li key={l.name}>
                  <a href={l.url} target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-xl p-2 hover:bg-surface-2">
                    <ExternalLink size={15} className="mt-0.5 text-accent-strong" />
                    <div>
                      <div className="text-sm font-medium">{l.name}</div>
                      <div className="text-xs text-muted">{l.description}</div>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </Card>

        </div>
      </div>
    </>
  )
}

/** One citation: its source, where in the source, and any online record links. One with no link of its own shows where its source is online. */
function CitationItem({ citation: c }: { citation: Citation }) {
  const { tree } = useLoadedTree()
  const source = tree.sources[c.sourceId]
  return (
    <li>
      <div className="font-medium">{source?.name ?? 'Unknown source'}</div>
      {c.page && <div className="line-clamp-2 text-xs text-muted">{c.page}</div>}
      {c.text && <CitationText label="What the record says" text={c.text} />}
      {c.comments && <CitationText label="Comments" text={c.comments} />}
      {c.urls.length ? <WebLinks links={c.urls.slice(0, 2)} unnamed="Record link" /> : <WebLinks links={source?.urls?.slice(0, 1) ?? []} unnamed="Source online" />}
    </li>
  )
}

function FamilyGroup({ label, people }: { label: string; people: Person[] }) {
  if (!people.length) return null
  return (
    <div className="mb-2">
      <div className="px-1.5 text-xs font-medium uppercase tracking-wider text-muted">{label}</div>
      {people.map((x) => (
        <PersonChip key={x.id} person={x} />
      ))}
    </div>
  )
}

function SurnameCard({ surname }: { surname: string }) {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle')
  const [data, setData] = useState<WikiSummary | null>(null)
  if (!surname) return null
  return (
    <Card title={`The ${surname} name`} subtitle="Origin and meaning from Wikipedia" actions={<Globe2 size={16} className="text-muted" />}>
      {state === 'idle' && (
        <Button
          onClick={async () => {
            setState('loading')
            setData(await surnameSummary(surname))
            setState('done')
          }}
        >
          Look up surname origin
        </Button>
      )}
      {state === 'loading' && <Loader2 size={18} className="animate-spin text-muted" />}
      {state === 'done' &&
        (data ? (
          <div className="flex gap-3">
            {data.thumbnail && <img src={data.thumbnail} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
            <div>
              <p className="line-clamp-6 text-sm leading-relaxed">{data.extract}</p>
              <a href={data.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-accent-strong hover:underline">
                Read on Wikipedia <ExternalLink size={11} />
              </a>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">Wikipedia has no surname article for {surname}.</p>
        ))}
      <p className="mt-3 text-[11px] text-faint">Only the surname is sent to wikipedia.org.</p>
    </Card>
  )
}

function PersonMedia({ media }: { media: Media[] }) {
  const { tree, displayName } = useLoadedTree()
  // The list as it was when the viewer opened, so a picture that is re-filed stays in view
  const [open, setOpen] = useState<{ items: Media[]; index: number }>()
  const contextOf = useCallback((m: Media) => describeMedia(tree, m, (id) => displayName(tree.people[id])), [tree, displayName])
  const sorted = useMemo(() => [...media].sort((a, b) => (a.category === 'portrait' ? 0 : 1) - (b.category === 'portrait' ? 0 : 1)), [media])
  const photos = sorted.filter((m) => m.category === 'portrait').length
  return (
    <Card title="Photos & records" subtitle={`${photos} photo${photos === 1 ? '' : 's'}, ${sorted.length - photos} record or document image${sorted.length - photos === 1 ? '' : 's'}`}>
      <div className="columns-2 gap-3 sm:columns-3">
        {sorted.map((m, i) => (
          <MediaTile key={m.id} m={m} ctx={contextOf(m)} onOpen={() => setOpen({ items: sorted, index: i })} />
        ))}
      </div>
      {open && <MediaLightbox items={open.items} index={open.index} onIndex={(index) => setOpen({ items: open.items, index })} onClose={() => setOpen(undefined)} contextOf={contextOf} />}
    </Card>
  )
}
