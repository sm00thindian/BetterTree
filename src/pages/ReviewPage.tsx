import { useMemo, useState } from 'react'
import { CheckCheck, CheckCircle2, Circle, Download, MapPinOff, Undo2, X } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { plural } from '../lib/text'
import { Button, Card, PageHeader, PersonChip, Segmented, SeverityBadge, cx, Select, ShowMore } from '../components/ui'
import { useUrlFilters, useUrlTick } from '../components/urlState'
import { saveCsv } from '../components/saveCsv'
import { FindingDetail, useFindingPeople } from '../components/Finding'
import type { Person } from '../lib/model'
import { factOwners, keptIn } from '../lib/tree'
import { RULES, openCounts, openSummary, groupByCause, placeVariants, type Issue, type RuleId, type Severity } from '../lib/quality'

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 }

export function ReviewPage() {
  const { tree, issues, reviewed, setReviewedMany, isHidden } = useLoadedTree()
  const findingPeople = useFindingPeople()
  // Every filter lives in the URL, so Back from a profile returns to the same list, and links such as the
  // setup checklist's can open the page on one severity
  const { params, setParam, limit, showMore } = useUrlFilters()
  const severity = (Object.keys(SEVERITY_RANK) as Severity[]).find((s) => s === params.get('severity')) ?? 'all'
  const group = params.get('group') === 'person' ? 'person' : 'finding'
  const [showReviewed, setShowReviewed] = useUrlTick('show', 'reviewed')
  /** The last bulk action, kept so it can be taken back */
  const [undo, setUndo] = useState<{ ids: string[]; where: string }>()
  const variants = useMemo(() => placeVariants(tree), [tree])

  const counts = useMemo(() => {
    const m = new Map<RuleId, { open: number; total: number }>()
    for (const i of issues) {
      const c = m.get(i.rule) ?? { open: 0, total: 0 }
      c.total++
      if (!reviewed.has(i.id)) c.open++
      m.set(i.rule, c)
    }
    // Place spellings are a list of their own, not findings about a person, and are listed with the checks so they can be found again
    if (variants.length) m.set('place-variant', { open: variants.length, total: variants.length })
    return m
  }, [issues, reviewed, variants])
  // A check with nothing in this tree is not offered, so a link to one shows them all
  const ruleOrder = (Object.keys(RULES) as RuleId[]).filter((r) => counts.has(r))
  const rule = ruleOrder.find((r) => r === params.get('rule')) ?? 'all'
  const setRule = (r: RuleId | 'all') => setParam('rule', r === 'all' ? '' : r)

  const list = issues
    .filter((i) => (rule === 'all' || i.rule === rule) && (severity === 'all' || i.severity === severity) && (showReviewed || !reviewed.has(i.id)))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
  const openInList = list.filter((i) => !reviewed.has(i.id))

  // One block per person, worst finding first, then whoever has the most
  const groups = new Map<number, Issue[]>()
  for (const i of list) groups.set(i.personId, [...(groups.get(i.personId) ?? []), i])
  const byPerson = [...groups.entries()].sort((a, b) => SEVERITY_RANK[a[1][0].severity] - SEVERITY_RANK[b[1][0].severity] || b[1].length - a[1].length)
  // Findings that rest on one date are shown together, since putting that date right may settle them all
  const byCause = groupByCause(list)
  const describeCause = (cause: number, count: number) => {
    const fact = tree.events[cause]
    const person = factOwners(tree, fact)[0]
    const date = fact.date.display && !isHidden(person) ? `, ${fact.date.display}` : ''
    return { person, sub: `${plural(count, 'finding')} rest on one ${fact.type.toLowerCase()} date${date}` }
  }
  const listNote = group === 'person' ? ` for ${plural(byPerson.length, 'person', 'people')}` : byCause.some((g) => g.cause !== undefined) ? '. Those that rest on one date are together: check that date first.' : ''
  /** The place spellings are a list of their own: with that check chosen, they are all the page shows */
  const placesOnly = rule === 'place-variant'
  const shown = placesOnly ? variants.length : group === 'person' ? byPerson.length : byCause.length
  const localities = variants.length === 1 ? '1 locality is' : `${variants.length.toLocaleString()} localities are`
  const more = <ShowMore total={shown} limit={limit} onMore={showMore} />

  const markAll = (ids: string[], where: string) => {
    setReviewedMany(ids, true)
    setUndo({ ids, where })
  }

  const exportCsv = () => {
    const rows: unknown[][] = [['Severity', 'Rule', 'Person ID', 'Person', 'Detail', 'Reviewed']]
    for (const i of list) rows.push([i.severity, RULES[i.rule].label, i.personId, isHidden(tree.people[i.personId]) ? 'Living person' : tree.people[i.personId]?.fullName, findingPeople(i).masked ? '' : i.message, reviewed.has(i.id) ? 'yes' : 'no'])
    saveCsv('tree-review.csv', rows)
  }

  const open = openCounts(issues, reviewed)

  return (
    <>
      <PageHeader
        title="Review"
        subtitle={`Likely errors and research gaps. Fix them in ${keptIn(tree)}, then mark them reviewed here. Your review progress is saved in this browser.`}
        actions={
          <Button onClick={exportCsv}>
            <Download size={15} /> Export to-do list
          </Button>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <div className="min-w-0 space-y-4">
          <Card title="Checks" subtitle={openSummary(open)}>
            {/* Below xl the list of findings sits under this card, so a compact picker keeps it in reach */}
            <Select value={rule} onChange={(e) => setRule(e.target.value as RuleId | 'all')} aria-label="Check" className="w-full xl:hidden">
              <option value="all">All checks ({open.total})</option>
              {ruleOrder.map((r) => (
                <option key={r} value={r}>
                  {RULES[r].label} ({counts.get(r)!.open})
                </option>
              ))}
            </Select>
            <div className="hidden xl:block" data-checks>
              <button onClick={() => setRule('all')} aria-pressed={rule === 'all'} className={cx('tap mb-1 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm', rule === 'all' ? 'bg-accent-soft text-accent-strong' : 'hover:bg-surface-2')}>
                All checks <span className="tabular-nums">{open.total}</span>
              </button>
              {ruleOrder.map((r) => (
                <button key={r} onClick={() => setRule(r)} aria-pressed={rule === r} className={cx('tap flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm', rule === r ? 'bg-accent-soft text-accent-strong' : 'hover:bg-surface-2')} title={RULES[r].hint}>
                  <span className="flex min-w-0 items-center gap-2">
                    <SeverityIcon severity={RULES[r].severity} />
                    <span className="truncate">{RULES[r].label}</span>
                  </span>
                  <span className="tabular-nums text-muted">{counts.get(r)!.open}</span>
                </button>
              ))}
            </div>
          </Card>
          <Card title="Filters">
            <Select value={severity} onChange={(e) => setParam('severity', e.target.value === 'all' ? '' : e.target.value)} aria-label="Severity" className="mb-3 w-full">
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </Select>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showReviewed}
                onChange={(e) => setShowReviewed(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Show reviewed
            </label>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-sm text-muted">{rule === 'all' ? `${plural(list.length, 'finding')}${listNote}` : RULES[rule].hint}</p>
            <div className="flex flex-wrap items-center gap-2">
              {!placesOnly && (
                <Segmented
                  value={group}
                  onChange={(v) => setParam('group', v === 'person' ? v : '')}
                  options={[
                    { value: 'finding', label: 'By finding' },
                    { value: 'person', label: 'By person' },
                  ]}
                />
              )}
              {rule !== 'all' && openInList.length > 0 && (
                <Button onClick={() => markAll(openInList.map((i) => i.id), `in “${RULES[rule].label}”`)}>
                  <CheckCheck size={15} /> {openInList.length === 1 ? 'Mark reviewed' : `Mark all ${openInList.length.toLocaleString()} reviewed`}
                </Button>
              )}
            </div>
          </div>

          {/* Always in the page so screen readers announce the message when it appears */}
          <div role="status">
            {undo && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-teal/40 bg-surface px-4 py-1.5 text-sm">
                <span className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="shrink-0 text-teal" />
                  Marked {plural(undo.ids.length, 'finding')} {undo.where} as reviewed.
                </span>
                <span className="flex items-center">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setReviewedMany(undo.ids, false)
                      setUndo(undefined)
                    }}
                  >
                    <Undo2 size={15} /> Undo
                  </Button>
                  <button onClick={() => setUndo(undefined)} aria-label="Dismiss" className="tap inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                    <X size={15} />
                  </button>
                </span>
              </div>
            )}
          </div>

          {placesOnly ? null : !list.length ? (
            <div className="card">
              <NothingLeft />
            </div>
          ) : group === 'finding' ? (
            <div className="card divide-y divide-line">
              {byCause.slice(0, limit).map(({ cause, items }) => {
                if (cause === undefined) return <FindingRow key={items[0].id} issue={items[0]} withPerson />
                const { person, sub } = describeCause(cause, items.length)
                return <FindingGroup key={`cause${cause}`} person={person} sub={sub} label={sub} items={items} onMarkAll={markAll} className="border-l-4 border-l-amber/60" />
              })}
            </div>
          ) : (
            byPerson.slice(0, limit).map(([pid, items]) => <FindingGroup key={pid} person={tree.people[pid]} sub={plural(items.length, 'finding')} items={items} onMarkAll={markAll} className="card" />)
          )}
          {!placesOnly && more}

          {(rule === 'all' || placesOnly) && variants.length > 0 && (
            <Card title="Place names to standardize" subtitle={`${localities} spelled more than one way. Merging them in ${keptIn(tree)} improves maps and statistics.`} actions={<MapPinOff size={16} className="text-muted" />}>
              <div className="grid gap-3 md:grid-cols-2">
                {variants.slice(0, placesOnly ? limit : 20).map((g) => (
                  <div key={g.key} className="rounded-xl border border-line p-3">
                    <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">{g.names.length} spellings</div>
                    <ul className="space-y-0.5 text-sm">
                      {g.names.map((n, idx) => (
                        <li key={n.placeId} className="flex justify-between gap-2">
                          <span className={cx('truncate', idx === 0 && 'font-medium text-teal')}>{n.name}</span>
                          <span className="tabular-nums text-muted">{n.uses}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">The most-used spelling is highlighted as a suggested standard.</p>
            </Card>
          )}
          {placesOnly && more}
        </div>
      </div>
    </>
  )
}

function SeverityIcon({ severity }: { severity: Severity }) {
  return <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: severity === 'critical' ? 'var(--critical)' : severity === 'warning' ? 'var(--serious)' : 'var(--series-1)' }} aria-label={severity} />
}

/** Findings listed under the person they, or the date behind them, are about, with a button for the whole group */
function FindingGroup({ person, sub, label, items, onMarkAll, className }: { person?: Person; sub: string; label?: string; items: Issue[]; onMarkAll: (ids: string[], where: string) => void; className: string }) {
  const { reviewed, displayName } = useLoadedTree()
  const openIds = items.filter((i) => !reviewed.has(i.id)).map((i) => i.id)
  // One date can raise findings about several people, such as both parents of a child
  const withPerson = items.some((i) => i.personId !== person?.id)
  return (
    <section aria-label={label} className={className}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-2.5 py-1.5">
        <PersonChip person={person} size={32} sub={sub} />
        {openIds.length > 1 && (
          <Button variant="ghost" onClick={() => onMarkAll(openIds, `for ${displayName(person)}`)}>
            <CheckCheck size={15} /> Mark all {openIds.length} reviewed
          </Button>
        )}
      </header>
      <div className="divide-y divide-line/60">
        {items.map((i) => (
          <FindingRow key={i.id} issue={i} withPerson={withPerson} />
        ))}
      </div>
    </section>
  )
}

function NothingLeft() {
  return <div className="p-8 text-center text-muted">Nothing left to review here. 🎉</div>
}

/** One finding: the reviewed toggle, what the check is, and its detail in full. */
function FindingRow({ issue, withPerson }: { issue: Issue; withPerson?: boolean }) {
  const { tree, reviewed, toggleReviewed } = useLoadedTree()
  const done = reviewed.has(issue.id)
  return (
    <div className={cx('flex items-start gap-3 px-4 py-2', done && 'opacity-50')}>
      <button onClick={() => toggleReviewed(issue.id)} className={cx('tap -ml-2 inline-flex shrink-0 items-center justify-center rounded-lg text-muted hover:text-teal sm:ml-0', withPerson && 'sm:mt-1.5')} title={done ? 'Mark as open' : 'Mark as reviewed'} aria-label={done ? 'Mark as open' : 'Mark as reviewed'}>
        {done ? <CheckCircle2 size={19} className="text-teal" /> : <Circle size={19} />}
      </button>
      {/* Stacked on phones, side by side from sm up */}
      <div className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-3">
        {withPerson && (
          <div className="min-w-0 sm:w-64 sm:shrink-0">
            <PersonChip person={tree.people[issue.personId]} size={30} />
          </div>
        )}
        <div className={cx('min-w-0 flex-1', withPerson && 'pb-1 pl-1.5 sm:pb-0 sm:pl-0 sm:pt-1.5')}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{RULES[issue.rule].label}</span>
            <SeverityBadge severity={issue.severity} />
          </div>
          <FindingDetail issue={issue} />
        </div>
      </div>
    </div>
  )
}
