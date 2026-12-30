import { createStore, del, delMany, get, getMany, keys, set, setMany } from 'idb-keyval'
import type { TreeData } from './model'

// Everything stays in the browser: one or more parsed trees, their media, keys
// for unlocked published trees, and caches for free web services. A tree opened
// from a pack file has all its media stored here and no key.

export interface TreeMeta {
  id: string
  name: string
  people: number
  importedAt: string
  /** local = imported from a RootsMagic or GEDCOM file on this device; published = shared with a passcode, from this site or from a pack file */
  source: 'local' | 'published'
  /** The RootsMagic that wrote the backup, and the importer that read it (`TreeData.rootsMagic` and `importRules`). Unset in an index entry written before they were kept. */
  rootsMagic?: number
  /** For a tree from a GEDCOM file, the program or site that wrote it (`TreeData.program`) */
  program?: string
  importRules?: number
}

/** A tree its owner added from their own RootsMagic backup or GEDCOM file: not one shared with them, and not the sample family */
export const ownBackup = (m: TreeMeta) => m.source === 'local' && m.id !== SAMPLE_TREE_ID

const treeStore = () => createStore('bettertree-trees', 'trees')
const mediaStore = () => createStore('bettertree-media-v2', 'blobs')
const keyStore = () => createStore('bettertree-keys', 'keys')
const cacheStore = () => createStore('bettertree-cache', 'responses')

/** The made-up family a visitor can open to look around (`data/sampleTree.ts`). A real tree's id is eight characters, so it never collides. */
export const SAMPLE_TREE_ID = 'sample'

export const newTreeId = () => {
  const b = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(b, (x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('')
}

export const listTrees = async () => (await get<TreeMeta[]>('index', treeStore())) ?? []

export async function saveTree(t: TreeData & { id: string }, source: TreeMeta['source'], name?: string) {
  const store = treeStore()
  await set(`tree:${t.id}`, t, store)
  const meta: TreeMeta = {
    id: t.id,
    name: name ?? defaultTreeName(t),
    people: Object.keys(t.people).length,
    importedAt: t.importedAt,
    source,
    rootsMagic: t.rootsMagic,
    program: t.program,
    importRules: t.importRules,
  }
  const index = (await listTrees()).filter((m) => m.id !== t.id)
  await set('index', [...index, meta], store)
  return meta
}

export function defaultTreeName(t: TreeData) {
  const root = t.rootPersonId ? t.people[t.rootPersonId] : undefined
  return root?.surname ? `${root.surname} family` : t.sourceName.replace(/\.(rmbackup|rmtree|ged|gedcom|gdz|zip)$/i, '')
}

export const loadTree = (id: string) => get<TreeData>(`tree:${id}`, treeStore())

export async function renameTree(id: string, name: string) {
  const index = await listTrees()
  await set('index', index.map((m) => (m.id === id ? { ...m, name } : m)), treeStore())
}

export async function deleteTree(id: string) {
  await del(`tree:${id}`, treeStore())
  await set('index', (await listTrees()).filter((m) => m.id !== id), treeStore())
  await del(id, keyStore())
  const ms = mediaStore()
  const mine = (await keys(ms)).filter((k) => String(k).startsWith(`${id}/`))
  await delMany(mine, ms)
}

const mediaId = (treeId: string, key: string) => `${treeId}/${key}`
export const saveMediaBatch = (treeId: string, entries: [string, Blob][]) =>
  setMany(entries.map(([k, b]) => [mediaId(treeId, k), b]), mediaStore())
export const loadMedia = (treeId: string, key: string) => get<Blob>(mediaId(treeId, key), mediaStore())
export const saveMedia = (treeId: string, key: string, blob: Blob) => set(mediaId(treeId, key), blob, mediaStore())

export const saveTreeKey = (id: string, key: CryptoKey) => set(id, key, keyStore())
export const loadTreeKey = (id: string) => get<CryptoKey>(id, keyStore())

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  return get<T>(key, cacheStore())
}
export const cacheSet = (key: string, value: unknown) => set(key, value, cacheStore())

export async function cacheGetPrefix<T>(prefix: string): Promise<Map<string, T>> {
  const store = cacheStore()
  const all = (await keys(store)).filter((k) => String(k).startsWith(prefix))
  const values = await getMany<T>(all, store)
  return new Map(all.map((k, i) => [String(k).slice(prefix.length), values[i] as T]))
}

/** What a viewer keeps for one tree, each stored as `<name>:<treeId>`. Add a new one here so it is removed, and carried to an updated copy, with the rest. */
export const TREE_PREFS = ['home', 'reviewed', 'shared', 'setup', 'recent', 'dna', 'mediakind', 'book'] as const

// Small synchronous prefs live in localStorage.
export function readPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`bt:${key}`)
    return v === null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}
export function writePref(key: string, value: unknown) {
  if (value === undefined) localStorage.removeItem(`bt:${key}`)
  else localStorage.setItem(`bt:${key}`, JSON.stringify(value))
}

/** What was set up on one copy of a tree (home person, reviewed findings…) goes to a later copy, where that has nothing of its own */
export function carryPrefs(from: string, to: string) {
  for (const pref of TREE_PREFS) if (readPref<unknown>(`${pref}:${to}`, undefined) === undefined) writePref(`${pref}:${to}`, readPref<unknown>(`${pref}:${from}`, undefined))
}
