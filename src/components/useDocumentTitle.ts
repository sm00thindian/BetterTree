import { useEffect } from 'react'

/** Names the browser tab and history entry after the page, e.g. "People · BetterTree". */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · BetterTree` : 'BetterTree'
  }, [title])
}
