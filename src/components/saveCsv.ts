import { toCsv } from '../lib/csv'

/** Hand the viewer a CSV file built in this browser. Nothing is uploaded. */
export function saveCsv(filename: string, rows: readonly (readonly unknown[])[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // The click has already started the download; the URL is not needed after it
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
