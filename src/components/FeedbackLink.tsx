import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { FEEDBACK_EMAIL, feedbackHref, pageLabel } from '../lib/feedback'
import { NAV_ITEMS } from './nav'

/**
 * Opens the visitor's mail app with a short template addressed to whoever runs
 * this copy of the site, or the issue tracker when no address was configured.
 */
export function FeedbackLink({ className, children, page }: { className?: string; children: ReactNode; page?: string }) {
  const { pathname } = useLocation()
  const href = feedbackHref(FEEDBACK_EMAIL, page ?? pageLabel(pathname, NAV_ITEMS), navigator.userAgent)
  const external = !href.startsWith('mailto:')
  return (
    <a href={href} className={className} title={external ? 'Opens the project’s issue tracker' : 'Opens an email to the person who runs this site'} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {children}
    </a>
  )
}
