import { describe, expect, it } from 'vitest'
import { ISSUES_URL, feedbackHref, pageLabel } from '../feedback'

const PAGES = [
  { to: '/', label: 'Overview' },
  { to: '/tree', label: 'Family tree' },
  { to: '/people', label: 'People' },
]

describe('pageLabel', () => {
  it('names pages by their nav label', () => {
    expect(pageLabel('/', PAGES)).toBe('Overview')
    expect(pageLabel('/people', PAGES)).toBe('People')
  })
  it('drops ids from the path', () => {
    expect(pageLabel('/tree/42', PAGES)).toBe('Family tree')
    expect(pageLabel('/person/42', PAGES)).toBe('Person profile')
  })
  it('falls back for pages it does not know', () => {
    expect(pageLabel('/elsewhere/7', PAGES)).toBe('Other')
  })
})

describe('feedbackHref', () => {
  it('builds a mailto link with a subject, the page and the browser', () => {
    const href = feedbackHref('someone+tag@example.com', 'People', 'TestBrowser/1.0')
    expect(href.startsWith('mailto:someone+tag@example.com?subject=BetterTree%20feedback&body=')).toBe(true)
    const body = decodeURIComponent(href.split('&body=')[1])
    expect(body).toContain('Page: People')
    expect(body).toContain('Browser: TestBrowser/1.0')
    expect(body).toContain('leave out names and details of living people')
  })
  it('points at the issue tracker when no address is configured', () => {
    expect(feedbackHref(undefined, 'People', 'TestBrowser/1.0')).toBe(ISSUES_URL)
  })
})
