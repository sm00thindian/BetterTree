import { gunzipSync, gzipSync, strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import type { TreeData } from './model'
import { withoutPrivate } from './privacy'
import { loadTree, type TreeMeta } from './storage'

// Encrypted, shareable tree packs for a static site.
//
// A pack is a folder `trees/<id>/` containing:
//   manifest.json  { v, id, salt, iterations, check }   (no names, nothing readable)
//   tree.bin       AES-GCM( gzip( TreeData JSON ) )
//   m/<n>.bin      AES-GCM( original media file )
//   t/<n>.bin      AES-GCM( preview thumbnail )
// The AES-256 key is derived from the passphrase with PBKDF2-SHA256, so the
// files on the public site are unreadable without it. Which passphrase opens
// which tree is discovered by trial decryption of the `check` value.
//
// A pack travels as a zip of that folder. It can be published on a copy of the
// site (`unlockPublished`) or sent to someone as a file and opened directly
// (`openPackFile`); either way nothing is readable without the passphrase.

export interface PackManifest {
  v: 1
  id: string
  salt: string
  iterations: number
  check: string
}

export const PBKDF2_ITERATIONS = 600_000
const CHECK = 'bettertree-pack-v1'

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export async function deriveKey(passphrase: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  // Trimmed here, so making and opening a pack agree whatever a form passes in: a pasted passcode often carries a space
  const base = await crypto.subtle.importKey('raw', strToU8(passphrase.trim().normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data as BufferSource))
  const out = new Uint8Array(12 + ct.length)
  out.set(iv)
  out.set(ct, 12)
  return out
}

export async function decrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = data.slice(0, 12)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data.slice(12) as BufferSource))
}

/** Rough passphrase strength: bits of entropy from length and character classes. */
export function passphraseStrength(p: string): { bits: number; ok: boolean; label: string } {
  let pool = 0
  if (/[a-z]/.test(p)) pool += 26
  if (/[A-Z]/.test(p)) pool += 26
  if (/\d/.test(p)) pool += 10
  if (/[^a-zA-Z0-9]/.test(p)) pool += 33
  const words = p.split(/[\s\-_.]+/).filter((w) => w.length >= 3).length
  const bits = Math.max(Math.round(p.length * Math.log2(pool || 1) * 0.6), words >= 4 ? words * 11 : 0)
  return { bits, ok: bits >= 60, label: bits >= 80 ? 'Strong' : bits >= 60 ? 'Good' : bits >= 40 ? 'Weak' : 'Too weak' }
}

export interface PackInput {
  id: string
  tree: TreeData
  passphrase: string
  /** Original media and thumbnail blobs, by Media.blobKey / Media.thumbKey */
  getBlob: (key: string) => Promise<Blob | undefined>
  /**
   * How much media to include. `previews` keeps only the small thumbnails,
   * which makes a pack small enough to send as a file; `none` leaves media out.
   */
  media?: PackMedia
  /** Keep what the owner marked private in RootsMagic. Left out unless asked for. */
  includePrivate?: boolean
  onProgress?: (msg: string, pct: number) => void
}

export type PackMedia = 'full' | 'previews' | 'none'

/** Build an encrypted pack and return it as a zip the site owner can deploy. */
export async function createPack({ id, tree, passphrase, getBlob, media: mode = 'full', includePrivate = false, onProgress }: PackInput): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  onProgress?.('Deriving key', 2)
  const key = await deriveKey(passphrase, salt)
  const files: Zippable = {}
  const put = (path: string, data: Uint8Array) => {
    files[`${id}/${path}`] = [data, { level: 0 }]
  }

  // Re-key media to opaque sequential names so file names reveal nothing
  const copy: TreeData = includePrivate ? structuredClone(tree) : withoutPrivate(tree)
  copy.id = id
  const media = Object.values(copy.media)
  let n = 0
  for (const m of media) {
    const i = ++n
    let full: string | undefined
    let thumb: string | undefined
    if (m.blobKey && mode === 'full') {
      const blob = await getBlob(m.blobKey)
      if (blob) {
        put(`m/${i}.bin`, await encrypt(key, new Uint8Array(await blob.arrayBuffer())))
        full = `m/${i}`
      }
    }
    if (m.thumbKey && mode !== 'none') {
      const blob = await getBlob(m.thumbKey)
      if (blob) {
        put(`t/${i}.bin`, await encrypt(key, new Uint8Array(await blob.arrayBuffer())))
        thumb = `t/${i}`
      }
    }
    // With previews only, the preview stands in for the photo, so it still shows wherever photos do
    m.blobKey = full ?? (mode === 'previews' ? thumb : undefined)
    m.thumbKey = thumb
    if (i % 10 === 0) onProgress?.(`Encrypting media ${i}/${media.length}`, 5 + (85 * i) / media.length)
  }
  onProgress?.('Encrypting tree', 92)
  put('tree.bin', await encrypt(key, gzipSync(strToU8(JSON.stringify(copy)))))
  const manifest: PackManifest = {
    v: 1,
    id,
    salt: b64(salt),
    iterations: PBKDF2_ITERATIONS,
    check: b64(await encrypt(key, strToU8(CHECK))),
  }
  files[`${id}/manifest.json`] = [strToU8(JSON.stringify(manifest)), { level: 6 }]
  onProgress?.('Zipping', 97)
  return new Blob([zipSync(files) as BlobPart], { type: 'application/zip' })
}

