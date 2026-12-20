import { useEffect, type RefObject } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Makes an element behave as a modal dialog for the keyboard: focus moves into
 * it when it opens, Tab cycles inside it, and focus returns to whatever opened
 * it when it closes. The element needs tabIndex={-1} so it can take focus itself.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const opener = document.activeElement as HTMLElement | null
    el.focus({ preventScroll: true })
    // Skip controls that are present but not shown at this screen size
    const stops = () => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.getClientRects().length > 0)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const list = stops()
      const at = list.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : at === list.length - 1 ? 0 : at + 1
      e.preventDefault()
      ;(list[next] ?? el).focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.({ preventScroll: true })
    }
  }, [ref])
}
