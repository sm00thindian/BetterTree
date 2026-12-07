import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Person, TreeData } from '../lib/model'
import { deleteTree, loadMedia, loadTree, readPref, writePref } from '../lib/storage'
import { analyzeQuality, completeness, type Issue } from '../lib/quality'
import { geocodePlaces, geoKey, loadGeocodeCache, type GeoResult } from '../lib/geocode'
import { isLikelyLiving } from '../lib/tree'

type Theme = 'dark' | 'light'

interface GeoState {
  /** placeId → result (null = looked up, not found) */
  byPlace: Record<number, GeoResult | null>
  running: boolean
  done: number
  total: number
  error?: string
}

interface TreeCtx {
  tree?: TreeData
  loading: boolean
  reload: () => Promise<void>
  reset: () => Promise<void>
  homeId?: number
  setHomeId: (id: number) => void
  issues: Issue[]
  completenessById: Record<number, number>
  reviewed: Set<string>
  toggleReviewed: (issueId: string) => void
  theme: Theme
  setTheme: (t: Theme) => void
  hideLiving: boolean
  setHideLiving: (v: boolean) => void
  displayName: (p?: Person) => string
  isHidden: (p?: Person) => boolean
  geo: GeoState
  startGeocoding: () => void
  stopGeocoding: () => void
  countryOf: (placeId?: number) => string | undefined
  coords: Record<number, [number, number] | undefined>
}

const Ctx = createContext<TreeCtx | null>(null)

export function TreeProvider({ children }: { children: ReactNode }) {
  const [tree, setTree] = useState<TreeData>()
  const [loading, setLoading] = useState(true)
  const [homeOverride, setHomeOverride] = useState<number | undefined>(() => readPref('home', undefined))
  const [reviewed, setReviewed] = useState<Set<string>>(() => new Set(readPref<string[]>('reviewed', [])))
  const [theme, setThemeState] = useState<Theme>(() => readPref('theme', 'dark'))
  const [hideLiving, setHideLivingState] = useState<boolean>(() => readPref('hideLiving', false))
  const [geo, setGeo] = useState<GeoState>({ byPlace: {}, running: false, done: 0, total: 0 })
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    writePref('theme', theme)
  }, [theme])

  const hydrateGeo = useCallback(async (t: TreeData) => {
    const cache = await loadGeocodeCache()
    const byPlace: Record<number, GeoResult | null> = {}
    for (const pl of Object.values(t.places)) {
      const hit = cache.get(geoKey(pl))
      if (hit !== undefined) byPlace[pl.id] = hit
    }
    setGeo((g) => ({ ...g, byPlace }))
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    const t = await loadTree()
    setTree(t)
    if (t) await hydrateGeo(t)
    setLoading(false)
  }, [hydrateGeo])

  useEffect(() => {
    void reload()
  }, [reload])

  const reset = useCallback(async () => {
    abortRef.current?.abort()
    await deleteTree()
    setTree(undefined)
    setHomeOverride(undefined)
    writePref('home', undefined)
  }, [])

  const homeId = homeOverride && tree?.people[homeOverride] ? homeOverride : tree?.rootPersonId
  const setHomeId = useCallback((id: number) => {
    setHomeOverride(id)
    writePref('home', id)
  }, [])

  const issues = useMemo(() => (tree ? analyzeQuality(tree) : []), [tree])
  const completenessById = useMemo(() => {
    const out: Record<number, number> = {}
    if (tree) for (const p of Object.values(tree.people)) out[p.id] = completeness(tree, p)
    return out
  }, [tree])

  const toggleReviewed = useCallback((id: string) => {
    setReviewed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      writePref('reviewed', [...next])
      return next
    })
  }, [])

  const isHidden = useCallback(
    (p?: Person) => !!(p && tree && hideLiving && isLikelyLiving(tree, p)),
    [tree, hideLiving],
  )
  const displayName = useCallback((p?: Person) => (!p ? 'Unknown' : isHidden(p) ? 'Living person' : p.fullName), [isHidden])

  const startGeocoding = useCallback(() => {
    if (!tree || abortRef.current) return
    const uses = new Map<number, number>()
    for (const e of Object.values(tree.events)) if (e.placeId) uses.set(e.placeId, (uses.get(e.placeId) ?? 0) + 1)
    const todo = Object.values(tree.places)
      .filter((pl) => geo.byPlace[pl.id] === undefined && pl.name.trim())
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
    if (!todo.length) return
    const ac = new AbortController()
    abortRef.current = ac
    setGeo((g) => ({ ...g, running: true, done: 0, total: todo.length, error: undefined }))
    geocodePlaces(
      todo,
      (placeId, r, done, total) => setGeo((g) => ({ ...g, byPlace: { ...g.byPlace, [placeId]: r }, done, total })),
      ac.signal,
    )
      .catch((err: unknown) => {
        if ((err as Error)?.name !== 'AbortError')
          setGeo((g) => ({ ...g, error: (err as Error)?.message === 'rate-limited' ? 'The geocoding service asked us to slow down. Try again in a few minutes.' : 'Geocoding stopped because of a network error.' }))
      })
      .finally(() => {
        abortRef.current = null
        setGeo((g) => ({ ...g, running: false }))
      })
  }, [tree, geo.byPlace])

  const stopGeocoding = useCallback(() => abortRef.current?.abort(), [])

  const coords = useMemo(() => {
    const out: Record<number, [number, number] | undefined> = {}
    for (const [id, r] of Object.entries(geo.byPlace)) if (r) out[Number(id)] = [r.lat, r.lng]
    return out
  }, [geo.byPlace])

  const countryOf = useCallback(
    (placeId?: number) => {
      if (!placeId || !tree) return undefined
      return geo.byPlace[placeId]?.country ?? tree.places[placeId]?.country
    },
    [tree, geo.byPlace],
  )

  const value: TreeCtx = {
    tree,
    loading,
    reload,
    reset,
    homeId,
    setHomeId,
    issues,
    completenessById,
    reviewed,
    toggleReviewed,
    theme,
    setTheme: setThemeState,
    hideLiving,
    setHideLiving: (v) => {
      setHideLivingState(v)
      writePref('hideLiving', v)
    },
    displayName,
    isHidden,
    geo,
    startGeocoding,
    stopGeocoding,
    countryOf,
    coords,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useTree() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useTree outside TreeProvider')
  return c
}

/** Tree that is guaranteed to be loaded (pages are only routed when it is). */
export function useLoadedTree() {
  const c = useTree()
  if (!c.tree) throw new Error('Tree not loaded')
  return { ...c, tree: c.tree }
}

const urlCache = new Map<string, Promise<string | undefined>>()

/** Object URL for an extracted media blob (cached for the session). */
export function useMediaUrl(blobKey?: string) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blobKey) {
      setUrl(undefined)
      return
    }
    let alive = true
    if (!urlCache.has(blobKey))
      urlCache.set(
        blobKey,
        loadMedia(blobKey).then((b) => (b ? URL.createObjectURL(b) : undefined)),
      )
    void urlCache.get(blobKey)!.then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [blobKey])
  return url
}
