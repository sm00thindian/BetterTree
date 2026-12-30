import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertOctagon, AlertTriangle, Info, Search } from 'lucide-react'
import type { Media, Person, TreeData } from '../lib/model'
import type { Severity } from '../lib/quality'
import { lifespanLabel } from '../lib/tree'
import { isPortrait } from '../lib/mediakind'
import { useLoadedTree, useMediaUrl } from '../state/TreeContext'
import { useDocumentTitle } from './useDocumentTitle'

export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`)

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/** Page heading. It also names the browser tab: `tabTitle` when given, otherwise a plain-text `title`. */
export function PageHeader({ title, subtitle, actions, tabTitle }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; tabTitle?: string }) {
  useDocumentTitle(tabTitle ?? (typeof title === 'string' ? title : undefined))
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, subtitle, actions, children, className }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    // min-w-0: in a grid, a card must be able to shrink below its widest unbroken line or the page scrolls sideways
    <section className={cx('card min-w-0 p-5', className)}>
      {(title || actions) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card relative overflow-hidden p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
        {icon}
        {label}
      </div>
      <div className="mt-2 font-display text-3xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  )
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

/** One look for buttons and for links that act as buttons */
const buttonClass = (variant: ButtonVariant, grow?: boolean) =>
  cx(
    'tap inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
    grow && 'flex-1 justify-center',
    variant === 'primary' && 'bg-accent text-on-accent shadow-lg shadow-accent/20 hover:bg-accent-strong',
    variant === 'secondary' && 'border border-line bg-surface-2 hover:bg-surface-3',
    variant === 'ghost' && 'text-muted hover:bg-surface-2 hover:text-ink',
  )

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  title,
  type = 'button',
  grow,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: ButtonVariant
  disabled?: boolean
  title?: string
  type?: 'button' | 'submit'
  /** Share the row's width equally with sibling buttons */
  grow?: boolean
}) {
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={buttonClass(variant, grow)}>
      {children}
    </button>
  )
}

/** A link to another page that looks like a Button */
export function ButtonLink({ to, children, variant = 'secondary', title }: { to: string; children: ReactNode; variant?: ButtonVariant; title?: string }) {
  return (
    <Link to={to} title={title} className={buttonClass(variant)}>
      {children}
    </Link>
  )
}

/** Under a list cut short at `limit`: how many more there are, and a button for them */
export function ShowMore({ total, limit, onMore, className }: { total: number; limit: number; onMore: () => void; className?: string }) {
  if (total <= limit) return null
  return (
    <div className={cx('text-center', className)}>
      <Button variant="ghost" onClick={onMore}>
        Show more ({(total - limit).toLocaleString()} remaining)
      </Button>
    </div>
  )
}

/** A native select in the app's style. `compact` suits dense toolbars; `className` is for width and spacing only. */
export function Select({ compact, className, ...props }: ComponentProps<'select'> & { compact?: boolean }) {
  return <select {...props} className={cx('tap rounded-xl border border-line bg-surface-2 px-2.5 text-sm text-ink', compact ? 'h-8' : 'h-9', className)} />
}

/** The search box at the head of a list */
export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="field flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3">
      <Search size={15} className="shrink-0 text-muted" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} className="h-9 min-w-0 flex-1 bg-transparent text-sm placeholder:text-faint" />
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'tap rounded-lg px-3 py-1.5 text-sm font-medium transition',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'teal' | 'amber' | 'rose' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        tone === 'neutral' && 'bg-surface-3 text-muted',
        tone === 'accent' && 'bg-accent-soft text-accent-strong',
        tone === 'teal' && 'bg-teal/15 text-teal',
        tone === 'amber' && 'bg-amber/15 text-amber',
        tone === 'rose' && 'bg-rose/15 text-rose',
      )}
    >
      {children}
    </span>
  )
}

const SEV = {
  critical: { icon: AlertOctagon, color: 'var(--critical)', label: 'Critical' },
  warning: { icon: AlertTriangle, color: 'var(--serious)', label: 'Warning' },
  info: { icon: Info, color: 'var(--series-1)', label: 'Info' },
} as const

/** Status is always icon + label + color, never color alone. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEV[severity]
  const Icon = s.icon
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: s.color }}>
      <Icon size={14} aria-hidden />
      <span className="text-ink">{s.label}</span>
    </span>
  )
}

export function sexColor(p?: Person) {
  return p?.sex === 'M' ? 'var(--male)' : p?.sex === 'F' ? 'var(--female)' : 'var(--unknown-sex)'
}

/** Preview key of a person's first photo of them (never a record image or a gravestone). `skip` leaves photos out, such as ones that also show a hidden person. */
export function primaryImageKey(media: TreeData['media'], p?: Person, skip?: (m: Media) => boolean) {
  if (!p) return undefined
  for (const id of p.mediaIds) {
    const m = media[id]
    if (m && isPortrait(m) && m.blobKey && !skip?.(m)) return m.thumbKey ?? m.blobKey
  }
  return undefined
}

export function Avatar({ person, size = 40, className }: { person?: Person; size?: number; className?: string }) {
  const { tree, isHidden, isMediaHidden } = useLoadedTree()
  const hidden = isHidden(person)
  const url = useMediaUrl(hidden ? undefined : primaryImageKey(tree.media, person, isMediaHidden))
  const initials = hidden
    ? '•'
    : `${person?.given[0] ?? ''}${person?.surname[0] ?? ''}`.toUpperCase() || '?'
  return (
    <div
      className={cx('shrink-0 rounded-full p-[2px]', className)}
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${sexColor(person)}, var(--accent))` }}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-surface-2 font-semibold text-muted" style={{ fontSize: size * 0.34 }}>
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initials}
      </div>
    </div>
  )
}

export function PersonChip({ person, sub, size = 36 }: { person?: Person; sub?: ReactNode; size?: number }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  if (!person) return <span className="text-muted">Unknown</span>
  return (
    <Link to={`/person/${person.id}`} className="group flex min-w-0 items-center gap-3 rounded-xl p-1.5 transition hover:bg-surface-2">
      <Avatar person={person} size={size} />
      <div className="min-w-0">
        <div className="truncate font-medium group-hover:text-accent-strong">{displayName(person)}</div>
        <div className="truncate text-xs text-muted">{sub ?? (isHidden(person) ? '' : lifespanLabel(tree, person))}</div>
      </div>
    </Link>
  )
}

export function Meter({ value, label, compact }: { value: number; label?: string; compact?: boolean }) {
  // Fills, not text: the chart palette stays vivid in both themes
  const color = value >= 75 ? 'var(--series-3)' : value >= 45 ? 'var(--series-4)' : 'var(--series-8)'
  return (
    <div className={cx('flex shrink-0 items-center gap-2', compact && 'flex-col-reverse gap-1')} title={label ?? `${value}% complete`}>
      <div className={cx('h-1.5 overflow-hidden rounded-full bg-surface-3', compact ? 'w-10' : 'w-16')}>
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </div>
      <span className={cx('text-xs tabular-nums text-muted', !compact && 'w-8')}>
        {value}%<span className="sr-only"> complete</span>
      </span>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{children}</div>
}

export function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[]; label?: ReactNode; unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-xl">
      {label !== undefined && <div className="mb-1 font-medium">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-muted">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-ink">
            {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  )
}

/** How far a piece of work has come, from 0 to 100 */
export function ProgressBar({ pct, label, className }: { pct: number; label: string; className?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 overflow-hidden rounded-full bg-surface-3', className)}>
      <div className="h-full rounded-full bg-gradient-to-r from-accent to-teal transition-all" style={{ width: `${pct}%` }} />
    </div>
  )
}