const siteBase = () => new URL('./trees/', document.baseURI).href

/**
 * The ids of the trees published on this site now. Undefined when the site
 * cannot say (offline, or an answer that is not the list), which must never be
 * read as "nothing is published".
 */
export async function publishedIds(): Promise<string[] | undefined> {
  try {
    const res = await fetch(`${siteBase()}index.json`, { cache: 'no-cache' })
    if (res.status === 404) return []
    if (!res.ok) return undefined
    const { trees } = (await res.json()) as { trees?: unknown }
    return Array.isArray(trees) ? trees.filter((id): id is string => typeof id === 'string') : undefined
  } catch {
    return undefined
  }
}

/**
 * Whether two copies are the same family tree, one made after the other. Every
 * pack gets a new id, so an updated tree is told by what it is: the same
 * RootsMagic file with the same person at its root.
 */
export function sameFamilyTree(a: TreeData, b: TreeData) {
  const root = (t: TreeData) => (t.rootPersonId ? t.people[t.rootPersonId] : undefined)
  const ra = root(a)
  const rb = root(b)
  if (!ra || !rb || a.rootPersonId !== b.rootPersonId) return false
  if (ra.surname !== rb.surname || ra.given !== rb.given || ra.sex !== rb.sex) return false
  // Two files begun with the same person are not one tree. In copies of one tree, a person's number names the
  // same person, so most of the smaller copy's people are in the other under the same name.
  const [fewer, more] = Object.keys(a.people).length <= Object.keys(b.people).length ? [a, b] : [b, a]
  const all = Object.values(fewer.people)
  const same = all.filter((p) => more.people[p.id]?.given === p.given && more.people[p.id]?.surname === p.surname).length
  return same >= all.length * 0.8
}

/** The latest of these stored trees that is an earlier copy of the tree, if any is. Each is read whole, so pass only the ones that could be. */
export async function earlierCopy(tree: TreeData, among: TreeMeta[]): Promise<TreeMeta | undefined> {
  for (const m of among.toSorted((a, b) => b.importedAt.localeCompare(a.importedAt))) {
    const copy = await loadTree(m.id)
    if (copy && sameFamilyTree(copy, tree)) return m
  }
  return undefined
}

/** Try the passphrase against every published tree; return the one it opens, with the ids published now. */
export async function unlockPublished(passphrase: string, onProgress?: (msg: string) => void) {
  const trees = await publishedIds()
  if (!trees) return undefined
  for (const id of trees) {
    const mRes = await fetch(`${siteBase()}${id}/manifest.json`, { cache: 'no-cache' })
    if (!mRes.ok) continue
    const m = (await mRes.json()) as PackManifest
    onProgress?.('Checking passcode')
    const key = await deriveKey(passphrase, unb64(m.salt), m.iterations)
    try {
      if (strFromU8(await decrypt(key, unb64(m.check))) !== CHECK) continue
    } catch {
      continue
    }
    onProgress?.('Downloading tree')
    const tRes = await fetch(`${siteBase()}${id}/tree.bin`, { cache: 'no-cache' })
    if (!tRes.ok) throw new Error('This tree could not be downloaded.')
    const tree = JSON.parse(strFromU8(gunzipSync(await decrypt(key, new Uint8Array(await tRes.arrayBuffer()))))) as TreeData
    tree.id = id
    return { id, key, tree, published: trees }
  }
  return undefined
}

