// Implementations per project for one primitive (v6 design-3 §7.3.1): how many packages a project carries for
// the primitive, and how many are left after removing wrappers (libs.json `wraps`). Pure, unit tested; the same
// rule as cbom/articles.py algo_impls.
import type { Library } from '../data.ts'

export interface ImplCount { packages: number; impl: number }
/** Cumulative buckets shown on the primitive page: exactly 1, then at least 2, 3, 5, 10. */
export const IMPL_BUCKETS = [
  { key: '1', test: (n: number) => n === 1 },
  { key: '≥2', test: (n: number) => n >= 2 },
  { key: '≥3', test: (n: number) => n >= 3 },
  { key: '≥5', test: (n: number) => n >= 5 },
  { key: '≥10', test: (n: number) => n >= 10 },
] as const

/** True when the export carries the wraps field (older caches do not). */
export const hasWraps = (libs: Library[]) => libs.some(l => Array.isArray(l.wraps))

/** project id → packages and implementations of `algo`, over production users of libraries that implement it. */
export function implCounts(libs: Library[], algo: string): Map<string, ImplCount> {
  const out = new Map<string, ImplCount>()
  for (const l of libs) {
    if (!l.algos.includes(algo)) continue
    const wrapper = !!l.wraps?.includes(algo)
    for (const p of l.projects) {
      const c = out.get(p) ?? { packages: 0, impl: 0 }
      c.packages++
      if (!wrapper) c.impl++
      out.set(p, c)
    }
  }
  return out
}

/** Median; the mean of the two middle values for an even count, 0 for none. */
export function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function implSummary(counts: Map<string, ImplCount>) {
  const all = [...counts]
  const packages = all.map(([, c]) => c.packages), impl = all.map(([, c]) => c.impl)
  const top = all.sort((a, b) => b[1].packages - a[1].packages || b[1].impl - a[1].impl || a[0].localeCompare(b[0]))[0]
  return {
    projects: counts.size,
    median: { packages: median(packages), impl: median(impl) },
    max: { packages: Math.max(0, ...packages), impl: Math.max(0, ...impl) },
    top: top ? { id: top[0], ...top[1] } : null,
    rows: {
      packages: IMPL_BUCKETS.map(b => packages.filter(b.test).length),
      impl: IMPL_BUCKETS.map(b => impl.filter(b.test).length),
    },
  }
}
