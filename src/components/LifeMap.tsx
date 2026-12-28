import { useMemo } from 'react'
import { MapContainer, Polyline, CircleMarker, Tooltip as LTooltip } from 'react-leaflet'
import { Link } from 'react-router'
import type { Person } from '../lib/model'
import { useLoadedTree } from '../state/TreeContext'
import { householdFacts } from '../lib/census'
import { factOrder, factOwners } from '../lib/tree'
import { BaseTiles, FitBounds } from './MapBits'

/** Small map of one person's located events, connected chronologically. */
export function LifeMap({ person }: { person: Person }) {
  const { tree, coords, geo, isHidden } = useLoadedTree()
  const points = useMemo(() => {
    // Their own facts, and a census or residence that someone in the household shared with them
    // (not one that belongs to someone hidden as living: it says where they were too)
    const shared = householdFacts(tree, person).filter((e) => !factOwners(tree, e).some(isHidden))
    return [...person.eventIds.map((id) => tree.events[id]), ...shared]
      .filter((e) => e.placeId && coords[e.placeId])
      .sort((a, b) => (factOrder(a) ?? 9999) - (factOrder(b) ?? 9999))
      .map((e) => ({ e, ll: coords[e.placeId!]! }))
  }, [person, tree, coords, isHidden])
  const placeCount = new Set(person.eventIds.map((id) => tree.events[id].placeId).filter(Boolean)).size

  if (!points.length)
    return (
      <div className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">
        {placeCount ? (
          <>
            {placeCount} place{placeCount > 1 ? 's' : ''} recorded but not located yet.{' '}
            <Link to="/map" className="text-accent-strong hover:underline">
              {geo.running ? 'Locating places…' : 'Locate places on the Map page'}
            </Link>
          </>
        ) : (
          'No places recorded.'
        )}
      </div>
    )
  return (
    <div className="isolate h-72 overflow-hidden rounded-xl">
      <MapContainer center={points[0].ll} zoom={5} scrollWheelZoom={false} className="h-full w-full">
        <BaseTiles />
        <FitBounds points={points.map((p) => p.ll)} />
        <Polyline positions={points.map((p) => p.ll)} pathOptions={{ color: 'var(--accent)', weight: 2, dashArray: '5 6' }} />
        {points.map(({ e, ll }, i) => (
          <CircleMarker key={e.id} center={ll} radius={7} pathOptions={{ color: 'var(--surface)', weight: 2, fillColor: i === 0 ? 'var(--teal)' : i === points.length - 1 ? 'var(--rose)' : 'var(--accent)', fillOpacity: 1 }}>
            <LTooltip>
              <strong>{e.type}</strong> {e.date.display}
              <br />
              {tree.places[e.placeId!]?.name}
            </LTooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
