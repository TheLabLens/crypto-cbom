// CSV export of table rows (design §8.2): UTF-8 with BOM, CRLF, RFC 4180 quoting and a spreadsheet formula guard.
export type Cell = string | number | null | undefined

const FORMULA = /^[=+\-@\t\r]/

function field(c: Cell): string {
  if (c == null) return ''
  if (typeof c === 'number') return String(c)
  const s = FORMULA.test(c) ? `'${c}` : c
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(head: string[], rows: Cell[][]): string {
  return '\uFEFF' + [head, ...rows].map((r) => r.map(field).join(',')).join('\r\n') + '\r\n'
}

export const csvFileName = (view: string, releaseDate: string) => `crypto-cbom-${view}-${releaseDate}.csv`

/** File-name part from free text: lowercase [a-z0-9-], other characters become "-", at most 60 characters. */
export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
}

/** Starts a download of the CSV. Throws when the browser has no Blob or object URL support. */
export function downloadCsv(view: string, releaseDate: string, head: string[], rows: Cell[][]): void {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) throw new Error('no blob support')
  const url = URL.createObjectURL(new Blob([toCsv(head, rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = csvFileName(view, releaseDate)
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
