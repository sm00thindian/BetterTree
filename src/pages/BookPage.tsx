import { TODAY } from '../lib/now'
import { memo, useCallback, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Printer } from 'lucide-react'
import { useLoadedTree, useMediaUrl } from '../state/TreeContext'
import type { Person, TreeData } from '../lib/model'
import { narrative } from '../lib/narrative'
import { birthDate, childrenOf, fatherOf, isLikelyLiving, lifespanLabel, motherOf } from '../lib/tree'
import { readPref, writePref } from '../lib/storage'
import { hasPrivate, withoutPrivate } from '../lib/privacy'
import { PersonPicker } from '../components/PersonPicker'
import { PrivateNotKnown } from '../components/PrivateNotKnown'
import { Button, PageHeader, Segmented, primaryImageKey, Select } from '../components/ui'
import { Logo } from '../components/Logo'

// A print-ready "family book": cover, pedigree, then one page per ancestor in
// Ahnentafel order (1 = subject, 2n = father, 2n+1 = mother). Living people are
// left out by default so the PDF can be shared safely.

const GEN_NAMES = ['Subject', 'Parents', 'Grandparents', 'Great-grandparents']
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
const genName = (g: number) => GEN_NAMES[g] ?? `${ordinal(g - 2)} great-grandparents`

const coverField = 'mt-1 block h-9 w-full rounded-xl border border-line bg-surface-2 px-3 text-ink placeholder:text-faint'

/** What the viewer wrote for the cover, for each person a book was made about. Either may be left to the usual wording. */
type Covers = Record<number, { title?: string; line?: string }>

function ahnentafel(t: TreeData, rootId: number, gens: number) {
  const out: { n: number; gen: number; p: Person }[] = []
  const walk = (pid: number, n: number, gen: number) => {
    if (gen > gens || out.some((x) => x.p.id === pid && x.n === n)) return
    out.push({ n, gen, p: t.people[pid] })
    const f = fatherOf(t, pid)
    const m = motherOf(t, pid)
    if (f) walk(f.id, n * 2, gen + 1)
    if (m) walk(m.id, n * 2 + 1, gen + 1)
  }
  walk(rootId, 1, 0)
  return out.sort((a, b) => a.n - b.n)
}

