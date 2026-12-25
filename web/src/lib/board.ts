import { EV, type Algorithm, type Grade, type Indexed, type ProjectDetail, type ProjectSummary, type ScoreView } from '../data.ts'
import { projectQuantum } from './qstate.ts'
import { singlePointRows, topShor, typeRows } from './rollups.ts'

export type FilterId = 'all' | 'high' | 'low' | 'pqc' | 'math' | 'sdk'
export interface EntityHighlight {
  kind: 'lib' | 'algo' | 'gap'
  id: string
  projects: ReadonlySet<string>
}

const PROD_STRICT = EV.dep | EV.path | EV.source | EV.onchain

export interface EnrichedProject {
  mask: number
  p: ProjectSummary
  s: ScoreView | undefined
  grade: Grade | null
  state: ReturnType<typeof projectQuantum>['state']
  shor: string[]
  pq: string[]
  sensitive: Algorithm[]
  watch: Algorithm[]
  onchain: boolean
}

export function enrichProjects(idx: Pick<Indexed, 'summary' | 'scores'>): EnrichedProject[] {
  return idx.summary.projects.map((p) => {
    const s = idx.scores.get(p.id)
    const q = projectQuantum(idx, p)
    const sensitive: Algorithm[] = []
    const watch: Algorithm[] = []
    let evidence = 0
    for (const [ai, mask] of p.e) {
      evidence |= mask
      if (!(mask & PROD_STRICT)) continue
      const algo = idx.summary.algorithms[ai]
      if (algo.ai_math_status === 'parameter_sensitive') sensitive.push(algo)
      else if (algo.ai_math_status === 'exploratory_watch') watch.push(algo)
    }
    return {
      p,
      s,
      grade: s?.status === 'scored' ? s.grade : null,
      ...q,
      sensitive,
      watch,
      mask: evidence,
      onchain: p.onchain > 0 || !!(evidence & EV.onchain),
    }
  })
}

const GRADE_ORDER: Record<string, number> = { E: 0, D: 1, C: 2, B: 3, A: 4, '?': 5 }

export const isClosedInstitution = (category: string) => category === 'CEX' || category === 'Custody'

export function buildBoardModel(idx: Indexed) {
  const enriched = enrichProjects(idx)
  const byId = new Map(enriched.map((e) => [e.p.id, e]))
  const gradeCounts: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 }
  let scoredCount = 0
  let ungradedCount = 0
  let sdkCount = 0
  for (const e of enriched) {
    if (e.s?.scope === 'sdk_only') sdkCount++
    if (e.grade) {
      gradeCounts[e.grade]++
      scoredCount++
    } else {
      ungradedCount++
    }
  }
  const highRiskCount = gradeCounts.D + gradeCounts.E
  const highRiskPct = scoredCount ? ((100 * highRiskCount) / scoredCount).toFixed(1) : '0.0'
  const lowRiskCount = gradeCounts.A + gradeCounts.B

  const shorExposed = enriched.filter((e) => e.shor.length > 0)
  const shorNoPq = enriched.filter((e) => e.shor.length > 0 && e.pq.length === 0)
  const withPq = enriched.filter((e) => e.pq.length > 0).sort((a, b) => b.pq.length - a.pq.length || a.p.name.localeCompare(b.p.name))
  const withSensitive = enriched.filter((e) => e.sensitive.length > 0)

  const spRows = idx.summary.single_points ? singlePointRows(idx) : []
  const topSp = spRows[0]
  const spHits = idx.summary.lenses?.find(l => l.id === 'single_point_libs')?.nodes.crypto_lib
  const gaps = idx.summary.lenses?.find(l => l.id === 'claim_vs_code_gap')?.nodes.project ?? []
  const spLensCount = spHits?.length ?? spRows.length
  const gapLensCount = gaps.length

  // AI / Math primitives ranked by production project count
  const mathUse = new Map<string, number>()
  for (const e of enriched) {
    for (const a of [...e.sensitive, ...e.watch]) {
      mathUse.set(a.id, (mathUse.get(a.id) ?? 0) + 1)
    }
  }
  const mathPrimitives = idx.summary.algorithms
    .filter((a) => mathUse.has(a.id))
    .sort((a, b) => (mathUse.get(b.id) ?? 0) - (mathUse.get(a.id) ?? 0))

  const shorPrimitives = topShor(idx, 10)
  const types = typeRows(idx)

  // Group projects by institution category, sorted by worst grade -> highest R -> name
  const grouped = idx.categories.map((cat) => {
    const items = enriched
      .filter((e) => e.p.category === cat)
      .sort((a, b) =>
        (GRADE_ORDER[a.grade ?? '?'] - GRADE_ORDER[b.grade ?? '?'])
        || ((b.s?.r ?? -1) - (a.s?.r ?? -1))
        || a.p.name.localeCompare(b.p.name))
    const tRow = types.find((r) => r.cat === cat)
    return { cat, items, median: tRow?.median ?? null, exposedNoPq: tRow?.exposedNoPq ?? 0 }
  })

  return {
    open: enriched.filter(e => !isClosedInstitution(e.p.category)),
    closed: grouped.filter(g => isClosedInstitution(g.cat)),
    enriched, byId, gradeCounts, scoredCount, ungradedCount, sdkCount,
    highRiskCount, highRiskPct, lowRiskCount,
    shorExposed, shorNoPq, withPq, withSensitive,
    spRows, spHits, gaps, topSp, spLensCount, gapLensCount,
    mathPrimitives, mathUse, shorPrimitives, types, grouped,
  }
}

