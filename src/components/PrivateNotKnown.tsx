import { AlertTriangle } from 'lucide-react'
import { useTree } from '../state/TreeContext'
import { knowsPrivate } from '../lib/privacy'
import { SAMPLE_TREE_ID } from '../lib/storage'

/**
 * A warning for wherever a tree is about to be handed on. A tree added before BetterTree read what RootsMagic
 * marks private has no such marks, so its private facts and names cannot be left out. Only the tree's owner is
 * told: a shared tree arrived without them, and the sample family has none.
 */
export function PrivateNotKnown({ what, className = '' }: { what: 'pack made' | 'book printed'; className?: string }) {
  const { tree, activeMeta } = useTree()
  if (!tree || activeMeta?.source !== 'local' || activeMeta.id === SAMPLE_TREE_ID || knowsPrivate(tree)) return null
  return (
    <p role="status" className={`flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-sm ${className}`}>
      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber" aria-hidden />
      <span>
        This tree was added before BetterTree read what RootsMagic marks private, so a {what} from it would include any private facts and names. Add the backup again first.
      </span>
    </p>
  )
}
