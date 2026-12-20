// Remembers where the user just was, so "back to the list" links can return to
// the exact list (filters and scroll position) instead of a fresh one.
// Layout records every navigation; links read it when clicked.

interface Loc {
  pathname: string
  search: string
}

let current: Loc | undefined
let previous: Loc | undefined
let peopleSearch = ''

export function recordLocation(loc: Loc) {
  // Query-only changes (typing in a filter) stay on the same page
  if (current && current.pathname !== loc.pathname) previous = current
  current = { pathname: loc.pathname, search: loc.search }
  if (loc.pathname === '/people') peopleSearch = loc.search
}

/** True when the page before this one was `pathname`, so history.back() returns to it. */
export const cameFrom = (pathname: string) => previous?.pathname === pathname

/** The People list's most recent filters, as a query string ("" when none). */
export const lastPeopleSearch = () => peopleSearch
