import type { Person, TreeData } from './model'
import { birthYear, deathYear } from './tree'

// Deep links to free research sites. Nothing is sent until the user clicks.

export interface ResearchLink {
  name: string
  url: string
  description: string
}

export function researchLinks(t: TreeData, p: Person): ResearchLink[] {
  const given = p.given.split(/\s+/)[0] ?? ''
  const surname = p.surname
  const by = birthYear(t, p)
  const dy = deathYear(t, p)
  const q = (o: Record<string, string | number | undefined>) =>
    new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString()

  const links: ResearchLink[] = [
    {
      name: 'FamilySearch records',
      description: 'Free historical records (account required to view)',
      url: `https://www.familysearch.org/search/record/results?${q({
        'q.givenName': p.given,
        'q.surname': surname,
        'q.birthLikeDate.from': by ? by - 2 : undefined,
        'q.birthLikeDate.to': by ? by + 2 : undefined,
        'q.deathLikeDate.from': dy ? dy - 2 : undefined,
        'q.deathLikeDate.to': dy ? dy + 2 : undefined,
      })}`,
    },
    {
      name: 'Find a Grave',
      description: 'Memorials, headstone photos and burial places',
      url: `https://www.findagrave.com/memorial/search?${q({
        firstname: given,
        lastname: surname,
        birthyear: by,
        birthyearfilter: by ? '2' : undefined,
        deathyear: dy,
        deathyearfilter: dy ? '2' : undefined,
      })}`,
    },
    {
      name: 'WikiTree',
      description: 'Free collaborative single world tree',
      url: `https://www.wikitree.com/index.php?${q({ title: 'Special:SearchPerson', wpFirst: given, wpLast: surname })}`,
    },
  ]
  // The one link that goes to a page about this person, by the id RootsMagic holds for them
  if (p.familySearchId)
    links.unshift({
      name: 'FamilySearch Family Tree',
      description: 'This person in the shared tree, as linked in RootsMagic (account required to view)',
      url: `https://www.familysearch.org/tree/person/details/${p.familySearchId}`,
    })
  if (by) {
    const from = Math.max(1756, by)
    const to = Math.min(1963, (dy ?? by + 90) + 1)
    // Only for a life that overlaps the collection's years, or the date range would run backwards
    if (from <= to) {
      links.push({
        name: 'Chronicling America',
        description: 'Library of Congress historic newspapers (1756–1963)',
        url: `https://www.loc.gov/collections/chronicling-america/?${q({
          q: `"${given} ${surname}"`,
          dates: `${from}/${to}`,
        })}`,
      })
    }
  }
  return links
}
