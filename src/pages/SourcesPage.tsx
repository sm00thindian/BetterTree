import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ExternalLink, Search } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { useUrlText } from '../components/urlState'
import { Badge, Card, PageHeader, PersonChip, Stat } from '../components/ui'
import { plural } from '../lib/text'
import { personHasSources } from '../lib/quality'
import type { Person } from '../lib/model'

export function SourcesPage() {
  const { tree, isHidden } = useLoadedTree()
  // The search text lives in the URL, so search results can link straight to a source
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [qText, setQText] = useUrlText(q)
  const setQ = (v: string) => {
    setQText(v)
    setParams(v ? { q: v } : {}, { replace: true })
  }
  const [openId, setOpenId] = useState<number>()

  // citationId → people it supports (directly or through their events)
  const citedPeople = useMemo(() => {
    const m = new Map<number, Set<number>>()
    const add = (cid: number, pid: number) => m.set(cid, (m.get(cid) ?? new Set()).add(pid))
    for (const p of Object.values(tree.people)) for (const c of p.citationIds) add(c, p.id)
    for (const e of Object.values(tree.events)) {
      const pids = e.ownerType === 'person' ? [e.ownerId] : [tree.families[e.ownerId]?.fatherId, tree.families[e.ownerId]?.motherId].filter((x): x is number => !!x)
      for (const c of e.citationIds) for (const pid of pids) add(c, pid)
    }
    return m
  }, [tree])

  const sources = useMemo(
    () =>
      Object.values(tree.sources)
        .map((s) => {
          const people = new Set<number>()
          for (const c of s.citationIds) for (const p of citedPeople.get(c) ?? []) people.add(p)
          return { s, people: [...people] }
        })
        .filter(({ s }) => !q || s.name.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.people.length - a.people.length),
    [tree, citedPeople, q],
  )
  const sourced = Object.values(tree.people).filter((p) => personHasSources(tree, p)).length
  const total = Object.keys(tree.people).length
  const linkCount = Object.values(tree.citations).reduce((a, c) => a + c.urls.length, 0) + Object.values(tree.sources).reduce((a, s) => a + (s.urls?.length ?? 0), 0)

  return (
    <>
      <PageHeader title="Sources" subtitle="The evidence behind the tree" />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Sources" value={Object.keys(tree.sources).length} />
        <Stat label="Citations" value={Object.keys(tree.citations).length.toLocaleString()} />
        <Stat label="People sourced" value={`${Math.round((sourced / total) * 100)}%`} hint={`${sourced} of ${total}`} />
        <Stat label="Online record links" value={linkCount} />
      </div>
      <div className="card field mb-4 flex items-center gap-2 px-3">
        <Search size={15} className="text-muted" />
        <input value={qText} onChange={(e) => setQ(e.target.value)} placeholder="Search sources" aria-label="Search sources" className="h-11 flex-1 bg-transparent text-sm placeholder:text-faint" />
      </div>
      <div className="space-y-2">
        {sources.map(({ s, people }) => (
          <Card key={s.id} className="!p-0">
            <button onClick={() => setOpenId(openId === s.id ? undefined : s.id)} className="flex w-full items-center gap-3 p-4 text-left">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{s.name}</div>
                <div className="truncate text-xs text-muted">{[s.author, s.publisher].filter(Boolean).join(' · ')}</div>
              </div>
              <Badge tone="accent">{plural(s.citationIds.length, 'citation')}</Badge>
              <Badge>{plural(people.length, 'person', 'people')}</Badge>
            </button>
            {openId === s.id && (
              <div className="grid gap-x-4 border-t border-line p-3 sm:grid-cols-2 lg:grid-cols-3">
                {people
                  .map((id) => tree.people[id])
                  .filter((p): p is Person => !!p && !isHidden(p))
                  .map((p) => (
                    <PersonChip key={p.id} person={p} size={28} />
                  ))}
                {/* The source's own links first, then those of its records */}
                {[...(s.urls ?? []).map((u) => ({ ...u, name: u.name || 'Source online' })), ...s.citationIds.flatMap((c) => tree.citations[c]?.urls ?? [])].slice(0, 6).map((u, i) => (
                  <a key={i} href={u.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 p-2 text-xs text-accent-strong hover:underline">
                    <ExternalLink size={12} /> {u.name || 'Record'}
                  </a>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  )
}
