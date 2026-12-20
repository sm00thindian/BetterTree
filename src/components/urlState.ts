import { useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

// The router applies URL changes in a React transition, so what useSearchParams()
// returns lags the address bar by a render. Two rules follow for filters kept in
// the URL:
//   1. A handler that changes one parameter starts from liveSearchParams(), or a
//      quick second change would be built on stale values and drop the first.
//   2. A text field keeps its own value (useUrlText), or fast typing would be
//      overwritten by the lagging URL.

/** The query string as it is in the address bar right now (the app uses HashRouter). */
export const liveSearchParams = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '')

/**
 * A text field's value for a URL parameter. It updates immediately while typing
 * and follows the URL only when something else changes it (a link or Back), not
 * when our own `replace` writes catch up.
 */
export function useUrlText(urlValue: string): [string, (v: string) => void] {
  const [text, setText] = useState(urlValue)
  const { key } = useLocation()
  const type = useNavigationType()
  const [seen, setSeen] = useState(key)
  if (key !== seen) {
    setSeen(key)
    if (type !== 'REPLACE') setText(urlValue)
  }
  return [text, setText]
}
