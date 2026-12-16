// Attribute × entity grid (design §3.5): every attribute is one grid row, so its cells share a top edge and a height.
import type { CSSProperties, ReactNode } from 'react'
import { KV } from './KV'
import { Tabs } from './kit'
import { useMedia } from './ui'

export interface CgColumn { key: string; head: ReactNode; testid?: string; title?: ReactNode; actions?: ReactNode }
export interface CgRow { key: string; label: ReactNode; cell: (colKey: string) => ReactNode }

export function ComparisonGrid({ columns, rows, common, narrow = 'scroll', labelWidth = 160, className }: {
  columns: CgColumn[]
  rows: CgRow[]
  /** Full-width row under the heads. */
  common?: { label: ReactNode; content: ReactNode }
  /** Behaviour below 860 px. */
  narrow?: 'scroll' | 'tabs'
  /** Desktop label column in px. */
  labelWidth?: number
  className?: string
}) {
  const phone = useMedia('(max-width: 859px)')
  if (phone && narrow === 'tabs') {
    return (
      <div className={`cg-tabs${className ? ` ${className}` : ''}`}>
        <Tabs tabs={columns.map((c) => ({
          value: c.key, label: c.title ?? c.head,
          content: <>{c.actions}<KV items={rows.map((r) => ({ k: r.label, v: r.cell(c.key) }))} /></>,
        }))} />
      </div>
    )
  }
  const n = columns.length
  const style = { ['--cg-label-d' as string]: `${labelWidth}px`, gridTemplateColumns: `var(--cg-label) repeat(${n}, minmax(var(--cg-col), 1fr))` } as CSSProperties
  return (
    <div className={`cg-scroll${className ? ` ${className}` : ''}`}>
      <div className="cg" style={style}>
        <div className="cg-row cg-heads">
          <div className="cmp-label" />
          {columns.map((c) => <div key={c.key} className="cmp-cell cmp-cell-head" data-testid={c.testid}>{c.head}</div>)}
        </div>
        {common && (
          <div className="cg-row cg-common">
            <div className="cmp-label">{common.label}</div>
            <div className="cmp-cell cmp-common" style={{ gridColumn: `span ${n}` }}>{common.content}</div>
          </div>
        )}
        {rows.map((r) => (
          <div key={r.key} className="cg-row">
            <div className="cmp-label">{r.label}</div>
            {columns.map((c) => <div key={c.key} className="cmp-cell">{r.cell(c.key)}</div>)}
          </div>
        ))}
      </div>
    </div>
  )
}
