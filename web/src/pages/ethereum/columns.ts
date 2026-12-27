// The one factory for "touched" columns in the Ethereum section (design-2 R1, AC-10). Every table that shows how
// many projects touch a concern gets its column here, and the column carries the caveat key, so the caveat is
// rendered by the table (EthTable) and cannot be left out page by page. Pure: no JSX, so node:test can import it.
import type { ReactNode } from 'react'
import type { Column } from '../../components/DataTable'

/** "Touches = ships the primitive in production, not a vulnerability". */
export const TOUCH_NOTE = 'eth.touch.note'
/** Header of every touched column; used only here (checked by columns.test.ts). */
export const TOUCH_HEADER = 'eth.col.touch'

export type EthColumn<T> = Column<T> & { note?: typeof TOUCH_NOTE }

export function touchColumn<T>(t: (key: string) => string, opt: {
  value: (row: T) => number
  total: (row: T) => number
  cell: (n: number, total: number) => ReactNode
  key?: string
  width?: string
}): EthColumn<T> {
  return {
    key: opt.key ?? 'touch', header: t(TOUCH_HEADER), width: opt.width ?? '170px', align: 'right',
    sort: r => opt.value(r), render: r => opt.cell(opt.value(r), opt.total(r)), note: TOUCH_NOTE,
  }
}

/** Notes to print under a table: one per distinct note key among its columns. */
export const columnNotes = <T,>(columns: EthColumn<T>[]) => [...new Set(columns.flatMap(c => (c.note ? [c.note] : [])))]
