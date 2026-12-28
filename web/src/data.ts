// Types and loaders for the sharded JSON written by `cbom export site`.

export const EV = { claim: 1, dep: 2, depNonprod: 4, path: 8, source: 16, onchain: 32, search: 64 } as const
export type EvidenceKey = keyof typeof EV
export const EV_ORDER: EvidenceKey[] = ['onchain', 'source', 'search', 'dep', 'path', 'claim', 'depNonprod']

export type AiMathStatus = 'parameter_sensitive' | 'exploratory_watch' | 'conservative_baseline' | 'unassessed'

export interface Algorithm {
  ai_math_status?: AiMathStatus // Older site exports predate this field.
  id: string; name: string; family: string; primitive: string; params: string | null
  quantum: 'vulnerable_shor' | 'vulnerable_grover' | 'quantum_safe' | 'unknown'
  assumption: string; risk: string[]; ref: string | null; projects: number
}
export const GRADES = ['A', 'B', 'C', 'D', 'E'] as const
export type Grade = (typeof GRADES)[number]
export type Scope = 'full' | 'sdk_only'
export type ScoreStatus = 'scored' | 'provisional' | 'unconfirmed' | 'unscored'
export type Confidence = 'high' | 'medium' | 'low'
/** [R, Q, S, F, C, gradeIndex, scopeIndex, statusIndex, q_surface]; indices point into summary.grading. */
export type ScoreTuple = [number, number, number, number, number, number | null, number, number, number, (0 | 1)?]
export interface ProjectSummary {
  id: string; name: string; category: string; repos: number; onchain: number; code: boolean
  tags: number[] // indices into summary.taxonomy.tags
  purposes: [number, number][] // [purpose index, repository count]
  score: ScoreTuple | null
  e: [number, number][] // [algorithm index, evidence mask]
}
export interface Taxonomy { categories: string[]; purposes: string[]; tags: string[]; relations: string[] }
export interface Grading {
  scoring_version: number
  anchors: Record<Grade, number>
  cuts: Record<'A' | 'B' | 'C' | 'D', number>
  grades: Grade[]; scopes: Scope[]; statuses: ScoreStatus[]
}
export interface SinglePoint { lib: string; n: number; projects: string[] }
/** Decoded summary score of one project. */
export interface ScoreView { r: number; q: number; s: number; f: number; c: number; grade: Grade | null; scope: Scope; status: ScoreStatus; qSurface: number
  /** Post-quantum and classical code in the same function (score row index 9; false for older caches). */
  ready: boolean }
export interface Lens {
  id: string; theme: string
  title: { zh: string; en: string }; description: { zh: string; en: string }
  nodes: Partial<Record<'project' | 'crypto_lib' | 'algorithm', [string, string][]>>
}
export interface Summary {
  generated_at: string
  counts: Record<string, number>
  algorithms: Algorithm[]
  taxonomy: Taxonomy
  projects: ProjectSummary[]
  lenses: Lens[]
  single_points: SinglePoint[]
  grading: Grading
}
export interface Library {
  id: string; name: string; eco: string; repo: string | null
  algos: string[]; projects: string[]; nonprod: string[]
  /** Primitives this package wraps: it pulls in another crypto package for them (absent in older caches). */
  wraps?: string[]
}
export interface CodeExample { scope?: string; repo: string; path: string; line: number | null; tier: string; url: string; snippet: string }
export type Component =
  | { kind: 'library'; id: string; algos: string[]; repos: string[]; production: boolean; scopes: Record<string, number>; versions: string[] }
  | { kind: 'code'; id: string; algos: string[]; repos: string[]; files: number; tiers: string[]; vendored: boolean; examples: CodeExample[] }
  | { kind: 'onchain'; id: string; method: string; rule: string; algos: string[]; targets: string[];
      details: { target: string; address: string; role: string; block: number; detail: string }[] }
