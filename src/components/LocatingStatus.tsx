import { Link, useLocation } from 'react-router'
import { AlertTriangle, MapPinned } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { useLocatingProgress } from '../state/locatingProgress'
import { ProgressBar } from './ui'

/** "12 of 632". A component of its own, like the bar, so that only it is drawn again as the count goes up. */
export function LocatingCount() {
  const { done, total } = useLocatingProgress()
  return (
    <>
      {done.toLocaleString()} of {total.toLocaleString()}
    </>
  )
}

/** The bar alone, which the map shows too */
export function LocatingBar({ className }: { className: string }) {
  const { done, total } = useLocatingProgress()
  return <ProgressBar pct={(done / Math.max(total, 1)) * 100} label="Locating places" className={className} />
}

/**
 * How far the lookup of places has come, on every page but the map, which shows it with the button that
 * stops it. One line, so that it fits in the space above a page's title. A lookup that broke off says so here too, or it would only seem to have finished.
 */
export function LocatingStatus({ className }: { className?: string }) {
  const { geo } = useLoadedTree()
  const { pathname } = useLocation()
  const stopped = !!geo.error && !geo.errorSeen
  if (pathname === '/map' || !(geo.running || stopped)) return null
  return (
    // The live region goes around the link: inside it, a screen reader is given a link with no name
    <div role={geo.running ? undefined : 'status'} className={className}>
      <Link to="/map" className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2 px-3 py-1 text-xs leading-4 text-muted transition hover:text-ink lg:whitespace-nowrap">
        {geo.running ? (
          <>
            <MapPinned size={14} className="shrink-0 text-accent-strong" />
            <span className="tabular-nums">
              Locating places, <LocatingCount />
            </span>
            <LocatingBar className="min-w-24 flex-1" />
          </>
        ) : (
          <>
            <AlertTriangle size={14} className="shrink-0 text-amber" />
            Locating places stopped. Open the map to continue.
          </>
        )}
      </Link>
    </div>
  )
}
