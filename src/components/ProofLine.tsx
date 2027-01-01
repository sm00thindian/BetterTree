import { useMemo } from 'react'
import { Link } from 'react-router'
import { Check, CircleHelp, Download, Minus, type LucideIcon } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import type { Person } from '../lib/model'
import { PROOF_WORDS, proofCount, proofLine, proofTable, type ProofItem, type ProofStatus } from '../lib/lineage'
import { Badge, Button, cx } from './ui'
import { saveCsv } from './saveCsv'

// Status is always an icon and a word as well as a colour
const MARK: Record<ProofStatus, { icon: LucideIcon; className: string }> = {
  sourced: { icon: Check, className: 'bg-teal/15 text-teal' },
  unsourced: { icon: CircleHelp, className: 'bg-amber/15 text-amber' },
  missing: { icon: Minus, className: 'bg-rose/15 text-rose' },
}

/** What the tree has to show for every generation of a line, from the descendant (first in `path`) up to the ancestor */
export function ProofLine({ path }: { path: Person[] }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  const line = useMemo(() => proofLine(tree, path), [tree, path])
  const { sourced, total } = proofCount(line)
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <span className="font-medium tabular-nums text-ink">
            {sourced} of {total}
          </span>{' '}
          births, marriages and deaths on this line have a source.
        </p>
        <Button onClick={() => saveCsv('line-of-proof.csv', proofTable(tree, line, displayName, isHidden))}>
          <Download size={15} /> Export CSV
        </Button>
      </div>
      <ol className="divide-y divide-line rounded-xl border border-line" aria-label="Line of proof">
        {line.map(({ person, parent, byBirth, items }, i) => (
          <li key={person.id} className="p-3">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
              <span className="w-5 shrink-0 tabular-nums text-faint">{i + 1}</span>
              {isHidden(person) ? (
                <span className="font-medium">{displayName(person)}</span>
              ) : (
                <Link to={`/person/${person.id}`} className="font-medium hover:text-accent-strong hover:underline">
                  {displayName(person)}
                </Link>
              )}
              {!byBirth && !isHidden(person) && <Badge tone="amber">{parent}, not by birth</Badge>}
            </div>
            {!isHidden(person) && (
              <ul className="mt-2 grid gap-2 sm:grid-cols-3 sm:pl-7">
                {items.map((item) => (
                  <Item key={item.step} item={item} />
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">A source on a birth doesn’t always name the parents. Check that each one ties the child to the parent listed next, since that is what has to be proved.</p>
    </div>
  )
}

function Item({ item: { step, status, fact, sources } }: { item: ProofItem }) {
  const { icon: Icon, className } = MARK[status]
  // A baptism or burial can stand in for a birth or death with no date
  const standIn = fact && fact.type !== step ? `${fact.type} ` : ''
  return (
    <li className="flex min-w-0 items-start gap-2 text-xs">
      <span className={cx('inline-flex size-5 shrink-0 items-center justify-center rounded-md', className)}>
        <Icon size={12} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="font-medium">{step}</span> <span className="text-muted">{PROOF_WORDS[status]}</span>
        {fact && <span className="block text-muted">{`${standIn}${fact.date.display || 'No date'}`}</span>}
        {sources.length > 0 && (
          <span className="line-clamp-2 text-faint" title={sources.join('\n')}>
            {sources.join('; ')}
          </span>
        )}
      </span>
    </li>
  )
}