export type Section = 'grade' | 'stuck' | 'affected' | 'fragile' | 'certainty'
export interface Factor {
  dim: 'Q' | 'S' | 'F' | 'C'; rank: number; code: string; event: string; algo: string | null; lib: string | null
  algos: string[]; p: number | null; delta: number; functions: { class: string; zone: string; damage: number }[]
}
export interface ProjectScore {
  status: ScoreStatus; scope: Scope; grade: Grade | null; confidence: Confidence
  q: number; s: number; f: number; c: number; r: number; q_exposure: number; q_surface: number; corrob: number
  readiness: boolean; anchor: boolean
  factors: Factor[]
  /** Sentences with [[kind:id|label]] markup, see lib/markup.ts. */
  explanations: Partial<Record<'zh' | 'en', Partial<Record<Section, string[]>>>>
}
export interface Affiliation { project: string; relation: string; url: string; direction: 'out' | 'in' }
export interface SecurityLead {
  id: string; affected_kind: 'library' | 'algorithm' | 'repository'; affected: string; summary: string
  published: string; references: string[]; issue: number | null
}
export interface ProjectDetail {
  project: { project_id: string; name: string; category: string; ecosystem: string | null; website_url: string | null
    docs_url: string | null; github_org: string | null; description: string | null }
  tags: string[]
  affiliations: Affiliation[]
  score: ProjectScore | null
  repos: { id: string; url: string; role: string; purpose: string; notes: string | null; lang: string | null; stars: number | null
    commit: string | null; status: string | null; reachable: boolean; archived: boolean }[]
  security_leads: SecurityLead[]
  onchain: { target_id: string; chain: string; address: string; role: string; source_url: string }[]
  code_scanned: boolean
  entry_findings?: { path: string; line: number; algo_id: string; scope: string; reachable: number | null; entry_unit: string | null; url: string }[]
  reach_unknown?: number
  reach: [number, number]
  primitives: Record<string, number>
  components: Component[]
  claims: { algo_id: string; usage_context: string; source_type: string; evidence_url: string; confidence: string
    notes: string | null; verbatim_quote: string | null }[]
}
export interface Methodology {
  onchain_projects: number
  source_repos: number
  bench: null | {
    tag: string; label_projects: number; positive_labels: number; negative_labels: number
    tracks: Record<string, { total: { recall: number | null; precision_reviewed: number | null; hits: number; positives: number; false_positives: number; unreviewed: number } }>
  }
  coverage: { status: string; repos: number }[]
  scoring: {
    scoring_version: number; schema_version: string; generated_at: string
    grade_cuts: Grading['cuts']; grade_anchors: Grading['anchors']
    constants: Record<string, unknown>
    distribution: { grades: Record<Grade, number>; by_category: Record<string, Record<Grade, number>>; statuses: Record<ScoreStatus, number> }
  }
}
export interface GlossaryTerm {
  id: string; topic: string
  term: { zh: string; en: string }; short: { zh: string; en: string }; long: { zh: string; en: string }
  algo_ids?: string[]; see_also?: string[]
}

const cache = new Map<string, Promise<unknown>>()
function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(`./data/${path}`, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    }))
  }
  return cache.get(path) as Promise<T>
}
export const loadSummary = () => load<Summary>('summary.json')
export const loadLibs = () => load<Library[]>('libs.json')
export const loadProject = (id: string) => load<ProjectDetail>(`project/${encodeURIComponent(id)}.json`)
export const loadMethodology = () => load<Methodology>('methodology.json')
export const loadGlossary = () => load<GlossaryTerm[]>('glossary.json')
/** Number of entries in summary.single_points; must equal cbom/site.py SINGLE_POINTS (checked by pytest). */
export const SINGLE_POINTS = 50
/** lib id -> project id -> versions seen in that project's manifests (as in its shard, up to 6) and the single-point flag. */
export type LibVersions = Record<string, Record<string, { v: string[]; alone?: true }>>
export const loadLibVersions = () => load<LibVersions>('lib-versions.json')
/** Dependency structure for the builders section (lib/deps.ts); loaded only by that page. */
export const loadDeps = () => load<import('./lib/deps').Deps>('deps.json')
/** Ethereum section (lib/ethereum.ts); loaded only by that page. */
export const loadEthereum = () => load<import('./lib/ethereum').Ethereum>('ethereum.json')
/** Exchanges & custody section (lib/cex.ts); loaded only by that page. */
export const loadCex = () => load<import('./lib/cex').Cex>('cex.json')
/** Funders section (lib/funders.ts); loaded only by that page. */
export const loadFunders = () => load<unknown>('funders.json')
export interface ArticleMeta {
  slug: string; date: string; title: { zh: string; en: string }; summary: { zh: string; en: string }
  sections: string[]; facts: { id: string; label: { zh: string; en: string }; value: string; link: string }[]
  /** Data pages the article links to: `<page>` or `<kind>:<id>` (absent in older caches). */
  refs?: string[]
}
/** Article index, newest first (about 1 KB); Home reads the latest title. */
export const loadArticles = () => load<ArticleMeta[]>('articles.json')
/** One article's Markdown in one language. */
export function loadArticleText(slug: string, lang: 'zh' | 'en'): Promise<string> {
  const path = `articles/${encodeURIComponent(slug)}.${lang}.md`
  if (!cache.has(path)) {
    cache.set(path, fetch(`./data/${path}`, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.text()
    }))
  }
  return cache.get(path) as Promise<string>
}
/** Drop a cached file and fetch it again (retry after a failed load). */
export function reload<T>(path: string): Promise<T> {
  cache.delete(path)
  return load<T>(path)
}
/** Grade band of a risk value under the published cuts (same rule as the scorer: below cut A is A, and so on). */
export function gradeOfR(r: number, cuts: Grading['cuts']): Grade {
  // Compared in integer tenths like cbom/score.py grade_of: R on a cut takes the worse grade.
  const tenths = Math.round(r * 10)
  return (['A', 'B', 'C', 'D'] as const).find((g) => tenths < Math.round(cuts[g] * 10)) ?? 'E'
}

