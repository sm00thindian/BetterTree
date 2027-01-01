import { useId, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import type { Person } from '../lib/model'
import { lifespanLabel, searchPeople } from '../lib/tree'
import { cx } from './ui'

/** Matches listed at once; typing more narrows them */
const SHOWN = 8

/**
 * A field that names the chosen person, if there is one yet, and becomes a search when it is used. Focus
 * stays in the field; the arrow keys move through matches and Enter chooses one.
 */
export function PersonPicker({ value, onChange, label }: { value?: Person; onChange: (id: number) => void; label: string }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  /** What is being typed; undefined while the field only names the chosen person */
  const [q, setQ] = useState<string>()
  const [active, setActive] = useState(0)
  const query = q?.trim() ?? ''
  const matches = useMemo(() => searchPeople(tree, query, SHOWN, isHidden), [tree, query, isHidden])
  const open = !!query

  const choose = (p: Person) => {
    onChange(p.id)
    // Leaving the field puts the chosen name back in it
    input.current?.blur()
  }

  return (
    <div className="relative w-full sm:w-72">
      <div className="field flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3">
        <Search size={15} className="shrink-0 text-muted" />
        <input
          ref={input}
          value={q ?? (value ? displayName(value) : '')}
          onFocus={() => {
            setQ('')
            setActive(0)
          }}
          onBlur={() => setQ(undefined)}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') input.current?.blur()
            else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.max(0, Math.min(a + 1, matches.length - 1)))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && matches[active]) {
              e.preventDefault()
              choose(matches[active])
            }
          }}
          placeholder="Type a name or year"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={matches[active] ? `${listId}-${active}` : undefined}
          className="h-9 min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-faint"
        />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border border-line bg-surface p-1 shadow-2xl">
          {!matches.length && (
            <li role="presentation" className="p-3 text-center text-sm text-muted">
              Nobody matches “{query}”
            </li>
          )}
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => setActive(i)}
              // Pressing would move focus out of the field, which closes the list before the click lands
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
              className={cx('tap cursor-pointer rounded-lg px-2.5 py-1.5', i === active && 'bg-surface-2')}
            >
              <div className="truncate text-sm font-medium text-ink">{displayName(p)}</div>
              <div className="truncate text-xs text-muted">{lifespanLabel(tree, p) || 'No dates recorded'}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
