// Counts that the app was opened, so whoever runs the site can tell whether anyone uses it. The count goes to
// GoatCounter, which sets no cookies and keeps totals only. The site code comes from VITE_GOATCOUNTER at build
// time (the git-ignored .env.local), so a copy of the app that sets none counts nothing and sends nothing.

const CODE = (import.meta.env?.VITE_GOATCOUNTER as string | undefined)?.trim()

/** Whether this build counts visits, which is what the landing page then says */
export const COUNTS_VISITS = !!CODE

/**
 * The request that counts one visit. It always names the same page: never the
 * address the app was opened at, which can carry a person's number or a
 * search. Of the site that linked here only the host name is passed on, with
 * its https://, without which GoatCounter does not read it as a web address:
 * it then neither groups it (every Google as one) nor drops known spam sites.
 */
export function visitUrl(code: string, referrer: string, ownHost: string): string {
  const url = new URL(`https://${code}.goatcounter.com/count`)
  url.searchParams.set('p', '/')
  const [from, host] = /^https?:\/\/([^/:?#]+)/.exec(referrer) ?? []
  if (from && host !== ownHost) url.searchParams.set('r', from)
  return url.href
}

/** Someone who asks sites not to track them is not counted, and neither is a developer or an automated browser */
export function shouldCount(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean; webdriver?: boolean }, host: string): boolean {
  return nav.doNotTrack !== '1' && !nav.globalPrivacyControl && !nav.webdriver && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)
}

/** Count this opening of the app. Called once as it starts; a failure (offline, a blocker) changes nothing. */
export function countVisit() {
  if (!CODE || !shouldCount(navigator, location.hostname)) return
  void fetch(visitUrl(CODE, document.referrer, location.hostname), { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).catch(() => {})
}
