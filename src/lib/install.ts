// "Add to Home Screen" support. Android browsers fire `beforeinstallprompt` once,
// soon after load and possibly before any page component exists, so this module
// is imported from main.tsx and keeps the event until the hint asks for it.
// iOS has no such event: people add the site from Safari's Share menu.

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallPlatform = 'ios' | 'android' | 'none'

/** Which Home Screen instructions apply. Desktop browsers and the installed app get none. */
export function installPlatform(userAgent: string, maxTouchPoints: number, standalone: boolean): InstallPlatform {
  if (standalone) return 'none'
  // iPadOS reports itself as a Mac, but only it has a touch screen
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  return 'none'
}

let deferred: BeforeInstallPromptEvent | undefined
let installed = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's own banner back so the app can offer it in context
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = undefined
    installed = true
    emit()
  })
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 'prompt' when the browser can show its install dialog, 'installed' after it has, otherwise 'manual'. */
export const installState = () => (installed ? 'installed' : deferred ? 'prompt' : 'manual')

/** Show the browser's install dialog. Resolves true when the person accepts. */
export async function promptInstall() {
  const e = deferred
  if (!e) return false
  // The event can be used once
  deferred = undefined
  emit()
  await e.prompt()
  return (await e.userChoice).outcome === 'accepted'
}

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