export function BookPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { tree: full, homeId, displayName, activeMeta } = useLoadedTree()
  // A book is made to be handed on, so what the owner marked private in RootsMagic stays out unless they ask for it
  const [withPrivate, setWithPrivate] = useState(false)
  const anyPrivate = useMemo(() => hasPrivate(full), [full])
  const tree = useMemo(() => (anyPrivate && !withPrivate ? withoutPrivate(full) : full), [full, anyPrivate, withPrivate])
  const subjectId = id && tree.people[Number(id)] ? Number(id) : homeId!
  const [gens, setGens] = useState(4)
  const [living, setLiving] = useState<'exclude' | 'include'>('exclude')
  const [photos, setPhotos] = useState(true)
  const [sources, setSources] = useState(true)

  const coverKey = `book:${activeMeta?.id}`
  const [covers, setCovers] = useState<Covers>(() => readPref(coverKey, {}))
  const cover = covers[subjectId] ?? {}
  const setCover = (change: Covers[number]) => {
    const next = { ...covers, [subjectId]: { ...cover, ...change } }
    setCovers(next)
    writePref(coverKey, next)
  }

  const entries = useMemo(() => ahnentafel(tree, subjectId, gens), [tree, subjectId, gens])
  const hidden = useCallback((p: Person) => living === 'exclude' && isLikelyLiving(tree, p), [living, tree])
  const name = useCallback((p?: Person) => (!p ? 'Unknown' : hidden(p) ? 'a living person' : displayName(p)), [hidden, displayName])
  const subject = tree.people[subjectId]
  const visible = useMemo(() => entries.filter((e) => !hidden(e.p)), [entries, hidden])
  const usualTitle = `The ${subject?.surname || 'Family'} Family`
  // Someone left out as living is not the way to introduce a book
  const usualLine = subject && hidden(subject) ? `${gens} generations of ancestors` : `Ancestors of ${name(subject)}, ${gens} generations`

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Family book"
          subtitle="A printable book of ancestors. Use Print and choose “Save as PDF” to make a file you can share."
          actions={
            <Button variant="primary" onClick={() => window.print()}>
              <Printer size={15} /> Print / Save PDF
            </Button>
          }
        />
        <PrivateNotKnown what="book printed" className="mb-4" />
        <div className="card mb-6 flex flex-wrap items-center gap-4 p-4 text-sm">
          <div className="flex w-full items-center gap-2 text-muted sm:w-auto">
            About
            <PersonPicker value={full.people[subjectId]} onChange={(pid) => navigate(`/book/${pid}`)} label="Whose ancestors the book is about" />
          </div>
          <label className="flex items-center gap-2 text-muted">
            Generations
            <Select value={gens} onChange={(e) => setGens(Number(e.target.value))} compact>
              {[2, 3, 4, 5, 6, 7, 8].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </label>
          <Segmented
            value={living}
            onChange={setLiving}
            options={[
              { value: 'exclude', label: 'Leave out living people' },
              { value: 'include', label: 'Include everyone' },
            ]}
          />
          <label className="flex items-center gap-2 text-muted">
            <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} className="accent-[var(--accent)]" /> Photos
          </label>
          <label className="flex items-center gap-2 text-muted">
            <input type="checkbox" checked={sources} onChange={(e) => setSources(e.target.checked)} className="accent-[var(--accent)]" /> Sources
          </label>
          {anyPrivate && (
            <label className="flex items-center gap-2 text-muted">
              <input type="checkbox" checked={withPrivate} onChange={(e) => setWithPrivate(e.target.checked)} className="accent-[var(--accent)]" /> Private facts and notes
            </label>
          )}
          <span className="text-muted">{visible.length} people · about {Math.ceil(visible.length / 2) + 2} pages</span>
          <div className="flex w-full flex-wrap gap-4 border-t border-line pt-4">
            <label className="min-w-56 flex-1 text-muted">
              Cover title
              <input value={cover.title ?? ''} onChange={(e) => setCover({ title: e.target.value })} placeholder={usualTitle} className={coverField} />
            </label>
            <label className="min-w-56 flex-1 text-muted">
              Line under the title
              <input value={cover.line ?? ''} onChange={(e) => setCover({ line: e.target.value })} placeholder={usualLine} className={coverField} />
            </label>
          </div>
        </div>
      </div>

      <article data-theme="light" className="book mx-auto max-w-[820px] rounded-2xl bg-white text-[#161b2e] shadow-2xl print:max-w-none print:rounded-none print:shadow-none">
        <section className="book-page flex min-h-[1000px] flex-col items-center justify-center p-16 text-center print:min-h-0 print:h-[25cm]">
          <Logo size={56} />
          <div className="mt-10 text-sm uppercase tracking-[0.3em] text-[#5b6482]">A family history</div>
          <h1 className="mt-4 max-w-full text-balance break-words font-display text-4xl font-semibold sm:text-6xl print:text-6xl">{cover.title?.trim() || usualTitle}</h1>
          <p className="mt-6 max-w-full break-words text-lg text-[#5b6482]">{cover.line?.trim() || usualLine}</p>
          <p className="mt-auto text-sm text-[#8d95ae]">Prepared {TODAY.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })} with BetterTree</p>
        </section>

        <BookPages t={tree} entries={entries} visible={visible} name={name} hidden={hidden} photos={photos} sources={sources} />
      </article>
    </>
  )
}

type Entry = ReturnType<typeof ahnentafel>[number]

