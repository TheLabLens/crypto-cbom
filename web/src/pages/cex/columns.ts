// Column factory of the "chains" count in the schemes table (design-4 R3): the column carries the caveat key, so
// the table (CexTable) prints the caveat under itself and no page can show the count without it. Pure: no JSX.
import type { ReactNode } from 'react'
import type { Column } from '../../components/DataTable'

/** "Chains = node-client code ships it; not the chain's account scheme". */
export const SCHEME_NOTE = 'cex.scheme.note'
/** Header of the chains column; used only here (checked by columns.test.ts). */
export const CHAINS_HEADER = 'cex.col.chains'
export type CexColumn<T> = Column<T> & { note?: typeof SCHEME_NOTE }

export function chainsColumn<T>(t: (key: string) => string, opt: {
  value: (row: T) => number
  cell: (n: number) => ReactNode
  width?: string
}): CexColumn<T> {
  return {
    key: 'chains', header: t(CHAINS_HEADER), width: opt.width ?? '180px', align: 'right',
    sort: r => opt.value(r), render: r => opt.cell(opt.value(r)), note: SCHEME_NOTE,
  }
}

/** Notes to print under a table: one per distinct note key among its columns. */
export const columnNotes = <T,>(columns: CexColumn<T>[]) => [...new Set(columns.flatMap(c => (c.note ? [c.note] : [])))]
