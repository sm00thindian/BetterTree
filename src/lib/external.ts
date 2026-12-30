import type { Person, TreeData } from './model'
import { birthYear, deathYear, keptIn } from './tree'

// Deep links to free research sites. Nothing is sent until the user clicks.

export interface ResearchLink {
  name: string
  url: string
  description: string
}

const q = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString()

/** FamilySearch's records of a person under a surname, born within two years of when the tree says */
function familySearchRecords(t: TreeData, p: Person, surname: string, more: Record<string, string | number | undefined>) {
  const by = birthYear(t, p)
  return `https://www.familysearch.org/search/record/results?${q({
    'q.givenName': p.given,
    'q.surname': surname,
    'q.birthLikeDate.from': by ? by - 2 : undefined,
    'q.birthLikeDate.to': by ? by + 2 : undefined,
    ...more,
  })}`
}

/** The same for someone living in a country in the years a census was taken, under the surname they had then */
export const censusSearchUrl = (t: TreeData, p: Person, surname: string, country: string, years: readonly number[]) =>
  familySearchRecords(t, p, surname, { 'q.residencePlace': country, 'q.residenceDate.from': Math.min(...years), 'q.residenceDate.to': Math.max(...years) })

export function researchLinks(t: TreeData, p: Person): ResearchLink[] {
  const given = p.given.split(/\s+/)[0] ?? ''
  const surname = p.surname
  const by = birthYear(t, p)
  const dy = deathYear(t, p)
  const links: ResearchLink[] = [
    {
      name: 'FamilySearch records',
      description: 'Free historical records (account required to view)',
      url: familySearchRecords(t, p, surname, { 'q.deathLikeDate.from': dy ? dy - 2 : undefined, 'q.deathLikeDate.to': dy ? dy + 2 : undefined }),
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
  // The one link that goes to a page about this person, by the id the tree's file has for them
  if (p.familySearchId)
    links.unshift({
      name: 'FamilySearch Family Tree',
      description: `This person in the shared tree, as linked in ${keptIn(t)} (account required to view)`,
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