/** Everything after the cover. Kept apart so that typing a cover title does not write a long book again at every letter. */
const BookPages = memo(function BookPages({ t, entries, visible, name, hidden, photos, sources }: { t: TreeData; entries: Entry[]; visible: Entry[]; name: (p?: Person) => string; hidden: (p: Person) => boolean; photos: boolean; sources: boolean }) {
  const byGen = new Map<number, Entry[]>()
  for (const e of entries) byGen.set(e.gen, [...(byGen.get(e.gen) ?? []), e])
  return (
    <>
      <section className="book-page p-12">
        <h2 className="font-display text-3xl font-semibold">Pedigree</h2>
        <p className="mt-1 text-sm text-[#5b6482]">Numbers follow the Ahnentafel system: a person’s father is ×2 and mother is ×2 + 1.</p>
        <div className="mt-6 space-y-5">
          {[...byGen.entries()].map(([g, list]) => (
            <div key={g}>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#6a4ce2]">{genName(g)}</div>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                {list.map((e) => (
                  <li key={e.n} className="flex gap-2">
                    <span className="w-8 shrink-0 text-right tabular-nums text-[#8d95ae]">{e.n}</span>
                    <span>
                      {name(e.p)}
                      {!hidden(e.p) && <span className="text-[#5b6482]"> {lifespanLabel(t, e.p)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {visible.map((e) => (
        <BookEntry key={`${e.n}-${e.p.id}`} t={t} n={e.n} gen={e.gen} p={e.p} name={name} hidden={hidden} photos={photos} sources={sources} />
      ))}
    </>
  )
})

function BookEntry({ t, n, gen, p, name, hidden, photos, sources }: { t: TreeData; n: number; gen: number; p: Person; name: (p?: Person) => string; hidden: (p: Person) => boolean; photos: boolean; sources: boolean }) {
  // A photo that also shows someone left out of the book is not used as this person's picture
  const img = useMediaUrl(photos ? primaryImageKey(t.media, p, (m) => m.personIds.some((id) => t.people[id] && hidden(t.people[id]))) : undefined)
  const story = narrative(t, p, name)
  const kids = childrenOf(t, p.id)
  const cites = [...new Set([...p.citationIds, ...p.eventIds.flatMap((id) => t.events[id].citationIds)])].map((c) => t.citations[c]).filter(Boolean)
  return (
    <section className="book-entry border-t border-[#dde2ef] p-12">
      <div className="flex items-start gap-6">
        {img && <img src={img} alt="" className="h-28 w-28 shrink-0 rounded-xl object-cover" />}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#6a4ce2]">
            {n}. {genName(gen)}
          </div>
          <h3 className="mt-1 font-display text-3xl font-semibold">{p.fullName}</h3>
          <div className="text-[#5b6482]">{lifespanLabel(t, p)}</div>
        </div>
      </div>
      <div className="mt-5 space-y-2 leading-relaxed">
        {story.length ? story.map((s, i) => <p key={i}>{s}</p>) : <p className="text-[#5b6482]">Few details are recorded for this person.</p>}
      </div>
      {kids.length > 0 && (
        <div className="mt-4 text-sm">
          <span className="font-semibold">Children: </span>
          {kids.map((k) => (hidden(k) ? 'a living person' : `${k.fullName}${birthDate(t, k)?.year ? ` (b. ${birthDate(t, k)!.year})` : ''}`)).join('; ')}
        </div>
      )}
      {p.note && <p className="mt-4 whitespace-pre-line border-l-2 border-[#dde2ef] pl-4 text-sm italic text-[#5b6482]">{p.note}</p>}
      {sources && cites.length > 0 && (
        <div className="mt-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8d95ae]">Sources</div>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-xs text-[#5b6482]">
            {cites.slice(0, 10).map((c) => (
              <li key={c.id}>
                {t.sources[c.sourceId]?.name}
                {c.page ? `. ${c.page}` : ''}
              </li>
            ))}
            {cites.length > 10 && <li>and {cites.length - 10} more</li>}
          </ol>
        </div>
      )}
    </section>
  )
}
