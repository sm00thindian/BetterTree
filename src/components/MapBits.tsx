import { useEffect } from 'react'
import { TileLayer, useMap } from 'react-leaflet'
import { latLngBounds } from 'leaflet'
import { useTree } from '../state/TreeContext'

/**
 * Free, keyless OpenStreetMap tiles (https://operations.osmfoundation.org/policies/tiles/).
 * The dark theme darkens them with a CSS filter (see .bt-dark-tiles in index.css).
 */
export function BaseTiles() {
  const { theme } = useTree()
  return (
    <TileLayer
      key={theme}
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      maxZoom={19}
      className={theme === 'dark' ? 'bt-dark-tiles' : 'bt-light-tiles'}
    />
  )
}

export function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join('|')
  useEffect(() => {
    if (!points.length) return
    if (points.length === 1) map.setView(points[0], 8)
    else map.fitBounds(latLngBounds(points), { padding: [30, 30], maxZoom: 9 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}
