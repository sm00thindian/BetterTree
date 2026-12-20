import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Person, TreeData } from '../lib/model'
import {
  deleteTree,
  listTrees,
  loadMedia,
  loadTree,
  loadTreeKey,
  readPref,
  renameTree,
  saveMedia,
  saveMediaBatch,
  saveTree,
  saveTreeKey,
  writePref,
  type TreeMeta,
} from '../lib/storage'
import { analyzeQuality, completeness, type Issue } from '../lib/quality'
import { geocodePlaces, geoKey, loadGeocodeCache, type GeoResult } from '../lib/geocode'
import { isLikelyLiving } from '../lib/tree'
import { fetchPublishedMedia, openPackFile, unlockPublished } from '../lib/pack'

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
  trees: TreeMeta[]
  activeId?: string
  activeMeta?: TreeMeta
  tree?: TreeData
  loading: boolean
  /** Re-read the tree list and open `id` (or the last active tree) */
  refresh: (id?: string) => Promise<void>
  switchTree: (id: string) => void
  removeTree: (id: string) => Promise<void>
  rename: (id: string, name: string) => Promise<void>
  /** Try a passcode against the published trees on this site */
  unlock: (passcode: string, onProgress?: (m: string) => void) => Promise<boolean>
  /** Open a pack someone sent as a file. False when the passcode does not open it. */
  openPack: (file: File, passcode: string, onProgress?: (m: string) => void) => Promise<boolean>
  homeId?: number
  setHomeId: (id: number) => void
  issues: Issue[]
  completenessById: Record<number, number>
  reviewed: Set<string>
  toggleReviewed: (issueId: string) => void
  /** Mark several findings reviewed (or open again) in one step */
  setReviewedMany: (issueIds: string[], value: boolean) => void
  /** Progress through the first-run checklist for trees imported on this device */
  setup: { homeChosen: boolean; shared: boolean; dismissed: boolean }
  markShared: () => void
  dismissSetup: () => void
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

// Media resolution is module-level so <img> hooks don't need the whole context.
let resolveMedia: (key: string) => Promise<Blob | undefined> = async () => undefined
const urlCache = new Map<string, Promise<string | undefined>>()

