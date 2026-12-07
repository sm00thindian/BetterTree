/// <reference lib="webworker" />
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { unzipSync } from 'fflate'
import SparkMD5 from 'spark-md5'
import { importRootsMagic } from '../lib/rmimport'
import { clearMedia, saveMediaBatch, saveTree } from '../lib/storage'

// Parses a .rmbackup (zip) or bare .rmtree (SQLite) entirely in the browser,
// stores the normalized tree and extracted media in IndexedDB, and reports progress.

export type ImportMessage =
  | { type: 'progress'; stage: string; pct: number }
  | { type: 'done'; people: number }
  | { type: 'error'; message: string }

const post = (m: ImportMessage) => self.postMessage(m)

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  htm: 'text/html',
  html: 'text/html',
  pdf: 'application/pdf',
}

self.onmessage = async (e: MessageEvent<File>) => {
  try {
    const file = e.data
    post({ type: 'progress', stage: 'Reading file', pct: 2 })
    const bytes = new Uint8Array(await file.arrayBuffer())
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
    let dbBytes: Uint8Array | undefined
    const media: [string, Blob][] = []

    if (isZip) {
      post({ type: 'progress', stage: 'Unpacking backup', pct: 10 })
      const files = unzipSync(bytes, {
        filter: (f) => /\.rmtree$/i.test(f.name) || /^media\//i.test(f.name),
      })
      for (const [name, data] of Object.entries(files)) {
        if (/\.rmtree$/i.test(name)) dbBytes = data
        else if (data.length) {
          const base = name.split('/').pop()!
          const [key, ext = ''] = base.split('.')
          media.push([key.toUpperCase(), new Blob([data as BlobPart], { type: MIME[ext.toLowerCase()] ?? 'application/octet-stream' })])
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
    const tree = importRootsMagic(db, file.name, (path, f) => SparkMD5.hash(`${path}\\${f}`).toUpperCase())
    db.close()

    post({ type: 'progress', stage: 'Saving media', pct: 65 })
    await clearMedia()
    const BATCH = 20
    for (let i = 0; i < media.length; i += BATCH) {
      await saveMediaBatch(media.slice(i, i + BATCH))
      post({ type: 'progress', stage: `Saving media (${Math.min(i + BATCH, media.length)}/${media.length})`, pct: 65 + (30 * i) / Math.max(media.length, 1) })
    }
    // Drop links to media the backup did not include
    const have = new Set(media.map(([k]) => k))
    for (const m of Object.values(tree.media)) if (m.blobKey && !have.has(m.blobKey)) m.blobKey = undefined

    post({ type: 'progress', stage: 'Saving tree', pct: 97 })
    await saveTree(tree)
    post({ type: 'done', people: Object.keys(tree.people).length })
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
