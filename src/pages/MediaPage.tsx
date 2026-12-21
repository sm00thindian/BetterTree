import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { liveSearchParams } from '../components/urlState'
import { Search } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { Empty, PageHeader, cx, Select } from '../components/ui'
import { CATEGORY_INFO, MediaLightbox, MediaTile, describeMedia, mediaTitle, type MediaContext } from '../components/MediaViewer'
import type { Media } from '../lib/model'
import { mediaGroup, mediaLabel } from '../lib/mediakind'

type Cat = Media['category'] | 'all'
type GroupBy = 'none' | 'kind' | 'source' | 'person' | 'decade'

export function MediaPage() {
  const { tree, isMediaHidden, displayName } = useLoadedTree()
  const [params, setParams] = useSearchParams()
  const cat = (params.get('cat') as Cat) || 'portrait'
  const [q, setQ] = useState('')
  // Records are grouped by what they record until the viewer picks another grouping
  const [groupChoice, setGroupBy] = useState<GroupBy>()
  const groupBy = groupChoice ?? (cat === 'record' ? 'kind' : 'none')
  // The list as it was when the viewer opened, so a picture that is re-filed stays in view
  const [open, setOpen] = useState<{ items: Media[]; index: number }>()

  const all = useMemo(
    () => Object.values(tree.media).filter((m) => m.blobKey && !isMediaHidden(m)),
    [tree, isMediaHidden],
  )
  const ctxById = useMemo(() => {
    const m = new Map<number, MediaContext>()
    for (const x of all) m.set(x.id, describeMedia(tree, x, (id) => displayName(tree.people[id])))
    return m
  }, [all, tree, displayName])
  const contextOf = useCallback((m: Media) => ctxById.get(m.id) ?? describeMedia(tree, m, (id) => displayName(tree.people[id])), [ctxById, tree, displayName])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length }
    for (const m of all) c[m.category] = (c[m.category] ?? 0) + 1
    return c
  }, [all])

  const items = useMemo(() => {
    const needle = q.toLowerCase().trim()
    return all
      .filter((m) => cat === 'all' || m.category === cat)
      .filter((m) => {
        if (!needle) return true
        const c = ctxById.get(m.id)!
        const hay = [mediaTitle(m, c), mediaLabel(m), m.caption, m.description, c.headline, c.source, ...c.supports, ...c.places, ...m.personIds.map((id) => tree.people[id]?.fullName)].join(' ').toLowerCase()
        return needle.split(/\s+/).every((t) => hay.includes(t))
      })
      .sort((a, b) => (ctxById.get(a.id)!.year ?? 9999) - (ctxById.get(b.id)!.year ?? 9999))
  }, [all, cat, q, ctxById, tree])

  const groups = useMemo(() => {
    if (groupBy === 'none') return [{ key: '', title: '', items }]
    const m = new Map<string, Media[]>()
    const order = new Map<string, number>()
    for (const x of items) {
      const c = ctxById.get(x.id)!
      const kind = mediaGroup(x)
      order.set(kind.title, kind.order)
      const keys =
        groupBy === 'kind'
          ? [kind.title]
          : groupBy === 'source'
          ? [c.source ?? (x.category === 'portrait' ? 'Family photos' : 'No source')]
          : groupBy === 'decade'
            ? [c.year ? `${Math.floor(c.year / 10) * 10}s` : 'Undated']
            : x.personIds.length
              ? x.personIds.slice(0, 1).map((id) => displayName(tree.people[id]))
              : ['Not linked to anyone']
      for (const k of keys) m.set(k, [...(m.get(k) ?? []), x])
    }
    return [...m.entries()]
      .sort((a, b) => (groupBy === 'decade' ? a[0].localeCompare(b[0]) : groupBy === 'kind' ? order.get(a[0])! - order.get(b[0])! : b[1].length - a[1].length))
      .map(([key, its]) => ({ key, title: key, items: its }))
  }, [groupBy, items, ctxById, tree, displayName])
  const flat = groups.flatMap((g) => g.items)

  const setCat = (c: Cat) => {
    const n = liveSearchParams()
    n.set('cat', c)
    setParams(n, { replace: true })
  }

  return (
    <>
      <PageHeader title="Media" subtitle={CATEGORY_INFO[cat === 'all' ? 'portrait' : cat] && cat !== 'all' ? CATEGORY_INFO[cat].blurb : 'Everything in the backup'} />

      <div className="scroll-thin -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {(['portrait', 'record', 'document', 'other', 'all'] as Cat[]).map((c) => {
          if (c !== 'all' && c !== 'portrait' && !counts[c]) return null
          const Icon = c === 'all' ? null : CATEGORY_INFO[c].icon
          return (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={cx(
                'inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition',
                cat === c ? 'border-accent bg-accent-soft text-accent-strong' : 'border-line text-muted hover:text-ink',
              )}
            >
              {Icon && <Icon size={15} />}
              {c === 'all' ? 'All' : CATEGORY_INFO[c].label}
              <span className="tabular-nums opacity-70">{counts[c] ?? 0}</span>
            </button>
          )
        })}
      </div>

      <div className="card mb-5 flex flex-wrap items-center gap-3 p-3">
        <div className="field flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3">
          <Search size={15} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, places, sources…" aria-label="Search media" className="h-10 flex-1 bg-transparent text-sm placeholder:text-faint" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Group by
          <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
            <option value="none">Nothing (by year)</option>
            <option value="kind">What it is</option>
            <option value="person">Person</option>
            <option value="source">Source</option>
            <option value="decade">Decade</option>
          </Select>
        </label>
      </div>

      {cat === 'record' && (
        <p className="mb-4 rounded-xl border border-line bg-surface-2 p-3 text-sm text-muted">
          These are images of records: census sheets, registers, certificates. Open one to see what it records and for whom. If one is really a photo, open it and change “Filed as”.
        </p>
      )}

      {flat.length ? (
        groups.map((g) => (
          <section key={g.key} className="mb-6">
            {g.title && (
              <h2 className="mb-3 flex items-baseline gap-2 font-display text-lg font-semibold">
                {g.title} <span className="text-sm font-normal text-muted">{g.items.length}</span>
              </h2>
            )}
            <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
              {g.items.map((m) => (
                <MediaTile key={`${g.key}-${m.id}`} m={m} ctx={ctxById.get(m.id)!} onOpen={() => setOpen({ items: flat, index: flat.indexOf(m) })} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <Empty>{all.length ? 'Nothing matches.' : 'No media in this tree. Import a full .rmbackup (not a bare .rmtree) to include photos.'}</Empty>
      )}
      {open && <MediaLightbox items={open.items} index={open.index} onIndex={(index) => setOpen({ items: open.items, index })} onClose={() => setOpen(undefined)} contextOf={contextOf} />}
    </>
  )
}
