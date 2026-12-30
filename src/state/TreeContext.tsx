import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Media, Person, Place, TreeData } from '../lib/model'
import { placesByContext } from '../lib/places'
import { carryPrefs, deleteTree, listTrees, loadMedia, loadTree, loadTreeKey, readPref, renameTree, saveMedia, saveMediaBatch, saveTree, saveTreeKey, TREE_PREFS, type TreeMeta, writePref } from '../lib/storage'
import { analyzeQuality, completeness, type Issue } from '../lib/quality'
import { setLocatingProgress } from './locatingProgress'
import { useAskBeforeLeaving } from './useAskBeforeLeaving'
import { geocodePlaces, geoKey, loadGeocodeCache, locatablePlaces, placesAsLookedUp, type GeoResult } from '../lib/geocode'
import { isLikelyLiving } from '../lib/tree'
import { decodeHtml } from '../lib/text'
import { readFile } from '../lib/readfile'
import { earlierCopy, fetchPublishedMedia, openPackFile, publishedIds, sameFamilyTree, unlockPublished } from '../lib/pack'
import { applyMediaRules, choiceOf, withChoices, type MediaChoice } from '../lib/mediakind'
import { reparseDates } from '../lib/rmdate'

type Theme = 'dark' | 'light'

/** How often places found by a running lookup are added to the tree on screen */
const HAND_OVER_MS = 10_000

interface GeoState {
  /** placeId → result (null = looked up, not found) */
  byPlace: Record<number, GeoResult | null>
  running: boolean
  error?: string
  /** The map has shown the error, so the other pages need not go on about it */
  errorSeen?: boolean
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
  /** Try a passcode against the published trees on this site. An earlier copy of the same tree that the site no longer has is replaced. */
  unlock: (passcode: string, onProgress?: (m: string) => void) => Promise<boolean>
  /** The open tree was unlocked from this site and the site no longer has it, so pictures not yet seen here cannot load */
  sharedGone: boolean
  /** Open a pack someone sent as a file. False when the passcode does not open it. */
  openPack: (file: File, passcode: string, onProgress?: (m: string, pct: number) => void) => Promise<boolean>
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
  /** True for a photo or record that shows or documents a hidden (living) person, whoever's page it is on */
  isMediaHidden: (m: Media) => boolean
  /** What this viewer has said pictures are, by media id, where that differs from the rules */
  mediaChoices: Record<number, MediaChoice>
  /** Say what a picture is (a photo, a baptism record…), or pass nothing to go back to the rules */
  setMediaChoice: (mediaId: number, choice?: MediaChoice) => void
  geo: GeoState
  startGeocoding: () => void
  stopGeocoding: () => void
  /** The viewer has seen on the map why the lookup broke off */
  markGeoErrorSeen: () => void
  countryOf: (placeId?: number) => string | undefined
  coords: Record<number, [number, number] | undefined>
}

const Ctx = createContext<TreeCtx | null>(null)

// Media resolution is module-level so <img> hooks don't need the whole context.
let resolveMedia: (key: string) => Promise<Blob | undefined> = async () => undefined
const urlCache = new Map<string, Promise<string | undefined>>()
/**
 * The only types a media URL may carry: pictures and PDFs. A blob URL opened in
 * a tab is a page of this site, so a saved web page (or anything unrecognised
 * in a shared pack, whatever it claims to be) could run scripts that read every
 * tree stored on this device. Everything else gets a URL that only downloads.
 */
const OPENABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'application/pdf'])
const openableUrls = new Set<string>()
/** Remove a tree from this device with everything kept for it */
async function forgetTree(id: string) {
  await deleteTree(id)
  for (const pref of TREE_PREFS) writePref(`${pref}:${id}`, undefined)
}

/** Saved web pages by the download-only URL given out for them, so the viewer can show their text in a sandboxed frame */
const pageBlobs = new Map<string, Blob>()

