// Fact sheet (design §3.2): label and value rows separated by rules; two columns on desktop with cols=2.
import type { ReactNode } from 'react'

export function KV({ items, cols = 1 }: { items: { k: ReactNode; v: ReactNode; testid?: string; wide?: boolean }[]; cols?: 1 | 2 }) {
  return (
    <dl className={`kv-grid cols-${cols}`}>
      {items.map((it, i) => (
        <div key={i} className={`kv-row${it.wide ? ' wide' : ''}`} data-testid={it.testid}>
          <dt>{it.k}</dt>
          <dd>{it.v}</dd>
        </div>
      ))}
    </dl>
  )
}
