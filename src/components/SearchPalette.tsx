import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BookOpen, MapPin, Search, Users } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import type { Person } from '../lib/model'
import { readRecent } from '../lib/recent'
import { searchTree } from '../lib/search'
import { lifespanLabel } from '../lib/tree'
import { Avatar, cx } from './ui'
import { NAV_ITEMS } from './nav'

interface Item {
  key: string
  group: string
  label: string
  sub?: string
  icon: ReactNode
  to: string
}

const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString()} ${n === 1 ? word : many}`

/**
 * Search across the tree: people, surnames, places, sources and the app's pages.
 * Before anything is typed it offers the home person and recently viewed profiles.
 * Focus stays in the field; the arrow keys move through results and Enter opens one.
 */
export function SearchPalette({ onClose }: { onClose: () => void }) {
  const { tree, homeId, activeMeta, displayName, isHidden } = useLoadedTree()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  // Recents are read once, when the palette opens
  const [recent] = useState(() => (activeMeta ? readRecent(activeMeta.id) : []))

  // Focus the field, and hand focus back to whatever opened the palette
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => opener?.focus?.()
  }, [])

  const items = useMemo(() => {
    const person = (p: Person, group: string): Item => ({
      key: `p${p.id}`,
      group,
      label: displayName(p),
      sub: [lifespanLabel(tree, p), p.altNames[0] && `aka ${p.altNames[0]}`, tree.places[tree.events[p.birthEventId ?? -1]?.placeId ?? -1]?.name].filter(Boolean).join(' · '),
      icon: <Avatar person={p} size={32} />,
      to: `/person/${p.id}`,
    })
    const tile = (icon: ReactNode) => <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-3 text-muted">{icon}</span>

    if (!q.trim()) {
      const home = homeId ? tree.people[homeId] : undefined
      return [
        ...(home && !isHidden(home) ? [person(home, 'Home person')] : []),
        ...recent
          .map((id) => tree.people[id])
          .filter((p): p is Person => !!p && p.id !== homeId && !isHidden(p))
          .slice(0, 5)
          .map((p) => person(p, 'Recently viewed')),
      ]
    }
    const r = searchTree(tree, q, NAV_ITEMS)
    return [
      ...r.people.filter((p) => !isHidden(p)).map((p) => person(p, 'People')),
      ...r.surnames.map((s): Item => ({ key: `s${s.name}`, group: 'Surnames', label: s.name, sub: plural(s.count, 'person', 'people'), icon: tile(<Users size={15} />), to: `/people?surname=${encodeURIComponent(s.name)}` })),
      ...r.places.map((pl): Item => ({ key: `pl${pl.id}`, group: 'Places', label: pl.name, sub: plural(pl.uses, 'event'), icon: tile(<MapPin size={15} />), to: `/map?place=${pl.id}` })),
      ...r.sources.map((s): Item => ({ key: `so${s.id}`, group: 'Sources', label: s.name, sub: plural(s.citations, 'citation'), icon: tile(<BookOpen size={15} />), to: `/sources?q=${encodeURIComponent(s.name)}` })),
      ...r.pages.map((pg): Item => {
        const Icon = NAV_ITEMS.find((n) => n.to === pg.to)!.icon
        return { key: `pg${pg.to}`, group: 'Pages', label: pg.label, icon: tile(<Icon size={15} />), to: pg.to }
      }),
    ]
  }, [tree, q, homeId, recent, displayName, isHidden])

  // Keep the highlighted result in view while moving with the arrow keys
  useEffect(() => {
    document.getElementById(`search-opt-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const go = (item: Item) => {
    navigate(item.to)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="card w-full max-w-xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="field flex items-center gap-3 rounded-t-2xl border-b border-line px-4">
          <Search size={18} className="text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((a) => Math.min(a + 1, items.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((a) => Math.max(a - 1, 0))
              } else if (e.key === 'Enter' && items[active]) go(items[active])
              // The field is the only stop in this dialog, so Tab stays put
              else if (e.key === 'Tab') e.preventDefault()
            }}
            placeholder="Search people, places, surnames, sources…"
            role="combobox"
            aria-label="Search this tree"
            aria-expanded
            aria-controls="search-results"
            aria-autocomplete="list"
            aria-activedescendant={items[active] ? `search-opt-${active}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-faint"
          />
          <kbd className="rounded-md border border-line px-1.5 text-[10px] text-muted">esc</kbd>
        </div>
        <ul id="search-results" role="listbox" aria-label="Results" className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {q.trim() && !items.length && (
            <li role="presentation" className="p-4 text-center text-sm text-muted">
              Nothing matches “{q.trim()}”
            </li>
          )}
          {items.map((item, i) => (
            <li key={item.key} role="presentation">
              {item.group !== items[i - 1]?.group && <div className="px-2 pb-1 pt-2 text-xs font-medium uppercase tracking-wider text-muted">{item.group}</div>}
              <div
                id={`search-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => go(item)}
                className={cx('flex cursor-pointer items-center gap-3 rounded-xl p-2', i === active && 'bg-surface-2')}
              >
                {item.icon}
                <div className="min-w-0">
                  <div className="truncate font-medium">{item.label}</div>
                  {item.sub && <div className="truncate text-xs text-muted">{item.sub}</div>}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">
          {q.trim() ? 'Use ↑ and ↓ to move, Enter to open.' : 'Find people by name or birth year, or look up a place, surname, source or page.'}
        </p>
      </div>
    </div>
  )
}
