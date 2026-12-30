import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * The page scrolls inside <main>, so the browser can't manage it for us: a new
 * page starts at the top, and Back/Forward return to where that entry was left.
 */
export function useScrollMemory(ref: RefObject<HTMLElement | null>) {
  const location = useLocation()
  const type = useNavigationType()
  const saved = useRef(new Map<string, number>())
  const current = useRef({ key: location.key, pathname: location.pathname })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => saved.current.set(current.current.key, el.scrollTop)
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [ref])

  useLayoutEffect(() => {
    const el = ref.current
    const prev = current.current
    current.current = { key: location.key, pathname: location.pathname }
    if (!el || prev.key === location.key) return
    if (type === 'POP') {
      const top = saved.current.get(location.key) ?? 0
      el.scrollTop = top
      // Lazy pages may still be laying out; try once more on the next frame
      const raf = requestAnimationFrame(() => {
        if (current.current.key === location.key && Math.abs(el.scrollTop - top) > 1) el.scrollTop = top
      })
      return () => cancelAnimationFrame(raf)
    }
    // Filter changes on the same page (query string only) keep their place
    if (prev.pathname !== location.pathname) {
      el.scrollTop = 0
      saved.current.set(location.key, 0)
    } else {
      saved.current.set(location.key, el.scrollTop)
    }
  }, [location.key, location.pathname, type, ref])
}

const kept = new Map<string, { left: number; top: number }>()

/**
 * The same for a chart or table that scrolls inside its own card: give it the ref, and Back
 * returns it to where that entry was left.
 */
export function useKeptScroll<T extends HTMLElement>() {
  const location = useLocation()
  // An address typed by hand has the same key on every page
  const key = `${location.pathname} ${location.key}`
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const at = kept.get(key)
    if (at) el.scrollTo(at.left, at.top)
    const save = () => kept.set(key, { left: el.scrollLeft, top: el.scrollTop })
    // A filter change is a new entry that keeps the place, whether or not it is scrolled again
    save()
    el.addEventListener('scroll', save, { passive: true })
    return () => el.removeEventListener('scroll', save)
  }, [key])
  return ref
}
