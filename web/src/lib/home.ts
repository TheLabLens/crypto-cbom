import { EV, GRADES, watchedMathPrimitives, type Algorithm, type Indexed, type ProjectSummary } from '../data.ts'
import { TRACKS } from '../nav.ts'
import { projectQuantum } from './qstate.ts'
import { topShor } from './rollups.ts'

// Use the same production evidence as AI Math Watch. Claims and remote hits alone do not count.
const production = EV.dep | EV.path | EV.source | EV.onchain
const byUse = (a: Algorithm, b: Algorithm) => b.projects - a.projects || a.id.localeCompare(b.id)

export function corePrimitives(idx: Indexed, p: ProjectSummary) {
  return p.e.filter(([, mask]) => mask & production)
    .sort(([a, ma], [b, mb]) => (mb & production) - (ma & production) || byUse(idx.summary.algorithms[a], idx.summary.algorithms[b]))
    .map(([i]) => idx.summary.algorithms[i])
}

export function homeModel(idx: Indexed) {
  const { summary, scores } = idx
  const watched = watchedMathPrimitives(summary).sort(byUse)
  const targets = new Set(watched.map(a => a.id))
  const rows = summary.projects.map(p => {
    const score = scores.get(p.id)
    const core = corePrimitives(idx, p)
    return {
      p, score, grade: score?.status === 'scored' ? score.grade : null,
      ...projectQuantum(idx, p), core, math: core.filter(a => targets.has(a.id)).sort(byUse),
    }
  })
  type Row = typeof rows[number]
  const byName = (a: Row, b: Row) => a.p.name.localeCompare(b.p.name, 'en') || a.p.id.localeCompare(b.p.id)
  const open = rows.filter(({ p }) => !['CEX', 'Custody'].includes(p.category))
  const exposure = open.filter(r => r.shor.length)
    .sort((a, b) => (b.score?.qSurface ?? -1) - (a.score?.qSurface ?? -1) || byName(a, b))
  const pioneers = open.filter(r => r.pq.length).sort((a, b) => b.pq.length - a.pq.length || byName(a, b))
  const math = rows.filter(r => r.math.length).sort((a, b) => b.math.length - a.math.length || byName(a, b))
  const tracks = (Object.keys(TRACKS) as (keyof typeof TRACKS)[]).map(page => {
    const group = rows.filter(r => TRACKS[page].includes(r.p.category))
      .sort((a, b) => b.core.length - a.core.length || byName(a, b))
    const grades = GRADES.map(g => ({ grade: g, count: group.filter(r => r.grade === g).length }))
    return { page, grades, count: group.length, picks: group.slice(0, 3).map(r => r.p) }
  })
  return {
    tracks, open: open.length, total: rows.length, exposure, pioneers, math, watched,
    sensitive: watched.filter(a => a.ai_math_status === 'parameter_sensitive').length,
    exploratory: watched.filter(a => a.ai_math_status === 'exploratory_watch').length,
    shor: topShor(idx, 4),
  }
}
export type HomeModel = ReturnType<typeof homeModel>