export function TreeProvider({ children }: { children: ReactNode }) {
  const [trees, setTrees] = useState<TreeMeta[]>([])
  const [activeId, setActiveId] = useState<string | undefined>(() => readPref('activeTree', undefined))
  // The tree as stored, and what this viewer has said its pictures are. Pages read the two combined.
  const [baseTree, setTree] = useState<TreeData>()
  const [mediaChoices, setMediaChoices] = useState<Record<number, MediaChoice>>({})
  const tree = useMemo(() => (baseTree ? withChoices(baseTree, mediaChoices) : undefined), [baseTree, mediaChoices])
  const [loading, setLoading] = useState(true)
  const [homeOverride, setHomeOverride] = useState<number | undefined>()
  const [reviewed, setReviewed] = useState<Set<string>>(new Set())
  const [setupPrefs, setSetupPrefs] = useState({ shared: false, dismissed: false })
  // Until the person picks a theme, follow the system's light or dark setting
  const [theme, setThemeState] = useState<Theme>(() => readPref<Theme | undefined>('theme', undefined) ?? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'))
  const [hideLiving, setHideLivingState] = useState<boolean>(() => readPref('hideLiving', false))
  const [geo, setGeo] = useState<GeoState>({ byPlace: {}, running: false })
  const abortRef = useRef<AbortController | null>(null)
  const [sharedGone, setSharedGone] = useState(false)
  const openedRef = useRef<string | undefined>(undefined)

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
    // A lookup for the tree being left ends here, and what it still holds is not given to the next one
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
      setGeo((g) => ({ ...g, running: false }))
    }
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
    openedRef.current = meta.id
    setSharedGone(false)
    // Dates and categories are worked out again on every open, so a tree or pack saved before a rule existed gets it too
    reparseDates(t)
    applyMediaRules(t)
    urlCache.clear()
    openableUrls.clear()
    pageBlobs.clear()
    if (meta.source === 'published') {
      const key = await loadTreeKey(meta.id)
      resolveMedia = async (k) => {
        const cached = await loadMedia(meta.id, k)
        if (cached || !key) return cached
        const blob = await fetchPublishedMedia(meta.id, key, k)
        if (blob) await saveMedia(meta.id, k, blob)
        return blob
      }
      // Pictures of a tree unlocked from the site are fetched as they are first seen. When the site has since
      // replaced or removed that tree they can never arrive, so the viewer is told instead of shown blanks.
      if (key)
        void publishedIds().then((ids) => {
          if (ids && openedRef.current === meta.id) setSharedGone(!ids.includes(meta.id))
        })
    } else {
      resolveMedia = (k) => loadMedia(meta.id, k)
    }
    // Baked-in geocodes (published packs) + this device's geocode cache
    const cache = await loadGeocodeCache()
    const byPlace: Record<number, GeoResult | null> = {}
    const lookedUp = placesAsLookedUp(t)
    for (const pl of Object.values(t.places)) {
      const as: Place & { fromContext?: true } = lookedUp.get(pl.id) ?? pl
      // A brief name read from its context takes the fuller place's location, never one stored for the brief name itself
      const baked = as.fromContext ? as.geo : pl.geo
      if (baked !== undefined) byPlace[pl.id] = baked
      const hit = cache.get(geoKey(as))
      if (hit !== undefined && byPlace[pl.id] == null) byPlace[pl.id] = hit
    }
    setGeo({ byPlace, running: false })
    setHomeOverride(readPref(`home:${meta.id}`, undefined))
    setReviewed(new Set(readPref<string[]>(`reviewed:${meta.id}`, [])))
    setSetupPrefs({ shared: readPref(`shared:${meta.id}`, false), dismissed: readPref<string>(`setup:${meta.id}`, '') === 'dismissed' })
    setMediaChoices(readPref(`mediakind:${meta.id}`, {}))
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
      await forgetTree(id)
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
      const stored = await listTrees()
      let name = stored.find((m) => m.id === hit.id)?.name
      // Every update of a shared tree is a new pack with a new id. An earlier copy of this same tree that the site
      // no longer has gives way to it, and what the viewer set up there (home person, reviewed findings…) comes along.
      for (const m of stored) {
        if (m.id === hit.id || m.source !== 'published' || hit.published.includes(m.id) || !(await loadTreeKey(m.id))) continue
        const earlier = await loadTree(m.id)
        if (!earlier || !sameFamilyTree(earlier, hit.tree)) continue
        name ??= m.name
        carryPrefs(m.id, hit.id)
        await forgetTree(m.id)
      }
      await saveTree({ ...hit.tree, id: hit.id }, 'published', name)
      await refresh(hit.id)
      return true
    },
    [refresh],
  )

  const openPack = useCallback(
    async (file: File, passcode: string, onProgress?: (m: string, pct: number) => void) => {
      const touched = new Set<string>()
      try {
        const hit = await openPackFile(
          // Half the bar is for reading, which is most of the wait when the file comes from a cloud drive
          await readFile(file, (pct) => onProgress?.('Reading file', pct / 2)),
          passcode,
          (id, entries) => {
            touched.add(id)
            return saveMediaBatch(id, entries)
          },
          (m, pct) => onProgress?.(m, 50 + pct / 2),
        )
        if (!hit) return false
        touched.add(hit.id)
        const stored = await listTrees()
        const existing = stored.find((m) => m.id === hit.id)
        // Stored like a tree unlocked from the site, but with every photo already on this device and no key to fetch more
        await saveTree({ ...hit.tree, id: hit.id }, 'published', existing?.name)
        // An updated pack of a tree that was shared before takes over what the viewer set up on the earlier copy,
        // which stays until they remove it
        if (!existing) {
          const earlier = await earlierCopy(hit.tree, stored.filter((m) => m.source === 'published')).catch(() => undefined)
          try {
            if (earlier) carryPrefs(earlier.id, hit.id)
          } catch {
            // With no room left for what was set up, the tree still opens
          }
        }
        await refresh(hit.id)
        return true
      } catch (err) {
        // A pack that fails part-way (no space left, a damaged file) must not leave photos behind with no tree to remove them by
        const now = new Set((await listTrees().catch(() => [])).map((m) => m.id))
        for (const id of touched) if (!now.has(id)) await deleteTree(id).catch(() => {})
        throw err
      }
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

  // Neither reads what a picture is, so they are worked out from the stored tree and not again each time a picture is re-labelled
  const issues = useMemo(() => (baseTree ? analyzeQuality(baseTree) : []), [baseTree])
  const completenessById = useMemo(() => {
    const out: Record<number, number> = {}
    if (baseTree) for (const p of Object.values(baseTree.people)) out[p.id] = completeness(baseTree, p)
    return out
  }, [baseTree])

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

  const setMediaChoice = useCallback(
    (mediaId: number, choice?: MediaChoice) => {
      const stored = baseTree?.media[mediaId]
      // Choosing what the tree already says is the same as having no choice of one's own
      const differs = choice && stored && choiceOf(stored) !== choice
      setMediaChoices((prev) => {
        const { [mediaId]: _, ...rest } = prev
        const next = differs ? { ...rest, [mediaId]: choice } : rest
        if (activeId) writePref(`mediakind:${activeId}`, Object.keys(next).length ? next : undefined)
        return next
      })
    },
    [activeId, baseTree],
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
  const isMediaHidden = useCallback((m: Media) => !!tree && m.personIds.some((id) => isHidden(tree.people[id])), [tree, isHidden])

  const startGeocoding = useCallback(() => {
    if (!tree || abortRef.current) return
    const uses = new Map<number, number>()
    for (const e of Object.values(tree.events)) if (e.placeId) uses.set(e.placeId, (uses.get(e.placeId) ?? 0) + 1)
    const lookedUp = placesAsLookedUp(tree)
    const todo = locatablePlaces(tree)
      .filter((pl) => geo.byPlace[pl.id] === undefined)
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
      .map((pl) => lookedUp.get(pl.id) ?? pl)
    if (!todo.length) return
    const ac = new AbortController()
    abortRef.current = ac
    setLocatingProgress(0, todo.length)
    setGeo((g) => ({ ...g, running: true, error: undefined, errorSeen: undefined }))
    // Every page is worked out again when places are added, so they are handed over a batch at a time
    let found: GeoState['byPlace'] = {}
    let handedOver = 0
    const handOver = (rest?: Partial<GeoState>) => {
      const batch = found
      found = {}
      handedOver = Date.now()
      if (abortRef.current === ac) setGeo((g) => ({ ...g, ...rest, byPlace: { ...g.byPlace, ...batch } }))
    }
    let error: string | undefined
    geocodePlaces(
      todo,
      (placeId, r, done, total) => {
        found[placeId] = r
        if (abortRef.current === ac) setLocatingProgress(done, total)
        if (Date.now() - handedOver >= HAND_OVER_MS) handOver()
      },
      ac.signal,
    )
      .catch((err: unknown) => {
        if ((err as Error)?.name !== 'AbortError')
          error =
            (err as Error)?.message === 'rate-limited'
              ? 'The geocoding service asked us to slow down. Try again in a few minutes.'
              : 'Geocoding stopped because of a network error.'
      })
      .finally(() => {
        handOver({ running: false, error })
        if (abortRef.current === ac) abortRef.current = null
      })
  }, [tree, geo.byPlace])

  const stopGeocoding = useCallback(() => abortRef.current?.abort(), [])
  const markGeoErrorSeen = useCallback(() => setGeo((g) => ({ ...g, errorSeen: true })), [])

  // Closing or reloading the tab ends the lookup
  useAskBeforeLeaving(geo.running)

  const placeContext = useMemo(() => (baseTree ? placesByContext(baseTree) : new Map<number, number>()), [baseTree])
  const coords = useMemo(() => {
    const out: Record<number, [number, number] | undefined> = {}
    for (const [id, r] of Object.entries(geo.byPlace)) if (r) out[Number(id)] = [r.lat, r.lng]
    // The point the owner gave a place in RootsMagic is where it is, whatever a lookup found. A lookup still adds
    // the country and local history. A name too brief to place takes the point of the fuller place it is read as.
    for (const pl of Object.values(baseTree?.places ?? {})) {
      const own = pl.coords ?? baseTree?.places[placeContext.get(pl.id) ?? -1]?.coords
      if (own) out[pl.id] = own
    }
    return out
  }, [geo.byPlace, baseTree, placeContext])
  const countryOf = useCallback(
    (placeId?: number) => {
      if (!placeId || !tree) return undefined
      // A place written too briefly to name a country takes it from the fuller place it means
      return geo.byPlace[placeId]?.country ?? tree.places[placeId]?.country ?? tree.places[placeContext.get(placeId) ?? -1]?.country
    },
    [tree, geo.byPlace, placeContext],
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
    sharedGone,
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
    isMediaHidden,
    mediaChoices,
    setMediaChoice,
    geo,
    startGeocoding,
    stopGeocoding,
    markGeoErrorSeen,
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
  let pending = urlCache.get(key)
  if (!pending) {
    pending = resolveMedia(key).then((b) => {
      if (!b) return undefined
      const openable = OPENABLE_TYPES.has(b.type)
      const url = URL.createObjectURL(openable ? b : new Blob([b], { type: 'application/octet-stream' }))
      if (openable) openableUrls.add(url)
      else if (b.type === 'text/html') pageBlobs.set(url, b)
      return url
    })
    urlCache.set(key, pending)
  }
  // A failed download (offline, a server error) counts as missing and is not remembered, so the photo is tried again the next time it is shown
  return pending.catch(() => {
    if (urlCache.get(key) === pending) urlCache.delete(key)
    return undefined
  })
}

/** Whether an object URL from `useMediaUrl` shows something when opened or framed (a picture or a PDF). Any other URL only downloads. */
export const canOpenInTab = (url: string) => openableUrls.has(url)

/**
 * Text of the saved web page behind an object URL from `useMediaUrl`, for a
 * sandboxed `<iframe srcDoc>`. A web page's own URL only downloads (see
 * OPENABLE_TYPES), so this is the only way one is shown. Undefined while
 * loading and for media that is not a web page.
 */
export function useMediaHtml(url?: string) {
  const [state, setState] = useState<{ for?: string; html?: string }>({})
  useEffect(() => {
    let alive = true
    void (async () => {
      const page = url ? pageBlobs.get(url) : undefined
      const html = page ? decodeHtml(new Uint8Array(await page.arrayBuffer())) : undefined
      if (alive) setState({ for: url, html })
    })()
    return () => {
      alive = false
    }
  }, [url])
  return state.for === url ? state.html : undefined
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