export function TreeProvider({ children }: { children: ReactNode }) {
  const [trees, setTrees] = useState<TreeMeta[]>([])
  const [activeId, setActiveId] = useState<string | undefined>(() => readPref('activeTree', undefined))
  const [tree, setTree] = useState<TreeData>()
  const [loading, setLoading] = useState(true)
  const [homeOverride, setHomeOverride] = useState<number | undefined>()
  const [reviewed, setReviewed] = useState<Set<string>>(new Set())
  const [setupPrefs, setSetupPrefs] = useState({ shared: false, dismissed: false })
  // Until the person picks a theme, follow the system's light or dark setting
  const [theme, setThemeState] = useState<Theme>(() => readPref<Theme | undefined>('theme', undefined) ?? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'))
  const [hideLiving, setHideLivingState] = useState<boolean>(() => readPref('hideLiving', false))
  const [geo, setGeo] = useState<GeoState>({ byPlace: {}, running: false, done: 0, total: 0 })
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0e1a' : '#f5f6fb')
  }, [theme])
  // Only an explicit choice is saved, so the system setting keeps applying otherwise
  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    writePref('theme', t)
  }, [])

  const open = useCallback(async (id: string | undefined, list: TreeMeta[]) => {
    abortRef.current?.abort()
    const meta = list.find((m) => m.id === id) ?? list[list.length - 1]
    if (!meta) {
      setTree(undefined)
      setActiveId(undefined)
      return
    }
    const t = await loadTree(meta.id)
    if (!t) {
      setTree(undefined)
      return
    }
    t.id = meta.id
    urlCache.clear()
    if (meta.source === 'published') {
      const key = await loadTreeKey(meta.id)
      resolveMedia = async (k) => {
        const cached = await loadMedia(meta.id, k)
        if (cached || !key) return cached
        const blob = await fetchPublishedMedia(meta.id, key, k)
        if (blob) await saveMedia(meta.id, k, blob)
        return blob
      }
    } else {
      resolveMedia = (k) => loadMedia(meta.id, k)
    }
    // Baked-in geocodes (published packs) + this device's geocode cache
    const cache = await loadGeocodeCache()
    const byPlace: Record<number, GeoResult | null> = {}
    for (const pl of Object.values(t.places)) {
      if (pl.geo !== undefined) byPlace[pl.id] = pl.geo
      const hit = cache.get(geoKey(pl))
      if (hit !== undefined && byPlace[pl.id] == null) byPlace[pl.id] = hit
    }
    setGeo({ byPlace, running: false, done: 0, total: 0 })
    setHomeOverride(readPref(`home:${meta.id}`, undefined))
    setReviewed(new Set(readPref<string[]>(`reviewed:${meta.id}`, [])))
    setSetupPrefs({ shared: readPref(`shared:${meta.id}`, false), dismissed: readPref<string>(`setup:${meta.id}`, '') === 'dismissed' })
    setActiveId(meta.id)
    writePref('activeTree', meta.id)
    setTree(t)
  }, [])

  const refresh = useCallback(
    async (id?: string) => {
      const list = await listTrees()
      setLoading(true)
      setTrees(list)
      await open(id ?? readPref<string | undefined>('activeTree', undefined), list)
      setLoading(false)
    },
    [open],
  )

  useEffect(() => {
    // Loading from IndexedDB is a genuine external sync; state is only set after awaits.
    // eslint-disable-next-line react/set-state-in-effect
    void refresh()
  }, [refresh])

  const switchTree = useCallback(
    (id: string) => {
      setLoading(true)
      void open(id, trees).finally(() => setLoading(false))
    },
    [open, trees],
  )

  const removeTree = useCallback(
    async (id: string) => {
      await deleteTree(id)
      writePref(`home:${id}`, undefined)
      writePref(`reviewed:${id}`, undefined)
      writePref(`shared:${id}`, undefined)
      writePref(`setup:${id}`, undefined)
      writePref(`recent:${id}`, undefined)
      const list = await listTrees()
      setTrees(list)
      if (id === activeId) await open(list[list.length - 1]?.id, list)
    },
    [activeId, open],
  )

  const rename = useCallback(async (id: string, name: string) => {
    await renameTree(id, name)
    setTrees(await listTrees())
  }, [])

  const unlock = useCallback(
    async (passcode: string, onProgress?: (m: string) => void) => {
      const hit = await unlockPublished(passcode, onProgress)
      if (!hit) return false
      await saveTreeKey(hit.id, hit.key)
      const existing = (await listTrees()).find((m) => m.id === hit.id)
      await saveTree({ ...hit.tree, id: hit.id }, 'published', existing?.name)
      await refresh(hit.id)
      return true
    },
    [refresh],
  )

  const openPack = useCallback(
    async (file: File, passcode: string, onProgress?: (m: string) => void) => {
      onProgress?.('Reading file')
      const hit = await openPackFile(new Uint8Array(await file.arrayBuffer()), passcode, saveMediaBatch, onProgress)
      if (!hit) return false
      const existing = (await listTrees()).find((m) => m.id === hit.id)
      // Stored like a tree unlocked from the site, but with every photo already on this device and no key to fetch more
      await saveTree({ ...hit.tree, id: hit.id }, 'published', existing?.name)
      await refresh(hit.id)
      return true
    },
    [refresh],
  )

  const homeId = homeOverride && tree?.people[homeOverride] ? homeOverride : tree?.rootPersonId
  const setHomeId = useCallback(
    (id: number) => {
      setHomeOverride(id)
      if (activeId) writePref(`home:${activeId}`, id)
    },
    [activeId],
  )

  const issues = useMemo(() => (tree ? analyzeQuality(tree) : []), [tree])
  const completenessById = useMemo(() => {
    const out: Record<number, number> = {}
    if (tree) for (const p of Object.values(tree.people)) out[p.id] = completeness(tree, p)
    return out
  }, [tree])

  const toggleReviewed = useCallback(
    (id: string) => {
      setReviewed((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        if (activeId) writePref(`reviewed:${activeId}`, [...next])
        return next
      })
    },
    [activeId],
  )

  const setReviewedMany = useCallback(
    (ids: string[], value: boolean) => {
      setReviewed((prev) => {
        const next = new Set(prev)
        for (const id of ids) {
          if (value) next.add(id)
          else next.delete(id)
        }
        if (activeId) writePref(`reviewed:${activeId}`, [...next])
        return next
      })
    },
    [activeId],
  )

  const markShared = useCallback(() => {
    setSetupPrefs((s) => ({ ...s, shared: true }))
    if (activeId) writePref(`shared:${activeId}`, true)
  }, [activeId])
  const dismissSetup = useCallback(() => {
    setSetupPrefs((s) => ({ ...s, dismissed: true }))
    if (activeId) writePref(`setup:${activeId}`, 'dismissed')
  }, [activeId])

  const isHidden = useCallback((p?: Person) => !!(p && tree && hideLiving && isLikelyLiving(tree, p)), [tree, hideLiving])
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
          setGeo((g) => ({
            ...g,
            error:
              (err as Error)?.message === 'rate-limited'
                ? 'The geocoding service asked us to slow down. Try again in a few minutes.'
                : 'Geocoding stopped because of a network error.',
          }))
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
    trees,
    activeId,
    activeMeta: trees.find((m) => m.id === activeId),
    tree,
    loading,
    refresh,
    switchTree,
    removeTree,
    rename,
    unlock,
    openPack,
    homeId,
    setHomeId,
    issues,
    completenessById,
    reviewed,
    toggleReviewed,
    setReviewedMany,
    setup: { homeChosen: !!(homeOverride && tree?.people[homeOverride]), ...setupPrefs },
    markShared,
    dismissSetup,
    theme,
    setTheme,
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

/** Blob for a media key of the active tree (fetching + decrypting published media on demand). */
export const getMediaBlob = (key: string) => resolveMedia(key)

function urlFor(key: string) {
  if (!urlCache.has(key)) urlCache.set(key, resolveMedia(key).then((b) => (b ? URL.createObjectURL(b) : undefined)))
  return urlCache.get(key)!
}

/** Object URL for a media item; tries `key` first, then `fallbackKey` (e.g. thumbnail → original). */
export function useMediaUrl(key?: string, fallbackKey?: string) {
  const [state, setState] = useState<{ for?: string; url?: string }>({})
  const id = `${key ?? ''}|${fallbackKey ?? ''}`
  useEffect(() => {
    let alive = true
    void (async () => {
      let url = key ? await urlFor(key) : undefined
      if (!url && fallbackKey) url = await urlFor(fallbackKey)
      if (alive) setState({ for: id, url })
    })()
    return () => {
      alive = false
    }
  }, [id, key, fallbackKey])
  return state.for === id ? state.url : undefined
}
