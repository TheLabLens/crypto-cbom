// Visual atoms for tables and summaries (design §3.3): an inline bar with its number, and one part-to-whole bar.
import { createContext, useContext, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useT } from '../i18n'
import { clamp01, sharePct } from '../lib/rollups'

/** Whether a MiniBar mounting now grows from zero. DataTable turns it off after its first render,
 *  so rows the virtualiser remounts while scrolling show their bars at once. */
export const BarGrow = createContext(true)

/** Track with a fill of value / max and the number to its right; null renders a dash without a track. */
export function MiniBar({ value, max, color, format, width = 72 }: { value: number | null; max: number; color: string; format?: (v: number) => string; width?: number }) {
  const { num } = useT()
  const reduce = useReducedMotion()
  const grow = useContext(BarGrow)
  if (value == null) return <span className="mini-bar"><span className="faint">—</span></span>
  const frac = clamp01(max > 0 ? value / max : 0)
  return (
    <span className="mini-bar">
      <span className="mini-track" style={{ width }} aria-hidden="true">
        <motion.span className="mini-fill" style={{ background: color, transformOrigin: 'left' }}
          initial={reduce || !grow ? false : { scaleX: 0 }} animate={{ scaleX: frac }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} />
      </span>
      <span className="num">{format ? format(value) : num(value)}</span>
    </span>
  )
}

export interface ShareSegment { key: string; label: ReactNode; short?: ReactNode; title?: string; value: number; color: string }

/** One 100 % bar with the share written inside large segments, and a legend of dot, count, label and share. */
export function ShareBar({ segments, testid, total, compact }: { segments: ShareSegment[]; testid?: string; total?: number; compact?: boolean }) {
  const { num } = useT()
  const values = segments.map((s) => s.value)
  const pcts = total == null ? sharePct(values) : values.map((v) => (total ? Math.round((1000 * v) / total) / 10 : 0))
  const text = (s: ShareSegment) => s.title ?? (typeof s.label === 'string' ? s.label : s.key)
  const aria = segments.map((s, i) => `${text(s)} ${s.value} (${pcts[i]}%)`).join(', ')
  return (
    <div className={`share${compact ? ' compact' : ''}`} data-testid={testid}>
      <div className="share-bar" role="img" aria-label={aria}>
        {segments.map((s, i) => s.value > 0 && (
          <span key={s.key} className="share-seg" style={{ flexGrow: s.value, background: s.color }}>
            {pcts[i] >= 10 && <span className="share-in">{Math.round(pcts[i])}%</span>}
          </span>
        ))}
      </div>
      <ul className="share-legend">
        {segments.map((s, i) => (
          <li key={s.key} title={compact ? text(s) : undefined}>
            <span className="share-dot" style={{ background: s.color }} aria-hidden="true" />
            <span className="num">{num(s.value)}</span>
            <span className="share-label">{compact ? s.short ?? s.label : s.label}</span>
            {!compact && <span className="share-pct">({pcts[i]}%)</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
