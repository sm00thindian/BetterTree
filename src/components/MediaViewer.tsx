import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Image as ImageIcon, MapPin, ScrollText, Users, X } from 'lucide-react'
import type { Media, TreeData } from '../lib/model'
import { canOpenInTab, useLoadedTree, useMediaHtml, useMediaUrl } from '../state/TreeContext'
import { PersonChip, Select, cx } from './ui'
import { MEDIA_CHOICES, choiceLabel, choiceOf, mediaLabel, type MediaChoice } from '../lib/mediakind'
import { useFocusTrap } from './useFocusTrap'
import { factOf, factOwnerIds, keptIn } from '../lib/tree'
import { CitationText } from './CitationText'

export const CATEGORY_INFO: Record<Media['category'], { label: string; icon: typeof ImageIcon; blurb: string }> = {
  portrait: { label: 'Photos', icon: ImageIcon, blurb: 'Pictures attached to people, families or life events' },
  record: { label: 'Records', icon: ScrollText, blurb: 'Images of census pages, certificates and registers, grouped by what they record' },
  document: { label: 'Documents', icon: FileText, blurb: 'Saved web pages and other files' },
  other: { label: 'Unattached', icon: ImageIcon, blurb: 'Files in the backup that aren’t linked to anyone' },
}

export interface MediaContext {
  /** One-line answer to “what is this?” */
  headline: string
  /** Source title for record images */
  source?: string
  page?: string
  /** What the record says, as the owner copied it out */
  text?: string
  /** What the item supports, e.g. "Birth of Jane Doe, 1890" */
  supports: string[]
  places: string[]
  urls: { name: string; url: string }[]
  year?: number
}

/** Explain a media item from its RootsMagic links. */
export function describeMedia(t: TreeData, m: Media, name: (id: number) => string): MediaContext {
  const supports: string[] = []
  const places = new Set<string>()
  const urls: { name: string; url: string }[] = []
  // Where the source itself is online: shown after the links of the record the picture is of
  const sourceUrls: { name: string; url: string }[] = []
  const online = (sourceId: number) => sourceUrls.push(...(t.sources[sourceId]?.urls ?? []).map((u) => ({ ...u, name: u.name || 'Source online' })))
  let source: string | undefined
  let page: string | undefined
  let text: string | undefined
  let year = m.date?.year
  const evText = (eid: number) => {
    const e = factOf(t, eid)
    if (!e) return undefined
    const who = factOwnerIds(t, e).map(name).join(' & ')
    // Nothing is worked out from a disproven fact, so it lends the picture neither its place nor its year
    if (!t.events[eid]) return `${e.type} of ${who}, marked disproven`
    if (e.placeId && t.places[e.placeId]) places.add(t.places[e.placeId].name)
    year ??= e.date.year
    return `${e.type} of ${who}${e.date.display ? `, ${e.date.display}` : ''}`
  }
  for (const l of m.links) {
    if (l.type === 'event') {
      const s = evText(l.eventId)
      if (s) supports.push(s)
    } else if (l.type === 'family') {
      const f = t.families[l.familyId]
      if (f) supports.push(`Family of ${[f.fatherId, f.motherId].filter(Boolean).map((id) => name(id!)).join(' & ')}`)
    } else if (l.type === 'citation') {
      const c = t.citations[l.citationId]
      if (!c) continue
      source ??= t.sources[c.sourceId]?.name
      page ??= c.page
      text ??= c.text
      urls.push(...c.urls)
      online(c.sourceId)
      for (const e of Object.values(t.events)) if (e.citationIds.includes(c.id)) supports.push(evText(e.id)!)
      for (const p of Object.values(t.people)) if (p.citationIds.includes(c.id)) supports.push(`Facts about ${name(p.id)}`)
    } else if (l.type === 'source') {
      source ??= t.sources[l.sourceId]?.name
      online(l.sourceId)
    } else if (l.type === 'place') {
      if (t.places[l.placeId]) places.add(t.places[l.placeId].name)
    }
  }
  const direct = m.links.filter((l) => l.type === 'person').map((l) => name((l as { personId: number }).personId))
  const names = `${direct.slice(0, 3).join(', ')}${direct.length > 3 ? ` and ${direct.length - 3} more` : ''}`
  let headline: string
  if (m.category === 'record') {
    // Says what it records when that is known: "Baptism record from …"
    const noun = m.recordOf ? mediaLabel(m) : 'Record image'
    headline = source ? `${noun} from “${source}”` : m.links.some((l) => l.type === 'citation') ? `${noun} backing up a citation` : direct.length ? `${noun} for ${names}` : noun
  } else if (m.category === 'document') headline = source ? `Saved document from “${source}”` : 'Saved document'
  else if (direct.length) headline = `${m.gravestone ? 'Gravestone of' : 'Photo of'} ${names}`
  else if (supports.length) headline = `Picture for ${supports[0]}`
  else headline = 'Not attached to anyone in the tree'
  // One address is listed once: the same link is often kept on several records of a source
  const links = [...urls, ...sourceUrls].filter((u, i, all) => all.findIndex((o) => o.url === u.url) === i)
  return { headline, source, page, text, supports: [...new Set(supports)].slice(0, 12), places: [...places], urls: links.slice(0, 3), year }
}

