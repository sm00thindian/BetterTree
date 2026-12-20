import { useCallback } from 'react'
import { Link } from 'react-router'
import { useLoadedTree } from '../state/TreeContext'
import type { Person } from '../lib/model'
import type { Issue } from '../lib/quality'

/**
 * A finding's message can name other people (a child, a possible duplicate).
 * `masked` is true when the owner or any of them is hidden, in which case the
 * message must not be shown or exported.
 */
export function useFindingPeople() {
  const { tree, isHidden } = useLoadedTree()
  return useCallback(
    (issue: Issue) => {
      const related = (issue.relatedIds ?? []).map((id) => tree.people[id]).filter((p): p is Person => !!p)
      return { related, masked: isHidden(tree.people[issue.personId]) || related.some((r) => isHidden(r)) }
    },
    [tree, isHidden],
  )
}

/** Split a message around the first mention of each related person's name. */
function splitByNames(message: string, related: Person[]) {
  const parts: (string | Person)[] = [message]
  const unmentioned: Person[] = []
  for (const r of related) {
    const idx = r.fullName ? parts.findIndex((part) => typeof part === 'string' && part.includes(r.fullName)) : -1
    if (idx < 0) {
      unmentioned.push(r)
      continue
    }
    const text = parts[idx] as string
    const at = text.indexOf(r.fullName)
    parts.splice(idx, 1, text.slice(0, at), r, text.slice(at + r.fullName.length))
  }
  return { parts, unmentioned }
}

/** The finding's detail in full, with the other people it names linked to their profiles. */
export function FindingDetail({ issue }: { issue: Issue }) {
  const { related, masked } = useFindingPeople()(issue)
  if (masked) return <div className="text-sm text-faint">Details hidden while living people are hidden</div>
  const { parts, unmentioned } = splitByNames(issue.message, related)
  const link = (r: Person, className?: string) => (
    <Link key={r.id} to={`/person/${r.id}`} className={`font-medium text-accent-strong hover:underline ${className ?? ''}`}>
      {r.fullName}
    </Link>
  )
  return (
    <div className="break-words text-sm text-muted">
      {parts.map((part) => (typeof part === 'string' ? part : link(part)))}
      {unmentioned.map((r) => link(r, 'ml-2'))}
    </div>
  )
}
