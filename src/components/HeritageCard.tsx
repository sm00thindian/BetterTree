import { useMemo, useState } from 'react'
import { ChevronDown, Globe2 } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { heritageBreakdown } from '../lib/stats'
import { evidenceText, groupShares, recordEvidence } from '../lib/heritage'
import { keptIn } from '../lib/tree'
import { readPref, writePref } from '../lib/storage'
import { HeritageBar } from './HeritageBar'
import { Card, PersonChip, cx } from './ui'

/**
 * The home person's paper-trail heritage: birth countries, then the cultural
 * groups the tree records. What records say of an ancestor (a roll they are
 * listed in, a register that calls them "huronne", a biography that says "of
 * Scottish descent") counts when the viewer turns that on, and is drawn hatched.
 */
export function HeritageCard({ className }: { className?: string }) {
  const { tree, homeId, countryOf, displayName, isHidden } = useLoadedTree()
  const home = homeId ? tree.people[homeId] : undefined
  const countries = useMemo(() => (homeId ? heritageBreakdown(tree, homeId, (id) => countryOf(id)) : []), [tree, homeId, countryOf])
  const evidence = useMemo(() => recordEvidence(tree), [tree])
  const recorded = useMemo(() => (homeId ? groupShares(tree, homeId, { hidden: isHidden }) : []), [tree, homeId, isHidden])
  const withRecords = useMemo(() => (homeId ? groupShares(tree, homeId, { hidden: isHidden, withRecords: true, evidence }) : []), [tree, homeId, isHidden, evidence])
  // A viewer's own choice, kept on this device; off until they ask for it
  const [includeRecords, setIncludeRecordsState] = useState(() => readPref('heritageRecords', false))
  const setIncludeRecords = (v: boolean) => {
    setIncludeRecordsState(v)
    writePref('heritageRecords', v)
  }
  const [showPeople, setShowPeople] = useState(false)

  const namedInRecords = new Set(withRecords.filter((s) => s.fromRecords).flatMap((s) => s.people)).size
  const groups = includeRecords && namedInRecords ? withRecords : recorded
  const anyGroup = groups.some((s) => !s.unknown)

  return (
    <Card title="Documented heritage" subtitle={home ? `Ancestral origins of ${displayName(home)}` : undefined} actions={<Globe2 size={16} className="text-muted" />} className={className}>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Birth countries</h3>
      {countries.length ? <HeritageBar data={countries} /> : <p className="text-sm text-muted">Not enough place data yet.</p>}

      <h3 className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-muted">Cultural groups</h3>
      {anyGroup ? (
        <HeritageBar data={groups} />
      ) : (
        <p className="text-sm text-muted">
          {namedInRecords
            ? 'No groups are recorded as facts yet.'
            : `No groups are recorded for these ancestors. Add an Ethnicity or Tribe fact to people in ${keptIn(tree)} and they will show here.`}
        </p>
      )}
      {namedInRecords > 0 && (
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={includeRecords} onChange={(e) => setIncludeRecords(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
          <span>
            Include groups that records name for ancestors
            <span className="text-muted"> ({namedInRecords} {namedInRecords === 1 ? 'person' : 'people'})</span>
          </span>
        </label>
      )}
      {anyGroup && (
        <>
          <button
            onClick={() => setShowPeople(!showPeople)}
            aria-expanded={showPeople}
            className="tap mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-accent-strong hover:underline"
          >
            Who these come from <ChevronDown size={14} className={cx('transition', showPeople && 'rotate-180')} />
          </button>
          {showPeople && (
            <div className="mt-2 space-y-3">
              {groups
                .filter((s) => !s.unknown)
                .map((s) => (
                  <div key={`${s.fromRecords ? 'r' : 'g'}|${s.name}`}>
                    <div className="px-1.5 text-xs font-medium text-muted">
                      {s.name}
                      {s.fromRecords && <span className="text-faint"> (from records)</span>}
                    </div>
                    {s.people.map((id) => {
                      const ev = s.fromRecords ? evidence.get(id) : undefined
                      return (
                        <div key={id}>
                          <PersonChip person={tree.people[id]} size={28} />
                          {/* The record is the reason they are listed, so it is shown in full, not cut to one line */}
                          {ev && <p className="-mt-1 mb-1 break-words pl-[3.25rem] text-xs text-muted">{evidenceText(tree, ev).join('. ')}.</p>}
                        </div>
                      )
                    })}
                  </div>
                ))}
            </div>
          )}
        </>
      )}

      <p className="mt-4 text-xs text-muted">
        From the paper trail, not DNA. Each ancestral line is credited to its most distant ancestor with a known place or recorded group, weighted ½ per
        generation.
        {includeRecords && namedInRecords > 0 && ' Hatched shares come from what records say, such as a roll, a treaty list, or wording like “huronne” or “of Scottish descent”, not from a recorded identity.'}
      </p>
    </Card>
  )
}
