import { useState, type FormEvent } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { useTree } from '../state/TreeContext'
import { Button } from './ui'

/**
 * Shown when the open tree was unlocked from this site and the site no longer
 * has it: the person who shared it published an update (every update is a new
 * pack) or took it down. The copy here still opens, but pictures it had not
 * fetched yet never will, so the notice says why and takes the passcode for
 * the tree that is there now.
 */
export function SharedTreeNotice() {
  const { sharedGone, activeId, unlock } = useTree()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const [hiddenFor, setHiddenFor] = useState<string>()
  if (!sharedGone || hiddenFor === activeId) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim() || busy) return
    setError(undefined)
    setBusy('Checking passcode')
    try {
      if (await unlock(code.trim(), setBusy)) setCode('')
      else setError('That passcode doesn’t open any tree on this site now. The person who shared it can tell you the current one.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="card mb-4 p-5" aria-label="Shared tree updated">
      <div className="flex items-start gap-3">
        <RefreshCw size={18} className="mt-0.5 shrink-0 text-accent-strong" />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <span className="font-semibold">This shared tree has been updated or taken down.</span>{' '}
            <span className="text-muted">The copy on this device is the earlier one, so pictures it has not shown before cannot load. Enter the passcode to get the tree that is there now.</span>
          </p>
          <form onSubmit={submit} className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="password"
              autoComplete="current-password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Passcode"
              aria-label="Passcode for the current tree"
              className="h-11 w-full rounded-xl border border-line bg-surface-2 px-4 text-base sm:w-64"
            />
            <Button type="submit" variant="primary" disabled={!code.trim() || !!busy}>
              {busy ?? 'Get the current tree'}
            </Button>
          </form>
          {error && (
            <div role="alert" className="mt-2 text-sm text-rose">
              {error}
            </div>
          )}
        </div>
        <button type="button" className="tap -mr-2 -mt-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink" onClick={() => setHiddenFor(activeId)} aria-label="Hide this notice">
          <X size={16} />
        </button>
      </div>
    </section>
  )
}
