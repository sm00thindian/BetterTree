import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CheckCircle2, X } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { openCounts } from '../lib/quality'
import { locatablePlaces } from '../lib/geocode'
import { SAMPLE_TREE_ID } from '../lib/storage'
import { LocatingCount } from './LocatingStatus'
import { Button, cx } from './ui'

const linkClass = 'tap inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline'

/**
 * What to do after importing a tree, and what each step unlocks. Shown only for
 * trees imported on this device; it goes away once every step is done or it is dismissed.
 * The sample family gets a note saying it is made up, and the way to a tree of one's own.
 */
export function SetupChecklist() {
  const { tree, activeMeta, geo, coords, homeId, setHomeId, issues, reviewed, setup, dismissSetup, displayName } = useLoadedTree()
  if (tree.id === SAMPLE_TREE_ID)
    return (
      <section className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-5" aria-label="Sample family">
        <p className="min-w-0 text-sm">
          <span className="font-semibold">This is a sample family.</span> <span className="text-muted">Every person in it is made up, with a few mistakes planted for the Review page to find.</span>
        </p>
        <Link to="/import" className={linkClass}>
          Open your own tree <ArrowRight size={14} />
        </Link>
      </section>
    )
  if (activeMeta?.source !== 'local' || setup.dismissed) return null

  const places = locatablePlaces(tree)
  const lookedUp = places.filter((pl) => geo.byPlace[pl.id] !== undefined).length
  const located = places.filter((pl) => coords[pl.id]).length
  const critical = openCounts(issues, reviewed).critical
  const home = homeId ? tree.people[homeId] : undefined

  const steps: { key: string; done: boolean; title: string; detail: ReactNode; action: ReactNode }[] = [
    {
      key: 'places',
      done: lookedUp >= places.length,
      title: 'Locate places',
      detail: geo.running
        ? <>Locating: <LocatingCount /> so far.</>
        : `${located} of ${places.length} located. This fills in the map, heritage, geography insights and local history.`,
      action: (
        <Link to="/map" className={linkClass}>
          Open the map <ArrowRight size={14} />
        </Link>
      ),
    },
    {
      key: 'home',
      done: setup.homeChosen || !home,
      title: 'Confirm the home person',
      detail: `Relationships and heritage are worked out from ${displayName(home)}. To change it, open a profile and choose “Set as home”.`,
      action: home && <Button onClick={() => setHomeId(home.id)}>Keep as home</Button>,
    },
    {
      key: 'critical',
      done: critical === 0,
      title: 'Review critical findings',
      detail: `${critical} likely error${critical === 1 ? '' : 's'} in the data, such as a birth after a parent’s death.`,
      action: (
        <Link to="/review?severity=critical" className={linkClass}>
          Review them <ArrowRight size={14} />
        </Link>
      ),
    },
    {
      key: 'share',
      done: setup.shared,
      title: 'Share with family',
      detail: 'Make a passcode-protected copy that relatives can open in their browser.',
      action: (
        <Link to="/trees" className={linkClass}>
          Set up sharing <ArrowRight size={14} />
        </Link>
      ),
    },
  ]
  const doneCount = steps.filter((s) => s.done).length
  if (doneCount === steps.length) return null

  return (
    <section className="card mb-4 p-5" aria-labelledby="setup-title">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-title" className="text-[15px] font-semibold">
            Get the most from this tree
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {doneCount} of {steps.length} done
          </p>
        </div>
        <button onClick={dismissSetup} aria-label="Hide setup checklist" title="Hide setup checklist" className="tap -m-1.5 inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
          <X size={16} />
        </button>
      </header>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.key} className={cx('flex gap-3 rounded-xl border border-line p-3', s.done && 'opacity-60')}>
            {s.done ? (
              <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-teal" aria-hidden />
            ) : (
              <span className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-full border border-line text-xs font-semibold tabular-nums text-muted" aria-hidden>
                {i + 1}
              </span>
            )}
            <div className="min-w-0">
              <div className="text-sm font-medium">
                {s.title}
                {s.done && <span className="font-normal text-muted"> · Done</span>}
              </div>
              {!s.done && (
                <>
                  <p className="mt-0.5 text-sm text-muted">{s.detail}</p>
                  <div className="mt-2">{s.action}</div>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
