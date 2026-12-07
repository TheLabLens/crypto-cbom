import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useT } from '../i18n'

export interface Column<T> {
  key: string
  header: ReactNode
  width?: string
  align?: 'left' | 'right'
  render: (row: T) => ReactNode
  sort?: (row: T) => number | string
}

/** Virtualised, sortable table: renders only visible rows, so thousands of rows stay smooth. */
export function DataTable<T>({ rows, columns, rowKey, onRow, height = 620, initialSort, rowHeight = 46 }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRow?: (r: T) => void
  height?: number | string; initialSort?: { key: string; desc: boolean }; rowHeight?: number
}) {
  const { t, num } = useT()
  const [sort, setSort] = useState(initialSort ?? null)
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key)
    if (!col?.sort) return rows
    const get = col.sort
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b)
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort!.desc ? -r : r
    })
  }, [rows, columns, sort])
  const scroller = useRef<HTMLDivElement>(null)
  const v = useVirtualizer({ count: sorted.length, getScrollElement: () => scroller.current, estimateSize: () => rowHeight, overscan: 12 })
  const template = columns.map((c) => c.width ?? 'minmax(0, 1fr)').join(' ')
  return (
    <div className="dt" role="table" aria-rowcount={sorted.length}>
      <div className="dt-head" role="row" style={{ gridTemplateColumns: template }}>
        {columns.map((c) => (
          <button key={c.key} role="columnheader" className={`dt-th${c.align === 'right' ? ' r' : ''}`} disabled={!c.sort}
            aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
            onClick={() => c.sort && setSort((s) => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: true }))}>
            {c.header}{sort?.key === c.key && <span className="dt-sort">{sort.desc ? '↓' : '↑'}</span>}
          </button>
        ))}
      </div>
      <div ref={scroller} className="dt-body" style={{ height }}>
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map((it) => {
            const row = sorted[it.index]
            return (
              <div key={rowKey(row)} role="row" className={`dt-row${onRow ? ' clickable' : ''}`}
                style={{ gridTemplateColumns: template, transform: `translateY(${it.start}px)`, height: rowHeight }}
                onClick={() => onRow?.(row)} tabIndex={onRow ? 0 : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter') onRow?.(row) }}>
                {columns.map((c) => <div key={c.key} role="cell" className={`dt-td${c.align === 'right' ? ' r' : ''}`}>{c.render(row)}</div>)}
              </div>
            )
          })}
        </div>
      </div>
      <div className="dt-foot">{t('tbl.rows', { n: num(sorted.length) })}</div>
    </div>
  )
}
