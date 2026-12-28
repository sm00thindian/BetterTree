import { CheckCircle2, CircleDashed, CircleHelp, CircleX, Lock } from 'lucide-react'
import type { Proof } from '../lib/model'
import { PROOF_LABEL } from '../lib/facts'
import { Badge } from './ui'

const PROOF_LOOK = {
  proven: { tone: 'teal', Icon: CheckCircle2 },
  disputed: { tone: 'amber', Icon: CircleHelp },
  proposed: { tone: 'neutral', Icon: CircleDashed },
  disproven: { tone: 'rose', Icon: CircleX },
} as const

/** What the tree's owner marked on a fact in RootsMagic: how far it is proven, and whether it is private */
export function FactMarks({ proof, isPrivate }: { proof?: Proof; isPrivate?: boolean }) {
  const look = proof && PROOF_LOOK[proof]
  return (
    <>
      {look && (
        <Badge tone={look.tone}>
          <look.Icon size={11} /> {PROOF_LABEL[proof]}
        </Badge>
      )}
      {isPrivate && (
        <Badge>
          <Lock size={11} /> Private
        </Badge>
      )}
    </>
  )
}
