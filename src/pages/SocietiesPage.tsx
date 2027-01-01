import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { PersonPicker } from '../components/PersonPicker'
import { ProofLine } from '../components/ProofLine'
import { useUrlFilters } from '../components/urlState'
import { Badge, Card, Empty, PageHeader, PersonChip, cx } from '../components/ui'
import { PERIODS, RULES_READ, ancestorsByAdoption, birthAncestors, serviceIn, type BirthAncestor, type Evidence, type Lead, type Period } from '../lib/lineage'
import { kinName, lifespanLabel } from '../lib/tree'

/** Ancestors whose service a lineage society asks about, and what the tree has to prove the line to each. */
export function SocietiesPage() {
  const { tree, homeId, isHidden, isHiddenAsRoot, countryOf } = useLoadedTree()
  const { params, setParams } = useUrlFilters()
  const root = tree.people[Number(params.get('person') ?? homeId)]
  const hidden = isHiddenAsRoot(root)
  const found = useMemo(() => {
    if (!root || hidden) return undefined
    const all = birthAncestors(tree, root.id)
    const ancestors = all.filter((a) => !isHidden(a.person))
    return { adopted: ancestorsByAdoption(tree, root.id, all), periods: PERIODS.map((period) => ({ period, ...serviceIn(tree, ancestors, period, countryOf) })) }
  }, [tree, root, hidden, isHidden, countryOf])

  return (
    <>
      <PageHeader title="Lineage societies" subtitle="Ancestors who may have served in the Revolution or the War of 1812, and how well the tree proves the line to each one." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <PersonPicker value={root} onChange={(id) => setParams({ person: String(id), open: '' })} label="Whose ancestors" />
      </div>
      {!root ? (
        <Empty>Choose a person to look through their ancestors.</Empty>
      ) : !found ? (
        <Empty>This person may be living and is hidden. Turn off “Living people hidden” in the sidebar to see their ancestors.</Empty>
      ) : (
        <div className="space-y-4">
          {found.periods.map(({ period, recorded, leads }) => (
            <Card key={period.id} title={`${period.title}, ${period.from} to ${period.to}`}>
              <Societies period={period} />
              <h3 className="mb-2 mt-5 text-sm font-semibold">Service recorded</h3>
              {recorded.length ? (
                <ul className="space-y-2">
                  {recorded.map((c) => (
                    <Row key={c.person.id} period={period} ancestor={c}>
                      {c.evidence.map((e) => (
                        <EvidenceLine key={e.text} evidence={e} />
                      ))}
                    </Row>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">The tree records no service in these years. That doesn’t mean there was none.</p>
              )}
              {leads.length > 0 && <Leads key={root.id} period={period} leads={leads} />}
            </Card>
          ))}
          <p className="max-w-3xl text-sm text-muted">
            This is a place to start, not a ruling: each society decides who may join and what it accepts as proof. The rules are summed up here as they stood in {RULES_READ}, so read the society’s own page before applying. Service is read from the facts in the tree and the titles of the sources cited.
            {found.adopted > 0 && ` Only ancestors by birth are listed, which leaves out ${found.adopted.toLocaleString()} reached through an adoption.`}
          </p>
        </div>
      )}
    </>
  )
}

function Societies({ period }: { period: Period }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {period.societies.map((s) => (
        <li key={s.name} className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
          <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-accent-strong hover:underline">
            {s.name} <ExternalLink size={12} aria-label="(opens in a new tab)" />
          </a>
          <p className="mt-1">{s.who} descended from someone who served</p>
          <p className="mt-0.5 text-muted">{s.service}.</p>
        </li>
      ))}
    </ul>
  )
}

function EvidenceLine({ evidence: { text, sources, label } }: { evidence: Evidence }) {
  return (
    <p className="text-sm">
      {text} {label && <Badge tone="teal">{label}</Badge>}
      {sources.length > 0 && <span className="block text-xs text-muted">{sources.join('; ')}</span>}
    </p>
  )
}

function Leads({ period, leads }: { period: Period; leads: Lead[] }) {
  const { params } = useUrlFilters()
  // Back from a profile finds the list as it was left when one of its lines is open
  const [shown, setShown] = useState(() => leads.some((l) => params.get('open') === rowKey(period, l)))
  return (
    <details className="mt-5" open={shown} onToggle={(e) => setShown(e.currentTarget.open)}>
      <summary className="tap cursor-pointer text-sm font-semibold">Worth researching ({leads.length.toLocaleString()})</summary>
      <p className="my-2 text-sm text-muted">The tree doesn’t show service in these years for certain for these ancestors. Most are here only because of their age and where they lived, which is a weak sign.</p>
      {/* A closed list can be long, so its rows are made only when it is opened */}
      {shown && (
        <ul className="space-y-2">
          {leads.map((l) => (
            <Row key={l.person.id} period={period} ancestor={l}>
              <p className={cx('text-sm', !l.hint && 'text-muted')}>{l.reason}</p>
            </Row>
          ))}
        </ul>
      )}
    </details>
  )
}

const rowKey = (period: Period, a: BirthAncestor) => `${period.id}-${a.person.id}`

/** One ancestor, with the line of proof to them when it is opened. Which one is open is in the URL, so Back returns to it. */
function Row({ period, ancestor, children }: { period: Period; ancestor: BirthAncestor; children: ReactNode }) {
  const { tree } = useLoadedTree()
  const { params, setParam } = useUrlFilters()
  const { person, generation, path } = ancestor
  const key = rowKey(period, ancestor)
  const open = params.get('open') === key
  return (
    <li className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 basis-64">
          <PersonChip person={person} sub={`${kinName(person, generation, 0)} · ${lifespanLabel(tree, person)}`} />
        </div>
        <div className="min-w-0 flex-1 basis-64 space-y-1 self-center">{children}</div>
        <button
          onClick={() => setParam('open', open ? '' : key)}
          aria-expanded={open}
          className="tap inline-flex items-center gap-1.5 self-center rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
        >
          Line of proof <ChevronDown size={12} className={cx('transition', open && 'rotate-180')} />
        </button>
      </div>
      {open && (
        <div className="mt-3">
          <ProofLine path={path} />
        </div>
      )}
    </li>
  )
}
