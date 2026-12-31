import { useState } from 'react'
import { ImageOff, X } from 'lucide-react'
import { useTree } from '../state/TreeContext'

/**
 * For someone who unlocked a tree from the site when trees were still published
 * there. Their copy still opens, but a picture it had not fetched will never
 * arrive, so the notice says why and what brings it back.
 */
export function SharedTreeNotice() {
  const { picturesGone, activeId } = useTree()
  const [hiddenFor, setHiddenFor] = useState<string>()
  if (!picturesGone || hiddenFor === activeId) return null

  return (
    <section className="card mb-4 flex items-start gap-3 p-5" aria-label="Pictures missing">
      <ImageOff size={18} className="mt-0.5 shrink-0 text-accent-strong" />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Some pictures in this shared tree are not on this device.</span>{' '}
        <span className="text-muted">This site no longer keeps trees or their pictures. To see everything, ask the person who shared this one to send you its pack file, then open that under Trees & sharing → Add a tree.</span>
      </p>
      <button type="button" className="tap -mr-2 -mt-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink" onClick={() => setHiddenFor(activeId)} aria-label="Hide this notice">
        <X size={16} />
      </button>
    </section>
  )
}
