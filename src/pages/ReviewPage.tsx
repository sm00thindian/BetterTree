import { useMemo, useState } from 'react'
import { CheckCircle2, Circle, Download, MapPinOff } from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { Button, Card, PageHeader, PersonChip, SeverityBadge, cx } from '../components/ui'
import { RULES, openCounts, openSummary, placeVariants, type RuleId, type Severity } from '../lib/quality'

export function ReviewPage() {
  const { tree, issues, reviewed, toggleReviewed, isHidden } = useLoadedTree()
  const [rule, setRule] = useState<RuleId | 'all'>('all')
  const [severity, setSeverity] = useState<Severity | 'all'>('all')
  const [showReviewed, setShowReviewed] = useState(false)
  const [limit, setLimit] = useState(100)
  const variants = useMemo(() => placeVariants(tree), [tree])

  const counts = useMemo(() => {
    const m = new Map<RuleId, { open: number; total: number }>()
    for (const i of issues) {
      const c = m.get(i.rule) ?? { open: 0, total: 0 }
      c.total++
      if (!reviewed.has(i.id)) c.open++
      m.set(i.rule, c)
    }
    return m
  }, [issues, reviewed])

  const list = issues
    .filter((i) => (rule === 'all' || i.rule === rule) && (severity === 'all' || i.severity === severity) && (showReviewed || !reviewed.has(i.id)))
    .sort((a, b) => ['critical', 'warning', 'info'].indexOf(a.severity) - ['critical', 'warning', 'info'].indexOf(b.severity))

  const exportCsv = () => {
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
    const rows = [['Severity', 'Rule', 'Person ID', 'Person', 'Detail', 'Reviewed'].join(',')]
    for (const i of list) rows.push([i.severity, RULES[i.rule].label, i.personId, isHidden(tree.people[i.personId]) ? 'Living person' : tree.people[i.personId]?.fullName, i.message, reviewed.has(i.id) ? 'yes' : 'no'].map(esc).join(','))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }))
    a.download = 'tree-review.csv'
    a.click()
  }

  const ruleOrder = (Object.keys(RULES) as RuleId[]).filter((r) => counts.has(r))
  const open = openCounts(issues, reviewed)

  return (
    <>
      <PageHeader
        title="Review"
        subtitle="Likely errors and research gaps. Fix them in RootsMagic, then mark them reviewed here. Your review progress is saved in this browser."
        actions={
          <Button onClick={exportCsv}>
            <Download size={15} /> Export to-do list
          </Button>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <div className="min-w-0 space-y-4">
          <Card title="Checks" subtitle={openSummary(open)}>
            <button onClick={() => setRule('all')} className={cx('tap mb-1 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm', rule === 'all' ? 'bg-accent-soft text-accent-strong' : 'hover:bg-surface-2')}>
              All checks <span className="tabular-nums">{open.total}</span>
            </button>
            {ruleOrder.map((r) => (
              <button key={r} onClick={() => setRule(r)} className={cx('tap flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm', rule === r ? 'bg-accent-soft text-accent-strong' : 'hover:bg-surface-2')} title={RULES[r].hint}>
                <span className="flex min-w-0 items-center gap-2">
                  <SeverityIcon severity={RULES[r].severity} />
                  <span className="truncate">{RULES[r].label}</span>
                </span>
                <span className="tabular-nums text-muted">{counts.get(r)!.open}</span>
              </button>
            ))}
          </Card>
          <Card title="Filters">
            <select value={severity} onChange={(e) => setSeverity(e.target.value as Severity | 'all')} className="mb-3 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-sm">
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={showReviewed} onChange={(e) => setShowReviewed(e.target.checked)} className="accent-[var(--accent)]" />
              Show reviewed
            </label>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          {rule !== 'all' && <p className="text-sm text-muted">{RULES[rule].hint}</p>}
          <div className="card divide-y divide-line">
            {list.slice(0, limit).map((i) => {
              const done = reviewed.has(i.id)
              return (
                <div key={i.id} className={cx('flex items-start gap-3 px-4 py-2 sm:items-center', done && 'opacity-50')}>
                  <button onClick={() => toggleReviewed(i.id)} className="tap -ml-2 inline-flex shrink-0 items-center justify-center rounded-lg text-muted hover:text-teal sm:ml-0" title={done ? 'Mark as open' : 'Mark as reviewed'} aria-label={done ? 'Mark as open' : 'Mark as reviewed'}>
                    {done ? <CheckCircle2 size={19} className="text-teal" /> : <Circle size={19} />}
                  </button>
                  {/* Stacked on phones, side by side from sm up */}
                  <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                    <div className="min-w-0 sm:w-64 sm:shrink-0">
                      <PersonChip person={tree.people[i.personId]} size={30} />
                    </div>
                    <div className="min-w-0 flex-1 pb-1 pl-1.5 sm:pb-0 sm:pl-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">{RULES[i.rule].label}</span>
                        <SeverityBadge severity={i.severity} />
                      </div>
                      <div className="truncate text-sm text-muted">{isHidden(tree.people[i.personId]) ? '' : i.message}</div>
                    </div>
                  </div>
                </div>
              )
            })}
            {!list.length && <div className="p-8 text-center text-muted">Nothing left to review here. 🎉</div>}
          </div>
          {list.length > limit && (
            <div className="text-center">
              <Button variant="ghost" onClick={() => setLimit((l) => l + 200)}>
                Show more ({list.length - limit} remaining)
              </Button>
            </div>
          )}

          {(rule === 'all' || rule === 'place-variant') && variants.length > 0 && (
            <Card title="Place names to standardize" subtitle={`${variants.length} localities are spelled more than one way. Merging them in RootsMagic improves maps and statistics.`} actions={<MapPinOff size={16} className="text-muted" />}>
              <div className="grid gap-3 md:grid-cols-2">
                {variants.slice(0, 20).map((g) => (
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
        </div>
      </div>
    </>
  )
}

function SeverityIcon({ severity }: { severity: Severity }) {
  return <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: severity === 'critical' ? 'var(--critical)' : severity === 'warning' ? 'var(--serious)' : 'var(--series-1)' }} aria-label={severity} />
}