/** Ids of the packs inside a zip: the folders that hold a manifest.json. Empty if it is not a pack. */
export function packIdsIn(zip: Uint8Array): string[] {
  const ids: string[] = []
  try {
    unzipSync(zip, {
      filter: (f) => {
        const m = /^([a-z0-9]{6,32})\/manifest\.json$/.exec(f.name)
        if (m) ids.push(m[1])
        return false
      },
    })
  } catch {
    return []
  }
  return ids
}

/** Thrown when a file handed to `openPackFile` is not a pack at all */
export class NotAPackError extends Error {}

/**
 * Open a pack that was sent as a file. Returns undefined when the passphrase
 * does not open it. Media is decrypted in batches and handed to `saveMedia`
 * under the same keys the tree refers to, so a large pack never has to be
 * held decrypted in memory all at once.
 */
export async function openPackFile(
  zip: Uint8Array,
  passphrase: string,
  saveMedia: (treeId: string, entries: [string, Blob][]) => Promise<void>,
  onProgress?: (msg: string, pct: number) => void,
): Promise<{ id: string; tree: TreeData } | undefined> {
  const ids = packIdsIn(zip)
  if (ids.length === 0) throw new NotAPackError('This file is not a BetterTree pack.')
  const pick = (names: Set<string>) => unzipSync(zip, { filter: (f) => names.has(f.name) })
  for (const id of ids) {
    const m = JSON.parse(strFromU8(pick(new Set([`${id}/manifest.json`]))[`${id}/manifest.json`])) as PackManifest
    if (m.v !== 1) throw new NotAPackError('This pack was made by a newer version of BetterTree.')
    onProgress?.('Checking passcode', 0)
    const key = await deriveKey(passphrase, unb64(m.salt), m.iterations)
    try {
      if (strFromU8(await decrypt(key, unb64(m.check))) !== CHECK) continue
    } catch {
      continue
    }
    onProgress?.('Opening tree', 5)
    const treeBin = pick(new Set([`${id}/tree.bin`]))[`${id}/tree.bin`]
    if (!treeBin) throw new NotAPackError('This pack is incomplete: the tree is missing.')
    const tree = JSON.parse(strFromU8(gunzipSync(await decrypt(key, treeBin)))) as TreeData
    tree.id = id

    // Media files, a batch at a time
    const media: { name: string; size: number }[] = []
    unzipSync(zip, {
      filter: (f) => {
        if (f.name.startsWith(`${id}/`) && /\/(m|t)\/\d+\.bin$/.test(f.name)) media.push({ name: f.name, size: f.originalSize })
        return false
      },
    })
    const BATCH_BYTES = 24 * 1024 * 1024
    for (let i = 0; i < media.length; ) {
      const names = new Set<string>()
      for (let bytes = 0; i < media.length && (names.size === 0 || bytes + media[i].size <= BATCH_BYTES) && names.size < 40; i++) {
        names.add(media[i].name)
        bytes += media[i].size
      }
      const entries: [string, Blob][] = []
      for (const [name, data] of Object.entries(pick(names))) {
        const bytes = await decrypt(key, data)
        // "<id>/m/12.bin" is stored under "m/12", the key the tree's media refers to
        entries.push([name.slice(id.length + 1, -4), new Blob([bytes as BlobPart], { type: sniffMime(bytes) })])
      }
      await saveMedia(id, entries)
      onProgress?.(`Opening photos ${Math.min(i, media.length)}/${media.length}`, 10 + (85 * i) / media.length)
    }
    onProgress?.('Saving tree', 95)
    return { id, tree }
  }
  return undefined
}

/** Fetch and decrypt one media file of a published tree. */
export async function fetchPublishedMedia(treeId: string, key: CryptoKey, packKey: string): Promise<Blob | undefined> {
  const res = await fetch(`${siteBase()}${treeId}/${packKey}.bin`)
  // Only a real "not there" is an answer. Anything else is a passing failure the caller may try again.
  if (res.status === 404) return undefined
  if (!res.ok) throw new Error(`Media could not be downloaded (${res.status})`)
  const bytes = await decrypt(key, new Uint8Array(await res.arrayBuffer()))
  return new Blob([bytes as BlobPart], { type: sniffMime(bytes) })
}

export function sniffMime(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png'
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif'
  if (b[0] === 0x25 && b[1] === 0x50) return 'application/pdf'
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return 'image/webp'
  return 'text/html'
}
