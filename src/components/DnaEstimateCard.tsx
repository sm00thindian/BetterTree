import { useState, type FormEvent } from 'react'
import { Dna, X } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { readPref, writePref } from '../lib/storage'
import { HeritageBar } from './HeritageBar'
import { Button, Card } from './ui'

interface Region {
  name: string
  value: number
}

/**
 * A DNA ethnicity estimate the viewer types in from their own test. Testing
 * companies don't let other apps read it, and it describes one living person,
 * not ancestors, so it sits beside the paper trail instead of mixing into it.
 * Kept on this device only: never part of a shared pack.
 */
export function DnaEstimateCard({ className }: { className?: string }) {
  const { activeMeta } = useLoadedTree()
  // Kept per tree as `dna:<id>`; TreeContext.removeTree clears it with the tree. Keyed so switching trees reloads it.
  return <Estimate key={activeMeta?.id} prefKey={activeMeta && `dna:${activeMeta.id}`} className={className} />
}

function Estimate({ prefKey: key, className }: { prefKey?: string; className?: string }) {
  const [regions, setRegionsState] = useState<Region[]>(() => (key ? readPref<Region[]>(key, []) : []))
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()

  const setRegions = (r: Region[]) => {
    setRegionsState(r)
    if (key) writePref(key, r.length ? r : undefined)
  }
  const total = Math.round(regions.reduce((a, r) => a + r.value, 0) * 10) / 10
  const add = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    const v = Math.round(Number(value.replace(',', '.').replace('%', '')) * 10) / 10
    if (!n) return setError('Enter the region or community name.')
    if (!(v > 0 && v <= 100)) return setError('Enter a percentage between 0 and 100.')
    if (total + v > 100.05) return setError(`That adds up to more than 100%. ${Math.max(0, Math.round((100 - total) * 10) / 10)}% is left.`)
    setRegions([...regions.filter((r) => r.name.toLowerCase() !== n.toLowerCase()), { name: n, value: v }].sort((a, b) => b.value - a.value))
    setName('')
    setValue('')
    setError(undefined)
  }
  const bar = [...regions, ...(total < 99.95 ? [{ name: 'Not entered', value: Math.round((100 - total) * 10) / 10, unknown: true }] : [])]

  return (
    <Card title="DNA estimate" subtitle="Typed in by you from a DNA test" actions={<Dna size={16} className="text-muted" />} className={className}>
      {regions.length > 0 ? (
        <HeritageBar data={bar} />
      ) : (
        !editing && (
          <p className="text-sm text-muted">
            DNA companies don’t let other apps read your ethnicity estimate, but you can copy its regions here to compare them with the paper trail.
          </p>
        )
      )}
      {editing && (
        <div className="mt-4">
          {regions.length > 0 && (
            <ul className="mb-3 space-y-1 text-sm">
              {regions.map((r) => (
                <li key={r.name} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words">{r.name}</span>
                  <span className="tabular-nums text-muted">{r.value}%</span>
                  <button
                    onClick={() => setRegions(regions.filter((x) => x !== r))}
                    className="tap inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
                    aria-label={`Remove ${r.name}`}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={add} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-[1_1_12rem] text-sm">
              <span className="mb-1 block text-xs text-muted">Region or community</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2" />
            </label>
            <label className="w-24 text-sm">
              <span className="mb-1 block text-xs text-muted">Percent</span>
              <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 tabular-nums" />
            </label>
            <Button type="submit">Add</Button>
          </form>
          {error && (
            <p role="alert" className="mt-2 text-sm text-rose">
              {error}
            </p>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => setEditing(!editing)}>{editing ? 'Done' : regions.length ? 'Edit estimate' : 'Add your estimate'}</Button>
      </div>
      <p className="mt-4 text-xs text-muted">
        Stays on this device and is never put in a shared pack. A DNA estimate describes one living person, while the paper trail describes ancestors, so
        the two won’t match exactly.
      </p>
    </Card>
  )
}
