import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { ChevronsUpDown, Eye, EyeOff, FileArchive, Lock, Menu, MessageSquare, Moon, Plus, Search, Sun, X } from 'lucide-react'
import { FeedbackLink } from './FeedbackLink'
import { LocatingStatus } from './LocatingStatus'
import { SharedTreeNotice } from './SharedTreeNotice'
import { useLoadedTree } from '../state/TreeContext'
import { openCounts } from '../lib/quality'
import { cx } from './ui'
import { Logo } from './Logo'
import { NAV_GROUPS } from './nav'
import { recordLocation } from './navHistory'
import { SearchPalette } from './SearchPalette'
import { useScrollMemory } from './useScrollMemory'

/** The search shortcut as this keyboard writes it; either key works on both */
const SEARCH_KEYS = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'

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
  useEffect(() => recordLocation(location), [location])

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

  // Below lg the sidebar is a drawer: while closed it is off screen, so it must not take focus
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  // Escape closes the drawer, unless the tree switcher or search is open and takes it first
  useEffect(() => {
    if (!menuOpen || switcher || searchOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen, switcher, searchOpen])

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
        inert={!wide && !menuOpen}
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
          aria-label="Search this tree"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search size={15} />
          Search
          <kbd className="ml-auto rounded-md border border-line px-1.5 text-[10px]" aria-hidden>
            {SEARCH_KEYS}
          </kbd>
        </button>
        <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-2" aria-label="Main">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.label} role="group" aria-labelledby={`nav-group-${gi}`} className={cx(gi > 0 && 'mt-3')}>
              <div id={`nav-group-${gi}`} className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-faint">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium transition',
                        // A profile belongs to People
                        isActive || (to === '/people' && location.pathname.startsWith('/person/')) ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-surface-2 hover:text-ink',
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
              </div>
            </div>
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
          <FeedbackLink className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-ink">
            <MessageSquare size={17} />
            Send feedback
          </FeedbackLink>
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <main ref={mainRef} className="scroll-thin min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-20 border-b border-line bg-bg/80 px-2 py-1.5 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <button className="inline-flex size-10 items-center justify-center rounded-lg" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <Logo size={22} />
            <span className="font-display font-semibold">BetterTree</span>
            <button className="ml-auto inline-flex size-10 items-center justify-center rounded-lg" onClick={() => setSearchOpen(true)} aria-label="Search">
              <Search size={18} />
            </button>
          </div>
          {!wide && <LocatingStatus className="mx-1 mb-1 mt-1.5" />}
        </div>
        <div className="relative mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8">
          {/* In the page's top padding, so nothing moves when it comes and goes */}
          {wide && <LocatingStatus className="no-print absolute left-1/2 top-[3px] -translate-x-1/2" />}
          <SharedTreeNotice />
          <Outlet />
        </div>
      </main>
      {searchOpen && <SearchPalette onClose={() => setSearchOpen(false)} />}
    </div>
  )
}
