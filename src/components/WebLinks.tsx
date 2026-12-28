import { ExternalLink } from 'lucide-react'
import type { WebLink } from '../lib/model'

/** Web links the owner keeps in RootsMagic, each opened only by a click. A link with no name shows `unnamed`. */
export function WebLinks({ links, unnamed = 'Web link' }: { links: WebLink[]; unnamed?: string }) {
  return links.map((u) => (
    <a key={u.url} href={u.url} target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-1 text-xs text-accent-strong hover:underline">
      <ExternalLink size={11} className="shrink-0" /> <span className="min-w-0 truncate">{u.name || unnamed}</span>
    </a>
  ))
}
