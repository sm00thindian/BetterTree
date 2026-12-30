/// <reference lib="webworker" />
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { unzipSync } from 'fflate'
import SparkMD5 from 'spark-md5'
import { MEDIA_MIME, importRootsMagic } from '../lib/rmimport'
import { deleteTree, listTrees, ownBackup, saveMediaBatch, saveTree } from '../lib/storage'
import { earlierCopy, packIdsIn } from '../lib/pack'
import { readFile } from '../lib/readfile'

// Parses a .rmbackup (zip) or bare .rmtree (SQLite) entirely in the browser,
// stores the normalized tree and extracted media in IndexedDB, and reports progress.

export type ImportMessage =
  | { type: 'progress'; stage: string; pct: number }
  // `earlier` is the latest copy of this same tree that was already here, when the backup has been added before
  | { type: 'done'; people: number; id: string; earlier?: string }
  // The file is not a backup but a shared pack, which needs its passcode
  | { type: 'pack' }
  | { type: 'error'; message: string }

const post = (m: ImportMessage) => self.postMessage(m)

/** Small JPEG preview so galleries stay fast on phones. */
async function thumbnail(blob: Blob, max = 480): Promise<Blob | undefined> {
  try {
    const bmp = await createImageBitmap(blob)
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const canvas = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.78 })
  } catch {
    return undefined
  }
}

self.onmessage = async (e: MessageEvent<{ file: File; id: string }>) => {
  const { file, id } = e.data
  try {
    const bytes = await readFile(file, (pct) => post({ type: 'progress', stage: 'Reading file', pct: pct * 0.25 }))
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
    let dbBytes: Uint8Array | undefined
    const media: [string, Blob][] = []

    if (isZip) {
      if (packIdsIn(bytes).length > 0) return post({ type: 'pack' })
      post({ type: 'progress', stage: 'Unpacking backup', pct: 25 })
      const files = unzipSync(bytes, {
        filter: (f) => /\.rmtree$/i.test(f.name) || /^media\//i.test(f.name),
      })
      for (const [name, data] of Object.entries(files)) {
        if (/\.rmtree$/i.test(name)) dbBytes = data
        else if (data.length) {
          const base = name.split('/').pop()!
          const [key, ext = ''] = base.split('.')
          media.push([key.toUpperCase(), new Blob([data as BlobPart], { type: MEDIA_MIME[ext.toLowerCase()] ?? 'application/octet-stream' })])
        }
      }
      if (!dbBytes) throw new Error('No .rmtree database found inside this backup.')
    } else {
      dbBytes = bytes
    }

    post({ type: 'progress', stage: 'Opening database', pct: 35 })
    const SQL = await initSqlJs({ locateFile: () => wasmUrl })
    const db = new SQL.Database(dbBytes)
    post({ type: 'progress', stage: 'Building family graph', pct: 50 })
    const tree = { ...importRootsMagic(db, file.name, (path, f) => SparkMD5.hash(`${path}\\${f}`).toUpperCase()), id }
    db.close()

    // Drop links to media the backup did not include
    const have = new Map(media)
    for (const m of Object.values(tree.media)) if (m.blobKey && !have.has(m.blobKey)) m.blobKey = undefined

    post({ type: 'progress', stage: 'Saving photos', pct: 60 })
    const BATCH = 12
    for (let i = 0; i < media.length; i += BATCH) {
      const batch = media.slice(i, i + BATCH)
      const out: [string, Blob][] = [...batch]
      for (const [key, blob] of batch) {
        if (!blob.type.startsWith('image/')) continue
        const t = await thumbnail(blob)
        if (t) out.push([`t_${key}`, t])
      }
      await saveMediaBatch(id, out)
      post({ type: 'progress', stage: `Saving photos (${Math.min(i + BATCH, media.length)}/${media.length})`, pct: 60 + (35 * i) / Math.max(media.length, 1) })
    }
    const thumbs = new Set(media.filter(([, b]) => b.type.startsWith('image/')).map(([k]) => k))
    for (const m of Object.values(tree.media)) if (m.blobKey && thumbs.has(m.blobKey)) m.thumbKey = `t_${m.blobKey}`

    post({ type: 'progress', stage: 'Saving tree', pct: 97 })
    await saveTree(tree, 'local')
    // Looked for here, where the tree is in memory and reading the earlier ones holds nothing up. The tree is
    // saved by now, so a copy that cannot be read must not fail the import.
    const earlier = await listTrees()
      .then((stored) => earlierCopy(tree, stored.filter((m) => ownBackup(m) && m.id !== id)))
      .catch(() => undefined)
    post({ type: 'done', people: Object.keys(tree.people).length, id, earlier: earlier?.id })
  } catch (err) {
    // Photos are saved before the tree. Without the tree nothing could remove them, and they would keep using this device's storage.
    await deleteTree(id).catch(() => {})
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
