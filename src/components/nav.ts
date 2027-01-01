import { BarChart3, BookMarked, BookOpen, Clock, GitFork, Handshake, Images, LayoutDashboard, List, Medal, Map as MapIcon, Share2, ShieldCheck, Table2, Users, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  /** Also the page's title, so the sidebar and the page always agree */
  label: string
  icon: LucideIcon
}

/** Sidebar sections. The search palette lists the same pages. */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Explore',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/tree', label: 'Family tree', icon: GitFork },
      { to: '/people', label: 'People', icon: Users },
      { to: '/related', label: 'How are we related?', icon: Handshake },
      { to: '/map', label: 'Map', icon: MapIcon },
      { to: '/timeline', label: 'Timeline', icon: Clock },
    ],
  },
  {
    label: 'Analyze',
    items: [
      { to: '/insights', label: 'Insights', icon: BarChart3 },
      { to: '/review', label: 'Review', icon: ShieldCheck },
      { to: '/census', label: 'Census tracker', icon: Table2 },
      { to: '/societies', label: 'Lineage societies', icon: Medal },
    ],
  },
  {
    label: 'Library',
    items: [
      { to: '/media', label: 'Media', icon: Images },
      { to: '/sources', label: 'Sources', icon: BookOpen },
      { to: '/facts', label: 'Facts', icon: List },
    ],
  },
  {
    label: 'Share',
    items: [
      { to: '/book', label: 'Family book', icon: BookMarked },
      { to: '/trees', label: 'Trees & sharing', icon: Share2 },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
