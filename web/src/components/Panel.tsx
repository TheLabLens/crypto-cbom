// Section frame (design §3.1): one frame per section's content, never one per item.
import type { ReactNode } from 'react'

export function Panel({ title, kicker, count, actions, lede, flush, id, testid, className, children }: {
  title?: ReactNode; kicker?: ReactNode; count?: number | string; actions?: ReactNode
  /** One muted line under the head; standalone panels only. */
  lede?: ReactNode
  /** No body padding (tables, charts). */
  flush?: boolean
  id?: string; testid?: string; className?: string; children: ReactNode
}) {
  const head = title != null || kicker != null || actions != null || count != null
  return (
    <section className={`panel${className ? ` ${className}` : ''}`} id={id} data-testid={testid}>
      {head && (
        <header className="panel-head">
          <div className="panel-heading">
            {kicker != null && <span className="panel-kicker">{kicker}</span>}
            {title != null && <h3 className="panel-title">{title}</h3>}
            {count != null && <span className="panel-count">{count}</span>}
          </div>
          {actions != null && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      {lede != null && <p className="panel-lede">{lede}</p>}
      <div className={`panel-body${flush ? ' flush' : ''}`}>{children}</div>
    </section>
  )
}
