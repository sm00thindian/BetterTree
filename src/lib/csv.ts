// One way to write a spreadsheet file, shared by every export in the app.

/**
 * Rows as CSV text that opens cleanly in Excel, Numbers, LibreOffice and Google
 * Sheets: every field quoted, Windows line ends, and a byte-order mark so
 * accented names are not garbled. Text that a spreadsheet would run as a
 * formula (a field starting with =, +, - or @) gets a leading apostrophe, since
 * a tree's free text can hold anything.
 */
export function toCsv(rows: readonly (readonly unknown[])[]): string {
  const cell = (v: unknown) => {
    if (v === undefined || v === null) return '""'
    const text = typeof v === 'string' ? (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v) : String(v)
    return `"${text.replace(/"/g, '""')}"`
  }
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`
}
