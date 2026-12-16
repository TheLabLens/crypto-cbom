// Per-type and per-library rollups for the v5 tables (design §4, §5.1, §5.5, §5.15). Pure: no React, loaded by node --test.
import { type Algorithm, type Grade, type Indexed, type SinglePoint } from '../data.ts'
import { projectQuantum } from './qstate.ts'
import { QSTATES, type QState } from './quantumOption.ts'

type Idx = Pick<Indexed, 'summary' | 'scores' | 'categories'>

/** Median of the values, or null for an empty list. */
export function median(xs: number[]): number | null {
  if (!xs.length) return null
  const v = [...xs].sort((a, b) => a - b)
  const m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

export const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0)

/** Share of each value in the total, in percent with one decimal; all zeros when the total is 0. */
export function sharePct(values: number[]): number[] {
  const total = values.reduce((s, v) => s + v, 0)
  return values.map((v) => (total ? Math.round((1000 * v) / total) / 10 : 0))
}

export interface TypeRow {
  cat: string; n: number; repos: number
  /** Share (0–1) of projects whose code was scanned. */
  scanned: number
  /** Grades of scored projects (same rule as the directory grade strip). */
  grades: Partial<Record<Grade, number>>
  /** Median R of projects that are not unscored. */
  median: number | null
  /** Share (0–1) of projects with a Shor-breakable and no post-quantum primitive in production. */
  exposedNoPq: number
}

/** One row per category that has projects, in taxonomy order (directory table, §5.5). */
export function typeRows(idx: Idx): TypeRow[] {
  const acc = new Map(idx.categories.map((c) => [c, { n: 0, repos: 0, code: 0, nopq: 0, rs: [] as number[], grades: {} as Partial<Record<Grade, number>> }]))
  for (const p of idx.summary.projects) {
    const a = acc.get(p.category)
    if (!a) continue
    a.n++
    a.repos += p.repos
    if (p.code) a.code++
    const s = idx.scores.get(p.id)
    if (s && s.status !== 'unscored') a.rs.push(s.r)
    if (s?.status === 'scored' && s.grade) a.grades[s.grade] = (a.grades[s.grade] ?? 0) + 1
    if (projectQuantum(idx, p).state === 'exposed_nopq') a.nopq++
  }
  return idx.categories.map((cat) => {
    const a = acc.get(cat)!
    return { cat, n: a.n, repos: a.repos, scanned: a.n ? a.code / a.n : 0, grades: a.grades, median: median(a.rs), exposedNoPq: a.n ? a.nopq / a.n : 0 }
  })
}

/** Number of projects of the group in each quantum state; the counts add up to the group size. */
export function groupQuantumSplit(idx: Pick<Indexed, 'summary'>, ids: ReadonlySet<string>): Record<QState, number> {
  const out = Object.fromEntries(QSTATES.map((k) => [k, 0])) as Record<QState, number>
  for (const p of idx.summary.projects) if (ids.has(p.id)) out[projectQuantum(idx, p).state]++
  return out
}

export interface SpView extends SinglePoint {
  /** Distinct categories of the projects, in taxonomy order. */
  types: string[]
  /** Grades of the scored projects. */
  grades: Partial<Record<Grade, number>>
}

/** Rows of the single-points table (§5.15), in the order of summary.single_points. */
export function singlePointRows(idx: Pick<Indexed, 'summary' | 'scores' | 'projectById'>): SpView[] {
  return idx.summary.single_points.map((sp) => {
    const cats = new Set<string>()
    const grades: Partial<Record<Grade, number>> = {}
    for (const id of sp.projects) {
      const p = idx.projectById.get(id)
      if (p) cats.add(p.category)
      const s = idx.scores.get(id)
      if (s?.status === 'scored' && s.grade) grades[s.grade] = (grades[s.grade] ?? 0) + 1
    }
    const order = idx.summary.taxonomy.categories
    return { ...sp, types: [...cats].sort((a, b) => order.indexOf(a) - order.indexOf(b)), grades }
  })
}

/** The n libraries most often relied on alone (ties by id). */
export function topSinglePoints(idx: Pick<Indexed, 'summary'>, n: number): SinglePoint[] {
  return [...idx.summary.single_points].sort((a, b) => b.n - a.n || a.lib.localeCompare(b.lib)).slice(0, n)
}

/** The n Shor-breakable primitives used by the most projects (ties by id). */
export function topShor(idx: Pick<Indexed, 'summary'>, n: number): Algorithm[] {
  return idx.summary.algorithms.filter((a) => a.quantum === 'vulnerable_shor')
    .sort((a, b) => b.projects - a.projects || a.id.localeCompare(b.id)).slice(0, n)
}
