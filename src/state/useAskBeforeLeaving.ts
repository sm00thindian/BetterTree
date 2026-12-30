import { useEffect } from 'react'

/** While `active`, the browser asks before the tab is closed or reloaded. The words of the question are its own. */
export function useAskBeforeLeaving(active: boolean) {
  useEffect(() => {
    if (!active) return
    // A mail link counts as leaving to some browsers, though the page stays
    let mailAt = -Infinity
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('a[href^="mailto:"]')) mailAt = e.timeStamp
    }
    const ask = (e: BeforeUnloadEvent) => {
      if (e.timeStamp - mailAt <= 1000) return
      e.preventDefault()
      // Chrome before 119 asks only for this
      e.returnValue = true
    }
    window.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', ask)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', ask)
    }
  }, [active])
}
