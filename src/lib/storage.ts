import { clear, createStore, del, get, getMany, keys, set, setMany } from 'idb-keyval'
import type { TreeData } from './model'

// Everything stays in the browser: the parsed tree, extracted media, and
// caches for the free web services we call (geocoding, Wikipedia).

const treeStore = () => createStore('bettertree', 'tree')
const mediaStore = () => createStore('bettertree-media', 'blobs')
const cacheStore = () => createStore('bettertree-cache', 'responses')

export const loadTree = () => get<TreeData>('current', treeStore())
export const saveTree = (t: TreeData) => set('current', t, treeStore())
export const deleteTree = async () => {
  await del('current', treeStore())
  await clear(mediaStore())
}

export const clearMedia = () => clear(mediaStore())
export const saveMediaBatch = (entries: [string, Blob][]) => setMany(entries, mediaStore())
export const loadMedia = (key: string) => get<Blob>(key, mediaStore())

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
  localStorage.setItem(`bt:${key}`, JSON.stringify(value))
}