export function matchesBoardFilter(e: EnrichedProject, filter: FilterId, queryText = '', entity: EntityHighlight | null = null) {
  if (entity && !entity.projects.has(e.p.id)) return false
  const q = queryText.trim().toLowerCase()
  if (q && ![e.p.name, e.p.id].some(value => value.toLowerCase().includes(q))) return false
  switch (filter) {
    case 'all': return true
    case 'high': return e.grade === 'D' || e.grade === 'E'
    case 'low': return e.grade === 'A' || e.grade === 'B'
    case 'pqc': return e.pq.length > 0
    case 'math': return e.sensitive.length > 0
    case 'sdk': return e.s?.scope === 'sdk_only'
  }
}

interface PostureTag {
  key: string
  tone: 'good' | 'warn' | 'bad'
  value?: string | number
  score?: number
}

export function derivePostureTags(entry: EnrichedProject, detail?: Pick<ProjectDetail, 'reach'> | null) {
  const { s, shor, pq, sensitive, watch, onchain } = entry
  const tags: PostureTag[] = []
  if (pq.length) tags.push({ key: 'bd.pq', tone: 'good', value: pq.slice(0, 2).join(' / ').toUpperCase() })
  else if (shor.length) tags.push({ key: 'bd.shor', tone: 'warn', value: shor.length })
  else tags.push({ key: 'bd.clear', tone: 'good' })

  if (s && s.s >= 20) tags.push({ key: 'bd.core', tone: 'bad', score: s.s })
  else if (s && s.s > 0) tags.push({ key: 'bd.local', tone: 'warn', score: s.s })
  else if (s?.status === 'scored' && s.s === 0) tags.push({ key: 'bd.safe', tone: 'good' })

  if (sensitive.length) tags.push({ key: 'bd.sensitive', tone: 'bad', value: sensitive.slice(0, 2).map(a => a.name).join(' / ') })
  else if (watch.length || (s && s.f > 0)) tags.push({ key: 'bd.watch', tone: 'warn' })
  else if (s?.status === 'scored') tags.push({ key: 'bd.baseline', tone: 'good' })

  if (s?.scope === 'sdk_only') tags.push({ key: 'bd.sdk', tone: 'warn' })
  if (detail && detail.reach?.[1] > 0) tags.push({ key: 'bd.reach', tone: 'good', value: detail.reach[1] })
  if (onchain) tags.push({ key: 'bd.chain', tone: 'good' })
  return tags
}
