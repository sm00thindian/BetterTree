const UNREADABLE = 'The file could not be read. If it is kept in Google Drive or iCloud, download it to this device first, then choose it again.'

/**
 * Read a whole file, saying how much has arrived. A file picked from Google
 * Drive or iCloud is often downloaded only as it is read, so this can take
 * minutes; `file.arrayBuffer()` would say nothing until the end.
 */
export async function readFile(file: File, onProgress?: (pct: number) => void): Promise<Uint8Array> {
  const bytes = new Uint8Array(file.size)
  const reader = file.stream().getReader()
  let at = 0
  let told = 0
  onProgress?.(0)
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new Error(UNREADABLE)
    })
    if (done) break
    if (at + value.length > file.size) throw new Error(UNREADABLE)
    bytes.set(value, at)
    at += value.length
    const pct = Math.floor((100 * at) / file.size)
    if (pct > told) onProgress?.((told = pct))
  }
  // A download that stopped early can end without an error, and the rest of `bytes` would be zeros
  if (at < file.size) throw new Error(UNREADABLE)
  return bytes
}
