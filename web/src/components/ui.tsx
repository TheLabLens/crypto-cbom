import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { motion, useInView as useMotionInView } from 'motion/react'
import { EV, EV_ORDER, evidenceKinds, type EvidenceKey } from '../data'
import { useT } from '../i18n'

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data?: T; error?: Error } {
  const [state, setState] = useState<{ data?: T; error?: Error }>({})
  useEffect(() => {
    let live = true
    fn().then((data) => live && setState({ data }), (error) => live && setState({ error }))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export function Loading({ error }: { error?: Error }) {
  const { t } = useT()
  return (
    <div className="page loading" role="status" aria-live="polite">
      {error ? <p className="notice">{t('common.error')}: {error.message}</p> : <><div className="scanline" /><span className="faint mono">{t('common.loading')}</span></>}
    </div>
  )
}

export function CountUp({ value, className }: { value: number; className?: string }) {
  const { num } = useT()
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useMotionInView(ref, { once: true, amount: 0.4 })
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!seen) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    let raf = 0
    const start = performance.now(), dur = 1200
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / dur)
      setShown(Math.round(value * (1 - Math.pow(1 - p, 4))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, seen])
  return <span ref={ref} className={`num ${className ?? ''}`}>{num(shown)}</span>
}

export const evColor = (k: EvidenceKey) => `var(--ev-${k})`
export const qColor = (q: string) =>
  q === 'vulnerable_shor' ? 'var(--q-shor)' : q === 'vulnerable_grover' ? 'var(--q-grover)' : q === 'quantum_safe' ? 'var(--q-safe)' : 'var(--q-unknown)'

export function EvidenceChips({ mask }: { mask: number }) {
  const { t } = useT()
  return (
    <span className="chips">
      {evidenceKinds(mask).map((k) => (
        <span key={k} className="chip" style={{ ['--c' as string]: evColor(k) }} title={t(`ev.${k}.d`)}>{t(`ev.${k}`)}</span>
      ))}
    </span>
  )
}

export function Pips({ mask }: { mask: number }) {
  const { t } = useT()
  return (
    <span className="pips" aria-label={evidenceKinds(mask).map((k) => t(`ev.${k}`)).join(', ')} title={evidenceKinds(mask).map((k) => t(`ev.${k}`)).join(' · ')}>
      {EV_ORDER.filter((k) => k !== 'depNonprod').map((k) => <span key={k} className={`pip${mask & EV[k] ? ' on' : ''}`} style={{ ['--c' as string]: evColor(k) }} />)}
    </span>
  )
}

export function QuantumChip({ q }: { q: string }) {
  const { t } = useT()
  return <span className="chip dot" style={{ ['--c' as string]: qColor(q) }}>{t(`q.${q}` as never)}</span>
}

export function EvidenceLegend({ kinds = EV_ORDER, compact }: { kinds?: EvidenceKey[]; compact?: boolean }) {
  const { t } = useT()
  return (
    <div className={`legend${compact ? ' compact' : ''}`}>
      {kinds.map((k) => (
        <span className="legend-item" key={k} style={{ color: evColor(k) }} title={t(`ev.${k}.d`)}>
          <span className={`swatch${k === 'claim' || k === 'depNonprod' ? ' dashed' : ''}`} />
          <span className="muted">{t(`ev.${k}`)}</span>
        </span>
      ))}
    </div>
  )
}

/** Fade-and-rise when scrolled into view. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.6, delay, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  )
}

/** Page title block; with `aside` it becomes two columns (design §3.9). Pass `aside` only when the two-column layout applies. */
export function PageHead({ kicker, title, lede, children, aside }: { kicker?: string; title: ReactNode; lede?: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  const main = (
    <>
      {kicker && <span className="kicker">{kicker}</span>}
      <h1>{title}</h1>
      {lede && <p className="lede">{lede}</p>}
      {children}
    </>
  )
  if (aside == null) return <header className="page-head">{main}</header>
  return (
    <header className="page-head head-split">
      <div className="head-main">{main}</div>
      <aside className="head-aside">{aside}</aside>
    </header>
  )
}

export function Section({ kicker, title, lede, children, aside, id, testid, first }: { kicker?: string; title: ReactNode; lede?: ReactNode; children: ReactNode; aside?: ReactNode; id?: string; testid?: string; first?: boolean }) {
  return (
    <section className={`section${first ? ' first' : ''}`} id={id} data-testid={testid}>
      <div className="section-head">
        <div>
          {kicker && <span className="kicker">{kicker}</span>}
          <h2>{title}</h2>
          {lede && <p>{lede}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Number tiles; a null value renders a muted placeholder bar of the same size until data arrives.
 *  `sm` (default) puts each label beside its figure on one line; `lg` is the home hero (design §3.8). */
export function StatStrip({ items, size = 'sm' }: { items: [number | null, string][]; size?: 'lg' | 'sm' }) {
  return (
    <div className={`stats ${size}`}>
      {items.map(([n, label]) => (
        <div className="stat" key={label}>{n == null ? <span className="num stat-ph" aria-hidden="true" /> : <CountUp value={n} />}<span>{label}</span></div>
      ))}
    </div>
  )
}

/** True while the media query matches; follows its change event. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(query).matches,
  )
}

/** One-line evidence summary: coloured pips, the strongest kind and "+n"; the full list is in the title. */
export function EvidenceStrip({ mask }: { mask: number }) {
  const { t } = useT()
  const kinds = evidenceKinds(mask)
  if (!kinds.length) return <span className="faint">—</span>
  const all = kinds.map((k) => t(`ev.${k}`)).join(' · ')
  return (
    <span className="ev-strip" title={all} aria-label={all}>
      <Pips mask={mask} />
      <span className="ev-strip-top" style={{ color: evColor(kinds[0]) }}>{t(`ev.${kinds[0]}`)}</span>
      {kinds.length > 1 && <span className="faint">+{kinds.length - 1}</span>}
    </span>
  )
}

/** Horizontal bars that grow when they enter the viewport. */
export function Bars({ rows, max }: { rows: { key: string; label: ReactNode; value: number; color: string; href?: string; sub?: ReactNode }[]; max?: number }) {
  const { num } = useT()
  const top = max ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="bars">
      {rows.map((r, i) => {
        const inner = (
          <>
            <span className="label">{r.label}{r.sub && <span className="faint"> · {r.sub}</span>}</span>
            {/* The track is the in-view target: a zero-width fill at a fractional x is sometimes never reported as intersecting. */}
            <motion.span className="bar-track" initial="hidden" whileInView="shown" viewport={{ once: true }}>
              <motion.span className="bar-fill" style={{ background: r.color, transformOrigin: 'left' }}
                variants={{ hidden: { scaleX: 0 }, shown: { scaleX: r.value / top } }}
                transition={{ duration: 0.9, delay: i * 0.035, ease: [0.2, 0.8, 0.2, 1] }} />
            </motion.span>
            <span className="num">{num(r.value)}</span>
          </>
        )
        return r.href ? <a key={r.key} className="bar-row" href={r.href}>{inner}</a> : <div key={r.key} className="bar-row">{inner}</div>
      })}
    </div>
  )
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="notice">{children}</p>
}
