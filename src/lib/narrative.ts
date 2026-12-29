import type { Family, Person, TreeData, TreeEvent } from './model'
import { occupationTitle } from './text'
import { ageAtDeath, birthChildrenOf, birthDate, datedAfterDeath, factOrder, fatherOf, motherOf, spousesOf } from './tree'

const VERBS: Record<string, string> = {
  Residence: 'lived',
  Baptism: 'was baptized',
  Christen: 'was christened',
  Military: 'served in the military',
  Occupation: 'worked',
  Arrival: 'arrived',
  Departure: 'departed',
  Naturalization: 'was naturalized',
  Census: 'was recorded in the census',
  Probate: 'had an estate probated',
}

/** Sorts after any year, so what has no date is told last */
const UNDATED = 9999

function placeOf(t: TreeData, e: TreeEvent) {
  return e.placeId ? t.places[e.placeId]?.name : undefined
}

/** Where a marriage comes in a person's story: by its own date, else just before the couple's first child by birth */
function marriageOrder(t: TreeData, p: Person, family: Family, marriage?: TreeEvent): number {
  const own = marriage && factOrder(marriage)
  if (own !== undefined) return own
  const births = birthChildrenOf(t, p.id)
    .filter((c) => family.childIds.includes(c.id))
    .map((c) => birthDate(t, c)?.sort)
    .filter((s) => s !== undefined)
  return births.length ? Math.min(...births) - 0.001 : UNDATED
}

/**
 * The family book's plain-language summary of a person, a sentence to each
 * recorded event. It opens with the birth and closes with the death, burial and
 * probate; everything between, marriages included, is in date order, with what
 * has no date last, except that an undated baptism follows the birth.
 */
export function narrative(t: TreeData, p: Person, name: (p?: Person) => string): string[] {
  const first = p.given.split(/\s+/)[0] || name(p)
  const pron = p.sex === 'F' ? 'She' : p.sex === 'M' ? 'He' : 'They'
  // In date order, so that of two births or deaths the dated one, or the earlier, is told
  const evs = p.eventIds.map((id) => t.events[id]).sort((a, b) => (factOrder(a) ?? UNDATED) - (factOrder(b) ?? UNDATED))
  const when = (e: TreeEvent) => (e.date.display ? (e.date.day ? ` on ${e.date.display}` : ` in ${e.date.display}`) : '')
  const where = (e: TreeEvent) => (placeOf(t, e) ? ` in ${placeOf(t, e)}` : '')

  const life: { at: number; text: string }[] = []
  const afterDeath: string[] = []
  for (const e of evs) {
    if (!VERBS[e.type] || !(e.date.display || placeOf(t, e))) continue
    const extra = e.type === 'Occupation' && e.details ? ` as ${occupationTitle(e.details).replace(/…$/, '').toLowerCase()}` : ''
    const text = `${first} ${VERBS[e.type]}${extra}${where(e)}${when(e)}.`
    if (datedAfterDeath(e.type)) afterDeath.push(text)
    else life.push({ at: factOrder(e) ?? (e.type === 'Baptism' || e.type === 'Christen' ? 0 : UNDATED), text })
  }
  for (const { spouse, familyId } of spousesOf(t, p.id)) {
    const family = t.families[familyId]
    const mar = family.eventIds.map((id) => t.events[id]).find((e) => e.type === 'Marriage')
    if (!spouse && !mar) continue
    const kids = family.childIds.filter((id) => t.people[id]).length
    life.push({
      at: marriageOrder(t, p, family, mar),
      text: `${pron} married ${spouse ? name(spouse) : 'an unknown spouse'}${mar ? when(mar) + where(mar) : ''}${kids ? `; they had ${kids} recorded child${kids > 1 ? 'ren' : ''}` : ''}.`,
    })
  }
  life.sort((a, b) => a.at - b.at)

  const out: string[] = []
  const f = fatherOf(t, p.id)
  const m = motherOf(t, p.id)
  const b = evs.find((e) => e.type === 'Birth')
  if (b) out.push(`${name(p)} was born${when(b)}${where(b)}${f || m ? `, the ${p.sex === 'F' ? 'daughter' : p.sex === 'M' ? 'son' : 'child'} of ${[f, m].filter(Boolean).map((x) => name(x)).join(' and ')}` : ''}.`)
  out.push(...life.map((l) => l.text))
  const d = evs.find((e) => e.type === 'Death')
  const bur = evs.find((e) => e.type === 'Burial')
  const age = ageAtDeath(t, p)
  if (d) out.push(`${pron} died${when(d)}${where(d)}${age !== undefined ? `, aged about ${age}` : ''}.`)
  if (bur && (placeOf(t, bur) || bur.site)) out.push(`${pron === 'They' ? 'They were' : pron + ' was'} buried${bur.site ? ` at ${bur.site}` : ''}${where(bur)}.`)
  out.push(...afterDeath)
  return out
}
