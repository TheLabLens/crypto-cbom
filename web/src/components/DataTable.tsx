import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
export type SortState = { key: string; desc: boolean } | null

/** Rows in the order a column sort gives; shared with callers that export the table in its visible order. */
export function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState): T[] {
  const col = columns.find((c) => c.key === sort?.key)
  if (!col?.sort) return rows
  const get = col.sort
  return [...rows].sort((a, b) => {
    const x = get(a), y = get(b)
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return sort!.desc ? -r : r
  })
}

/** Virtualised, sortable table: renders only visible rows, so thousands of rows stay smooth.
 *  With `minWidth`, one container scrolls both ways and the first `sticky` columns stay in view (design §8.3). */
export function DataTable<T>({ rows, columns, rowKey, onRow, height = 620, initialSort, rowHeight = 46, minWidth, sticky, sort: sortProp, onSort, testid }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRow?: (r: T) => void
  height?: number | string; initialSort?: { key: string; desc: boolean }; rowHeight?: number
  minWidth?: number; sticky?: number; sort?: SortState; onSort?: (s: SortState) => void; testid?: string
}) {
  const { t, num } = useT()
  const [own, setOwn] = useState<SortState>(initialSort ?? null)
  const sort = sortProp !== undefined ? sortProp : own
  const setSort = (s: SortState) => (onSort ? onSort(s) : setOwn(s))
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort])
  const scroller = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const wide = minWidth != null
  const [headH, setHeadH] = useState(44)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (!wide || !head.current) return
    const el = head.current
    const ro = new ResizeObserver(() => setHeadH(el.offsetHeight || 44))
    ro.observe(el)
    const sc = scroller.current!
    const onScroll = () => setScrolled(sc.scrollLeft > 0)
    sc.addEventListener('scroll', onScroll, { passive: true })
    return () => { ro.disconnect(); sc.removeEventListener('scroll', onScroll) }
  }, [wide])
  const v = useVirtualizer({ count: sorted.length, getScrollElement: () => scroller.current, estimateSize: () => rowHeight, overscan: 12, scrollMargin: wide ? headH : 0 })
  const template = columns.map((c) => c.width ?? 'minmax(0, 1fr)').join(' ')
  const nSticky = wide ? sticky ?? 1 : 0
  // left offset of each sticky column: the sum of the fixed px widths before it
  const lefts = columns.slice(0, nSticky).map((_, i) => columns.slice(0, i).reduce((s, c) => s + (parseFloat(c.width ?? '') || 0), 0))
  const stickyStyle = (i: number) => (i < nSticky ? { left: lefts[i] } : undefined)
  const stickyClass = (i: number) => (i < nSticky ? ` dt-sticky${i === nSticky - 1 ? ' dt-sticky-last' : ''}` : '')
  const headRow = (
    <div ref={head} className="dt-head" role="row" style={{ gridTemplateColumns: template }}>
      {columns.map((c, i) => (
        <button key={c.key} role="columnheader" className={`dt-th${c.align === 'right' ? ' r' : ''}${stickyClass(i)}`} disabled={!c.sort}
          style={stickyStyle(i)} title={typeof c.header === 'string' ? c.header : undefined}
          aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
          onClick={() => c.sort && setSort(sort?.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: true })}>
          <span className="dt-th-text">{c.header}</span>{sort?.key === c.key && <span className="dt-sort">{sort.desc ? '↓' : '↑'}</span>}
        </button>
      ))}
    </div>
  )
  const body = (
    <div className={wide ? 'dt-body dt-body-wide' : undefined} style={{ height: v.getTotalSize(), position: 'relative' }}>
      {v.getVirtualItems().map((it) => {
        const row = sorted[it.index]
        const key = rowKey(row)
        return (
          <div key={key} data-key={key} role="row" className={`dt-row${onRow ? ' clickable' : ''}`}
            style={{ gridTemplateColumns: template, transform: `translateY(${it.start - (wide ? headH : 0)}px)`, height: rowHeight }}
            onClick={() => onRow?.(row)} tabIndex={onRow ? 0 : undefined}
            onKeyDown={(e) => { if (e.key === 'Enter') onRow?.(row) }}>
            {columns.map((c, i) => <div key={c.key} role="cell" className={`dt-td${c.align === 'right' ? ' r' : ''}${stickyClass(i)}`} style={stickyStyle(i)}>{c.render(row)}</div>)}
          </div>
        )
      })}
    </div>
  )
  return (
    <div className={`dt${wide ? ' dt-wide' : ''}${scrolled ? ' dt-scrolled' : ''}`} role="table" aria-rowcount={sorted.length} data-testid={testid}>
      {wide ? (
        <div ref={scroller} className="dt-scroll" style={{ height }}>
          <div className="dt-inner" style={{ minWidth }}>{headRow}{body}</div>
        </div>
      ) : (
        <>
          {headRow}
          <div ref={scroller} className="dt-body" style={{ height }}>{body}</div>
        </>
      )}
      <div className="dt-foot">{t('tbl.rows', { n: num(sorted.length) })}</div>
    </div>
  )
}
