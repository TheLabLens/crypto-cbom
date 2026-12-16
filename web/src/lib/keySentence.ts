// The one-line "main driver" of a project's risk as a translation key (design §4); components/report.tsx turns it into text.
import type { ScoreView } from '../data.ts'

/** The dimension that drives the risk, or why the project has no grade. */
export function keySentence(s: ScoreView | undefined, plain: boolean): { key: string; vars?: Record<string, number> } {
  if (!s) return { key: 'status.unscored' }
  if (s.status !== 'scored') return { key: `status.${s.status}.short` }
  const [k, v] = ([['s', s.s], ['f', s.f], ['q', s.q]] as const).reduce((a, b) => (b[1] > a[1] ? b : a))
  if (v === 0) return { key: 'key.none' }
  if (k === 'q' && s.s === 0 && s.f === 0) return { key: 'key.qOnly' }
  return plain ? { key: `key.${k}.plain` } : { key: `key.${k}`, vars: { v } }
}
