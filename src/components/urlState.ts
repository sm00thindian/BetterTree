import { useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router'

// The router applies URL changes in a React transition, so what useSearchParams()
// returns lags the address bar by a render. Two rules follow for filters kept in
// the URL:
//   1. A handler that changes one parameter starts from liveSearchParams(), or a
//      quick second change would be built on stale values and drop the first.
//   2. A text field keeps its own value (useUrlText), or fast typing would be
//      overwritten by the lagging URL. So does a tick box (useUrlTick).

/** The query string as it is in the address bar right now (the app uses HashRouter). */
export const liveSearchParams = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '')

/** Rows of a list shown before "Show more", and how many each press adds */
const PAGE = 100
const MORE = 200

/**
 * A list's filters and length, kept in the URL so Back from a profile returns to the same list.
 * `setParam` changes one filter; an empty value takes it out of the URL, which is its default.
 */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams()
  /** Changes several at once: two calls in a row would each start from the same address, and the second would undo the first */
  const setMany = (values: Record<string, string>) => {
    const next = liveSearchParams()
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    // A different filter starts the list from the top again
    if (!('limit' in values)) next.delete('limit')
    setParams(next, { replace: true })
  }
  const setParam = (key: string, value: string) => setMany({ [key]: value })
  const limit = Math.max(PAGE, Number(params.get('limit')) || PAGE)
  return { params, setParam, setParams: setMany, limit, showMore: () => setParam('limit', String(limit + MORE)) }
}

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

/** A tick box that puts `key=value` in the URL while it is ticked */
export function useUrlTick(key: string, value: string): [boolean, (on: boolean) => void] {
  const { params, setParam } = useUrlFilters()
  const [text, setText] = useUrlText(params.get(key) ?? '')
  const set = (on: boolean) => {
    const next = on ? value : ''
    setText(next)
    setParam(key, next)
  }
  return [text === value, set]
}
