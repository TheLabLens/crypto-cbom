import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useT } from '../i18n'
import { colMinSum } from '../lib/gridWidth'
import { useMedia } from './ui'
import { BarGrow } from './viz'

export interface Column<T> {
  key: string
  header: ReactNode
  width?: string
  align?: 'left' | 'right'
  render: (row: T) => ReactNode
  sort?: (row: T) => number | string
  /** Separate sort buttons for numeric fields sharing a single cell. */
  sortParts?: { key: string; label: string; title?: string; sort: (row: T) => number }[]
}
export type SortState = { key: string; desc: boolean } | null

/** Rows in the order a column sort gives; shared with callers that export the table in its visible order. */
export function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState): T[] {
  if (!sort) return rows
  const get = columns.find((c) => c.key === sort.key)?.sort
    ?? columns.flatMap((c) => c.sortParts ?? []).find((part) => part.key === sort.key)?.sort
  if (!get) return rows
  return [...rows].sort((a, b) => {
    const x = get(a), y = get(b)
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return sort.desc ? -r : r
  })
}

/** Virtualised, sortable table: renders only visible rows, so thousands of rows stay smooth.
 *  With `minWidth`, one container scrolls both ways and the first `sticky` columns stay in view (design §8.3).
 *  Without `height`, `maxHeight` sizes the table to its rows up to that cap (480 px at most on phones; v5 design §3.4). */
