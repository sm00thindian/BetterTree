import { useMemo } from 'react'
import { Link } from 'react-router'
import { ArrowDownUp } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { PersonPicker } from '../components/PersonPicker'
import { ProofLine } from '../components/ProofLine'
import { liveSearchParams, useUrlFilters } from '../components/urlState'
import { Avatar, Badge, Button, Card, Empty, PageHeader, cx } from '../components/ui'
import type { Person } from '../lib/model'
import { connect, directPath, type BloodLine, type ChainStep } from '../lib/kinship'
import { childWord, lifespanLabel, parentLinks } from '../lib/tree'

/** Ways of being related offered at once; a tree where cousins often married can hold dozens */
const WAYS = 6

/** The line between any two people: what each is to the other, and everyone in between. */
export function RelatedPage() {
  const { tree, homeId, displayName, isHidden, isHiddenAsRoot } = useLoadedTree()
  const { params, setParams } = useUrlFilters()
  const a = tree.people[Number(params.get('a') ?? homeId)]
  const b = tree.people[Number(params.get('b'))]
  // Someone hidden is not described, though the home person may be the first of the two
  const hidden = isHidden(b) || isHiddenAsRoot(a)
  const ways = useMemo(() => (a && b && a !== b && !hidden ? connect(tree, a.id, b.id).slice(0, WAYS) : []), [tree, a, b, hidden])

  const choose = (side: 'a' | 'b', id: number) => {
    // The first person is written out too, so the address still means the same pair if the home person changes
    const first = liveSearchParams().get('a') ?? (a && String(a.id))
    setParams({ ...(first ? { a: first } : {}), [side]: String(id), way: '' })
  }
  const chosen = Math.min(Number(params.get('way')) || 0, Math.max(ways.length - 1, 0))
  const way = ways[chosen]
  const line = way?.line
  const direct = useMemo(() => line && directPath(line), [line])
  // Worded for a person's sex, so it is not said of someone hidden
  const back = isHidden(a) ? undefined : way?.back

  return (
    <>
      <PageHeader title="How are we related?" subtitle="Choose any two people to see what they are to each other, and everyone in between." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <PersonPicker value={a} onChange={(id) => choose('a', id)} label="First person" />
        <Button disabled={!a || !b} onClick={() => setParams({ a: String(b.id), b: String(a.id), way: '' })} title="Swap the two people">
          <ArrowDownUp size={15} className="sm:rotate-90" /> Swap
        </Button>
        <PersonPicker value={b} onChange={(id) => choose('b', id)} label="Second person" />
      </div>

      {!a || !b ? (
        <Empty>{a ? `Choose a second person to see how they are related to ${displayName(a)}.` : 'Choose two people to see how they are related.'}</Empty>
      ) : hidden ? (
        <Empty>One of these people may be living and is hidden. Turn off “Living people hidden” in the sidebar to see how they are related.</Empty>
      ) : a === b ? (
        <Empty>That is the same person twice. Choose two different people.</Empty>
      ) : !way ? (
        <Empty>
          Nothing in this tree connects {displayName(a)} and {displayName(b)}.
        </Empty>
      ) : (
        <Card>
          <div className="text-center" aria-live="polite">
            <p className="text-sm text-muted">
              {way.name ? (
                <>
                  To {displayName(a)}, {displayName(b)} is
                </>
              ) : (
                <>
                  {displayName(a)} and {displayName(b)}
                </>
              )}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-accent-strong md:text-3xl">{way.name ?? 'Connected through the family'}</h2>
            {back && (
              <p className="mt-1 text-sm text-muted">
                To {displayName(b)}, {displayName(a)} is: <span className="text-ink">{back}</span>
              </p>
            )}
            {!way.name && <p className="mt-1 text-sm text-muted">They share no ancestor in this tree. This is the shortest way from one to the other.</p>}
            {line?.half && <p className="mt-1 text-sm text-muted">A half relationship: they share {displayName(line.shared[0])}, but not the other parent.</p>}
          </div>

          {ways.length > 1 && (
            <div className="mt-5 flex flex-wrap justify-center gap-2" role="group" aria-label="They are related in more than one way">
              {ways.map((w, i) => (
                <button
                  key={i}
                  aria-pressed={i === chosen}
                  onClick={() => setParams({ way: i ? String(i) : '' })}
                  className={cx('tap rounded-xl border px-3 py-1.5 text-left text-sm', i === chosen ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2 hover:bg-surface-3')}
                >
                  <span className="block font-medium">{w.name}</span>
                  <span className="block text-xs text-muted">through {w.line?.shared.map(displayName).join(' & ')}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-6">{way.chain ? <Chain steps={way.chain} /> : line && <Branches line={line} />}</div>
          {direct && (
            <details className="mt-6 border-t border-line pt-4">
              <summary className="tap cursor-pointer text-sm font-semibold">How well is this line proved?</summary>
              <div className="mt-3">
                <ProofLine path={direct} />
              </div>
            </details>
          )}
        </Card>
      )}
    </>
  )
}

function Node({ person, end, note }: { person: Person; end?: boolean; note?: string }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  const hidden = isHidden(person)
  const look = cx('flex w-full min-w-0 items-center gap-2.5 rounded-xl border p-2.5 text-left', end ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2')
  const inside = (
    <>
      <Avatar person={person} size={34} className="hidden sm:block" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium break-words">{displayName(person)}</span>
        {!hidden && <span className="block text-xs text-muted">{lifespanLabel(tree, person)}</span>}
        {note && !hidden && <Badge tone="amber">{note}</Badge>}
      </span>
    </>
  )
  return hidden ? (
    <div className={look}>{inside}</div>
  ) : (
    <Link to={`/person/${person.id}`} className={cx(look, 'transition hover:border-accent/60')}>
      {inside}
    </Link>
  )
}

const Stem = () => <div aria-hidden className="mx-auto h-4 w-px bg-faint" />

/** Two lines coming down from the ancestors both people share. People side by side are of the same generation. */
function Branches({ line }: { line: BloodLine }) {
  const { tree, displayName } = useLoadedTree()
  const side = (people: Person[]) => (
    <ol className="min-w-0" aria-label={`From the shared ancestors to ${displayName(people.at(-1)!)}`}>
      {people.map((p, i) => {
        const parents = i ? [people[i - 1]] : line.shared
        const tie = parentLinks(tree, p.id).find((l) => parents.includes(l.parent))?.tie
        return (
          <li key={p.id}>
            {i > 0 && <Stem />}
            <Node person={p} end={i === people.length - 1} note={tie && childWord({ child: p, tie })} />
          </li>
        )
      })}
    </ol>
  )
  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-2 text-center text-xs font-medium uppercase tracking-wider text-muted">{line.shared.length > 1 ? 'Shared ancestors' : 'Shared ancestor'}</p>
      <div className={cx('mx-auto grid gap-2', line.shared.length > 1 ? 'grid-cols-2' : 'max-w-xs')}>
        {line.shared.map((p) => (
          <Node key={p.id} person={p} />
        ))}
      </div>
      <Stem />
      {/* Ends over the middle of each column, which the gap between them moves in by 4px */}
      <div aria-hidden className="mx-[calc(25%-4px)] h-4 rounded-t-lg border-x border-t border-faint" />
      <div className="grid grid-cols-2 items-start gap-4">
        {side(line.left)}
        {side(line.right)}
      </div>
    </div>
  )
}

/** One person after another, each with what they are to the one before */
function Chain({ steps }: { steps: ChainStep[] }) {
  const { isHidden } = useLoadedTree()
  return (
    <ol className="mx-auto max-w-sm">
      {steps.map(({ person, word }, i) => (
        <li key={person.id}>
          {i > 0 && (
            <div className="flex flex-col items-center py-0.5 text-xs text-muted">
              <div aria-hidden className="h-2 w-px bg-faint" />
              {isHidden(person) ? 'Relative' : word}
              <div aria-hidden className="h-2 w-px bg-faint" />
            </div>
          )}
          <Node person={person} end={i === 0 || i === steps.length - 1} />
        </li>
      ))}
    </ol>
  )
}
