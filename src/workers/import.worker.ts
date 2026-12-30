/// <reference lib="webworker" />
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { unzipSync } from 'fflate'
import SparkMD5 from 'spark-md5'
import { importRootsMagic } from '../lib/rmimport'
import { mimeOf } from '../lib/importing'
import { decodeGedcom, importGedcom, isGedcom, mediaFinder } from '../lib/gedcom'
import type { TreeData } from '../lib/model'
import { deleteTree, listTrees, ownBackup, saveMediaBatch, saveTree } from '../lib/storage'
import { earlierCopy, packIdsIn } from '../lib/pack'
import { readFile } from '../lib/readfile'

// Parses a .rmbackup (zip), a bare .rmtree (SQLite), or a GEDCOM file on its own or zipped with its pictures, entirely in the browser,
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

/** Pictures zipped with a GEDCOM are unpacked this much at a time, so a phone never holds them all */
const UNPACK_BYTES = 48 * 1024 * 1024

self.onmessage = async (e: MessageEvent<{ file: File; id: string }>) => {
  const { file, id } = e.data
  try {
    const bytes = await readFile(file, (pct) => post({ type: 'progress', stage: 'Reading file', pct: pct * 0.25 }))
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
    const media: [string, Blob][] = []
    const toBlob = (name: string, data: Uint8Array) => new Blob([data as BlobPart], { type: mimeOf(name) ?? 'application/octet-stream' })
    let dbBytes: Uint8Array | undefined
    let gedcom: Uint8Array | undefined
    // The files zipped with a GEDCOM. Only the ones it mentions are unpacked and stored.
    let beside: string[] = []
    const sizes = new Map<string, number>()

    if (isZip) {
      if (packIdsIn(bytes).length > 0) return post({ type: 'pack' })
      post({ type: 'progress', stage: 'Unpacking backup', pct: 25 })
      unzipSync(bytes, {
        filter: (f) => {
          sizes.set(f.name, f.originalSize)
          return false
        },
      })
      const names = [...sizes.keys()]
      // A Mac adds a hidden twin of each file to a zip, under __MACOSX
      const ged = names.find((n) => /\.(ged|gedcom)$/i.test(n) && !/(^|\/)(__MACOSX\/|\._)/.test(n))
      if (ged && !names.some((n) => /\.rmtree$/i.test(n))) {
        beside = names.filter((n) => n !== ged && sizes.get(n))
        gedcom = unzipSync(bytes, { filter: (f) => f.name === ged })[ged]
      } else {
        const files = unzipSync(bytes, { filter: (f) => /\.rmtree$/i.test(f.name) || /^media\//i.test(f.name) })
        for (const [name, data] of Object.entries(files)) {
          if (/\.rmtree$/i.test(name)) dbBytes = data
          else if (data.length) media.push([name.split('/').pop()!.split('.')[0].toUpperCase(), toBlob(name, data)])
        }
        if (!dbBytes) throw new Error('No RootsMagic database or GEDCOM file was found inside this file.')
      }
    } else if (isGedcom(bytes)) gedcom = bytes
    else dbBytes = bytes

    let tree: TreeData & { id: string }
    if (gedcom) {
      post({ type: 'progress', stage: 'Building family graph', pct: 50 })
      tree = { ...importGedcom(decodeGedcom(gedcom), file.name, mediaFinder(beside)), id }
    } else {
      post({ type: 'progress', stage: 'Opening database', pct: 35 })
      const SQL = await initSqlJs({ locateFile: () => wasmUrl })
      const db = new SQL.Database(dbBytes)
      post({ type: 'progress', stage: 'Building family graph', pct: 50 })
      tree = { ...importRootsMagic(db, file.name, (path, f) => SparkMD5.hash(`${path}\\${f}`).toUpperCase()), id }
      db.close()
    }

    post({ type: 'progress', stage: 'Saving photos', pct: 60 })
    const mentioned = gedcom ? [...new Set(Object.values(tree.media).flatMap((m) => m.blobKey ?? []))] : []
    const total = media.length + mentioned.length
    const saved = new Set<string>()
    const thumbs = new Set<string>()
    const BATCH = 12
    const save = async (files: [string, Blob][]) => {
      for (let i = 0; i < files.length; i += BATCH) {
        const batch = files.slice(i, i + BATCH)
        const out: [string, Blob][] = [...batch]
        for (const [key, blob] of batch) {
          saved.add(key)
          if (!blob.type.startsWith('image/')) continue
          thumbs.add(key)
          const t = await thumbnail(blob)
          if (t) out.push([`t_${key}`, t])
        }
        await saveMediaBatch(id, out)
        post({ type: 'progress', stage: `Saving photos (${saved.size}/${total})`, pct: 60 + (35 * saved.size) / total })
      }
    }
    await save(media)
    while (mentioned.length) {
      const part = new Set<string>()
      for (let size = 0; mentioned.length && (!part.size || size + sizes.get(mentioned[0])! <= UNPACK_BYTES); ) {
        size += sizes.get(mentioned[0])!
        part.add(mentioned.shift()!)
      }
      await save(Object.entries(unzipSync(bytes, { filter: (f) => part.has(f.name) })).map(([name, data]) => [name, toBlob(name, data)]))
    }
    for (const m of Object.values(tree.media)) {
      // Drop links to media the backup did not include
      if (m.blobKey && !saved.has(m.blobKey)) m.blobKey = undefined
      if (m.blobKey && thumbs.has(m.blobKey)) m.thumbKey = `t_${m.blobKey}`
    }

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
