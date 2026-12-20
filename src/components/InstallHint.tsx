import { useState, useSyncExternalStore } from 'react'
import { EllipsisVertical, Share, Smartphone, X } from 'lucide-react'
import { installPlatform, installState, isStandalone, promptInstall, subscribeInstall } from '../lib/install'
import { readPref, writePref } from '../lib/storage'
import { Button } from './ui'

/**
 * Offers a Home Screen shortcut to people on phones and tablets. Android gets a
 * button that opens the browser's install dialog (or menu directions when the
 * browser has none); iOS gets Share-menu directions. Hidden on desktop, inside
 * the installed app, and once dismissed.
 */
export function InstallHint({ className }: { className?: string }) {
  const state = useSyncExternalStore(subscribeInstall, installState, () => 'manual' as const)
  const [platform] = useState(() => installPlatform(navigator.userAgent, navigator.maxTouchPoints, isStandalone()))
  const [dismissed, setDismissed] = useState(() => readPref<string>('installHint', '') === 'dismissed')
  if (platform === 'none' || state === 'installed' || dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    writePref('installHint', 'dismissed')
  }

  return (
    <section aria-label="Add BetterTree to your Home Screen" className={`card flex items-start gap-3 p-4 ${className ?? ''}`}>
      <div className="rounded-xl bg-accent-soft p-2.5 text-accent-strong">
        <Smartphone size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Add BetterTree to your Home Screen</div>
        {platform === 'android' && state === 'prompt' ? (
          <>
            <p className="mt-0.5 text-sm text-muted">Open it from its own icon, full screen like an app.</p>
            <div className="mt-3">
              <Button variant="primary" onClick={() => void promptInstall().then((ok) => ok && dismiss())}>
                Add to Home Screen
              </Button>
            </div>
          </>
        ) : platform === 'android' ? (
          <p className="mt-0.5 text-sm text-muted">
            Open your browser’s menu <EllipsisVertical size={14} className="inline align-[-2px]" aria-label="(three dots)" /> and choose <b className="font-medium text-ink">Add to Home screen</b> to open it from its own icon, full screen like an app.
          </p>
        ) : (
          <p className="mt-0.5 text-sm text-muted">
            In Safari, tap Share <Share size={14} className="inline align-[-2px]" aria-hidden /> and choose <b className="font-medium text-ink">Add to Home Screen</b>. Then open your tree from the new icon: on iPhone and iPad the Home Screen app keeps its own copy, so a tree opened here needs opening once more there.
          </p>
        )}
      </div>
      <button onClick={dismiss} aria-label="Dismiss" className="tap -m-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
        <X size={16} />
      </button>
    </section>
  )
}
