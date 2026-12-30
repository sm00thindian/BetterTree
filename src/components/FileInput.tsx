import type { RefObject } from 'react'

/**
 * A hidden file input that also says when its picker is open. A file kept in
 * Google Drive or iCloud can be downloaded between the choice and the moment
 * the page is given it, and `onWaiting` is what lets the page say so.
 */
export function FileInput({ ref, accept, onWaiting, onFile }: { ref?: RefObject<HTMLInputElement | null>; accept?: string; onWaiting: (waiting: boolean) => void; onFile: (file: File) => void }) {
  return (
    <input
      ref={(el) => {
        if (!el) return
        // React does not listen for a file input's cancel event
        const cancelled = () => onWaiting(false)
        el.addEventListener('cancel', cancelled)
        if (ref) ref.current = el
        return () => {
          el.removeEventListener('cancel', cancelled)
          if (ref) ref.current = null
        }
      }}
      type="file"
      accept={accept}
      className="hidden"
      aria-hidden
      tabIndex={-1}
      onClick={() => onWaiting(true)}
      onChange={(e) => {
        onWaiting(false)
        const f = e.target.files?.[0]
        if (f) onFile(f)
        e.target.value = ''
      }}
    />
  )
}