/** Human-friendly title: caption, else a cleaned file name, else the headline. */
export function mediaTitle(m: Media, ctx?: MediaContext) {
  if (m.caption && !/^\d[\d_]+\w*$/.test(m.caption)) return m.caption
  if (ctx?.source) return ctx.source
  const base = m.file.replace(/\.[a-z0-9]+$/i, '')
  // Ancestry/Facebook style numeric file names carry no meaning
  if (/^[\w-]*\d{5,}[\w-]*$/.test(base)) return ctx?.headline ?? 'Untitled'
  return base.replace(/[_-]+/g, ' ')
}

export function MediaTile({ m, ctx, onOpen }: { m: Media; ctx: MediaContext; onOpen: () => void }) {
  const url = useMediaUrl(m.thumbKey, m.blobKey)
  const Info = CATEGORY_INFO[m.category]
  return (
    <button onClick={onOpen} className="group mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-line bg-surface text-left transition hover:border-accent/60 sm:mb-4">
      <div className="relative">
        {m.kind === 'image' ? (
          url ? <img src={url} alt={mediaTitle(m, ctx)} loading="lazy" className="w-full" /> : <div className="aspect-[4/3] animate-pulse bg-surface-2" />
        ) : (
          <div className="flex aspect-[4/3] items-center justify-center bg-surface-2 text-muted">
            <FileText size={32} />
          </div>
        )}
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          <Info.icon size={11} /> {mediaLabel(m)}
        </span>
        {ctx.year && <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">{ctx.year}</span>}
      </div>
      <div className="p-3">
        <div className="line-clamp-2 text-sm font-medium">{mediaTitle(m, ctx)}</div>
        <div className="mt-0.5 line-clamp-2 text-xs text-muted">{m.category === 'record' && ctx.supports[0] ? ctx.supports[0] : ctx.headline}</div>
      </div>
    </button>
  )
}

function Row({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 text-sm">
      <Icon size={15} className="mt-0.5 shrink-0 text-muted" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Full-screen viewer with context panel; arrow keys / buttons step through `items`. */
export function MediaLightbox({ items, index, onIndex, onClose, contextOf }: { items: Media[]; index: number; onIndex: (i: number) => void; onClose: () => void; contextOf: (m: Media) => MediaContext }) {
  const { tree, isHidden, mediaChoices, setMediaChoice } = useLoadedTree()
  // `items` is the list as it was when the viewer opened, so a picture stays in view after it is re-filed. Its current details come from the tree.
  const m = tree.media[items[index].id] ?? items[index]
  const choice = choiceOf(m)
  const url = useMediaUrl(m.blobKey)
  const thumb = useMediaUrl(m.thumbKey)
  const html = useMediaHtml(m.kind === 'image' ? undefined : url)
  const ctx = useMemo(() => contextOf(m), [m, contextOf])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && index < items.length - 1) onIndex(index + 1)
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, items.length, onIndex, onClose])
  const people = m.personIds.map((id) => tree.people[id]).filter((p) => p && !isHidden(p))
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef)

  return (
    <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur md:flex-row" role="dialog" aria-modal="true" aria-label={mediaTitle(m, ctx)}>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 md:p-6" onClick={onClose}>
        {m.kind === 'image' ? (
          (url ?? thumb) && <img src={url ?? thumb} alt={mediaTitle(m, ctx)} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
        ) : html !== undefined ? (
          // A saved web page is shown from its text in a frame with no scripts and no origin, never from a URL
          <iframe srcDoc={html} sandbox="" title={mediaTitle(m, ctx)} className="h-full w-full rounded-lg bg-white" onClick={(e) => e.stopPropagation()} />
        ) : url && canOpenInTab(url) ? (
          <iframe src={url} sandbox="" title={mediaTitle(m, ctx)} className="h-full w-full rounded-lg bg-white" onClick={(e) => e.stopPropagation()} />
        ) : null}
        {index > 0 && (
          <button onClick={(e) => { e.stopPropagation(); onIndex(index - 1) }} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20" aria-label="Previous">
            <ChevronLeft size={22} />
          </button>
        )}
        {index < items.length - 1 && (
          <button onClick={(e) => { e.stopPropagation(); onIndex(index + 1) }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20" aria-label="Next">
            <ChevronRight size={22} />
          </button>
        )}
        <button onClick={onClose} className="absolute right-3 top-3 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 md:hidden" aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <aside className="scroll-thin max-h-[45vh] w-full shrink-0 overflow-y-auto border-t border-line bg-surface p-5 md:max-h-none md:w-[360px] md:border-l md:border-t-0">
        <div className="flex items-start justify-between gap-2">
          <div className="text-xs font-medium uppercase tracking-wider text-accent-strong">{mediaLabel(m)}</div>
          <button onClick={onClose} className="hidden text-muted hover:text-ink md:block" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <h3 className="mt-1 font-display text-xl font-semibold">{mediaTitle(m, ctx)}</h3>
        <p className="mt-1 text-sm text-muted">{ctx.headline}.</p>
        {choice && (
          <div className="mt-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-muted">
                Filed as
                <Select compact value={choice} onChange={(e) => setMediaChoice(m.id, e.target.value as MediaChoice)}>
                  {MEDIA_CHOICES.map((c) => (
                    <option key={c} value={c}>
                      {choiceLabel(c)}
                    </option>
                  ))}
                </Select>
              </label>
              {m.id in mediaChoices && (
                <button onClick={() => setMediaChoice(m.id)} className="text-accent-strong hover:underline">
                  Reset
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-faint">Worked out from its caption, dates and what it is attached to. Change it if that is wrong. Only photos are used as someone’s picture.</p>
          </div>
        )}
        <div className="mt-4 space-y-3">
          {ctx.source && (
            <Row icon={BookOpen}>
              <div className="font-medium">{ctx.source}</div>
              {ctx.page && <div className="text-xs text-muted">{ctx.page}</div>}
              {ctx.text && <CitationText label="What the record says" text={ctx.text} />}
            </Row>
          )}
          {(m.date?.display || ctx.year) && <Row icon={CalendarDays}>{m.date?.display || ctx.year}</Row>}
          {ctx.places.length > 0 && <Row icon={MapPin}>{ctx.places.join(' · ')}</Row>}
          {m.description && <p className="text-sm">{m.description}</p>}
        </div>
        {ctx.supports.length > 0 && (
          <div className="mt-5">
            <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">{m.category === 'record' ? 'Evidence for' : 'Attached to'}</div>
            <ul className="space-y-1 text-sm">
              {ctx.supports.map((s) => (
                <li key={s} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        {people.length > 0 && (
          <div className="mt-5">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted">
              <Users size={13} /> People
            </div>
            {people.map((p) => (
              <PersonChip key={p.id} person={p} size={30} />
            ))}
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          {ctx.urls.map((u) => (
            <a key={u.url} href={u.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-strong hover:underline">
              <ExternalLink size={13} /> {u.name || 'Online record'}
            </a>
          ))}
          {url &&
            (canOpenInTab(url) ? (
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-strong hover:underline">
                <ExternalLink size={13} /> Full size
              </a>
            ) : (
              <a href={url} download={m.file || 'file'} className="inline-flex items-center gap-1 text-accent-strong hover:underline">
                <Download size={13} /> Download
              </a>
            ))}
        </div>
        <div className={cx('mt-5 border-t border-line pt-3 text-xs text-faint')}>
          {index + 1} of {items.length} · original file {m.file}
          {m.category === 'other' && (
            <div className="mt-1">
              Not linked to anyone. Attach it in {keptIn(tree)}, or remove it if it isn’t needed. <Link to="/review" className="text-accent-strong hover:underline">Review</Link>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
