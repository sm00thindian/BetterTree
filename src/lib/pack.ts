import { gunzipSync, gzipSync, strFromU8, strToU8, zipSync, type Zippable } from 'fflate'
import type { TreeData } from './model'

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
  const base = await crypto.subtle.importKey('raw', strToU8(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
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
  onProgress?: (msg: string, pct: number) => void
}

/** Build an encrypted pack and return it as a zip the site owner can deploy. */
export async function createPack({ id, tree, passphrase, getBlob, onProgress }: PackInput): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  onProgress?.('Deriving key', 2)
  const key = await deriveKey(passphrase, salt)
  const files: Zippable = {}
  const put = (path: string, data: Uint8Array) => {
    files[`${id}/${path}`] = [data, { level: 0 }]
  }

  // Re-key media to opaque sequential names so file names reveal nothing
  const copy: TreeData = structuredClone(tree)
  copy.id = id
  const media = Object.values(copy.media)
  let n = 0
  for (const m of media) {
    const i = ++n
    if (m.blobKey) {
      const blob = await getBlob(m.blobKey)
      if (blob) {
        put(`m/${i}.bin`, await encrypt(key, new Uint8Array(await blob.arrayBuffer())))
        m.blobKey = `m/${i}`
      } else m.blobKey = undefined
    }
    if (m.thumbKey) {
      const blob = await getBlob(m.thumbKey)
      if (blob) {
        put(`t/${i}.bin`, await encrypt(key, new Uint8Array(await blob.arrayBuffer())))
        m.thumbKey = `t/${i}`
      } else m.thumbKey = undefined
    }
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

/** Try the passphrase against every published tree; return the one it opens. */
export async function unlockPublished(passphrase: string, onProgress?: (msg: string) => void) {
  const res = await fetch(`${siteBase()}index.json`, { cache: 'no-cache' })
  if (!res.ok) return undefined
  const { trees } = (await res.json()) as { trees: string[] }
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
    return { id, key, tree }
  }
  return undefined
}

/** Fetch and decrypt one media file of a published tree. */
export async function fetchPublishedMedia(treeId: string, key: CryptoKey, packKey: string): Promise<Blob | undefined> {
  const res = await fetch(`${siteBase()}${treeId}/${packKey}.bin`)
  if (!res.ok) return undefined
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
