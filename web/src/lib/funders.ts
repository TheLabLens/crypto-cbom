// Funders section (v6 design-5 §8.2): types of funders.json and the pure functions the page's sentences and
// tables read. Every number comes from the export; nothing here adds a weight of its own.
import type { Indexed, Library } from '../data.ts'
import { pkgEco, pkgName } from './deps.ts'

export type Bi = { zh: string; en: string }
export type Kind = 'research' | 'migration' | 'engineering'
/** id, points, relied on alone by, production users, direct users, algos, function classes, shor 0/1, max version */
export type FundLib = [string, number, number, number, number, string[], string[], 0 | 1, string | null]
/** id, PQ algos, users, direct, max version, projects with an s.pq_single_lib info row */
export type PqLib = [string, string[], number, number, string | null, string[]]
export interface Quote { post: string; text: string; gloss?: { zh: string } }
export interface Link { page: string; query: Record<string, string>; title?: Bi }
export interface Direction {
  id: string; kind: Kind; title: Bi; question: Bi; gap: Bi; algos: string[]
  prod: number; events: number | null; points: number | null
  by_event: [string, number, number][]
  cats: [string, number][]
  projects: [string, number | null][]
  quotes: Quote[]; links: Link[]
}
export interface OpenQ { id: string; title: Bi; post: string; text: string }
export interface Post { id: string; title: string; date: string; url: string }
export interface Constants {
  lambda_quantum: number; lambda_library: number; min_usage: number; min_damage: number; max_event_rows: number
  fragility: Record<string, number | null>; role_weight: Record<string, number>
}
/** grade, projects, median primitives, libraries, repositories, Q, S, F (null for an empty grade) */
export type GradeRow = [string, number, ...(number | null)[]]
export interface Funders {
  version: 1; checked: string; counts: Record<string, number>; constants: Constants
  libs: FundLib[]; pq_libs: PqLib[]; directions: Direction[]; open_questions: OpenQ[]
  grades: GradeRow[]; grade_cats: Record<string, number[]>; gaps: { id: string; text: Bi }[]; posts: Post[]
}

/** The checked document; throws on an export of another format version. */
export function checkFunders(d: unknown): Funders {
  if (!d || typeof d !== 'object' || (d as { version?: unknown }).version !== 1) throw new Error('funders.json: unsupported version')
  return d as Funders
}

/** Directions with model events by points (desc), then the others by production projects (desc); ties by id. */
export function directionOrder(d: Pick<Funders, 'directions'>): Direction[] {
  const withEvents = d.directions.filter(x => x.points != null).sort((a, b) => (b.points! - a.points!) || a.id.localeCompare(b.id))
  const rest = d.directions.filter(x => x.points == null).sort((a, b) => (b.prod - a.prod) || a.id.localeCompare(b.id))
  return [...withEvents, ...rest]
}

export interface LibRow {
  id: string; name: string; eco: string; points: number; alone: number; users: number; direct: number
  algos: string[]; fns: string[]; shor: boolean; version: string | null; repo: string | null; rank: number
}
/** Table rows of the libraries tab, in the export's default order (points desc, then id). Names come from
 *  libs.json when it loaded, else from the purl. */
export function libRows(d: Pick<Funders, 'libs'>, libs: Library[] | null): LibRow[] {
  const byId = new Map((libs ?? []).map(l => [l.id, l]))
  return d.libs.map(([id, points, alone, users, direct, algos, fns, shor, version], i) => {
    const l = byId.get(id)
    return { id, name: l?.name ?? pkgName(id), eco: l?.eco ?? pkgEco(id), points, alone, users, direct, algos, fns,
      shor: shor === 1, version, repo: l?.repo ?? null, rank: i + 1 }
  })
}

/** Project ids of the export that summary.json does not know (stale caches across files). */
export function missingProjects(d: Pick<Funders, 'directions'>, idx: Pick<Indexed, 'projectById'>): number {
  const ids = new Set(d.directions.flatMap(x => x.projects.map(p => p[0])))
  return [...ids].filter(id => !idx.projectById.has(id)).length
}

/** Whether the export records how many events the stored factor rows leave out. */
export const capKnown = (d: Pick<Funders, 'counts'>) => d.counts.dropped_s != null && d.counts.dropped_f != null

export interface OverviewFacts {
  libs: number; pairs: number; sPoints: number; sShare: number; prodShare: number; top10Share: number; top10Points: number
  directions: number; measured: number; openQuestions: number; graded: number; qCeiling: number; spearman: number
  pqLibs: number; withRepo: number; upstream: number
  /** The direction with the most points that is not the post-quantum migration itself. */
  topResearch: Direction | null
}
export function overviewFacts(d: Funders): OverviewFacts {
  const c = d.counts
  const order = directionOrder(d)
  return {
    libs: c.libs, pairs: c.pairs, sPoints: c.s_points, sShare: c.s_share_shor, prodShare: c.prod_share_shor,
    top10Share: c.top10_share, top10Points: c.top10_points, directions: c.directions, measured: c.directions_measured,
    openQuestions: c.open_questions, graded: c.graded, qCeiling: c.q_ceiling, spearman: c.spearman,
    pqLibs: c.pq_libs, withRepo: c.with_repo_url, upstream: c.upstream_known,
    topResearch: order.find(x => x.kind !== 'migration' && x.points != null) ?? null,
  }
}
