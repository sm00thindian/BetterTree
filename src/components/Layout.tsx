import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import {
  BarChart3,
  BookOpen,
  EyeOff,
  Eye,
  GitFork,
  Images,
  LayoutDashboard,
  Map,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  X,
  Clock,
  ChevronsUpDown,
  BookMarked,
  Lock,
  FileArchive,
  Plus,
  Share2,
} from 'lucide-react'
import { useLoadedTree } from '../state/TreeContext'
import { searchPeople } from '../lib/tree'
import { openCounts } from '../lib/quality'
import { Avatar, cx } from './ui'
import { Logo } from './Logo'
import { useScrollMemory } from './useScrollMemory'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tree', label: 'Family tree', icon: GitFork },
  { to: '/people', label: 'People', icon: Users },
  { to: '/map', label: 'Map', icon: Map },
  { to: '/timeline', label: 'Timeline', icon: Clock },
  { to: '/insights', label: 'Insights', icon: BarChart3 },
  { to: '/review', label: 'Review', icon: ShieldCheck },
  { to: '/media', label: 'Media', icon: Images },
  { to: '/sources', label: 'Sources', icon: BookOpen },
  { to: '/book', label: 'Family book', icon: BookMarked },
  { to: '/trees', label: 'Trees & sharing', icon: Share2 },
]

export function Layout() {
  const { tree, theme, setTheme, hideLiving, setHideLiving, issues, reviewed, trees, activeMeta, switchTree } = useLoadedTree()
  const [switcher, setSwitcher] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const toFix = openCounts(issues, reviewed).toFix
  const mainRef = useRef<HTMLElement>(null)
  const switcherRef = useRef<HTMLDivElement>(null)
  const switcherButtonRef = useRef<HTMLButtonElement>(null)
  useScrollMemory(mainRef)

  // Close menus on navigation (adjusting state during render, not in an effect)
  const [path, setPath] = useState(location.pathname)
  if (path !== location.pathname) {
    setPath(location.pathname)
    setMenuOpen(false)
    setSwitcher(false)
  }
  // The tree switcher closes on Escape (returning focus) and on a click outside it
  useEffect(() => {
    if (!switcher) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setSwitcher(false)
      switcherButtonRef.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      if (!switcherRef.current?.contains(e.target as Node)) setSwitcher(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [switcher])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="aurora flex h-full">
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface/95 backdrop-blur transition-transform lg:static lg:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
          <Logo size={30} />
          <div className="font-display text-lg font-semibold leading-none">BetterTree</div>
          <button className="-mr-2 ml-auto inline-flex size-10 items-center justify-center rounded-lg lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <div ref={switcherRef} className="relative mx-4 mb-3">
          <button
            ref={switcherButtonRef}
            onClick={() => setSwitcher((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-left transition hover:bg-surface-3"
            aria-haspopup="menu"
            aria-expanded={switcher}
          >
            {activeMeta?.source === 'published' ? <Lock size={15} className="shrink-0 text-accent-strong" /> : <FileArchive size={15} className="shrink-0 text-teal" />}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{activeMeta?.name ?? 'Family tree'}</div>
              <div className="text-[11px] text-muted">{Object.keys(tree.people).length.toLocaleString()} people</div>
            </div>
            <ChevronsUpDown size={15} className="shrink-0 text-muted" />
          </button>
          {switcher && (
            <div role="menu" className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
              {trees.map((t) => (
                <button
                  key={t.id}
                  role="menuitem"
                  onClick={() => {
                    setSwitcher(false)
                    if (t.id !== activeMeta?.id) {
                      switchTree(t.id)
                      navigate('/')
                    }
                  }}
                  className={cx('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2', t.id === activeMeta?.id && 'text-accent-strong')}
                >
                  {t.source === 'published' ? <Lock size={14} /> : <FileArchive size={14} />}
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
              <div className="border-t border-line">
                <button role="menuitem" onClick={() => { setSwitcher(false); navigate('/import') }} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink">
                  <Plus size={14} /> Add a tree
                </button>
                <button role="menuitem" onClick={() => { setSwitcher(false); navigate('/trees') }} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink">
                  <ChevronsUpDown size={14} /> Manage & share trees
                </button>
              </div>
            </div>
          )}
        </div>
        <button
          onClick={() => setSearchOpen(true)}
          className="mx-4 mb-3 flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-muted transition hover:text-ink"
        >
          <Search size={15} />
          Search people
          <kbd className="ml-auto rounded-md border border-line px-1.5 text-[10px]">⌘K</kbd>
        </button>
        <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                  isActive ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <Icon size={17} />
              {label}
              {to === '/review' && toFix > 0 && (
                <span className="ml-auto rounded-full bg-rose/15 px-2 text-[11px] font-semibold text-rose" title={`${toFix} to fix`}>
                  {toFix}
                  <span className="sr-only"> to fix</span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-line p-3">
          <button
            onClick={() => setHideLiving(!hideLiving)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-ink"
            title="Mask names and photos of people who may be living, for screen sharing"
          >
            {hideLiving ? <EyeOff size={17} /> : <Eye size={17} />}
            {hideLiving ? 'Living people hidden' : 'Hide living people'}
          </button>
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            {theme === 'dark' ? 'Daylight theme' : 'Midnight theme'}
          </button>
          <button
            onClick={() => navigate('/trees')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Upload size={17} />
            Manage & share trees
          </button>
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <main ref={mainRef} className="scroll-thin min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-bg/80 px-2 py-1.5 backdrop-blur lg:hidden">
          <button className="inline-flex size-10 items-center justify-center rounded-lg" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <Logo size={22} />
          <span className="font-display font-semibold">BetterTree</span>
          <button className="ml-auto inline-flex size-10 items-center justify-center rounded-lg" onClick={() => setSearchOpen(true)} aria-label="Search">
            <Search size={18} />
          </button>
        </div>
        <div className="mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </main>
      {searchOpen && <SearchPalette onClose={() => setSearchOpen(false)} />}
    </div>
  )
}

function SearchPalette({ onClose }: { onClose: () => void }) {
  const { tree, displayName, isHidden } = useLoadedTree()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useMemo(() => searchPeople(tree, q, 12).filter((p) => !isHidden(p)), [tree, q, isHidden])
  useEffect(() => inputRef.current?.focus(), [])

  const go = (id: number) => {
    navigate(`/person/${id}`)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="field flex items-center gap-3 rounded-t-2xl border-b border-line px-4">
          <Search size={18} className="text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              else if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1))
              else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
              else if (e.key === 'Enter' && results[active]) go(results[active].id)
            }}
            placeholder="Name, maiden name or birth year…"
            aria-label="Search people" className="h-14 flex-1 bg-transparent text-base placeholder:text-faint"
          />
          <kbd className="rounded-md border border-line px-1.5 text-[10px] text-muted">esc</kbd>
        </div>
        <ul className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {q && !results.length && <li className="p-4 text-center text-sm text-muted">No matches</li>}
          {results.map((p, i) => (
            <li key={p.id}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={() => go(p.id)}
                className={cx('flex w-full items-center gap-3 rounded-xl p-2 text-left', i === active && 'bg-surface-2')}
              >
                <Avatar person={p} size={34} />
                <div className="min-w-0">
                  <div className="truncate font-medium">{displayName(p)}</div>
                  <div className="truncate text-xs text-muted">
                    {[p.altNames[0] && `aka ${p.altNames[0]}`, tree.places[tree.events[p.birthEventId ?? -1]?.placeId ?? -1]?.name]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
