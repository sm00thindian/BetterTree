import { useMemo } from 'react'
import { Link } from 'react-router'
import { ExternalLink, ScrollText } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import type { Person } from '../lib/model'
import { nationRecordsOf } from '../lib/heritage'
import { birthAncestors } from '../lib/lineage'
import { nationSites, TRIBES_DIRECTORY, type RecordKind } from '../lib/nations'
import { ProofLine } from './ProofLine'
import { Badge, Card } from './ui'

const KINDS: Record<RecordKind, { label: string; means: string }> = {
  blood: { label: 'By blood', means: 'Lists people the nation counted as its own by descent.' },
  mixed: { label: 'More than one list', means: 'Lists people by blood and others too, such as Freedmen or people who married in. Check which part this person is in.' },
  freedmen: {
    label: 'Freedmen',
    means: 'Lists people who had been enslaved in the nation, and their descendants. It doesn’t say whether someone also descended from the nation. Nations differ on citizenship for Freedmen descendants.',
  },
  application: { label: 'Application', means: 'Shows what the family claimed. Look for the decision, since many were turned down.' },
}

/** The records of Indigenous nations a person is named in, what each one shows, and where to go from there */
export function NationRecords({ person }: { person: Person }) {
  const { tree, homeId, isHidden } = useLoadedTree()
  const records = useMemo(() => nationRecordsOf(tree, person, isHidden), [tree, person, isHidden])
  const path = useMemo(
    () => (records.length && homeId ? birthAncestors(tree, homeId).find((a) => a.person.id === person.id)?.path : undefined),
    [tree, homeId, person, records],
  )
  if (!records.length) return null
  const sites = nationSites(records)
  return (
    <Card title="Records of Indigenous nations" subtitle="What each one shows, going by its title" actions={<ScrollText size={16} className="text-muted" />}>
      <ul className="space-y-3">
        {records.map((r) => (
          <li key={r.sourceId} className="text-sm">
            <Link to={`/sources?q=${encodeURIComponent(r.title)}`} className="break-words font-medium hover:underline">
              {r.title}
            </Link>{' '}
            {r.kind && <Badge>{KINDS[r.kind].label}</Badge>}
            {r.kind && <p className="mt-0.5 text-xs text-muted">{KINDS[r.kind].means}</p>}
          </li>
        ))}
      </ul>
      {path && (
        <details className="mt-4 border-t border-line pt-4">
          <summary className="tap cursor-pointer text-sm font-semibold">Line of proof to the home person</summary>
          <div className="mt-3">
            <ProofLine path={path} />
          </div>
        </details>
      )}
      <div className="mt-4 border-t border-line pt-4 text-sm">
        <h3 className="font-semibold">{sites.length ? 'Nations today include' : 'Nations today'}</h3>
        <ul className="mt-1.5 space-y-1.5">
          {[...sites, TRIBES_DIRECTORY].map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="text-accent-strong hover:underline">
                {s.name} <ExternalLink size={12} className="inline align-[-1px]" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Each nation decides who its citizens are and what it accepts as proof. Being in a record is a place to start.</p>
      </div>
    </Card>
  )
}
