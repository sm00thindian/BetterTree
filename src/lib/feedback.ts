// Feedback goes by email from the visitor's own mail app: no backend, nothing sent automatically.
// The address comes from VITE_FEEDBACK_EMAIL at build time (set it in the git-ignored .env.local),
// so it is never committed. Without it the link opens the project's issue tracker instead.

export const ISSUES_URL = 'https://github.com/sm00thindian/BetterTree/issues/new'

/** The address feedback is sent to in this build, if one was configured */
export const FEEDBACK_EMAIL: string | undefined = (import.meta.env?.VITE_FEEDBACK_EMAIL as string | undefined)?.trim() || undefined

/**
 * A name for the current page that is safe to put in an email: the nav label,
 * never the path, because paths can carry a person's ID or a search.
 */
export function pageLabel(pathname: string, pages: { to: string; label: string }[]): string {
  if (pathname.startsWith('/person/')) return 'Person profile'
  const first = '/' + (pathname.split('/')[1] ?? '')
  return pages.find((p) => p.to === first)?.label ?? 'Other'
}

/**
 * Where the "Send feedback" link points. With an address it is a mailto: link
 * with a short template; the visitor sees and edits everything before sending.
 * It carries the page name and browser only, never anything from the tree.
 */
export function feedbackHref(email: string | undefined, page: string, userAgent: string): string {
  if (!email) return ISSUES_URL
  const body = [
    'What happened, or what would you like to see?',
    '',
    '',
    '',
    '---',
    `Page: ${page}`,
    `Browser: ${userAgent}`,
    'Screenshots help. Please leave out names and details of living people.',
  ].join('\n')
  return `mailto:${email}?subject=${encodeURIComponent('BetterTree feedback')}&body=${encodeURIComponent(body)}`
}