/** Strongest evidence kind present in a mask, in display priority order. */
export function topEvidence(mask: number): EvidenceKey | null {
  for (const k of EV_ORDER) if (mask & EV[k]) return k
  return null
}
export function evidenceKinds(mask: number): EvidenceKey[] {
  return EV_ORDER.filter((k) => mask & EV[k])
}

export interface Indexed {
  summary: Summary
  algoById: Map<string, Algorithm>
  projectById: Map<string, ProjectSummary>
  /** project id -> algo id -> mask */
  masks: Map<string, Map<string, number>>
  /** project id -> decoded score (absent when the export has no score row) */
  scores: Map<string, ScoreView>
  families: string[]
  /** Categories that have projects, in taxonomy order. */
  categories: string[]
}
let indexed: Promise<Indexed> | null = null
export function loadIndexed(): Promise<Indexed> {
  indexed ??= loadSummary().then((summary) => {
    const algoById = new Map(summary.algorithms.map((a) => [a.id, a]))
    const projectById = new Map(summary.projects.map((p) => [p.id, p]))
    const masks = new Map<string, Map<string, number>>()
    for (const p of summary.projects) masks.set(p.id, new Map(p.e.map(([i, m]) => [summary.algorithms[i].id, m])))
    const g = summary.grading
    const scores = new Map<string, ScoreView>()
    for (const p of summary.projects) {
      if (!p.score) continue
      const [r, q, s, f, c, gi, si, st, qSurface, ready] = p.score
      scores.set(p.id, { r, q, s, f, c, grade: gi == null ? null : g.grades[gi], scope: g.scopes[si], status: g.statuses[st], qSurface, ready: ready === 1 })
    }
    const families = [...new Set(summary.algorithms.map((a) => a.family))]
    const present = new Set(summary.projects.map((p) => p.category))
    const categories = summary.taxonomy.categories.filter((c) => present.has(c))
    return { summary, algoById, projectById, masks, scores, families, categories }
  })
  return indexed
}

/** Display name of a library id (PURL): the package path without the type prefix, percent-decoded. */
export function libName(id: string) {
  const path = id.replace(/^pkg:[^/]+\//, '')
  try { return decodeURIComponent(path) } catch { return path }
}

/** Human label for a code or on-chain component id. */
export function componentLabel(c: Component): { kind: string; name: string } {
  if (c.kind === 'library') return { kind: 'library', name: c.id.replace(/^pkg:[^/]+\//, '').replace(/%40/g, '@') }
  if (c.kind === 'code') {
    const [tier, ...rest] = c.id.split('.')
    const kind = tier === 'api' ? 'api' : tier === 'const' ? 'constant' : 'path'
    return { kind, name: rest.join('.') }
  }
  if (c.method === 'bytecode') {
    const m = c.rule.match(/evm\.precompile\.(0x[0-9a-f]+)/)
    if (m) return { kind: 'precompile', name: m[1] }
    if (c.rule.includes('keccak256')) return { kind: 'opcode', name: 'KECCAK256' }
    return { kind: 'bytecode', name: c.rule.replace('evm.push32.', 'PUSH32 ') }
  }
  if (c.method === 'syscall') return { kind: 'syscall', name: c.rule.replace('solana.syscall.', '') }
  if (c.method === 'verified_source') return { kind: 'verified', name: c.rule.replace(/^api\.|^const\./, '') }
  return { kind: 'native', name: c.rule.replace(/^solana\.native(-ref)?\./, '') }
}

export function componentEvidence(c: Component): EvidenceKey {
  if (c.kind === 'library') return c.production ? 'dep' : 'depNonprod'
  if (c.kind === 'onchain') return 'onchain'
  return c.tiers.includes('T3') ? 'source' : c.tiers.includes('T1') ? 'search' : 'path'
}

export interface OnchainRow {
  target_id: string; project_id: string; chain: string; address: string; role: string; source_url: string
  method: string | null; rule_id: string | null; algo_id: string | null; code_address: string | null
  address_role: string | null; block: number | null; detail: string | null
}
export const loadAtlas = () => load<import('./graph/atlas').Atlas>('atlas.json')
export const loadOnchain = () => load<OnchainRow[]>('onchain.json')

export function watchedMathPrimitives(summary: Summary) {
  const hits = summary.lenses.find((lens) => lens.id === 'ai_math_watch')?.nodes.algorithm ?? []
  const ids = new Set(hits.map(([id]) => id))
  return summary.algorithms.filter((algorithm) => ids.has(algorithm.id))
}
