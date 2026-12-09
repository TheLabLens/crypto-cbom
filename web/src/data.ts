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
export interface ProjectSummary {
  id: string; name: string; category: string; repos: number; onchain: number; code: boolean
  e: [number, number][] // [algorithm index, evidence mask]
}
export interface Lens {
  id: string; theme: string
  title: { zh: string; en: string }; description: { zh: string; en: string }
  nodes: Partial<Record<'project' | 'crypto_lib' | 'algorithm', [string, string][]>>
}
export interface Summary {
  generated_at: string
  counts: Record<string, number>
  algorithms: Algorithm[]
  projects: ProjectSummary[]
  lenses: Lens[]
}
export interface Library {
  id: string; name: string; eco: string; repo: string | null
  algos: string[]; projects: string[]; nonprod: string[]
}
export interface CodeExample { scope?: string; repo: string; path: string; line: number | null; tier: string; url: string; snippet: string }
export type Component =
  | { kind: 'library'; id: string; algos: string[]; repos: string[]; production: boolean; scopes: Record<string, number>; versions: string[] }
  | { kind: 'code'; id: string; algos: string[]; repos: string[]; files: number; tiers: string[]; vendored: boolean; examples: CodeExample[] }
  | { kind: 'onchain'; id: string; method: string; rule: string; algos: string[]; targets: string[];
      details: { target: string; address: string; role: string; block: number; detail: string }[] }
export interface ProjectDetail {
  project: { project_id: string; name: string; category: string; ecosystem: string | null; website_url: string | null
    docs_url: string | null; github_org: string | null; description: string | null }
  repos: { id: string; url: string; role: string; lang: string | null; stars: number | null; commit: string | null; status: string | null }[]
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
  bench: null | {
    tag: string; label_projects: number; positive_labels: number; negative_labels: number
    tracks: Record<string, { total: { recall: number | null; precision_reviewed: number | null; hits: number; positives: number; false_positives: number; unreviewed: number } }>
  }
  coverage: { status: string; repos: number }[]
}

const cache = new Map<string, Promise<unknown>>()
function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(`./data/${path}`).then((r) => {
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
  families: string[]
  categories: string[]
}
let indexed: Promise<Indexed> | null = null
export function loadIndexed(): Promise<Indexed> {
  indexed ??= loadSummary().then((summary) => {
    const algoById = new Map(summary.algorithms.map((a) => [a.id, a]))
    const projectById = new Map(summary.projects.map((p) => [p.id, p]))
    const masks = new Map<string, Map<string, number>>()
    for (const p of summary.projects) masks.set(p.id, new Map(p.e.map(([i, m]) => [summary.algorithms[i].id, m])))
    const families = [...new Set(summary.algorithms.map((a) => a.family))]
    const order = ['L1', 'L2', 'Bridge', 'ZK', 'DeFi', 'Wallet', 'Infra', 'Other']
    const categories = [...new Set(summary.projects.map((p) => p.category))].sort((a, b) => order.indexOf(a) - order.indexOf(b))
    return { summary, algoById, projectById, masks, families, categories }
  })
  return indexed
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