export function DataTable<T>({ rows, columns, rowKey, onRow, height, maxHeight, initialSort, rowHeight, minWidth, sticky, sort: sortProp, onSort, selected, onSelect, legend, testid }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRow?: (r: T) => void
  height?: number | string; maxHeight?: number; initialSort?: { key: string; desc: boolean }; rowHeight?: number
  minWidth?: number; sticky?: number; sort?: SortState; onSort?: (s: SortState) => void
  /** Key of the highlighted row (master–detail views). */
  selected?: string
  /** Called instead of `onRow` when both are given. */
  onSelect?: (r: T) => void
  /** Shown in the foot before the row count. */
  legend?: ReactNode
  testid?: string
}) {
  const { t, num } = useT()
  const phone = useMedia('(max-width: 859px)')
  const rh = rowHeight ?? (phone ? 44 : 40)
  const activate = onSelect ?? onRow
  const [own, setOwn] = useState<SortState>(initialSort ?? null)
  const sort = sortProp !== undefined ? sortProp : own
  const setSort = (s: SortState) => (onSort ? onSort(s) : setOwn(s))
  const toggleSort = (key: string) => setSort({ key, desc: sort?.key === key ? !sort.desc : true })
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort])
  const scroller = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const wide = minWidth != null
  const [headH, setHeadH] = useState(44)
  const [scrolled, setScrolled] = useState(false)
  // More columns to the right: drives the right-edge fade on wide tables.
  const [more, setMore] = useState(false)
  // Inline bars grow only with the table's first rows; later mounts (scrolling, sorting, filtering) draw them in place.
  const [settled, setSettled] = useState(false)
  useEffect(() => { const id = setTimeout(() => setSettled(true), 700); return () => clearTimeout(id) }, [])
  useEffect(() => {
    if (!head.current) return
    const el = head.current
    const sc = scroller.current!
    const check = () => { setScrolled(sc.scrollLeft > 0); setMore(sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1) }
    const ro = new ResizeObserver(() => { setHeadH(el.offsetHeight || 44); if (wide) check() })
    ro.observe(el)
    if (!wide) return () => ro.disconnect()
    ro.observe(sc)
    sc.addEventListener('scroll', check, { passive: true })
    check()
    return () => { ro.disconnect(); sc.removeEventListener('scroll', check) }
  }, [wide])
  const v = useVirtualizer({ count: sorted.length, getScrollElement: () => scroller.current, estimateSize: () => rh, overscan: 12, scrollMargin: wide ? headH : 0 })
  // A breakpoint change alters the row height; re-measure without remounting.
  useEffect(() => { v.measure() }, [rh, v])
  const cap = maxHeight == null ? null : phone ? Math.min(maxHeight, 480) : maxHeight
  const auto = cap == null ? null : Math.min(cap, headH + sorted.length * rh + 2)
  const outer = height ?? auto ?? 620
  const bodyH = height ?? (auto != null ? auto - headH : 620)
  const template = columns.map((c) => c.width ?? 'minmax(0, 1fr)').join(' ')
  const nSticky = wide ? sticky ?? 1 : 0
  // left offset of each sticky column: the sum of the fixed px widths before it
  const lefts = columns.slice(0, nSticky).map((_, i) => columns.slice(0, i).reduce((s, c) => s + (parseFloat(c.width ?? '') || 0), 0))
  const stickyStyle = (i: number) => (i < nSticky ? { left: lefts[i] } : undefined)
  const stickyClass = (i: number) => (i < nSticky ? ` dt-sticky${i === nSticky - 1 ? ' dt-sticky-last' : ''}` : '')
  const headRow = (
    <div ref={head} className="dt-head" role="row" style={{ gridTemplateColumns: template }}>
      {columns.map((c, i) => c.sortParts ? (
        <div key={c.key} role="columnheader" data-column={c.key} className={`dt-th dt-parts${stickyClass(i)}`} style={stickyStyle(i)}
          aria-sort={c.sortParts.some((p) => p.key === sort?.key) ? (sort?.desc ? 'descending' : 'ascending') : 'none'}>
          {c.header}
          {c.sortParts.map((p) => (
            <button type="button" key={p.key} title={p.title} aria-pressed={sort?.key === p.key} onClick={() => toggleSort(p.key)}>
              {p.label}{sort?.key === p.key && <span className="dt-sort">{sort.desc ? '↓' : '↑'}</span>}
            </button>
          ))}
        </div>
      ) : (
        <button key={c.key} role="columnheader" className={`dt-th${c.align === 'right' ? ' r' : ''}${stickyClass(i)}`} disabled={!c.sort}
          style={stickyStyle(i)} title={typeof c.header === 'string' ? c.header : undefined}
          aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
          onClick={() => c.sort && toggleSort(c.key)}>
          <span className="dt-th-text">{c.header}</span>{sort?.key === c.key && <span className="dt-sort">{sort.desc ? '↓' : '↑'}</span>}
        </button>
      ))}
    </div>
  )
  const body = (
    <BarGrow.Provider value={!settled}>
    <div className={wide ? 'dt-body dt-body-wide' : undefined} style={{ height: v.getTotalSize(), position: 'relative' }}>
      {v.getVirtualItems().map((it) => {
        const row = sorted[it.index]
        const key = rowKey(row)
        const sel = selected != null && key === selected
        return (
          <div key={key} data-key={key} role="row" className={`dt-row${activate ? ' clickable' : ''}${sel ? ' selected' : ''}`} aria-current={sel || undefined}
            style={{ gridTemplateColumns: template, transform: `translateY(${it.start - (wide ? headH : 0)}px)`, height: rh }}
            onClick={() => activate?.(row)} tabIndex={activate ? 0 : undefined}
            onKeyDown={(e) => { if (e.key === 'Enter') activate?.(row) }}>
            {columns.map((c, i) => <div key={c.key} role="cell" className={`dt-td${c.align === 'right' ? ' r' : ''}${stickyClass(i)}`} style={stickyStyle(i)}>{c.render(row)}</div>)}
          </div>
        )
      })}
    </div>
    </BarGrow.Provider>
  )
  return (
    <div className={`dt${wide ? ' dt-wide' : ''}${scrolled ? ' dt-scrolled' : ''}${wide && more ? ' dt-more' : ''}`} role="table" aria-rowcount={sorted.length} data-testid={testid}>
      {wide ? (
        <div ref={scroller} className="dt-scroll" style={{ height: outer }}>
          <div className="dt-inner" style={{ minWidth: Math.max(minWidth ?? 0, colMinSum(columns.map((c) => c.width))) }}>{headRow}{body}</div>
        </div>
      ) : (
        <>
          {headRow}
          <div ref={scroller} className="dt-body" style={{ height: bodyH }}>{body}</div>
        </>
      )}
      <div className="dt-foot">{legend != null && <span className="dt-legend">{legend}</span>}<span>{t('tbl.rows', { n: num(sorted.length) })}</span></div>
    </div>
  )
}
