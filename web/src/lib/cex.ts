// Exchanges & custody section (v6 design-4 §8.2): types of cex.json and the pure functions the page's computed
// sentences and tables read. The repoStats rule equals cbom/articles.py cex_repo_stats (shared fixture
// tests/fixtures/cex-small.json).
import type { Grade, Indexed, ScoreView } from '../data.ts'
import { projectQuantum } from './qstate.ts'
import type { QState } from './quantumOption.ts'

export type Bi = { zh: string; en: string }
export type Role = 'api_auth' | 'threshold' | 'reserves' | 'chain_signing' | 'other'
export type Topic = 'api' | 'threshold' | 'reserves' | 'quantum'
/** [repo id, purpose, scan status (null when not scanned), active 0/1] */
export type MemberRepo = [string, string, string | null, 0 | 1]
/** [library, algo, function class, function zone, risk points] */
export type AloneRow = [string, string, string | null, string | null, number]
export interface CexMember {
  id: string; origin: 'category' | 'include'
  repos: MemberRepo[]
  algos: number; shor: number; pq: string[]; libs: number
  alone: AloneRow[]
}
export interface CexClaim {
  id: string; project: string; role: Role; algo: string; repo: string | null
  context: string; quote: string | null; url: string; protocol: Bi | null
}
export interface CexPost { id: string; title: string; date: string; url: string }
export interface CexQuote { id: string; post: string; topic: Topic; text: string; gloss?: { zh: string } }
/** [library, users, [direct, bundled, transitive, unknown], alone, upstream repo, upstream active] */
export type ThresholdLib = [string, number, [number, number, number, number], number, string | null, 0 | 1 | null]
export interface Cex {
  version: 1
  checked: string
  counts: Record<string, number>
  members: CexMember[]
  include: { id: string; why: Bi; url: string }[]
  /** [project, relation, related project, source url] */
  affiliated: [string, string, string, string][]
  claims: CexClaim[]
  reserves_repos: string[]
  /** repo -> [algo, evidence bits] */
  repos: Record<string, [string, number][]>
  /** [algo, chains, stacks] */
  schemes: [string, number, string[]][]
  pq_chains: [string, string[]][]
  threshold_libs: ThresholdLib[]
  blind_spots: { id: string; repo: string; url: string; text: Bi }[]
  posts: CexPost[]
  quotes: CexQuote[]
}

/** The checked document; throws on an export of another format version. */
export function checkCex(d: unknown): Cex {
  if (!d || typeof d !== 'object' || (d as { version?: unknown }).version !== 1) throw new Error('cex.json: unsupported version')
  return d as Cex
}

/** Claims of one role grouped by project, in member order. */
export function claimsBy(d: Cex, role: Role): Map<string, CexClaim[]> {
  const out = new Map<string, CexClaim[]>()
  for (const m of d.members) {
    const rows = d.claims.filter(c => c.project === m.id && c.role === role)
    if (rows.length) out.set(m.id, rows)
  }
  return out
}

interface AlgoMeta { id: string; quantum: string; risk?: string[] }
export interface RepoStats { algos: string[]; shor: string[]; trusted: string[]; unknown: string[] }
/** Primitives of one repository (repo evidence): all, Shor-breakable, with a trusted setup, rated unknown. */
export function repoStats(d: Pick<Cex, 'repos'>, repo: string, algos: Map<string, AlgoMeta>): RepoStats {
  const ids = (d.repos[repo] ?? []).map(([a]) => a).sort()
  const q = (a: string) => algos.get(a)?.quantum
  return {
    algos: ids,
    shor: ids.filter(a => q(a) === 'vulnerable_shor'),
    trusted: ids.filter(a => (algos.get(a)?.risk ?? []).includes('trusted_setup')),
    unknown: ids.filter(a => q(a) === 'unknown'),
  }
}

/** Evidence kinds of one repository's primitives: dependency (2) and code (8 | 16). */
export function repoKinds(d: Pick<Cex, 'repos'>, repo: string): { dep: number; code: number } {
  const rows = d.repos[repo] ?? []
  return { dep: rows.filter(([, b]) => b & 2).length, code: rows.filter(([, b]) => b & 24).length }
}

export interface MemberRow {
  m: CexMember
  name: string
  category: string
  score: ScoreView | undefined
  grade: Grade | null
  state: QState | null
  pqAll: string[]
  scanned: number
  inactive: number
  /** whether summary.json knows the project */
  known: boolean
}
/** Member rows joined with summary.json (name, category, score, quantum state). */
export function memberRows(d: Cex, idx: Pick<Indexed, 'summary' | 'projectById' | 'scores'>): MemberRow[] {
  return d.members.map(m => {
    const p = idx.projectById.get(m.id)
    const score = idx.scores.get(m.id)
    const q = p ? projectQuantum(idx, p) : null
    return {
      m, name: p?.name ?? m.id, category: p?.category ?? '', score,
      grade: score && score.status !== 'unscored' ? score.grade : null,
      state: q?.state ?? null, pqAll: q?.pq ?? m.pq,
      scanned: m.repos.filter(r => r[2] === 'complete').length,
      inactive: m.repos.filter(r => r[2] === null).length,
      known: !!p,
    }
  })
}

/** Members missing from summary.json (stale cache across files). */
export const missingMembers = (rows: MemberRow[]) => rows.filter(r => !r.known).length

/** Every number a sentence on the overview prints. */
export function overviewFacts(d: Cex) {
  const c = d.counts
  return {
    members: c.members, cex: c.cex, custody: c.custody, included: c.included,
    repos: c.repos, scanned: c.scanned, noManifest: c.no_manifest, inactive: c.inactive,
    claims: c.claims,
    apiProjects: c.api_projects, apiSymmetric: c.api_symmetric, apiAsymmetric: c.api_asymmetric,
    thresholdProjects: c.threshold_projects, thresholdClaims: c.threshold_claims, thresholdCatalog: c.threshold_catalog,
    reservesProjects: c.reserves_projects, reservesRepos: c.reserves_repos,
    exposed: c.exposed, withPq: c.with_pq, sameFunction: c.same_function,
    pqSigChains: c.pq_sig_chains, pqSigStacks: c.pq_sig_stacks,
    chains: c.chains, chainsNode: c.chains_node, chainsSigning: c.chains_signing,
    alonePairs: c.alone_pairs, aloneProjects: c.alone_projects,
  }
}

export const quotesOn = (d: Cex, topic: Topic) => d.quotes.filter(q => q.topic === topic)
export const postOf = (d: Cex, id: string) => d.posts.find(p => p.id === id)
